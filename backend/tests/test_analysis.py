import os
import sys
import json
import shutil
import tempfile
import pytest
from pathlib import Path
from unittest.mock import patch, MagicMock
from fastapi.testclient import TestClient

from app.main import app
from app.database.session import SessionLocal
from app.models.repository import Repository
from app.models.analysis import AnalysisFinding
from app.analysis.redactor import redact_secrets
from app.analysis.ruff_analyzer import RuffAnalyzer
from app.analysis.bandit_analyzer import BanditAnalyzer
from app.analysis.analysis_service import AnalysisService

client = TestClient(app)

@pytest.fixture
def temp_py_repo():
    """Creates a temporary test repository with intentional code quality and security issues."""
    temp_dir = tempfile.mkdtemp(prefix="repovanta_test_repo_")
    
    # File 1: Code quality violation (unused import F401, unsorted import)
    bad_quality = Path(temp_dir) / "quality_issues.py"
    with open(bad_quality, "w", encoding="utf-8") as f:
        f.write("import os\nimport sys\n\ndef hello():\n    return 'world'\n")

    # File 2: Security violation (B105/B106 hardcoded password, B602 shell=True)
    bad_security = Path(temp_dir) / "security_issues.py"
    with open(bad_security, "w", encoding="utf-8") as f:
        f.write("import subprocess\n\ndef run_cmd(user_input):\n    api_token = 'ghp_1234567890abcdef1234567890abcdef'\n    subprocess.Popen(user_input, shell=True)\n")

    # File 3: Clean file (zero findings)
    clean_file = Path(temp_dir) / "clean.py"
    with open(clean_file, "w", encoding="utf-8") as f:
        f.write("def add(a: int, b: int) -> int:\n    return a + b\n")

    yield temp_dir

    shutil.rmtree(temp_dir, ignore_errors=True)


@pytest.fixture
def clean_py_repo():
    """Creates a temporary clean Python repository."""
    temp_dir = tempfile.mkdtemp(prefix="repovanta_clean_repo_")
    clean_file = Path(temp_dir) / "clean.py"
    with open(clean_file, "w", encoding="utf-8") as f:
        f.write("def calculate(x: int, y: int) -> int:\n    return x * y\n")

    yield temp_dir
    shutil.rmtree(temp_dir, ignore_errors=True)


def test_secret_redactor():
    """Verifies that secret tokens, passwords, and API keys are redacted."""
    raw = "password = 'SuperSecretPassword123' and raw_token is ghp_9876543210fedcba9876543210 and Bearer eyJhbGciOi..."
    redacted = redact_secrets(raw)
    assert "SuperSecretPassword123" not in redacted
    assert "***REDACTED***" in redacted
    assert "ghp_***REDACTED***" in redacted
    assert "Bearer ***REDACTED***" in redacted


def test_ruff_rule_classification():
    """Verifies that Ruff rule codes are mapped to defensible categories and severities."""
    from app.analysis.ruff_analyzer import classify_ruff_rule

    # Modernization
    cat, sev = classify_ruff_rule("UP045")
    assert cat == "Modernization"
    assert sev == "info"

    # Unused symbols
    cat, sev = classify_ruff_rule("F401")
    assert cat == "Unused Symbols"
    assert sev == "info"

    # Bug Prevention
    cat, sev = classify_ruff_rule("B008")
    assert cat == "Bug Prevention"
    assert sev == "warning"

    cat, sev = classify_ruff_rule("BLE001")
    assert cat == "Bug Prevention"
    assert sev == "warning"

    # Syntax / Undefined
    cat, sev = classify_ruff_rule("F821")
    assert cat == "Undefined & Syntax"
    assert sev == "error"

    # F811 redefined while unused
    cat, sev = classify_ruff_rule("F811")
    assert cat == "Unused Symbols"
    assert sev == "info"

    # Import sorting
    cat, sev = classify_ruff_rule("I001")
    assert cat == "Import Sorting"
    assert sev == "info"

    # Style & formatting
    cat, sev = classify_ruff_rule("RUF010")
    assert cat == "Style & Formatting"
    assert sev == "info"


def test_directory_exclusion_verification():
    """Verifies that .git, .venv, node_modules, build, etc. are excluded while source files are analyzed."""
    temp_dir = tempfile.mkdtemp(prefix="repovanta_exclude_test_")
    td = Path(temp_dir)
    try:
        # Source file
        app_file = td / "app.py"
        app_file.write_text("import sys\ndef run():\n    assert 1 == 1\n", encoding="utf-8")

        # Excluded directories with files
        for d in [".git", ".venv", "venv", "node_modules", "__pycache__", "dist", "build", ".ruff_cache", ".pytest_cache"]:
            sub = td / d
            sub.mkdir(parents=True, exist_ok=True)
            (sub / "bad.py").write_text("import os\nassert 1 == 1\n", encoding="utf-8")

        # Test Ruff
        ruff_res = RuffAnalyzer.analyze(td)
        assert ruff_res["success"] is True
        assert any("app.py" in f["file_path"] for f in ruff_res["findings"])
        for f in ruff_res["findings"]:
            for ex in [".git", ".venv", "venv", "node_modules", "__pycache__", "dist", "build", ".ruff_cache", ".pytest_cache"]:
                assert not f["file_path"].startswith(ex)

        # Test Bandit
        bandit_res = BanditAnalyzer.analyze(td)
        assert bandit_res["success"] is True
        assert any("app.py" in f["file_path"] for f in bandit_res["findings"])
        for f in bandit_res["findings"]:
            for ex in [".git", ".venv", "venv", "node_modules", "__pycache__", "dist", "build", ".ruff_cache", ".pytest_cache"]:
                assert not f["file_path"].startswith(ex)
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)


def test_ruff_analyzer_finds_violations(temp_py_repo):
    """Verifies Ruff static analysis detects linting issues in test repo."""
    res = RuffAnalyzer.analyze(Path(temp_py_repo))
    assert res["success"] is True
    assert res["total_findings"] > 0
    # Should detect unused import in quality_issues.py (F401)
    rule_codes = [f["rule_code"] for f in res["findings"]]
    assert any("F401" in code for code in rule_codes)


def test_bandit_analyzer_finds_vulnerabilities(temp_py_repo):
    """Verifies Bandit detects subprocess shell=True and redacts secrets."""
    res = BanditAnalyzer.analyze(Path(temp_py_repo))
    assert res["success"] is True
    assert res["total_findings"] > 0
    # Should detect B602 (subprocess_popen_with_shell_equals_true)
    rule_codes = [f["rule_code"] for f in res["findings"]]
    assert any("B602" in code for code in rule_codes)

    # Ensure secret token in snippet was redacted
    for finding in res["findings"]:
        if finding["code_snippet"]:
            assert "ghp_1234567890abcdef1234567890abcdef" not in finding["code_snippet"]


def test_clean_repo_zero_findings(clean_py_repo):
    """Verifies analyzer handles clean repositories with zero findings."""
    bandit_res = BanditAnalyzer.analyze(Path(clean_py_repo))
    assert bandit_res["success"] is True
    assert bandit_res["total_findings"] == 0
    assert bandit_res["error"] is None


def test_path_traversal_protection(temp_py_repo):
    """Verifies findings referencing files outside the repo directory are ignored."""
    mock_raw = [
        {
            "filename": "C:/Windows/System32/calc.exe",
            "code": "F401",
            "message": "Illegal file",
            "location": {"row": 1, "column": 1}
        }
    ]
    with patch("subprocess.run") as mock_run:
        mock_proc = MagicMock()
        mock_proc.returncode = 1
        mock_proc.stdout = json.dumps(mock_raw) if 'json' in sys.modules else str(mock_raw).replace("'", '"')
        mock_proc.stderr = ""
        mock_run.return_value = mock_proc

        res = RuffAnalyzer.analyze(Path(temp_py_repo))
        assert res["success"] is True
        # Path outside repo should be excluded
        assert len(res["findings"]) == 0


def test_analysis_service_with_database(temp_py_repo):
    """Tests AnalysisService storing, deduplicating, and updating findings in MySQL."""
    db = SessionLocal()
    # Create test repository record
    test_repo = Repository(
        name="test_analysis_repo",
        owner="test_owner",
        url="https://github.com/test_owner/test_analysis_repo",
        primary_language="Python",
        default_branch="main",
        clone_path=temp_py_repo,
        status="completed",
        file_count=3,
        total_lines=20
    )
    db.add(test_repo)
    db.commit()
    db.refresh(test_repo)

    try:
        # 1. Run Ruff analysis
        ruff_res = AnalysisService.run_ruff(db, test_repo.id)
        assert ruff_res["success"] is True
        count_1 = ruff_res["findings_count"]
        assert count_1 > 0

        # Verify findings in database
        db_findings_1 = db.query(AnalysisFinding).filter(
            AnalysisFinding.repository_id == test_repo.id,
            AnalysisFinding.tool == "ruff"
        ).all()
        assert len(db_findings_1) == count_1

        # 2. Run Ruff AGAIN -> should replace prior findings without duplication
        ruff_res_2 = AnalysisService.run_ruff(db, test_repo.id)
        assert ruff_res_2["success"] is True
        db_findings_2 = db.query(AnalysisFinding).filter(
            AnalysisFinding.repository_id == test_repo.id,
            AnalysisFinding.tool == "ruff"
        ).all()
        assert len(db_findings_2) == count_1 # Count remains exact, no duplicates!

        # 3. Run Bandit analysis
        bandit_res = AnalysisService.run_bandit(db, test_repo.id)
        assert bandit_res["success"] is True
        assert bandit_res["findings_count"] > 0

        # 4. Summary endpoint
        summary = AnalysisService.get_summary(db, test_repo.id)
        assert summary["total_findings"] == ruff_res["findings_count"] + bandit_res["findings_count"]
        assert summary["quality_findings"] == ruff_res["findings_count"]
        assert summary["security_findings"] == bandit_res["findings_count"]

        # 5. Filter findings by tool
        ruff_findings, ruff_total = AnalysisService.get_findings(db, test_repo.id, tool="ruff")
        assert ruff_total == count_1
        assert all(f.tool == "ruff" for f in ruff_findings)

        # 6. Filter findings by severity
        high_findings, high_total = AnalysisService.get_findings(db, test_repo.id, severity="high")
        assert all(f.severity == "high" for f in high_findings)

        # 7. Safe failure: if tool fails, existing findings in DB are preserved
        with patch.object(RuffAnalyzer, "analyze", return_value={"success": False, "error": "Simulated tool crash", "execution_time": 0.1}):
            fail_res = AnalysisService.run_ruff(db, test_repo.id)
            assert fail_res["success"] is False
            # Previous findings must still be in DB!
            db_findings_after_fail = db.query(AnalysisFinding).filter(
                AnalysisFinding.repository_id == test_repo.id,
                AnalysisFinding.tool == "ruff"
            ).all()
            assert len(db_findings_after_fail) == count_1

    finally:
        # Cleanup MySQL records
        db.query(AnalysisFinding).filter(AnalysisFinding.repository_id == test_repo.id).delete()
        db.delete(test_repo)
        db.commit()
        db.close()


def test_api_endpoints_validation():
    """Tests 404 for nonexistent repository on analysis endpoints."""
    res_ruff = client.post("/api/v1/repositories/999999/analyze/ruff")
    assert res_ruff.status_code == 404

    res_bandit = client.post("/api/v1/repositories/999999/analyze/bandit")
    assert res_bandit.status_code == 404

    res_all = client.post("/api/v1/repositories/999999/analyze/all")
    assert res_all.status_code == 404

    res_findings = client.get("/api/v1/repositories/999999/findings")
    assert res_findings.status_code == 404

    res_summary = client.get("/api/v1/repositories/999999/analysis/summary")
    assert res_summary.status_code == 404
