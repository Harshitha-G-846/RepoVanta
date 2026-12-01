import logging
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy.orm import Session
from typing import List, Optional

from app.database.session import get_db
from app.models.repository import Repository
from app.models.chat import Conversation, ChatMessage
from app.schemas.chat import (
    IndexingStatusResponse,
    ChatRequest,
    ChatResponse,
    ConversationResponse,
    ChatMessageResponse,
    SourceCitation,
)
from app.rag.indexer import RepositoryIndexer, tracker as indexing_tracker
from app.rag.retriever import RAGRetriever
from app.rag.answer_generator import AnswerGenerator

logger = logging.getLogger(__name__)

router = APIRouter(tags=["AI Assistant & RAG"])

# 1. Indexing Endpoints
@router.post(
    "/repositories/{repository_id}/index",
    response_model=IndexingStatusResponse,
    status_code=status.HTTP_202_ACCEPTED
)
def start_repository_indexing(
    repository_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    """
    Initiates AI vector indexing for a completed repository.
    Extracts AST-aligned code chunks and computes Sentence Transformers embeddings in the background.
    """
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=404, detail=f"Repository {repository_id} not found.")

    if repo.status not in ["completed", "ready"]:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot index repository in '{repo.status}' state. Repository processing must be completed first."
        )

    if indexing_tracker.is_active(repository_id):
        return indexing_tracker.get_status(repository_id)

    # Launch indexing in background
    background_tasks.add_task(RepositoryIndexer.index_repository, repository_id)
    indexing_tracker.set_status(repository_id, "indexing", "Vector indexing scheduled...")
    return indexing_tracker.get_status(repository_id)


@router.get(
    "/repositories/{repository_id}/index/status",
    response_model=IndexingStatusResponse
)
def get_repository_indexing_status(
    repository_id: int,
    db: Session = Depends(get_db)
):
    """Returns current indexing progress, chunk count, and status."""
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=404, detail=f"Repository {repository_id} not found.")

    return indexing_tracker.get_status(repository_id)


# 2. AI Chat & RAG Q&A Endpoints
@router.post(
    "/repositories/{repository_id}/chat",
    response_model=ChatResponse
)
def ask_repository_question(
    repository_id: int,
    request: ChatRequest,
    db: Session = Depends(get_db)
):
    """
    Asks a question about a repository using Retrieval-Augmented Generation (RAG).
    Answers are strictly grounded in retrieved code chunks with file paths and line ranges.
    """
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=404, detail=f"Repository {repository_id} not found.")

    # 1. Retrieve or create conversation
    conversation: Optional[Conversation] = None
    if request.conversation_id:
        conversation = db.query(Conversation).filter(
            Conversation.id == request.conversation_id,
            Conversation.repository_id == repository_id
        ).first()

    if not conversation:
        # Generate initial title from user question (first 60 chars)
        title = request.question.strip()[:60]
        conversation = Conversation(
            repository_id=repository_id,
            title=title or "Codebase Conversation"
        )
        db.add(conversation)
        db.commit()
        db.refresh(conversation)

    # 2. Save user message
    user_msg = ChatMessage(
        conversation_id=conversation.id,
        sender="user",
        content=request.question.strip()
    )
    db.add(user_msg)
    db.commit()

    # 3. Retrieve prior conversation turns for multi-turn context
    prior_messages = db.query(ChatMessage).filter(
        ChatMessage.conversation_id == conversation.id
    ).order_by(ChatMessage.created_at.asc()).all()

    conv_history = [
        {"role": "user" if m.sender == "user" else "assistant", "content": m.content}
        for m in prior_messages[:-1] # exclude current turn
    ]

    # 4. Multi-Strategy Repository-Aware Retrieval
    idx_status = indexing_tracker.get_status(repository_id)
    is_indexed = idx_status.get("status") == "indexed" and (idx_status.get("chunk_count", 0) > 0)

    retrieved_items, overview_context, intent = RAGRetriever.retrieve_multi_strategy(
        db=db,
        repo=repo,
        question=request.question,
        top_k=6
    )

    # 5. LLM Answer Generation with Groq
    repo_display_name = f"{repo.owner}/{repo.name}"
    answer_text, citations = AnswerGenerator.generate_answer(
        question=request.question,
        retrieved_items=retrieved_items,
        repo_name=repo_display_name,
        conversation_history=conv_history,
        overview_context=overview_context,
        intent=intent,
        is_indexed=is_indexed,
    )

    # 6. Save assistant message and citations in MySQL
    assistant_msg = ChatMessage(
        conversation_id=conversation.id,
        sender="assistant",
        content=answer_text,
        sources=citations
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    # Convert citations to SourceCitation schema
    citation_objects = [
        SourceCitation(
            file_path=c["file_path"],
            start_line=c["start_line"],
            end_line=c["end_line"],
            chunk_type=c.get("chunk_type", "code"),
            symbol_name=c.get("symbol_name", ""),
            snippet=c.get("snippet", "")
        )
        for c in citations
    ]

    return ChatResponse(
        answer=answer_text,
        conversation_id=conversation.id,
        message_id=assistant_msg.id,
        citations=citation_objects
    )


# 3. Conversation History Endpoints
@router.get(
    "/repositories/{repository_id}/conversations",
    response_model=List[ConversationResponse]
)
def list_repository_conversations(
    repository_id: int,
    db: Session = Depends(get_db)
):
    """Returns conversation threads for a specific repository."""
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=404, detail=f"Repository {repository_id} not found.")

    return db.query(Conversation).filter(
        Conversation.repository_id == repository_id
    ).order_by(Conversation.created_at.desc()).all()


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=List[ChatMessageResponse]
)
def get_conversation_messages(
    conversation_id: int,
    db: Session = Depends(get_db)
):
    """Returns all messages and source citations for a conversation thread."""
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail=f"Conversation {conversation_id} not found.")

    messages = db.query(ChatMessage).filter(
        ChatMessage.conversation_id == conversation_id
    ).order_by(ChatMessage.created_at.asc()).all()

    return messages
