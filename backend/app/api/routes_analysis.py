import logging
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.repository import Repository
from app.analysis.analysis_service import AnalysisService, status_tracker
from app.analysis.ruff_analyzer import classify_ruff_rule
from app.schemas.analysis import (
    AnalysisFindingResponse,
    AnalysisFindingsListResponse,
    ToolAnalysisResponse,
    CombinedAnalysisResponse,
    AnalysisSummaryResponse,
    AnalysisStatusResponse,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/repositories", tags=["Code Quality & Security Analysis"])

def _get_validated_repo(repository_id: int, db: Session) -> Repository:
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Repository {repository_id} not found."
        )
    if repo.status not in ["completed", "ready"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot analyze repository in '{repo.status}' state. Repository processing must be completed first."
        )
    return repo


@router.post("/{repository_id}/analyze/ruff", response_model=ToolAnalysisResponse)
def trigger_ruff_analysis(
    repository_id: int,
    db: Session = Depends(get_db)
):
    """
    Executes Ruff Python static code quality analysis on the specified repository.
    Replaces prior Ruff findings in MySQL upon successful completion.
    """
    _get_validated_repo(repository_id, db)
    result = AnalysisService.run_ruff(db, repository_id)
    return result


@router.post("/{repository_id}/analyze/bandit", response_model=ToolAnalysisResponse)
def trigger_bandit_analysis(
    repository_id: int,
    db: Session = Depends(get_db)
):
    """
    Executes Bandit static security analysis on the specified repository.
    Replaces prior Bandit findings in MySQL upon successful completion.
    """
    _get_validated_repo(repository_id, db)
    result = AnalysisService.run_bandit(db, repository_id)
    return result


@router.post("/{repository_id}/analyze/all", response_model=CombinedAnalysisResponse)
def trigger_all_analysis(
    repository_id: int,
    db: Session = Depends(get_db)
):
    """
    Executes both Ruff and Bandit analyses independently on the repository.
    A failure in one tool does not prevent the other tool from completing.
    """
    _get_validated_repo(repository_id, db)
    result = AnalysisService.run_all(db, repository_id)
    return result


@router.get("/{repository_id}/findings", response_model=AnalysisFindingsListResponse)
def get_repository_findings(
    repository_id: int,
    tool: Optional[str] = Query(None, description="Filter by tool: ruff or bandit"),
    severity: Optional[str] = Query(None, description="Filter by severity: high, medium, low, error, warning, info"),
    category: Optional[str] = Query(None, description="Filter by category: Modernization, Bug Prevention, etc."),
    file_path: Optional[str] = Query(None, description="Filter by relative file path substring"),
    exclude_tests: bool = Query(False, description="Filter out test suite files"),
    skip: int = Query(0, ge=0, description="Offset for pagination"),
    limit: int = Query(50, ge=1, le=500, description="Page limit"),
    db: Session = Depends(get_db)
):
    """
    Returns filtered and paginated static analysis findings for a repository.
    """
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Repository {repository_id} not found."
        )

    findings, total = AnalysisService.get_findings(
        db=db,
        repo_id=repository_id,
        tool=tool,
        severity=severity,
        category=category,
        file_path=file_path,
        exclude_tests=exclude_tests,
        skip=skip,
        limit=limit
    )

    finding_responses: List[AnalysisFindingResponse] = []
    for f in findings:
        if f.tool == "ruff":
            cat, _ = classify_ruff_rule(f.rule_code, f.rule_name or "")
        else:
            cat = getattr(f, "category", None) or "Security"

        resp = AnalysisFindingResponse.model_validate(f)
        resp.category = cat
        finding_responses.append(resp)

    return AnalysisFindingsListResponse(
        repository_id=repository_id,
        total=total,
        skip=skip,
        limit=limit,
        findings=finding_responses
    )


@router.get("/{repository_id}/analysis/summary", response_model=AnalysisSummaryResponse)
def get_repository_analysis_summary(
    repository_id: int,
    db: Session = Depends(get_db)
):
    """
    Returns an aggregated summary of findings, severity counts, and latest analysis timestamp.
    """
    try:
        summary = AnalysisService.get_summary(db, repository_id)
        return summary
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


@router.get("/{repository_id}/analysis/status", response_model=AnalysisStatusResponse)
def get_repository_analysis_status(
    repository_id: int,
    tool: str = Query("all", description="Tool name: all, ruff, or bandit"),
    db: Session = Depends(get_db)
):
    """
    Returns live in-memory progress and status of analysis for the repository.
    """
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Repository {repository_id} not found."
        )

    current_status = status_tracker.get_status(repository_id, tool)
    return current_status
