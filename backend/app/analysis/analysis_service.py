import os
import time
import logging
from pathlib import Path
from typing import List, Dict, Any, Optional, Tuple
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from sqlalchemy import func, desc, and_, case

from app.database.session import SessionLocal
from app.models.repository import Repository
from app.models.file import RepositoryFile
from app.models.analysis import AnalysisFinding
from app.analysis.ruff_analyzer import RuffAnalyzer, classify_ruff_rule
from app.analysis.bandit_analyzer import BanditAnalyzer

logger = logging.getLogger(__name__)

class AnalysisStatusTracker:
    """Thread-safe in-memory status tracker for ongoing and completed analyses."""
    def __init__(self):
        self._statuses: Dict[str, Dict[str, Any]] = {}

    def _key(self, repo_id: int, tool: str) -> str:
        return f"{repo_id}:{tool}"

    def set_status(
        self, 
        repo_id: int, 
        tool: str, 
        status: str, # "idle", "running", "completed", "failed", "unsupported"
        message: str, 
        finding_count: int = 0,
        error: Optional[str] = None
    ):
        key = self._key(repo_id, tool)
        self._statuses[key] = {
            "repository_id": repo_id,
            "tool": tool,
            "status": status,
            "message": message,
            "finding_count": finding_count,
            "error": error,
            "updated_at": datetime.now(timezone.utc).isoformat()
        }

    def get_status(self, repo_id: int, tool: str = "all") -> Dict[str, Any]:
        key = self._key(repo_id, tool)
        if key in self._statuses:
            return self._statuses[key]
        return {
            "repository_id": repo_id,
            "tool": tool,
            "status": "idle",
            "message": "No analysis currently running.",
            "finding_count": 0,
            "error": None,
            "updated_at": datetime.now(timezone.utc).isoformat()
        }

    def is_running(self, repo_id: int, tool: str) -> bool:
        status = self.get_status(repo_id, tool)
        return status.get("status") == "running"

status_tracker = AnalysisStatusTracker()


class AnalysisService:
    """
    Coordinates repository static analysis, persistence in MySQL,
    and structured aggregation for Ruff and Bandit.
    """

    @staticmethod
    def verify_python_repository(db: Session, repo: Repository) -> Tuple[bool, str, List[Path]]:
        """
        Verifies that the repository contains Python files for static analysis.
        Returns (is_supported, message, list_of_python_files).
        """
        if not repo.clone_path:
            return False, "Repository source files are not cloned or missing clone path.", []

        repo_dir = Path(repo.clone_path)
        if not repo_dir.exists() or not repo_dir.is_dir():
            return False, f"Repository directory does not exist on disk at {repo.clone_path}.", []

        # Find any .py files in repository directory (excluding virtualenvs/.git)
        python_files = []
        for root, dirs, files in os.walk(repo_dir):
            # Ignore hidden or build folders
            dirs[:] = [d for d in dirs if d not in [".git", "node_modules", ".venv", "venv", "__pycache__", "dist", "build"]]
            for f in files:
                if f.endswith(".py"):
                    python_files.append(Path(root) / f)
                    if len(python_files) >= 5: # found enough to confirm Python support
                        break
            if len(python_files) >= 5:
                break

        if not python_files:
            return False, "This repository contains no Python files. Ruff and Bandit analysis support Python repositories only.", []

        return True, "Python files detected.", python_files

    @classmethod
    def run_ruff(cls, db: Session, repo_id: int) -> Dict[str, Any]:
        """
        Runs Ruff static code quality analysis and updates MySQL atomically.
        """
        repo = db.query(Repository).filter(Repository.id == repo_id).first()
        if not repo:
            raise ValueError(f"Repository {repo_id} not found.")

        is_supported, support_msg, _ = cls.verify_python_repository(db, repo)
        if not is_supported:
            status_tracker.set_status(repo_id, "ruff", "unsupported", support_msg)
            return {
                "success": False,
                "tool": "ruff",
                "repository_id": repo_id,
                "status": "unsupported",
                "message": support_msg,
                "findings_count": 0,
                "execution_time": 0.0,
                "error": support_msg
            }

        repo_dir = Path(repo.clone_path)
        status_tracker.set_status(repo_id, "ruff", "running", "Running Ruff code quality analysis...")

        result = RuffAnalyzer.analyze(repo_dir)

        if not result["success"]:
            err = result.get("error") or "Ruff analysis failed."
            status_tracker.set_status(repo_id, "ruff", "failed", err, error=err)
            return {
                "success": False,
                "tool": "ruff",
                "repository_id": repo_id,
                "status": "failed",
                "message": err,
                "findings_count": 0,
                "execution_time": result["execution_time"],
                "error": err
            }

        # Safe replacement: delete prior ruff findings ONLY after new analysis succeeds
        try:
            db.query(AnalysisFinding).filter(
                AnalysisFinding.repository_id == repo_id,
                AnalysisFinding.tool == "ruff"
            ).delete()

            findings_to_insert = [
                AnalysisFinding(
                    repository_id=repo_id,
                    tool=f["tool"],
                    finding_type=f["finding_type"],
                    rule_code=f["rule_code"],
                    rule_name=f["rule_name"],
                    category=f.get("category"),
                    file_path=f["file_path"],
                    line_number=f["line_number"],
                    end_line_number=f["end_line_number"],
                    column_number=f["column_number"],
                    severity=f["severity"],
                    confidence=f["confidence"],
                    message=f["message"],
                    code_snippet=f["code_snippet"]
                )
                for f in result["findings"]
            ]

            if findings_to_insert:
                db.bulk_save_objects(findings_to_insert)

            db.commit()

            msg = f"Ruff analysis completed successfully with {len(findings_to_insert)} code quality findings."
            status_tracker.set_status(repo_id, "ruff", "completed", msg, finding_count=len(findings_to_insert))

            return {
                "success": True,
                "tool": "ruff",
                "repository_id": repo_id,
                "status": "completed",
                "message": msg,
                "findings_count": len(findings_to_insert),
                "execution_time": result["execution_time"],
                "error": None
            }
        except Exception as e:
            db.rollback()
            err_msg = f"Failed to persist Ruff findings: {str(e)}"
            logger.error(err_msg, exc_info=True)
            status_tracker.set_status(repo_id, "ruff", "failed", err_msg, error=err_msg)
            return {
                "success": False,
                "tool": "ruff",
                "repository_id": repo_id,
                "status": "failed",
                "message": err_msg,
                "findings_count": 0,
                "execution_time": result["execution_time"],
                "error": err_msg
            }

    @classmethod
    def run_bandit(cls, db: Session, repo_id: int) -> Dict[str, Any]:
        """
        Runs Bandit security analysis and updates MySQL atomically.
        """
        repo = db.query(Repository).filter(Repository.id == repo_id).first()
        if not repo:
            raise ValueError(f"Repository {repo_id} not found.")

        is_supported, support_msg, _ = cls.verify_python_repository(db, repo)
        if not is_supported:
            status_tracker.set_status(repo_id, "bandit", "unsupported", support_msg)
            return {
                "success": False,
                "tool": "bandit",
                "repository_id": repo_id,
                "status": "unsupported",
                "message": support_msg,
                "findings_count": 0,
                "execution_time": 0.0,
                "error": support_msg
            }

        repo_dir = Path(repo.clone_path)
        status_tracker.set_status(repo_id, "bandit", "running", "Running Bandit security analysis...")

        result = BanditAnalyzer.analyze(repo_dir)

        if not result["success"]:
            err = result.get("error") or "Bandit security analysis failed."
            status_tracker.set_status(repo_id, "bandit", "failed", err, error=err)
            return {
                "success": False,
                "tool": "bandit",
                "repository_id": repo_id,
                "status": "failed",
                "message": err,
                "findings_count": 0,
                "execution_time": result["execution_time"],
                "error": err
            }

        # Safe replacement: delete prior bandit findings ONLY after new analysis succeeds
        try:
            db.query(AnalysisFinding).filter(
                AnalysisFinding.repository_id == repo_id,
                AnalysisFinding.tool == "bandit"
            ).delete()

            findings_to_insert = [
                AnalysisFinding(
                    repository_id=repo_id,
                    tool=f["tool"],
                    finding_type=f["finding_type"],
                    rule_code=f["rule_code"],
                    rule_name=f["rule_name"],
                    category=f.get("category"),
                    file_path=f["file_path"],
                    line_number=f["line_number"],
                    end_line_number=f["end_line_number"],
                    column_number=f["column_number"],
                    severity=f["severity"],
                    confidence=f["confidence"],
                    message=f["message"],
                    code_snippet=f["code_snippet"]
                )
                for f in result["findings"]
            ]

            if findings_to_insert:
                db.bulk_save_objects(findings_to_insert)

            db.commit()

            msg = f"Bandit security analysis completed successfully with {len(findings_to_insert)} security findings identified."
            status_tracker.set_status(repo_id, "bandit", "completed", msg, finding_count=len(findings_to_insert))

            return {
                "success": True,
                "tool": "bandit",
                "repository_id": repo_id,
                "status": "completed",
                "message": msg,
                "findings_count": len(findings_to_insert),
                "execution_time": result["execution_time"],
                "error": None
            }
        except Exception as e:
            db.rollback()
            err_msg = f"Failed to persist Bandit findings: {str(e)}"
            logger.error(err_msg, exc_info=True)
            status_tracker.set_status(repo_id, "bandit", "failed", err_msg, error=err_msg)
            return {
                "success": False,
                "tool": "bandit",
                "repository_id": repo_id,
                "status": "failed",
                "message": err_msg,
                "findings_count": 0,
                "execution_time": result["execution_time"],
                "error": err_msg
            }

    @classmethod
    def run_all(cls, db: Session, repo_id: int) -> Dict[str, Any]:
        """
        Executes Ruff and Bandit independently.
        Failure of one tool does not stop the other.
        """
        status_tracker.set_status(repo_id, "all", "running", "Running comprehensive code quality & security analysis...")

        ruff_res = cls.run_ruff(db, repo_id)
        bandit_res = cls.run_bandit(db, repo_id)

        overall_success = ruff_res["success"] and bandit_res["success"]
        any_success = ruff_res["success"] or bandit_res["success"]

        if overall_success:
            overall_status = "completed"
            msg = f"Completed analysis: {ruff_res['findings_count']} quality findings, {bandit_res['findings_count']} security findings."
        elif any_success:
            overall_status = "partial"
            msg = "Analysis partially completed. One tool reported an error."
        else:
            overall_status = "failed"
            msg = "Both analysis tools encountered errors or repository is unsupported."

        status_tracker.set_status(repo_id, "all", overall_status, msg)

        return {
            "repository_id": repo_id,
            "overall_status": overall_status,
            "message": msg,
            "ruff": ruff_res,
            "bandit": bandit_res,
            "total_findings": ruff_res["findings_count"] + bandit_res["findings_count"]
        }

    @classmethod
    def get_findings(
        cls,
        db: Session,
        repo_id: int,
        tool: Optional[str] = None,
        severity: Optional[str] = None,
        category: Optional[str] = None,
        file_path: Optional[str] = None,
        exclude_tests: bool = False,
        skip: int = 0,
        limit: int = 50
    ) -> Tuple[List[AnalysisFinding], int]:
        """
        Retrieves paginated and filtered analysis findings for a repository.
        Orders by severity priority (high/error/medium/warning/low/info) first,
        ensuring critical issues and vulnerabilities appear ahead of style/test asserts.
        """
        query = db.query(AnalysisFinding).filter(AnalysisFinding.repository_id == repo_id)

        if tool:
            query = query.filter(AnalysisFinding.tool == tool.lower())
        if severity:
            query = query.filter(AnalysisFinding.severity == severity.lower())
        if category:
            query = query.filter(AnalysisFinding.category.ilike(f"%{category}%"))
        if file_path:
            query = query.filter(AnalysisFinding.file_path.ilike(f"%{file_path}%"))
        if exclude_tests:
            query = query.filter(
                ~AnalysisFinding.file_path.ilike("%/tests/%"),
                ~AnalysisFinding.file_path.ilike("%/test_%"),
                ~AnalysisFinding.file_path.ilike("tests/%"),
                ~AnalysisFinding.file_path.ilike("test_%")
            )

        total = query.count()

        # Prioritize higher severity findings
        severity_order = case(
            (AnalysisFinding.severity == "high", 1),
            (AnalysisFinding.severity == "error", 2),
            (AnalysisFinding.severity == "medium", 3),
            (AnalysisFinding.severity == "warning", 4),
            (AnalysisFinding.severity == "low", 5),
            (AnalysisFinding.severity == "info", 6),
            else_=7
        )

        findings = query.order_by(
            severity_order.asc(),
            AnalysisFinding.file_path.asc(),
            AnalysisFinding.line_number.asc()
        ).offset(skip).limit(limit).all()

        return findings, total

    @classmethod
    def get_summary(cls, db: Session, repo_id: int) -> Dict[str, Any]:
        """
        Aggregates finding statistics for a repository:
        breakdown by severity, category, tool, and latest analysis timestamp.
        """
        repo = db.query(Repository).filter(Repository.id == repo_id).first()
        if not repo:
            raise ValueError(f"Repository {repo_id} not found.")

        findings = db.query(AnalysisFinding).filter(AnalysisFinding.repository_id == repo_id).all()

        quality_count = 0
        security_count = 0
        high_security_count = 0

        severity_breakdown = {
            "high": 0,
            "medium": 0,
            "low": 0,
            "error": 0,
            "warning": 0,
            "info": 0
        }

        confidence_breakdown = {
            "high": 0,
            "medium": 0,
            "low": 0
        }

        category_breakdown = {
            "Modernization": 0,
            "Bug Prevention": 0,
            "Unused Symbols": 0,
            "Import Sorting": 0,
            "Style & Formatting": 0,
            "Undefined & Syntax": 0,
            "Security": 0
        }

        last_analyzed = None

        for f in findings:
            if f.tool == "ruff":
                quality_count += 1
            elif f.tool == "bandit":
                security_count += 1
                if f.severity == "high":
                    high_security_count += 1
                if f.confidence and f.confidence in confidence_breakdown:
                    confidence_breakdown[f.confidence] += 1

            sev = (f.severity or "medium").lower()
            if sev in severity_breakdown:
                severity_breakdown[sev] += 1
            else:
                severity_breakdown[sev] = 1

            # Consistent category calculation: dynamically classify rule_code for Ruff
            if f.tool == "ruff":
                cat, _ = classify_ruff_rule(f.rule_code, f.rule_name or "")
            else:
                cat = "Security"
            category_breakdown[cat] = category_breakdown.get(cat, 0) + 1

            if not last_analyzed or f.created_at > last_analyzed:
                last_analyzed = f.created_at

        return {
            "repository_id": repo_id,
            "repository_name": f"{repo.owner}/{repo.name}",
            "total_findings": len(findings),
            "quality_findings": quality_count,
            "security_findings": security_count,
            "high_security_findings": high_security_count,
            "severity_breakdown": severity_breakdown,
            "confidence_breakdown": confidence_breakdown,
            "category_breakdown": category_breakdown,
            "last_analyzed_at": last_analyzed.isoformat() if last_analyzed else None
        }
