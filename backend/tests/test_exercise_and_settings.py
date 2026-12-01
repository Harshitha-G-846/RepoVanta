import pytest
import uuid
from fastapi.testclient import TestClient

from app.main import app
from app.database.session import SessionLocal
from app.models.repository import Repository
from app.models.learning import LearningPath, UserPreference
from app.analysis.exercise_evaluator import ExerciseEvaluator
from app.repository_processing.classifier import RepositoryClassifier, PURPOSE_LEARNING_GOALS
from app.services.learning_service import LearningService
from app.schemas.learning import LearningPathGenerateInput

client = TestClient(app)


# =============================================================================
# 1. Exercise Evaluator Security & Validation Tests
# =============================================================================

def test_evaluator_rejects_untouched_starter_code():
    """Verify that submitting unmodified starter code fails immediately."""
    starter = (
        "def is_sorted(items):\n"
        "    # TODO: Return True if items are in non-decreasing order, False otherwise\n"
        "    pass\n"
    )
    exercise = {
        "type": "code_completion",
        "starter_code": starter,
        "test_cases": [
            {"name": "Ascending order list", "args": [[1, 2, 4]], "expected": True, "type": "normal"},
        ]
    }
    result = ExerciseEvaluator.evaluate(exercise, user_code=starter)
    assert result["passed"] is False
    assert result["score"] == 0.0
    assert "Untouched starter code" in result["feedback"]


def test_evaluator_rejects_empty_or_pass_code():
    """Verify that submissions containing only whitespace or 'pass' fail."""
    starter = "def solve():\n    pass"
    exercise = {
        "type": "code_completion",
        "starter_code": starter,
        "test_cases": [{"name": "Basic", "args": [], "expected": 42}]
    }

    # Empty code
    res_empty = ExerciseEvaluator.evaluate(exercise, user_code="   \n  \n")
    assert res_empty["passed"] is False
    assert "No code provided" in res_empty["feedback"]

    # Incomplete stub (just docstring and pass)
    res_pass = ExerciseEvaluator.evaluate(
        exercise,
        user_code='def solve():\n    """Docstring only"""\n    pass\n'
    )
    assert res_pass["passed"] is False
    assert "Incomplete implementation" in res_pass["feedback"]


def test_evaluator_security_blocks_forbidden_imports():
    """Verify that importing forbidden modules is caught by static AST analysis."""
    starter = "def run():\n    pass"
    exercise = {
        "type": "code_completion",
        "starter_code": starter,
        "test_cases": [{"name": "Test", "args": [], "expected": 1}]
    }

    forbidden_snippets = [
        "import os\ndef run():\n    return os.name",
        "import sys\ndef run():\n    return sys.version",
        "import subprocess\ndef run():\n    return 1",
        "import socket\ndef run():\n    return 1",
        "import shutil\ndef run():\n    return 1",
        "from os import path\ndef run():\n    return 1",
    ]

    for snippet in forbidden_snippets:
        res = ExerciseEvaluator.evaluate(exercise, user_code=snippet)
        assert res["passed"] is False
        assert res["score"] == 0.0
        assert "Security boundary violation" in res["feedback"]


def test_evaluator_security_blocks_dangerous_calls():
    """Verify that calling eval, exec, open, or __import__ triggers a security violation."""
    starter = "def run():\n    pass"
    exercise = {
        "type": "code_completion",
        "starter_code": starter,
        "test_cases": [{"name": "Test", "args": [], "expected": 1}]
    }

    dangerous_snippets = [
        "def run():\n    return eval('1 + 1')",
        "def run():\n    exec('x = 2')\n    return 1",
        "def run():\n    f = open('somefile.txt')\n    return 1",
        "def run():\n    m = __import__('os')\n    return 1",
    ]

    for snippet in dangerous_snippets:
        res = ExerciseEvaluator.evaluate(exercise, user_code=snippet)
        assert res["passed"] is False
        assert "Security boundary violation" in res["feedback"]


def test_evaluator_code_completion_passes_with_correct_implementation():
    """Verify that a correct implementation passes normal, edge, and boundary cases."""
    starter = (
        "def is_sorted(items):\n"
        "    pass\n"
    )
    correct_solution = (
        "def is_sorted(items):\n"
        "    for i in range(len(items) - 1):\n"
        "        if items[i] > items[i + 1]:\n"
        "            return False\n"
        "    return True\n"
    )
    exercise = {
        "type": "code_completion",
        "starter_code": starter,
        "test_cases": [
            {"name": "Ascending order list", "args": [[1, 2, 4, 8]], "expected": True, "type": "normal"},
            {"name": "Unsorted list", "args": [[5, 2, 8, 1]], "expected": False, "type": "normal"},
            {"name": "Empty list", "args": [[]], "expected": True, "type": "edge"},
            {"name": "Single item", "args": [[42]], "expected": True, "type": "edge"},
            {"name": "Duplicate values", "args": [[3, 3, 3]], "expected": True, "type": "boundary"},
        ]
    }

    result = ExerciseEvaluator.evaluate(exercise, user_code=correct_solution)
    assert result["passed"] is True
    assert result["score"] == 100.0
    assert "satisfies all" in result["feedback"] or "test cases" in result["feedback"]
    assert len(result["details"]) == 5
    assert all(d["passed"] for d in result["details"])


def test_evaluator_code_completion_fails_on_incorrect_logic():
    """Verify that incorrect logic fails the relevant test cases with informative feedback."""
    starter = "def is_sorted(items):\n    pass\n"
    flawed_solution = (
        "def is_sorted(items):\n"
        "    # Incomplete logic: always returns True\n"
        "    return True\n"
    )
    exercise = {
        "type": "code_completion",
        "starter_code": starter,
        "test_cases": [
            {"name": "Ascending order list", "args": [[1, 2, 4]], "expected": True, "type": "normal"},
            {"name": "Unsorted list", "args": [[5, 2, 1]], "expected": False, "type": "normal"},
        ]
    }

    result = ExerciseEvaluator.evaluate(exercise, user_code=flawed_solution)
    assert result["passed"] is False
    assert result["score"] == 50.0  # Passed 1 of 2
    assert "1 of 2 test cases passed" in result["feedback"]
    # Check that the failing test case is captured
    failing_cases = [d for d in result["details"] if not d["passed"]]
    assert len(failing_cases) == 1
    assert "Unsorted list" in failing_cases[0]["assertion"]


def test_evaluator_bug_fixing_flow():
    """Verify bug fixing exercise rejects unmodified code and accepts fixed code."""
    buggy_code = (
        "def find_min(items):\n"
        "    if not items:\n"
        "        return None\n"
        "    m = items[0]\n"
        "    for x in items:\n"
        "        if x > m:  # BUG\n"
        "            m = x\n"
        "    return m\n"
    )
    fixed_code = (
        "def find_min(items):\n"
        "    if not items:\n"
        "        return None\n"
        "    m = items[0]\n"
        "    for x in items:\n"
        "        if x < m:\n"
        "            m = x\n"
        "    return m\n"
    )
    exercise = {
        "type": "bug_fixing",
        "starter_code": buggy_code,
        "test_cases": [
            {"name": "Standard list", "args": [[5, 2, 8, 1, 9]], "expected": 1, "type": "normal"},
            {"name": "Empty list", "args": [[]], "expected": None, "type": "edge"},
        ]
    }

    # 1. Unmodified buggy code must fail
    res_buggy = ExerciseEvaluator.evaluate(exercise, user_code=buggy_code)
    assert res_buggy["passed"] is False

    # 2. Fixed code must pass
    res_fixed = ExerciseEvaluator.evaluate(exercise, user_code=fixed_code)
    assert res_fixed["passed"] is True
    assert res_fixed["score"] == 100.0


def test_evaluator_output_prediction():
    """Verify output prediction exercise validates prediction string."""
    exercise = {
        "type": "output_prediction",
        "starter_code": "routes = {'/': 'Home', '/health': 'Service Operational'}\nprint(routes.get('/health'))",
        "expected_output": "Service Operational",
        "test_cases": [{"name": "Route Match", "expected_token": "Service Operational"}],
    }

    # Correct prediction
    res_correct = ExerciseEvaluator.evaluate(exercise, user_code="", prediction="Service Operational")
    assert res_correct["passed"] is True
    assert res_correct["score"] == 100.0

    # Incorrect prediction
    res_incorrect = ExerciseEvaluator.evaluate(exercise, user_code="", prediction="Home")
    assert res_incorrect["passed"] is False
    assert res_incorrect["score"] == 0.0


def test_evaluator_handles_timeout_infinite_loop():
    """Verify that infinite loops terminate cleanly with a timeout error."""
    starter = "def loop():\n    pass"
    loop_code = (
        "def loop():\n"
        "    while True:\n"
        "        pass\n"
    )
    exercise = {
        "type": "code_completion",
        "starter_code": starter,
        "test_cases": [{"name": "Loop test", "args": [], "expected": 1}]
    }

    res = ExerciseEvaluator.evaluate(exercise, user_code=loop_code)
    assert res["passed"] is False
    assert len(res["details"]) > 0
    assert not res["details"][0]["passed"]
    assert "timed out" in res["details"][0]["detail"].lower()


# =============================================================================
# 2. Settings & Repository-Purpose Aware Learning Endpoints Tests
# =============================================================================

def test_get_learning_goals_all():
    """GET /settings/learning-goals returns goals for all 8 canonical types."""
    res = client.get("/api/v1/settings/learning-goals")
    assert res.status_code == 200
    data = res.json()
    assert "purpose_goals" in data
    purpose_goals = data["purpose_goals"]

    canonical_types = [
        "software_project",
        "dsa_collection",
        "educational_resource",
        "library_framework",
        "documentation",
        "research_dataset",
        "developer_tool",
        "general_other",
    ]
    for ctype in canonical_types:
        assert ctype in purpose_goals
        assert len(purpose_goals[ctype]) >= 3
        # Each goal must have key, label, description
        for g in purpose_goals[ctype]:
            assert "key" in g
            assert "label" in g
            assert "description" in g


def test_get_learning_goals_by_purpose():
    """GET /settings/learning-goals?purpose=dsa_collection returns DSA-specific goals."""
    res = client.get("/api/v1/settings/learning-goals?purpose=dsa_collection")
    assert res.status_code == 200
    data = res.json()
    assert data["purpose"] == "dsa_collection"
    assert "goals" in data
    goal_keys = [g["key"] for g in data["goals"]]
    assert "data_structures" in goal_keys
    assert "algorithms" in goal_keys
    assert "competitive_programming" in goal_keys


def test_repository_learning_preferences_get_and_post():
    """Test retrieving and saving repository-specific learning goals in Settings."""
    db = SessionLocal()
    uid = uuid.uuid4().hex[:8]
    repo_name = f"test_pref_repo_{uid}"
    try:
        repo = Repository(
            name=repo_name,
            owner="test_owner",
            url=f"https://github.com/test_owner/{repo_name}.git",
            clone_path=f"backend/storage/repositories/{repo_name}",
            status="completed",
            primary_language="Python",
            repository_type="dsa_collection",
            type_explanation="Algorithm collection for testing.",
        )
        db.add(repo)
        db.commit()
        db.refresh(repo)

        # 1. GET repository preferences
        res = client.get(f"/api/v1/settings/repository-preferences/{repo.id}")
        assert res.status_code == 200
        data = res.json()
        assert data["repository_id"] == repo.id
        assert data["repository_type"] == "dsa_collection"
        assert len(data["available_goals"]) >= 3
        assert any(g["key"] == "data_structures" for g in data["available_goals"])

        # 2. POST update repository preferences
        update_payload = {
            "learning_goal": "data_structures",
            "experience_level": "intermediate",
            "daily_time_minutes": 60,
        }
        post_res = client.post(
            f"/api/v1/settings/repository-preferences/{repo.id}",
            json=update_payload,
        )
        assert post_res.status_code == 200
        post_data = post_res.json()
        assert post_data["learning_goal"] == "data_structures"
        assert post_data["experience_level"] == "intermediate"
        assert post_data["daily_time_minutes"] == 60

        # 3. GET again to ensure persistence
        get_res2 = client.get(f"/api/v1/settings/repository-preferences/{repo.id}")
        assert get_res2.status_code == 200
        data2 = get_res2.json()
        assert data2["learning_goal"] == "data_structures"
        assert data2["experience_level"] == "intermediate"
        assert data2["daily_time_minutes"] == 60

    finally:
        # Cleanup
        to_del = db.query(Repository).filter(Repository.name == repo_name).first()
        if to_del:
            db.delete(to_del)
            db.commit()
        db.close()


def test_learning_path_generation_respects_repo_preferences():
    """Verify that generating a learning path pulls saved repository preferences."""
    db = SessionLocal()
    uid = uuid.uuid4().hex[:8]
    repo_name = f"test_pref_gen_{uid}"
    try:
        repo = Repository(
            name=repo_name,
            owner="test_owner",
            url=f"https://github.com/test_owner/{repo_name}.git",
            clone_path=f"backend/storage/repositories/{repo_name}",
            status="completed",
            primary_language="Python",
            repository_type="dsa_collection",
            type_explanation="DSA repository for testing preference integration.",
        )
        db.add(repo)
        db.commit()
        db.refresh(repo)

        # Set repository preferences to algorithms / intermediate
        post_res = client.post(
            f"/api/v1/settings/repository-preferences/{repo.id}",
            json={
                "learning_goal": "algorithms",
                "experience_level": "intermediate",
                "daily_time_minutes": 30,
            },
        )
        assert post_res.status_code == 200
        db.commit()

        # Generate learning path with default/unspecified goal
        path_input = LearningPathGenerateInput(
            experience_level="beginner",  # Will use saved repo pref or default
            learning_goal="complete",     # Default: should be overridden by saved preference 'algorithms'
            daily_time_minutes=30,
            regenerate=True,
        )
        path = LearningService.generate_learning_path(db, repo.id, path_input)
        assert path.learning_goal == "algorithms"
        assert path.repository_type == "dsa_collection"
        assert path.total_modules > 0
        assert path.total_lessons > 0

    finally:
        # Cleanup
        to_del = db.query(Repository).filter(Repository.name == repo_name).first()
        if to_del:
            # Delete any learning paths for this repo
            db.query(LearningPath).filter(LearningPath.repository_id == to_del.id).delete()
            db.delete(to_del)
            db.commit()
        db.close()
