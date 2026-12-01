from pydantic import BaseModel, HttpUrl, Field, ConfigDict
from typing import Optional, List, Dict, Any
from datetime import datetime

class RepositoryBase(BaseModel):
    url: str = Field(..., description="GitHub repository URL")
    description: Optional[str] = Field(None, description="Optional custom notes or description")

class RepositoryCreate(RepositoryBase):
    pass

class RepositoryResponse(BaseModel):
    id: int
    name: str
    owner: str
    url: str
    description: Optional[str] = None
    primary_language: str
    default_branch: str
    clone_path: Optional[str] = None
    status: str
    status_message: Optional[str] = None
    repository_type: str = "software_project"
    type_confidence: float = 1.0
    type_explanation: Optional[str] = None
    custom_type: Optional[str] = None
    effective_type: Optional[str] = None
    type_display_name: Optional[str] = None
    file_count: int
    total_lines: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

class RepositoryStatusResponse(BaseModel):
    id: int
    name: str
    owner: str
    status: str
    status_message: Optional[str] = None
    file_count: int
    total_lines: int
    default_branch: str

    model_config = ConfigDict(from_attributes=True)

class RepositorySummary(BaseModel):
    id: int
    name: str
    owner: str
    url: str
    status: str
    primary_language: str
    file_count: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

class ActivityItem(BaseModel):
    id: str
    type: str # e.g. "import", "analysis", "clone"
    repo_id: int
    repo_name: str
    message: str
    timestamp: datetime
    status: str

class DashboardStats(BaseModel):
    total_repositories: int
    processed_repositories: int
    processing_repositories: int
    failed_repositories: int
    total_files: int
    total_lines: int
    recent_repositories: List[RepositoryResponse]
    recent_activity: List[ActivityItem]
    # Phase 4 additions: Real analysis metrics
    total_quality_findings: int = 0
    total_security_findings: int = 0
    high_security_findings: int = 0
    last_analysis_time: Optional[datetime] = None
    # Phase 5 additions: Real Git Insights metrics
    total_commits: int = 0
    total_contributors: int = 0
    last_git_sync: Optional[datetime] = None

# Phase 2 Schemas: Files, Symbols, Trees, and Content
class RepositoryFileResponse(BaseModel):
    id: int
    repository_id: int
    file_path: str
    file_name: str
    file_type: str
    file_size: int
    line_count: int
    is_parsed: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

class CodeSymbolResponse(BaseModel):
    id: int
    repository_id: int
    file_id: int
    name: str
    symbol_type: str
    start_line: int
    end_line: int
    signature: Optional[str] = None
    docstring: Optional[str] = None
    parameters: Optional[Any] = None

    model_config = ConfigDict(from_attributes=True)

class FileContentResponse(BaseModel):
    repository_id: int
    file_id: Optional[int] = None
    file_path: str
    file_name: str
    file_type: str
    file_size: int
    line_count: int
    content: str

class TreeNode(BaseModel):
    name: str
    path: str
    type: str # "directory" or "file"
    file_id: Optional[int] = None
    file_type: Optional[str] = None
    file_size: Optional[int] = None
    line_count: Optional[int] = None
    children: Optional[List['TreeNode']] = None

    model_config = ConfigDict(from_attributes=True)


# Phase 8: Repository Purpose Classification Schemas
class RepositoryClassificationResponse(BaseModel):
    repository_id: int
    repository_name: str
    detected_type: str
    type_display_name: str
    confidence: float
    explanation: str
    custom_type: Optional[str] = None
    effective_type: str
    signals: List[str] = []

    model_config = ConfigDict(from_attributes=True)


class RepositoryPurposeUpdateInput(BaseModel):
    custom_type: str = Field(..., description="User selected repository type from canonical types")
