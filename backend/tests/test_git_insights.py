import os
import shutil
import tempfile
import pytest
import git
from pathlib import Path
from fastapi.testclient import TestClient

from app.main import app
from app.database.session import SessionLocal
from app.models.repository import Repository
from app.models.commit import GitCommit, CommitFileChange
from app.services.git_service import GitService

client = TestClient(app)


@pytest.fixture
def git_test_repo():
    """
    Creates a temporary Git repository with 2 commits, 2 authors, and multiple file changes.
    Also inserts a Repository record into the database, cleaning up after the test.
    """
    temp_dir = tempfile.mkdtemp(prefix="repovanta_git_test_")
    repo = git.Repo.init(temp_dir)

    # Configure user 1
    with repo.config_writer() as config:
        config.set_value("user", "name", "Alice Engineer")
        config.set_value("user", "email", "alice@repovanta.local")

    # Commit 1 by Alice: add main.py
    main_file = Path(temp_dir) / "main.py"
    with open(main_file, "w", encoding="utf-8") as f:
        f.write("# Main application entry\ndef run():\n    print('Hello World')\n\nif __name__ == '__main__':\n    run()\n")

    repo.index.add(["main.py"])
    c1 = repo.index.commit("Initial commit: add main.py")

    # Configure user 2
    with repo.config_writer() as config:
        config.set_value("user", "name", "Bob Contributor")
        config.set_value("user", "email", "bob@repovanta.local")

    # Commit 2 by Bob: modify main.py, add utils.py
    with open(main_file, "a", encoding="utf-8") as f:
        f.write("    print('Extra logging')\n")

    utils_file = Path(temp_dir) / "utils.py"
    with open(utils_file, "w", encoding="utf-8") as f:
        f.write("def helper():\n    api_secret = 'ghp_secret_dummy_token_12345'\n    return True\n")

    repo.index.add(["main.py", "utils.py"])
    c2 = repo.index.commit("Add helper utilities and extra logging")

    # Insert DB Repository record
    db = SessionLocal()
    db_repo = Repository(
        name="test-git-repo",
        owner="repovanta-test",
        url="https://github.com/repovanta-test/test-git-repo",
        clone_path=temp_dir,
        default_branch="master" if "master" in [b.name for b in repo.branches] else "main",
        status="completed",
    )
    db.add(db_repo)
    db.commit()
    db.refresh(db_repo)
    repo_id = db_repo.id
    db.close()

    yield {
        "repo_id": repo_id,
        "clone_path": temp_dir,
        "commit1_hash": c1.hexsha,
        "commit2_hash": c2.hexsha,
    }

    # Cleanup DB records
    db = SessionLocal()
    try:
        db.query(CommitFileChange).filter(CommitFileChange.repository_id == repo_id).delete()
        db.query(GitCommit).filter(GitCommit.repository_id == repo_id).delete()
        target_repo = db.query(Repository).filter(Repository.id == repo_id).first()
        if target_repo:
            db.delete(target_repo)
        db.commit()
    finally:
        db.close()

    # Cleanup temp directory
    shutil.rmtree(temp_dir, ignore_errors=True)


def test_git_sync_and_duplicate_prevention(git_test_repo):
    """Verifies that GitService syncs commits and avoids duplicates on subsequent runs."""
    db = SessionLocal()
    try:
        repo_id = git_test_repo["repo_id"]

        # Run sync 1
        res1 = GitService.sync_repository_history(db, repo_id=repo_id)
        assert res1["success"] is True
        assert res1["new_commits"] == 2
        assert res1["total_commits"] == 2

        # Verify DB records
        commits = db.query(GitCommit).filter(GitCommit.repository_id == repo_id).all()
        assert len(commits) == 2

        file_changes = db.query(CommitFileChange).filter(CommitFileChange.repository_id == repo_id).all()
        assert len(file_changes) >= 3  # main.py (c1), main.py (c2), utils.py (c2)

        # Run sync 2 (incremental - no new commits)
        res2 = GitService.sync_repository_history(db, repo_id=repo_id)
        assert res2["success"] is True
        assert res2["new_commits"] == 0
        assert res2["total_commits"] == 2

        # Verify no duplicate commits created
        commits_after = db.query(GitCommit).filter(GitCommit.repository_id == repo_id).all()
        assert len(commits_after) == 2
    finally:
        db.close()


def test_git_summary_metrics(git_test_repo):
    """Verifies repository-level Git overview metrics calculation."""
    db = SessionLocal()
    try:
        repo_id = git_test_repo["repo_id"]
        GitService.sync_repository_history(db, repo_id=repo_id)

        summary = GitService.get_git_summary(db, repo_id=repo_id)
        assert summary["repository_id"] == repo_id
        assert summary["total_commits"] == 2
        assert summary["total_contributors"] == 2
        assert summary["active_contributors_30d"] == 2
        assert summary["total_files_changed"] == 2  # main.py and utils.py
        assert summary["total_insertions"] > 0
        assert summary["first_commit_date"] is not None
        assert summary["latest_commit_date"] is not None
    finally:
        db.close()


def test_commit_activity_grouping(git_test_repo):
    """Verifies commit activity trends grouped by date and range."""
    db = SessionLocal()
    try:
        repo_id = git_test_repo["repo_id"]
        GitService.sync_repository_history(db, repo_id=repo_id)

        # Range: all
        activity_all = GitService.get_commit_activity(db, repo_id=repo_id, time_range="all")
        assert len(activity_all) >= 1
        total_commits = sum(p["commits"] for p in activity_all)
        assert total_commits == 2

        # Range: 30d
        activity_30d = GitService.get_commit_activity(db, repo_id=repo_id, time_range="30d")
        assert len(activity_30d) >= 1
    finally:
        db.close()


def test_get_commits_filtering(git_test_repo):
    """Verifies commit search, author filtering, and pagination."""
    db = SessionLocal()
    try:
        repo_id = git_test_repo["repo_id"]
        GitService.sync_repository_history(db, repo_id=repo_id)

        # Search by message
        commits_search, total_search = GitService.get_commits(db, repo_id=repo_id, search="utilities")
        assert total_search == 1
        assert "helper utilities" in commits_search[0].message

        # Filter by author
        commits_author, total_author = GitService.get_commits(db, repo_id=repo_id, author="Alice")
        assert total_author == 1
        assert commits_author[0].author_name == "Alice Engineer"

        # Pagination
        commits_page, total_page = GitService.get_commits(db, repo_id=repo_id, skip=1, limit=1)
        assert len(commits_page) == 1
    finally:
        db.close()


def test_get_commit_details_and_diff(git_test_repo):
    """Verifies detailed commit inspection and safe diff preview generation."""
    db = SessionLocal()
    try:
        repo_id = git_test_repo["repo_id"]
        GitService.sync_repository_history(db, repo_id=repo_id)

        c2_hash = git_test_repo["commit2_hash"]
        details = GitService.get_commit_details(db, repo_id=repo_id, commit_hash=c2_hash)

        assert details["commit_hash"] == c2_hash
        assert details["author_name"] == "Bob Contributor"
        assert details["changed_files_count"] == 2
        assert len(details["files"]) == 2

        # Diff preview checks (bounded diff and secret redaction)
        assert details["diff_preview"] is not None
        assert "main.py" in details["diff_preview"]
        # Verify secret redaction inside diff
        assert "ghp_secret_dummy_token_12345" not in details["diff_preview"]
        assert "***REDACTED***" in details["diff_preview"]
    finally:
        db.close()


def test_contributors_leaderboard_and_detail(git_test_repo):
    """Verifies contributor ranking and individual recent contribution lookup."""
    db = SessionLocal()
    try:
        repo_id = git_test_repo["repo_id"]
        GitService.sync_repository_history(db, repo_id=repo_id)

        contribs = GitService.get_contributors(db, repo_id=repo_id)
        assert len(contribs) == 2
        names = [c["author_name"] for c in contribs]
        assert "Alice Engineer" in names
        assert "Bob Contributor" in names

        # Detail for Alice
        alice_detail = GitService.get_contributor_details(db, repo_id=repo_id, author_name="Alice Engineer")
        assert alice_detail["author_name"] == "Alice Engineer"
        assert alice_detail["commit_count"] == 1
        assert len(alice_detail["recent_commits"]) == 1
    finally:
        db.close()


def test_frequently_changed_files(git_test_repo):
    """Verifies identification of hotspot files and repository existence checks."""
    db = SessionLocal()
    try:
        repo_id = git_test_repo["repo_id"]
        GitService.sync_repository_history(db, repo_id=repo_id)

        files = GitService.get_frequently_changed_files(db, repo_id=repo_id)
        assert len(files) == 2

        # main.py was touched in both c1 and c2, so commit_count should be 2
        main_entry = next((f for f in files if f["file_path"] == "main.py"), None)
        assert main_entry is not None
        assert main_entry["commit_count"] == 2
        assert main_entry["exists_in_repo"] is True
    finally:
        db.close()


def test_git_api_endpoints(git_test_repo):
    """Verifies HTTP API endpoints for Git Insights."""
    repo_id = git_test_repo["repo_id"]

    # 1. Sync endpoint
    res_sync = client.post(f"/api/v1/repositories/{repo_id}/git/sync")
    assert res_sync.status_code == 200
    assert res_sync.json()["success"] is True

    # 2. Summary endpoint
    res_sum = client.get(f"/api/v1/repositories/{repo_id}/git/summary")
    assert res_sum.status_code == 200
    assert res_sum.json()["total_commits"] == 2

    # 3. Activity endpoint
    res_act = client.get(f"/api/v1/repositories/{repo_id}/git/activity?range=all")
    assert res_act.status_code == 200
    assert isinstance(res_act.json(), list)

    # 4. Commits endpoint
    res_com = client.get(f"/api/v1/repositories/{repo_id}/git/commits")
    assert res_com.status_code == 200
    assert res_com.json()["total"] == 2

    # 5. Commit details endpoint
    c1_hash = git_test_repo["commit1_hash"]
    res_det = client.get(f"/api/v1/repositories/{repo_id}/git/commits/{c1_hash}")
    assert res_det.status_code == 200
    assert res_det.json()["commit_hash"] == c1_hash

    # 6. Contributors endpoint
    res_con = client.get(f"/api/v1/repositories/{repo_id}/git/contributors")
    assert res_con.status_code == 200
    assert len(res_con.json()) == 2

    # 7. Contributor details endpoint
    res_cdet = client.get(f"/api/v1/repositories/{repo_id}/git/contributors/Alice%20Engineer")
    assert res_cdet.status_code == 200
    assert res_cdet.json()["author_name"] == "Alice Engineer"

    # 8. Files endpoint
    res_files = client.get(f"/api/v1/repositories/{repo_id}/git/files")
    assert res_files.status_code == 200
    assert len(res_files.json()) == 2

    # 9. Nonexistent repository returns 404
    res_404 = client.get("/api/v1/repositories/999999/git/summary")
    assert res_404.status_code == 404
