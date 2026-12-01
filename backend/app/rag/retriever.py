import os
import logging
from typing import List, Dict, Any, Tuple, Optional
from sqlalchemy.orm import Session
from app.rag.embeddings import EmbeddingService
from app.rag.vector_store import VectorStoreService
from app.models.repository import Repository
from app.models.file import RepositoryFile
from app.models.symbol import CodeSymbol

logger = logging.getLogger(__name__)

class RetrievedContextItem:
    def __init__(
        self,
        file_path: str,
        start_line: int,
        end_line: int,
        content: str,
        chunk_type: str,
        symbol_name: str = "",
        score: float = 0.0
    ):
        self.file_path = file_path
        self.start_line = start_line
        self.end_line = end_line
        self.content = content
        self.chunk_type = chunk_type
        self.symbol_name = symbol_name
        self.score = score

    def to_citation_dict(self) -> Dict[str, Any]:
        return {
            "file_path": self.file_path,
            "start_line": self.start_line,
            "end_line": self.end_line,
            "chunk_type": self.chunk_type,
            "symbol_name": self.symbol_name,
            "snippet": self.content[:300] + ("..." if len(self.content) > 300 else "")
        }

class RAGRetriever:
    @classmethod
    def retrieve(
        cls, 
        repo_id: int, 
        question: str, 
        top_k: int = 6
    ) -> List[RetrievedContextItem]:
        """
        Retrieves the most semantically relevant code chunks from ChromaDB for the given repository.
        """
        embedding_service = EmbeddingService.get_instance()
        vector_store = VectorStoreService.get_instance()

        # Step 1: Embed query
        query_embedding = embedding_service.embed_query(question)

        # Step 2: Query ChromaDB collection
        matches = vector_store.search(repo_id, query_embedding, top_k=top_k)

        items: List[RetrievedContextItem] = []
        seen_spans = set()

        for m in matches:
            meta = m.get("metadata", {})
            file_path = meta.get("file_path", "unknown")
            start_line = meta.get("start_line", 1)
            end_line = meta.get("end_line", 1)
            
            # Simple deduplication for exact overlapping chunks
            span_key = f"{file_path}:{start_line}_{end_line}"
            if span_key in seen_spans:
                continue
            seen_spans.add(span_key)

            items.append(RetrievedContextItem(
                file_path=file_path,
                start_line=start_line,
                end_line=end_line,
                content=m.get("content", ""),
                chunk_type=meta.get("chunk_type", "code"),
                symbol_name=meta.get("symbol_name", ""),
                score=round(1.0 - m.get("distance", 1.0), 4) # cosine similarity
            ))

        return items

    @classmethod
    def retrieve_multi_strategy(
        cls,
        db: Session,
        repo: Repository,
        question: str,
        top_k: int = 6,
    ) -> Tuple[List[RetrievedContextItem], str, str]:
        """
        Multi-strategy repository-aware retrieval:
        1. Classifies query intent (learning sequence, topic inventory, architecture, specific code).
        2. Retrieves repository structure, topic taxonomy, and metadata.
        3. Performs vector retrieval and/or direct AST symbol & file search.
        4. Returns: (retrieved_items, overview_context, intent)
        """
        from app.rag.overview_service import (
            classify_query_intent,
            RepositoryOverviewService,
            QueryIntent,
        )

        intent = classify_query_intent(question)
        inventory = RepositoryOverviewService.get_repository_inventory(db, repo)
        overview_context = RepositoryOverviewService.build_overview_context(inventory, intent, question)

        # Broad questions (learning sequence, topics, structure, overview)
        if intent in [
            QueryIntent.LEARNING_SEQUENCE,
            QueryIntent.TOPIC_INVENTORY,
            QueryIntent.ARCHITECTURE_OVERVIEW,
            QueryIntent.GENERAL_OVERVIEW,
        ]:
            items = RepositoryOverviewService.get_representative_citations(
                db, repo, inventory, intent, question
            )
            # Try vector search to supplement with specific code chunks if collection exists
            if repo.chroma_collection:
                try:
                    vector_chunks = cls.retrieve(repo.id, question, top_k=3)
                    seen_files = {it.file_path for it in items}
                    for vc in vector_chunks:
                        if vc.file_path not in seen_files:
                            items.append(vc)
                            seen_files.add(vc.file_path)
                except Exception as e:
                    logger.debug(f"Optional vector search skipped for broad query: {e}")

            return items, overview_context, intent

        # Specific code question: prioritize vector search if collection exists
        items: List[RetrievedContextItem] = []
        if repo.chroma_collection:
            try:
                items = cls.retrieve(repo.id, question, top_k=top_k)
            except Exception as e:
                logger.warning(f"Vector retrieval failed or collection missing: {e}")

        # If vector search produced items, return them alongside overview context
        if items:
            return items, overview_context, intent

        # Fallback: search for matching files or symbols in MySQL directly
        q_words = [w.strip() for w in question.lower().split() if len(w.strip()) > 3]
        matched_files = []
        clone_root = repo.clone_path or ""

        for word in q_words:
            db_files = (
                db.query(RepositoryFile)
                .filter(
                    RepositoryFile.repository_id == repo.id,
                    RepositoryFile.file_path.ilike(f"%{word}%")
                )
                .limit(4)
                .all()
            )
            for df in db_files:
                if df.file_path not in [m.file_path for m in matched_files]:
                    matched_files.append(df)

        for mf in matched_files[:4]:
            full_path = os.path.join(clone_root, mf.file_path.replace("/", os.sep))
            snippet = f"# Code file at {mf.file_path}"
            line_count = 30
            if os.path.isfile(full_path):
                try:
                    with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
                        lines = f.readlines()
                    line_count = min(35, len(lines))
                    snippet = "".join(lines[:line_count])
                except Exception:
                    pass

            items.append(RetrievedContextItem(
                file_path=mf.file_path,
                start_line=1,
                end_line=line_count,
                content=snippet,
                chunk_type="code",
                symbol_name=mf.file_name.replace(".py", ""),
                score=0.85
            ))

        # If still no items, provide representative topic citations
        if not items:
            items = RepositoryOverviewService.get_representative_citations(
                db, repo, inventory, intent, question
            )

        return items, overview_context, intent

    @classmethod
    def format_context_for_prompt(cls, items: List[RetrievedContextItem]) -> str:
        """
        Formats retrieved items into a grounded context block for the LLM.
        """
        if not items:
            return "No specific code chunks retrieved from the repository."

        blocks = []
        for idx, item in enumerate(items, 1):
            sym_tag = f" [{item.chunk_type.upper()}: {item.symbol_name}]" if item.symbol_name else f" [{item.chunk_type.upper()}]"
            block = (
                f"--- SOURCE CHUNK #{idx} ---\n"
                f"File: {item.file_path}\n"
                f"Lines: {item.start_line}-{item.end_line}{sym_tag}\n\n"
                f"{item.content}\n"
                f"----------------------------"
            )
            blocks.append(block)

        return "\n\n".join(blocks)
