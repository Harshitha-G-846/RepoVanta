import re
import logging
from pathlib import Path
from typing import Tuple, Optional, List
from sqlalchemy.orm import Session
from sqlalchemy import func, desc
from app.models.repository import Repository
from app.models.file import RepositoryFile
from app.models.analysis import AnalysisFinding
from app.models.commit import GitCommit
from app.schemas.repository import RepositoryCreate, DashboardStats, ActivityItem
from app.repository_processing.cloner import delete_cloned_directory

logger = logging.getLogger(__name__)

class RepositoryService:
    @staticmethod
    def parse_github_url(url: str) -> Tuple[str, str]:
        """
        Validates and extracts owner and repository name from a GitHub URL.
        Example: https://github.com/psf/requests or git@github.com:psf/requests.git
        """
        clean_url = url.strip().rstrip("/")
        if clean_url.endswith(".git"):
            clean_url = clean_url[:-4]

        # Standard HTTPS pattern
        https_pattern = r"^https?:\/\/(?:www\.)?github\.com\/([a-zA-Z0-9_\-\.]+)\/([a-zA-Z0-9_\-\.]+)$"
        match = re.match(https_pattern, clean_url)
        if match:
            return match.group(1), match.group(2)

        # SSH pattern
        ssh_pattern = r"^git@github\.com:([a-zA-Z0-9_\-\.]+)\/([a-zA-Z0-9_\-\.]+)$"
        match = re.match(ssh_pattern, clean_url)
        if match:
            return match.group(1), match.group(2)

        raise ValueError("Invalid GitHub repository URL. Must be in format https://github.com/owner/repo")

    @staticmethod
    def _enrich_repo(repo: Optional[Repository]) -> Optional[Repository]:
        if not repo:
            return None
        from app.repository_processing.classifier import RepositoryClassifier
        eff = repo.custom_type or repo.repository_type or "software_project"
        repo.effective_type = eff
        repo.type_display_name = RepositoryClassifier.get_display_name(eff)
        return repo

    @classmethod
    def get_all(cls, db: Session, skip: int = 0, limit: int = 50) -> List[Repository]:
        repos = db.query(Repository).order_by(desc(Repository.created_at)).offset(skip).limit(limit).all()
        for r in repos:
            cls._enrich_repo(r)
        return repos

    @classmethod
    def get_by_id(cls, db: Session, repo_id: int) -> Optional[Repository]:
        repo = db.query(Repository).filter(Repository.id == repo_id).first()
        return cls._enrich_repo(repo)

    @classmethod
    def get_by_url(cls, db: Session, url: str) -> Optional[Repository]:
        clean_url = url.strip().rstrip("/")
        if clean_url.endswith(".git"):
            clean_url = clean_url[:-4]
        return db.query(Repository).filter(Repository.url.ilike(f"{clean_url}%")).first()

    @classmethod
    def create_metadata(cls, db: Session, data: RepositoryCreate) -> Repository:
        owner, name = cls.parse_github_url(data.url)
        clean_url = f"https://github.com/{owner}/{name}"

        # Prevent duplicate imports
        existing = db.query(Repository).filter(Repository.url == clean_url).first()
        if existing:
            raise ValueError(f"Repository '{owner}/{name}' has already been imported.")

        repo = Repository(
            name=name,
            owner=owner,
            url=clean_url,
            description=data.description or f"Imported GitHub repository {owner}/{name}",
            primary_language="Python",
            default_branch="main",
            status="pending",
            status_message="Repository registered. Cloning and processing starting...",
            file_count=0,
            total_lines=0
        )
        db.add(repo)
        db.commit()
        db.refresh(repo)
        return repo

    @classmethod
    def delete(cls, db: Session, repo_id: int) -> bool:
        """
        Completely removes repository:
        1. Deletes cloned directory from disk (handling Windows readonly permissions).
        2. Deletes from MySQL, which cascades to files, code_symbols, etc.
        """
        repo = cls.get_by_id(db, repo_id)
        if not repo:
            return False

        # 1. Delete physical directory if exists
        if repo.clone_path:
            dir_path = Path(repo.clone_path)
            if dir_path.exists():
                logger.info(f"Deleting cloned directory for repo {repo_id}: {dir_path}")
                delete_cloned_directory(dir_path)

        # 2. Delete ChromaDB vector collection if present
        try:
            from app.rag.vector_store import VectorStoreService
            VectorStoreService.get_instance().delete_collection(repo_id)
        except Exception as e:
            logger.warning(f"Could not delete ChromaDB collection for repo {repo_id}: {e}")

        # 3. Delete MySQL record (CASCADE will handle foreign key children)
        db.delete(repo)
        db.commit()
        logger.info(f"Successfully deleted repository {repo_id} and all database records.")
        return True

    @classmethod
    def get_dashboard_stats(cls, db: Session) -> DashboardStats:
        total_repos = db.query(func.count(Repository.id)).scalar() or 0
        ready_repos = db.query(func.count(Repository.id)).filter(Repository.status.in_(["completed", "ready"])).scalar() or 0
        processing_repos = db.query(func.count(Repository.id)).filter(Repository.status.in_(["pending", "cloning", "processing", "scanning", "indexing"])).scalar() or 0
        failed_repos = db.query(func.count(Repository.id)).filter(Repository.status == "failed").scalar() or 0
        
        total_files = db.query(func.sum(Repository.file_count)).scalar() or 0
        total_lines = db.query(func.sum(Repository.total_lines)).scalar() or 0

        recent_repos = db.query(Repository).order_by(desc(Repository.created_at)).limit(5).all()

        # Phase 4 metrics from AnalysisFinding
        total_quality = db.query(func.count(AnalysisFinding.id)).filter(AnalysisFinding.finding_type == "quality").scalar() or 0
        total_security = db.query(func.count(AnalysisFinding.id)).filter(AnalysisFinding.finding_type == "security").scalar() or 0
        high_security = db.query(func.count(AnalysisFinding.id)).filter(
            AnalysisFinding.finding_type == "security",
            AnalysisFinding.severity == "high"
        ).scalar() or 0
        last_analysis = db.query(func.max(AnalysisFinding.created_at)).scalar()

        # Phase 5 metrics from GitCommit and Repository
        total_commits = db.query(func.count(GitCommit.id)).scalar() or 0
        total_contributors = db.query(func.count(func.distinct(GitCommit.author_name))).scalar() or 0
        last_git_sync = db.query(func.max(Repository.last_git_sync)).scalar()

        activity_items = []
        for r in recent_repos:
            activity_items.append(ActivityItem(
                id=f"act-reg-{r.id}",
                type="import",
                repo_id=r.id,
                repo_name=f"{r.owner}/{r.name}",
                message=f"Repository {r.name} status: '{r.status}'",
                timestamp=r.created_at,
                status=r.status
            ))

        return DashboardStats(
            total_repositories=total_repos,
            processed_repositories=ready_repos,
            processing_repositories=processing_repos,
            failed_repositories=failed_repos,
            total_files=int(total_files),
            total_lines=int(total_lines),
            recent_repositories=recent_repos,
            recent_activity=activity_items,
            total_quality_findings=int(total_quality),
            total_security_findings=int(total_security),
            high_security_findings=int(high_security),
            last_analysis_time=last_analysis,
            total_commits=int(total_commits),
            total_contributors=int(total_contributors),
            last_git_sync=last_git_sync
        )
