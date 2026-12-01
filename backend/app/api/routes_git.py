import logging
from typing import Optional, List
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.repository import Repository
from app.services.git_service import GitService
from app.schemas.git import (
    GitSyncResponse,
    GitSummaryResponse,
    CommitActivityPoint,
    CommitListItemResponse,
    CommitListResponse,
    CommitDetailResponse,
    ContributorStatsResponse,
    ContributorDetailResponse,
    FrequentlyChangedFileResponse,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/repositories", tags=["Git Insights & Evolution"])

def _get_validated_repo(repository_id: int, db: Session) -> Repository:
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Repository {repository_id} not found."
        )
    return repo


@router.post("/{repository_id}/git/sync", response_model=GitSyncResponse)
def sync_repository_git_history(
    repository_id: int,
    db: Session = Depends(get_db)
):
    """
    Extracts Git commit history incrementally from the locally cloned repository
    and stores commits, authors, and file changes in MySQL.
    """
    _get_validated_repo(repository_id, db)
    result = GitService.sync_repository_history(db, repository_id)
    return result


@router.get("/{repository_id}/git/summary", response_model=GitSummaryResponse)
def get_git_summary(
    repository_id: int,
    db: Session = Depends(get_db)
):
    """
    Returns aggregated overview metrics for repository evolution:
    total commits, total/active contributors, lines added/deleted, and files changed.
    """
    _get_validated_repo(repository_id, db)
    try:
        summary = GitService.get_git_summary(db, repository_id)
        return summary
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


@router.get("/{repository_id}/git/activity", response_model=List[CommitActivityPoint])
def get_commit_activity(
    repository_id: int,
    time_range: str = Query("30d", pattern="^(7d|30d|90d|all)$", description="Activity range: 7d, 30d, 90d, all"),
    db: Session = Depends(get_db)
):
    """
    Returns daily commit activity and lines changed points for charting.
    """
    _get_validated_repo(repository_id, db)
    points = GitService.get_commit_activity(db, repository_id, time_range=time_range)
    return points


@router.get("/{repository_id}/git/commits", response_model=CommitListResponse)
def get_commits_history(
    repository_id: int,
    author: Optional[str] = Query(None, description="Filter by contributor name"),
    search: Optional[str] = Query(None, description="Search in commit message"),
    since: Optional[datetime] = Query(None, description="Filter commits on or after ISO timestamp"),
    until: Optional[datetime] = Query(None, description="Filter commits on or before ISO timestamp"),
    skip: int = Query(0, ge=0, description="Offset pagination"),
    limit: int = Query(20, ge=1, le=100, description="Limit pagination"),
    db: Session = Depends(get_db)
):
    """
    Returns paginated and searchable commit history with changed file statistics.
    """
    _get_validated_repo(repository_id, db)
    commits, total = GitService.get_commits(
        db=db,
        repo_id=repository_id,
        author=author,
        search=search,
        since=since,
        until=until,
        skip=skip,
        limit=limit
    )

    commit_items = [
        CommitListItemResponse.model_validate(c) for c in commits
    ]

    return CommitListResponse(
        repository_id=repository_id,
        total=total,
        skip=skip,
        limit=limit,
        commits=commit_items
    )


@router.get("/{repository_id}/git/commits/{commit_hash}", response_model=CommitDetailResponse)
def get_commit_details(
    repository_id: int,
    commit_hash: str,
    db: Session = Depends(get_db)
):
    """
    Returns full details for a commit: message, parent hash, changed files breakdown,
    and a safely bounded diff preview.
    """
    _get_validated_repo(repository_id, db)
    try:
        details = GitService.get_commit_details(db, repository_id, commit_hash)
        return details
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


@router.get("/{repository_id}/git/contributors", response_model=List[ContributorStatsResponse])
def get_repository_contributors(
    repository_id: int,
    db: Session = Depends(get_db)
):
    """
    Returns leaderboard of contributors ranked by total commits and lines added/deleted.
    """
    _get_validated_repo(repository_id, db)
    contributors = GitService.get_contributors(db, repository_id)
    return contributors


@router.get("/{repository_id}/git/contributors/{author_name}", response_model=ContributorDetailResponse)
def get_contributor_details(
    repository_id: int,
    author_name: str,
    db: Session = Depends(get_db)
):
    """
    Returns stats and recent commits for a specific contributor.
    """
    _get_validated_repo(repository_id, db)
    try:
        contributor = GitService.get_contributor_details(db, repository_id, author_name)
        return contributor
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


@router.get("/{repository_id}/git/files", response_model=List[FrequentlyChangedFileResponse])
def get_frequently_changed_files(
    repository_id: int,
    limit: int = Query(25, ge=1, le=100, description="Number of files to return"),
    db: Session = Depends(get_db)
):
    """
    Returns files with the highest commit modification frequency, with line churn
    and Explorer availability check.
    """
    _get_validated_repo(repository_id, db)
    files = GitService.get_frequently_changed_files(db, repository_id, limit=limit)
    return files
