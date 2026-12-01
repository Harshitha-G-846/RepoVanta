from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks, Query
from sqlalchemy.orm import Session
from typing import List, Optional, Dict, Any
from app.database.session import get_db
from app.models.file import RepositoryFile
from app.schemas.repository import (
    RepositoryCreate, 
    RepositoryResponse, 
    RepositoryStatusResponse,
    RepositoryFileResponse,
    CodeSymbolResponse,
    FileContentResponse,
    TreeNode,
    RepositoryClassificationResponse,
    RepositoryPurposeUpdateInput
)
from app.services.repository_service import RepositoryService
from app.repository_processing.manager import RepositoryProcessor
from app.repository_processing.classifier import RepositoryClassifier, CANONICAL_REPOSITORY_TYPES

router = APIRouter(prefix="/repositories", tags=["Repositories"])

@router.get("", response_model=List[RepositoryResponse])
def list_repositories(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    """Retrieve all imported repositories."""
    return RepositoryService.get_all(db, skip=skip, limit=limit)

@router.get("/{repo_id}", response_model=RepositoryResponse)
def get_repository(repo_id: int, db: Session = Depends(get_db)):
    """Retrieve details for a specific repository."""
    repo = RepositoryService.get_by_id(db, repo_id)
    if not repo:
        raise HTTPException(status_code=404, detail=f"Repository with ID {repo_id} not found.")
    return repo

@router.get("/{repo_id}/status", response_model=RepositoryStatusResponse)
def get_repository_status(repo_id: int, db: Session = Depends(get_db)):
    """Retrieve current processing status and progress for a repository."""
    repo = RepositoryService.get_by_id(db, repo_id)
    if not repo:
        raise HTTPException(status_code=404, detail=f"Repository with ID {repo_id} not found.")
    return repo

@router.post("", response_model=RepositoryResponse, status_code=status.HTTP_201_CREATED)
def import_repository(
    data: RepositoryCreate, 
    background_tasks: BackgroundTasks, 
    db: Session = Depends(get_db)
):
    """
    Validate GitHub URL, register repository metadata in MySQL, and
    trigger background cloning, file scanning, and AST parsing.
    """
    try:
        repo = RepositoryService.create_metadata(db, data)
        # Dispatch repository processing in background task
        background_tasks.add_task(RepositoryProcessor.process, repo.id)
        return repo
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to initiate repository import: {str(e)}")

@router.get("/{repo_id}/tree", response_model=List[TreeNode])
def get_repository_tree(repo_id: int, db: Session = Depends(get_db)):
    """Retrieve the hierarchical directory and file tree for repository exploration."""
    repo = RepositoryService.get_by_id(db, repo_id)
    if not repo:
        raise HTTPException(status_code=404, detail=f"Repository with ID {repo_id} not found.")
    return RepositoryProcessor.build_tree(db, repo_id)

@router.get("/{repo_id}/files", response_model=List[RepositoryFileResponse])
def get_repository_files(
    repo_id: int, 
    skip: int = 0, 
    limit: int = 500, 
    db: Session = Depends(get_db)
):
    """Retrieve scanned files metadata for a repository."""
    repo = RepositoryService.get_by_id(db, repo_id)
    if not repo:
        raise HTTPException(status_code=404, detail=f"Repository with ID {repo_id} not found.")
    
    files = db.query(RepositoryFile).filter(
        RepositoryFile.repository_id == repo_id
    ).order_by(RepositoryFile.file_path).offset(skip).limit(limit).all()
    return files

@router.get("/{repo_id}/files/content", response_model=FileContentResponse)
def get_file_content(
    repo_id: int, 
    path: str = Query(..., description="Relative path of file inside repository"), 
    db: Session = Depends(get_db)
):
    """
    Safely retrieves the content of a file within the cloned repository.
    Strictly verifies directory boundaries to prevent path traversal.
    """
    try:
        return RepositoryProcessor.read_file_content(db, repo_id, path)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error reading file content: {str(e)}")

@router.get("/{repo_id}/symbols", response_model=List[CodeSymbolResponse])
def get_repository_symbols(
    repo_id: int,
    file_path: Optional[str] = Query(None, description="Filter by relative file path"),
    type: Optional[str] = Query(None, description="Filter by symbol type (class, function, method, import)"),
    db: Session = Depends(get_db)
):
    """
    Retrieve extracted code symbols (classes, functions, methods, imports)
    parsed using Python AST.
    """
    repo = RepositoryService.get_by_id(db, repo_id)
    if not repo:
        raise HTTPException(status_code=404, detail=f"Repository with ID {repo_id} not found.")
    return RepositoryProcessor.get_symbols(db, repo_id, file_path=file_path, symbol_type=type)

@router.delete("/{repo_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_repository(repo_id: int, db: Session = Depends(get_db)):
    """
    Completely delete repository:
    1. Removes cloned repository directory from disk.
    2. Deletes MySQL records (cascading removes files, symbols, findings, etc.).
    """
    success = RepositoryService.delete(db, repo_id)
    if not success:
        raise HTTPException(status_code=404, detail=f"Repository with ID {repo_id} not found.")
    return None

# -----------------------------------------------------------------------------
# Phase 8: Repository Purpose Classification & Management
# -----------------------------------------------------------------------------

@router.get("/canonical-types/list")
def get_canonical_types():
    """Returns the list of 8 canonical repository purposes supported by RepoVanta."""
    return RepositoryClassifier.get_canonical_types()

@router.get("/{repo_id}/classification", response_model=RepositoryClassificationResponse)
def get_repository_classification(repo_id: int, db: Session = Depends(get_db)):
    """
    Retrieves the detected or confirmed purpose classification for a repository.
    Runs automatic classification if not yet classified.
    """
    repo = RepositoryService.get_by_id(db, repo_id)
    if not repo:
        raise HTTPException(status_code=404, detail=f"Repository with ID {repo_id} not found.")

    # If repository has not yet been classified, run classification
    if not repo.type_explanation:
        try:
            RepositoryClassifier.classify_repository(db, repo)
            db.refresh(repo)
        except Exception as e:
            pass

    eff_type = repo.custom_type or repo.repository_type or "software_project"
    return RepositoryClassificationResponse(
        repository_id=repo.id,
        repository_name=repo.name,
        detected_type=repo.repository_type or "software_project",
        type_display_name=RepositoryClassifier.get_display_name(eff_type),
        confidence=repo.type_confidence or 1.0,
        explanation=repo.type_explanation or f"Classified as {RepositoryClassifier.get_display_name(eff_type)}.",
        custom_type=repo.custom_type,
        effective_type=eff_type,
        signals=[f"Classification purpose: {RepositoryClassifier.get_display_name(eff_type)}"]
    )

@router.post("/{repo_id}/classify", response_model=RepositoryClassificationResponse)
def reclassify_repository(repo_id: int, db: Session = Depends(get_db)):
    """
    Forces a fresh structural & semantic purpose re-evaluation for the repository.
    """
    repo = RepositoryService.get_by_id(db, repo_id)
    if not repo:
        raise HTTPException(status_code=404, detail=f"Repository with ID {repo_id} not found.")

    result = RepositoryClassifier.classify_repository(db, repo)
    eff_type = repo.custom_type or result["detected_type"]

    return RepositoryClassificationResponse(
        repository_id=repo.id,
        repository_name=repo.name,
        detected_type=result["detected_type"],
        type_display_name=RepositoryClassifier.get_display_name(eff_type),
        confidence=result["confidence"],
        explanation=result["explanation"],
        custom_type=repo.custom_type,
        effective_type=eff_type,
        signals=result.get("signals", [])
    )

@router.put("/{repo_id}/purpose", response_model=RepositoryResponse)
def update_repository_purpose(
    repo_id: int,
    data: RepositoryPurposeUpdateInput,
    db: Session = Depends(get_db)
):
    """
    Allows the user to confirm or manually change the repository purpose.
    """
    repo = RepositoryService.get_by_id(db, repo_id)
    if not repo:
        raise HTTPException(status_code=404, detail=f"Repository with ID {repo_id} not found.")

    selected = data.custom_type.strip().lower()
    if selected not in CANONICAL_REPOSITORY_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid repository type '{data.custom_type}'. Must be one of: {list(CANONICAL_REPOSITORY_TYPES.keys())}"
        )

    repo.custom_type = selected
    db.commit()
    db.refresh(repo)
    return RepositoryService._enrich_repo(repo)
