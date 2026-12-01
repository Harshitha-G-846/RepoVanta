import os
import logging
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any, Optional, Tuple
import git
from sqlalchemy.orm import Session
from sqlalchemy import func, desc, and_

from app.models.repository import Repository
from app.models.commit import GitCommit, CommitFileChange
from app.analysis.redactor import redact_secrets

logger = logging.getLogger(__name__)

# Limits for safe diff previews
MAX_DIFF_FILES = 10
MAX_DIFF_LINES_PER_FILE = 300
MAX_DIFF_TOTAL_CHARS = 60000

class GitService:
    """
    Coordinates local Git repository inspection, commit history extraction,
    incremental synchronization, and aggregation for RepoVanta Git Insights.
    Never executes repository code or invokes remote fetch.
    """

    @classmethod
    def sync_repository_history(cls, db: Session, repo_id: int) -> Dict[str, Any]:
        """
        Extracts Git commit history from the locally cloned repository.
        Performs incremental synchronization to avoid duplicate records.
        """
        repo = db.query(Repository).filter(Repository.id == repo_id).first()
        if not repo:
            raise ValueError(f"Repository {repo_id} not found.")

        if not repo.clone_path:
            return {
                "success": False,
                "repository_id": repo_id,
                "message": "Repository is not cloned locally. Please clone the repository first.",
                "new_commits": 0,
                "total_commits": 0,
                "last_git_sync": None
            }

        repo_dir = Path(repo.clone_path)
        if not repo_dir.exists() or not (repo_dir / ".git").exists():
            return {
                "success": False,
                "repository_id": repo_id,
                "message": f"Local Git directory not found at {repo.clone_path}.",
                "new_commits": 0,
                "total_commits": 0,
                "last_git_sync": None
            }

        try:
            git_repo = git.Repo(str(repo_dir))
        except Exception as e:
            logger.error(f"Failed to open Git repository at {repo_dir}: {e}")
            return {
                "success": False,
                "repository_id": repo_id,
                "message": f"Invalid Git repository: {str(e)}",
                "new_commits": 0,
                "total_commits": 0,
                "last_git_sync": None
            }

        # Check for empty repository
        try:
            if not git_repo.heads and not git_repo.branches:
                return {
                    "success": True,
                    "repository_id": repo_id,
                    "message": "Repository has no branches or commits.",
                    "new_commits": 0,
                    "total_commits": 0,
                    "last_git_sync": datetime.now(timezone.utc).isoformat()
                }
            # Test if HEAD is valid
            _ = git_repo.head.commit
        except (ValueError, git.BadName, Exception):
            return {
                "success": True,
                "repository_id": repo_id,
                "message": "Repository has no commit history.",
                "new_commits": 0,
                "total_commits": 0,
                "last_git_sync": datetime.now(timezone.utc).isoformat()
            }

        # Retrieve already synced commit hashes to ensure incremental sync
        existing_hashes = {
            h[0] for h in db.query(GitCommit.commit_hash).filter(GitCommit.repository_id == repo_id).all()
        }

        new_commits_count = 0
        try:
            # Iterate commits in reverse chronological order
            for c in git_repo.iter_commits():
                if c.hexsha in existing_hashes:
                    # Once we hit a commit we already indexed, stop (incremental)
                    break

                short_sha = c.hexsha[:8]
                author_name = (c.author.name or "Unknown").strip()
                author_email = (c.author.email or "").strip()
                
                # Convert commit datetime to UTC
                commit_dt = c.committed_datetime.astimezone(timezone.utc)
                msg = redact_secrets(c.message.strip() if c.message else "No commit message")
                parent_sha = c.parents[0].hexsha if c.parents else None

                # Compute overall stats
                total_stats = c.stats.total
                files_count = total_stats.get("files", 0)
                insertions = total_stats.get("insertions", 0)
                deletions = total_stats.get("deletions", 0)
                total_lines = total_stats.get("lines", 0)

                db_commit = GitCommit(
                    repository_id=repo_id,
                    commit_hash=c.hexsha,
                    short_hash=short_sha,
                    author_name=author_name,
                    author_email=author_email,
                    commit_date=commit_dt,
                    message=msg,
                    parent_hash=parent_sha,
                    changed_files_count=files_count,
                    insertions=insertions,
                    deletions=deletions,
                    total_lines_changed=total_lines
                )
                db.add(db_commit)
                db.flush() # Populate db_commit.id for child records

                # Determine file-level change types using diff
                change_type_map = {}
                try:
                    if c.parents:
                        diffs = c.parents[0].diff(c)
                    else:
                        diffs = c.diff(git.NULL_TREE)

                    for d in diffs:
                        target_path = d.b_path or d.a_path
                        if target_path:
                            ct = "modified"
                            if d.change_type == "A":
                                ct = "added"
                            elif d.change_type == "D":
                                ct = "deleted"
                            elif d.change_type == "R":
                                ct = "renamed"
                            change_type_map[target_path.replace("\\", "/")] = (ct, d.a_path)
                except Exception as diff_err:
                    logger.debug(f"Could not compute detailed diff for {short_sha}: {diff_err}")

                # Populate file changes from stats.files
                for file_path, fstats in c.stats.files.items():
                    norm_path = file_path.replace("\\", "/")
                    ct_info = change_type_map.get(norm_path, ("modified", None))
                    
                    file_change = CommitFileChange(
                        commit_id=db_commit.id,
                        repository_id=repo_id,
                        file_path=norm_path,
                        change_type=ct_info[0],
                        old_path=ct_info[1] if ct_info[0] == "renamed" else None,
                        insertions=fstats.get("insertions", 0),
                        deletions=fstats.get("deletions", 0)
                    )
                    db.add(file_change)

                new_commits_count += 1
                existing_hashes.add(c.hexsha)

            # Update repository last sync timestamp
            now_utc = datetime.now(timezone.utc)
            repo.last_git_sync = now_utc
            db.commit()

            total_count = db.query(GitCommit).filter(GitCommit.repository_id == repo_id).count()

            return {
                "success": True,
                "repository_id": repo_id,
                "message": f"Successfully synchronized {new_commits_count} new commits. Total: {total_count}.",
                "new_commits": new_commits_count,
                "total_commits": total_count,
                "last_git_sync": now_utc.isoformat()
            }
        except Exception as e:
            db.rollback()
            logger.error(f"Error syncing Git history for repo {repo_id}: {e}", exc_info=True)
            return {
                "success": False,
                "repository_id": repo_id,
                "message": f"Git synchronization failed: {str(e)}",
                "new_commits": 0,
                "total_commits": len(existing_hashes),
                "last_git_sync": repo.last_git_sync.isoformat() if repo.last_git_sync else None
            }

    @classmethod
    def get_git_summary(cls, db: Session, repo_id: int) -> Dict[str, Any]:
        """
        Computes overview statistics for repository evolution:
        Total commits, total contributors, active contributors (last 30d window),
        total insertions, total deletions, files changed, and sync status.
        """
        repo = db.query(Repository).filter(Repository.id == repo_id).first()
        if not repo:
            raise ValueError(f"Repository {repo_id} not found.")

        total_commits = db.query(func.count(GitCommit.id)).filter(GitCommit.repository_id == repo_id).scalar() or 0
        total_contributors = db.query(func.count(func.distinct(GitCommit.author_name))).filter(GitCommit.repository_id == repo_id).scalar() or 0
        
        # Determine latest commit date for window calculation
        latest_commit_date = db.query(func.max(GitCommit.commit_date)).filter(GitCommit.repository_id == repo_id).scalar()
        first_commit_date = db.query(func.min(GitCommit.commit_date)).filter(GitCommit.repository_id == repo_id).scalar()

        # Active contributors: contributors within the last 30 days relative to latest commit
        active_contributors = 0
        if latest_commit_date:
            active_cutoff = latest_commit_date - timedelta(days=30)
            active_contributors = db.query(func.count(func.distinct(GitCommit.author_name))).filter(
                GitCommit.repository_id == repo_id,
                GitCommit.commit_date >= active_cutoff
            ).scalar() or 0

        # Unique files touched throughout Git history
        total_files_changed = db.query(func.count(func.distinct(CommitFileChange.file_path))).filter(
            CommitFileChange.repository_id == repo_id
        ).scalar() or 0

        # Sum insertions & deletions
        totals = db.query(
            func.sum(GitCommit.insertions).label("total_ins"),
            func.sum(GitCommit.deletions).label("total_dels"),
            func.sum(GitCommit.total_lines_changed).label("total_lines")
        ).filter(GitCommit.repository_id == repo_id).first()

        total_insertions = int(totals.total_ins or 0) if totals else 0
        total_deletions = int(totals.total_dels or 0) if totals else 0
        total_lines_changed = int(totals.total_lines or 0) if totals else 0

        return {
            "repository_id": repo_id,
            "repository_name": f"{repo.owner}/{repo.name}",
            "default_branch": repo.default_branch,
            "total_commits": total_commits,
            "total_contributors": total_contributors,
            "active_contributors_30d": active_contributors,
            "total_files_changed": total_files_changed,
            "total_insertions": total_insertions,
            "total_deletions": total_deletions,
            "total_lines_changed": total_lines_changed,
            "first_commit_date": first_commit_date.isoformat() if first_commit_date else None,
            "latest_commit_date": latest_commit_date.isoformat() if latest_commit_date else None,
            "last_git_sync": repo.last_git_sync.isoformat() if repo.last_git_sync else None
        }

    @classmethod
    def get_commit_activity(
        cls, 
        db: Session, 
        repo_id: int, 
        time_range: str = "30d"
    ) -> List[Dict[str, Any]]:
        """
        Aggregates commit counts, additions, and deletions by date for activity visualization.
        Supports: 7d, 30d, 90d, all.
        """
        query = db.query(
            func.date(GitCommit.commit_date).label("activity_date"),
            func.count(GitCommit.id).label("commits"),
            func.sum(GitCommit.insertions).label("insertions"),
            func.sum(GitCommit.deletions).label("deletions")
        ).filter(GitCommit.repository_id == repo_id)

        # Calculate time cutoff relative to latest commit date
        latest_date = db.query(func.max(GitCommit.commit_date)).filter(GitCommit.repository_id == repo_id).scalar()
        if latest_date and time_range != "all":
            days = 30
            if time_range == "7d":
                days = 7
            elif time_range == "90d":
                days = 90
            cutoff = latest_date - timedelta(days=days)
            query = query.filter(GitCommit.commit_date >= cutoff)

        results = query.group_by(func.date(GitCommit.commit_date)).order_by(func.date(GitCommit.commit_date).asc()).all()

        points = []
        for r in results:
            d_str = str(r.activity_date)
            points.append({
                "date": d_str,
                "commits": int(r.commits or 0),
                "insertions": int(r.insertions or 0),
                "deletions": int(r.deletions or 0)
            })

        return points

    @classmethod
    def get_commits(
        cls,
        db: Session,
        repo_id: int,
        author: Optional[str] = None,
        search: Optional[str] = None,
        since: Optional[datetime] = None,
        until: Optional[datetime] = None,
        skip: int = 0,
        limit: int = 20
    ) -> Tuple[List[GitCommit], int]:
        """
        Retrieves paginated and filtered commit history.
        """
        query = db.query(GitCommit).filter(GitCommit.repository_id == repo_id)

        if author:
            query = query.filter(GitCommit.author_name.ilike(f"%{author.strip()}%"))
        if search:
            query = query.filter(GitCommit.message.ilike(f"%{search.strip()}%"))
        if since:
            query = query.filter(GitCommit.commit_date >= since)
        if until:
            query = query.filter(GitCommit.commit_date <= until)

        total = query.count()
        commits = query.order_by(GitCommit.commit_date.desc()).offset(skip).limit(limit).all()

        return commits, total

    @classmethod
    def get_commit_details(
        cls, 
        db: Session, 
        repo_id: int, 
        commit_hash: str
    ) -> Dict[str, Any]:
        """
        Retrieves detailed information for a specific commit:
        metadata, file changes breakdown, and limited diff preview.
        """
        commit = db.query(GitCommit).filter(
            GitCommit.repository_id == repo_id,
            (GitCommit.commit_hash == commit_hash) | (GitCommit.short_hash == commit_hash)
        ).first()

        if not commit:
            raise ValueError(f"Commit '{commit_hash}' not found in repository {repo_id}.")

        file_changes = db.query(CommitFileChange).filter(
            CommitFileChange.commit_id == commit.id
        ).all()

        # Group counts by change type
        counts_by_type = {"added": 0, "modified": 0, "deleted": 0, "renamed": 0}
        file_list = []
        for fc in file_changes:
            ct = fc.change_type.lower()
            counts_by_type[ct] = counts_by_type.get(ct, 0) + 1
            file_list.append({
                "file_path": fc.file_path,
                "change_type": fc.change_type,
                "old_path": fc.old_path,
                "insertions": fc.insertions,
                "deletions": fc.deletions
            })

        # Safely extract diff preview from local Git clone
        diff_preview = None
        repo = db.query(Repository).filter(Repository.id == repo_id).first()
        if repo and repo.clone_path and Path(repo.clone_path).exists():
            try:
                git_repo = git.Repo(repo.clone_path)
                c_obj = git_repo.commit(commit.commit_hash)

                if c_obj.parents:
                    diff_objs = c_obj.parents[0].diff(c_obj, create_patch=True)
                else:
                    diff_objs = c_obj.diff(git.NULL_TREE, create_patch=True)

                diff_sections = []
                total_chars = 0
                for idx, d in enumerate(diff_objs):
                    if idx >= MAX_DIFF_FILES or total_chars >= MAX_DIFF_TOTAL_CHARS:
                        diff_sections.append(f"\n... Diff truncated: only first {idx} files shown ...")
                        break

                    path_name = d.b_path or d.a_path
                    try:
                        raw_diff = d.diff.decode("utf-8", errors="replace") if d.diff else ""
                    except Exception:
                        raw_diff = ""

                    lines = raw_diff.splitlines()
                    if len(lines) > MAX_DIFF_LINES_PER_FILE:
                        raw_diff = "\n".join(lines[:MAX_DIFF_LINES_PER_FILE]) + f"\n... truncated (showing first {MAX_DIFF_LINES_PER_FILE} lines) ..."

                    safe_diff = redact_secrets(raw_diff)
                    total_chars += len(safe_diff)
                    diff_sections.append(f"--- a/{d.a_path or 'dev/null'}\n+++ b/{d.b_path or 'dev/null'}\n{safe_diff}")

                diff_preview = "\n\n".join(diff_sections)
            except Exception as ex:
                logger.debug(f"Could not generate diff preview for {commit_hash}: {ex}")
                diff_preview = None

        return {
            "repository_id": repo_id,
            "commit_hash": commit.commit_hash,
            "short_hash": commit.short_hash,
            "author_name": commit.author_name,
            "author_email": commit.author_email,
            "commit_date": commit.commit_date.isoformat(),
            "message": commit.message,
            "parent_hash": commit.parent_hash,
            "changed_files_count": commit.changed_files_count,
            "insertions": commit.insertions,
            "deletions": commit.deletions,
            "total_lines_changed": commit.total_lines_changed,
            "counts_by_type": counts_by_type,
            "files": file_list,
            "diff_preview": diff_preview
        }

    @classmethod
    def get_contributors(cls, db: Session, repo_id: int) -> List[Dict[str, Any]]:
        """
        Ranks contributors by total commit count, with lines added, deleted,
        and first/last contribution timestamps.
        """
        results = db.query(
            GitCommit.author_name,
            GitCommit.author_email,
            func.count(GitCommit.id).label("commit_count"),
            func.sum(GitCommit.insertions).label("lines_added"),
            func.sum(GitCommit.deletions).label("lines_deleted"),
            func.max(GitCommit.commit_date).label("last_contribution"),
            func.min(GitCommit.commit_date).label("first_contribution")
        ).filter(
            GitCommit.repository_id == repo_id
        ).group_by(
            GitCommit.author_name,
            GitCommit.author_email
        ).order_by(
            desc("commit_count")
        ).all()

        contributors = []
        for r in results:
            contributors.append({
                "author_name": r.author_name,
                "author_email": r.author_email or "",
                "commit_count": int(r.commit_count or 0),
                "lines_added": int(r.lines_added or 0),
                "lines_deleted": int(r.lines_deleted or 0),
                "first_contribution": r.first_contribution.isoformat() if r.first_contribution else None,
                "last_contribution": r.last_contribution.isoformat() if r.last_contribution else None
            })

        return contributors

    @classmethod
    def get_contributor_details(cls, db: Session, repo_id: int, author_name: str) -> Dict[str, Any]:
        """
        Returns stats for a specific contributor and their 10 most recent commits.
        """
        commits = db.query(GitCommit).filter(
            GitCommit.repository_id == repo_id,
            GitCommit.author_name == author_name
        ).order_by(GitCommit.commit_date.desc()).limit(10).all()

        if not commits:
            raise ValueError(f"Contributor '{author_name}' has no commits in repository {repo_id}.")

        totals = db.query(
            func.count(GitCommit.id).label("commit_count"),
            func.sum(GitCommit.insertions).label("lines_added"),
            func.sum(GitCommit.deletions).label("lines_deleted"),
            func.max(GitCommit.commit_date).label("last_contribution"),
            func.min(GitCommit.commit_date).label("first_contribution")
        ).filter(
            GitCommit.repository_id == repo_id,
            GitCommit.author_name == author_name
        ).first()

        commit_items = []
        for c in commits:
            commit_items.append({
                "commit_hash": c.commit_hash,
                "short_hash": c.short_hash,
                "message": c.message,
                "commit_date": c.commit_date.isoformat(),
                "changed_files_count": c.changed_files_count,
                "insertions": c.insertions,
                "deletions": c.deletions
            })

        return {
            "repository_id": repo_id,
            "author_name": author_name,
            "author_email": commits[0].author_email if commits else "",
            "commit_count": int(totals.commit_count or 0) if totals else len(commits),
            "lines_added": int(totals.lines_added or 0) if totals else 0,
            "lines_deleted": int(totals.lines_deleted or 0) if totals else 0,
            "first_contribution": totals.first_contribution.isoformat() if totals and totals.first_contribution else None,
            "last_contribution": totals.last_contribution.isoformat() if totals and totals.last_contribution else None,
            "recent_commits": commit_items
        }

    @classmethod
    def get_frequently_changed_files(
        cls, 
        db: Session, 
        repo_id: int, 
        limit: int = 25
    ) -> List[Dict[str, Any]]:
        """
        Identifies files with the highest number of commits modifying them.
        Checks if the file still exists on disk to support Explorer navigation.
        """
        repo = db.query(Repository).filter(Repository.id == repo_id).first()
        if not repo:
            raise ValueError(f"Repository {repo_id} not found.")

        repo_dir = Path(repo.clone_path) if repo.clone_path else None

        results = db.query(
            CommitFileChange.file_path,
            func.count(CommitFileChange.id).label("commit_count"),
            func.sum(CommitFileChange.insertions).label("insertions"),
            func.sum(CommitFileChange.deletions).label("deletions"),
            func.max(GitCommit.commit_date).label("last_modified")
        ).join(
            GitCommit, CommitFileChange.commit_id == GitCommit.id
        ).filter(
            CommitFileChange.repository_id == repo_id
        ).group_by(
            CommitFileChange.file_path
        ).order_by(
            desc("commit_count"),
            desc("insertions")
        ).limit(limit).all()

        files_list = []
        for r in results:
            exists = False
            if repo_dir:
                try:
                    exists = (repo_dir / r.file_path).is_file()
                except Exception:
                    exists = False

            files_list.append({
                "file_path": r.file_path,
                "commit_count": int(r.commit_count or 0),
                "insertions": int(r.insertions or 0),
                "deletions": int(r.deletions or 0),
                "last_modified": r.last_modified.isoformat() if r.last_modified else None,
                "exists_in_repo": exists
            })

        return files_list
