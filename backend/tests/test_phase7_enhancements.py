import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database.session import SessionLocal
from app.models.repository import Repository
from app.models.learning import LearningPath, LearningModule, LearningLesson, LearningQuiz, UserPreference
from app.services.learning_service import LearningService
from app.schemas.learning import ExerciseSubmitInput, ChallengeSubmitInput

client = TestClient(app)


def test_settings_preferences_and_system_info():
    """Verify settings preferences GET, POST, and system info endpoints."""
    # 1. GET preferences
    res = client.get("/api/v1/settings/preferences")
    assert res.status_code == 200
    data = res.json()
    assert "preferences" in data
    assert "appearance" in data["preferences"]
    assert "learning" in data["preferences"]
    assert "ai_assistant" in data["preferences"]

    # 2. POST update preferences
    updated_payload = {
        "preferences": {
            "learning": {
                "default_level": "advanced",
                "default_goal": "architecture",
                "daily_time_minutes": 60,
            }
        }
    }
    post_res = client.post("/api/v1/settings/preferences", json=updated_payload)
    assert post_res.status_code == 200
    post_data = post_res.json()
    assert post_data["preferences"]["learning"]["default_level"] == "advanced"
    assert post_data["preferences"]["learning"]["daily_time_minutes"] == 60

    # 3. GET system-info
    sys_res = client.get("/api/v1/settings/system-info")
    assert sys_res.status_code == 200
    sys_data = sys_res.json()
    assert sys_data["app_name"] == "RepoVanta"
    assert "database" in sys_data
    assert sys_data["database"]["engine"] == "MySQL"
    assert "ai_assistant" in sys_data
    assert "security" in sys_data


def test_exercise_and_challenge_evaluation():
    """Verify safe evaluation for exercises and challenges without arbitrary execution."""
    db = SessionLocal()
    try:
        # Create a mock repository record
        repo = Repository(
            name="phase7_test_repo",
            owner="tester",
            url="https://github.com/tester/phase7_test_repo.git",
            clone_path="backend/storage/repositories/phase7_test_repo",
            status="completed",
            primary_language="Python",
        )
        db.add(repo)
        db.flush()

        # Create path, module, lesson
        path = LearningPath(
            repository_id=repo.id,
            title="Phase 7 Test Path",
            experience_level="beginner",
            learning_goal="complete",
            daily_time_minutes=30,
            total_modules=1,
            total_lessons=1,
            completed_lessons=0,
            progress_percent=0.0,
        )
        db.add(path)
        db.flush()

        module = LearningModule(
            learning_path_id=path.id,
            order_index=0,
            title="Module 1 Test",
            estimated_minutes=30,
        )
        db.add(module)
        db.flush()

        lesson = LearningLesson(
            module_id=module.id,
            learning_path_id=path.id,
            order_index=0,
            title="Lesson 1 Test",
            explanation="Test explanation",
            estimated_minutes=15,
            exercise={
                "type": "code_completion",
                "title": "Complete Helper",
                "instructions": "Return positive number",
                "starter_code": "def get_val():\n    pass\n",
                "expected_behavior": "Return 42",
                "hints": ["Return 42"],
                "test_cases": [{"name": "Returns 42", "expected_token": "return 42"}],
                "solution": "def get_val():\n    return 42\n",
                "explanation": "Simple return test",
            },
            is_exercise_completed=False,
            mini_challenge={
                "title": "Mini Challenge Test",
                "scenario": "Validate clean input flow",
                "instructions": "Implement safe_sum(a, b)",
                "starter_code": "def safe_sum(a, b):\n    pass\n",
                "hints": ["Return a + b"],
                "evaluation_criteria": [
                    "Defines clean function structure",
                    "Returns computation output",
                ],
                "solution": "def safe_sum(a, b):\n    return a + b\n",
                "explanation": "Challenge test",
            },
            is_challenge_completed=False,
            is_completed=False,
        )
        db.add(lesson)
        db.flush()

        # Create quiz
        quiz = LearningQuiz(
            lesson_id=lesson.id,
            questions=[
                {
                    "question": "What is Python?",
                    "options": ["Programming language", "Fruit", "Car", "Mineral"],
                    "correct_index": 0,
                    "explanation": "Python is a high-level programming language.",
                }
            ],
            total_questions=1,
            score=None,
            passed=False,
        )
        db.add(quiz)
        db.commit()

        # 1. Submit Exercise via API
        ex_res = client.post(
            f"/api/v1/learning-paths/{path.id}/lessons/{lesson.id}/exercise/submit",
            json={"code": "def get_val():\n    return 42\n"},
        )
        assert ex_res.status_code == 200
        ex_data = ex_res.json()
        assert ex_data["passed"] is True
        assert ex_data["score"] >= 60.0
        assert ex_data["is_lesson_completed"] is True
        assert ex_data["completed_exercises"] == 1

        # 2. Submit Mini Challenge via API
        ch_res = client.post(
            f"/api/v1/learning-paths/{path.id}/lessons/{lesson.id}/challenge/submit",
            json={"solution": "def safe_sum(a, b):\n    return a + b\n"},
        )
        assert ch_res.status_code == 200
        ch_data = ch_res.json()
        assert ch_data["passed"] is True
        assert ch_data["is_challenge_completed"] is True
        assert ch_data["completed_challenges"] == 1

        # 3. Submit Quiz via API
        q_res = client.post(
            f"/api/v1/learning-paths/{path.id}/lessons/{lesson.id}/quiz/submit",
            json={"answers": {"0": 0}},
        )
        assert q_res.status_code == 200
        q_data = q_res.json()
        assert q_data["passed"] is True
        assert q_data["score"] == 100.0

        # 4. Check Progress Summary
        prog_res = client.get(f"/api/v1/learning-paths/{path.id}/progress")
        assert prog_res.status_code == 200
        prog_data = prog_res.json()
        assert prog_data["completed_lessons"] == 1
        assert prog_data["completed_exercises"] == 1
        assert prog_data["completed_challenges"] == 1
        assert prog_data["quiz_score_avg"] == 100.0

        # 5. Check Lesson Detail
        detail_res = client.get(f"/api/v1/learning-paths/{path.id}/lessons/{lesson.id}")
        assert detail_res.status_code == 200
        detail_data = detail_res.json()
        assert detail_data["is_exercise_completed"] is True
        assert detail_data["is_challenge_completed"] is True
        assert detail_data["exercise"]["type"] == "code_completion"
        assert detail_data["mini_challenge"]["title"] == "Mini Challenge Test"

    finally:
        # Cleanup
        db.query(Repository).filter(Repository.name == "phase7_test_repo").delete()
        db.commit()
        db.close()
