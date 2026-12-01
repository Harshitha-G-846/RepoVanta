from pydantic import BaseModel, ConfigDict
from typing import Optional, List, Dict
from datetime import datetime

class GitSyncResponse(BaseModel):
    success: bool
    repository_id: int
    message: str
    new_commits: int
    total_commits: int
    last_git_sync: Optional[str] = None

class GitSummaryResponse(BaseModel):
    repository_id: int
    repository_name: str
    default_branch: str
    total_commits: int
    total_contributors: int
    active_contributors_30d: int
    total_files_changed: int
    total_insertions: int
    total_deletions: int
    total_lines_changed: int
    first_commit_date: Optional[str] = None
    latest_commit_date: Optional[str] = None
    last_git_sync: Optional[str] = None

class CommitActivityPoint(BaseModel):
    date: str
    commits: int
    insertions: int
    deletions: int

class CommitListItemResponse(BaseModel):
    id: int
    commit_hash: str
    short_hash: Optional[str] = None
    author_name: str
    author_email: Optional[str] = None
    commit_date: datetime
    message: str
    changed_files_count: int
    insertions: int
    deletions: int
    total_lines_changed: int

    model_config = ConfigDict(from_attributes=True)

class CommitListResponse(BaseModel):
    repository_id: int
    total: int
    skip: int
    limit: int
    commits: List[CommitListItemResponse]

class CommitFileItem(BaseModel):
    file_path: str
    change_type: str
    old_path: Optional[str] = None
    insertions: int
    deletions: int

class CommitDetailResponse(BaseModel):
    repository_id: int
    commit_hash: str
    short_hash: Optional[str] = None
    author_name: str
    author_email: Optional[str] = None
    commit_date: str
    message: str
    parent_hash: Optional[str] = None
    changed_files_count: int
    insertions: int
    deletions: int
    total_lines_changed: int
    counts_by_type: Dict[str, int]
    files: List[CommitFileItem]
    diff_preview: Optional[str] = None

class ContributorStatsResponse(BaseModel):
    author_name: str
    author_email: str
    commit_count: int
    lines_added: int
    lines_deleted: int
    first_contribution: Optional[str] = None
    last_contribution: Optional[str] = None

class ContributorRecentCommit(BaseModel):
    commit_hash: str
    short_hash: Optional[str] = None
    message: str
    commit_date: str
    changed_files_count: int
    insertions: int
    deletions: int

class ContributorDetailResponse(BaseModel):
    repository_id: int
    author_name: str
    author_email: str
    commit_count: int
    lines_added: int
    lines_deleted: int
    first_contribution: Optional[str] = None
    last_contribution: Optional[str] = None
    recent_commits: List[ContributorRecentCommit]

class FrequentlyChangedFileResponse(BaseModel):
    file_path: str
    commit_count: int
    insertions: int
    deletions: int
    last_modified: Optional[str] = None
    exists_in_repo: bool
