from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, List, Dict, Any
from datetime import datetime

class IndexingStatusResponse(BaseModel):
    repository_id: int
    status: str # "not_indexed", "indexing", "indexed", "failed"
    message: str
    chunk_count: int = 0
    error: Optional[str] = None
    updated_at: str

    model_config = ConfigDict(from_attributes=True)

class SourceCitation(BaseModel):
    file_path: str
    start_line: int
    end_line: int
    chunk_type: str
    symbol_name: Optional[str] = ""
    snippet: str

class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, description="User question about the codebase")
    conversation_id: Optional[int] = Field(None, description="Existing conversation ID to continue thread")

class ChatResponse(BaseModel):
    answer: str
    conversation_id: int
    message_id: int
    citations: List[SourceCitation]

class ConversationResponse(BaseModel):
    id: int
    repository_id: int
    title: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

class ChatMessageResponse(BaseModel):
    id: int
    conversation_id: int
    sender: str
    content: str
    sources: Optional[List[Dict[str, Any]]] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
