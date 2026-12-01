import os
import shutil
import tempfile
import pytest
from pathlib import Path
from fastapi.testclient import TestClient

from app.main import app
from app.database.session import SessionLocal
from app.models.repository import Repository
from app.models.file import RepositoryFile
from app.models.symbol import CodeSymbol
from app.models.learning import LearningPath, LearningModule, LearningLesson, LearningQuiz
from app.services.learning_service import LearningService
from app.schemas.learning import LearningPathGenerateInput

client = TestClient(app)


@pytest.fixture(autouse=True)
def mock_groq_curriculum(monkeypatch):
    """
    By default, mock Groq generation in unit tests to ensure fast, deterministic,
    and offline execution without hitting API rate limits.
    """
    monkeypatch.setattr(LearningService, "_generate_with_groq", lambda *args, **kwargs: None)


@pytest.fixture
def learning_test_repo():
    """
    Creates a temporary repository on disk with Python files, inserts records
    into MySQL (Repository, RepositoryFile, CodeSymbol), and cleans up afterward.
    """
    temp_dir = tempfile.mkdtemp(prefix="repovanta_learn_test_")

    # File 1: main.py
    main_code = (
        "# Entry point\n"
        "from services.calculator import calculate_tax\n\n"
        "def main():\n"
        "    tax = calculate_tax(100.0)\n"
        "    print(f'Tax: {tax}')\n\n"
        "if __name__ == '__main__':\n"
        "    main()\n"
    )
    main_file = Path(temp_dir) / "main.py"
    with open(main_file, "w", encoding="utf-8") as f:
        f.write(main_code)

    # File 2: services/calculator.py
    services_dir = Path(temp_dir) / "services"
    services_dir.mkdir(parents=True, exist_ok=True)
    calc_file = services_dir / "calculator.py"
    calc_code = (
        "class TaxCalculator:\n"
        "    rate = 0.15\n\n"
        "    def compute(self, amount: float) -> float:\n"
        "        return amount * self.rate\n\n"
        "def calculate_tax(amount: float) -> float:\n"
        "    calc = TaxCalculator()\n"
        "    return calc.compute(amount)\n"
    )
    with open(calc_file, "w", encoding="utf-8") as f:
        f.write(calc_code)

    # Insert DB records
    db = SessionLocal()
    db_repo = Repository(
        name="test-learn-repo",
        owner="repovanta-test",
        url="https://github.com/repovanta-test/test-learn-repo",
        clone_path=temp_dir,
        default_branch="main",
        status="completed",
        primary_language="Python",
    )
    db.add(db_repo)
    db.commit()
    db.refresh(db_repo)
    repo_id = db_repo.id

    rf1 = RepositoryFile(
        repository_id=repo_id,
        file_path="main.py",
        file_name="main.py",
        file_type="python",
        file_size=len(main_code),
        line_count=10,
        is_parsed=True,
    )
    rf2 = RepositoryFile(
        repository_id=repo_id,
        file_path="services/calculator.py",
        file_name="calculator.py",
        file_type="python",
        file_size=len(calc_code),
        line_count=10,
        is_parsed=True,
    )
    db.add_all([rf1, rf2])
    db.commit()
    db.refresh(rf1)
    db.refresh(rf2)

    # Add symbols
    sym1 = CodeSymbol(
        repository_id=repo_id,
        file_id=rf1.id,
        name="main",
        symbol_type="function",
        start_line=4,
        end_line=6,
        signature="def main()",
    )
    sym2 = CodeSymbol(
        repository_id=repo_id,
        file_id=rf2.id,
        name="TaxCalculator",
        symbol_type="class",
        start_line=1,
        end_line=5,
        signature="class TaxCalculator:",
    )
    sym3 = CodeSymbol(
        repository_id=repo_id,
        file_id=rf2.id,
        name="calculate_tax",
        symbol_type="function",
        start_line=7,
        end_line=9,
        signature="def calculate_tax(amount: float) -> float",
    )
    db.add_all([sym1, sym2, sym3])
    db.commit()
    db.close()

    yield {"repo_id": repo_id, "clone_path": temp_dir}

    # Teardown
    db = SessionLocal()
    try:
        # Delete learning paths cascading
        paths = db.query(LearningPath).filter(LearningPath.repository_id == repo_id).all()
        for p in paths:
            db.delete(p)
        db.query(CodeSymbol).filter(CodeSymbol.repository_id == repo_id).delete()
        db.query(RepositoryFile).filter(RepositoryFile.repository_id == repo_id).delete()
        target = db.query(Repository).filter(Repository.id == repo_id).first()
        if target:
            db.delete(target)
        db.commit()
    finally:
        db.close()

    shutil.rmtree(temp_dir, ignore_errors=True)


def test_learning_path_generation(learning_test_repo):
    """Verifies that a structured learning path is generated and stored in MySQL."""
    db = SessionLocal()
    try:
        repo_id = learning_test_repo["repo_id"]
        inp = LearningPathGenerateInput(
            experience_level="beginner",
            learning_goal="complete",
            daily_time_minutes=30,
            regenerate=False,
        )

        res = LearningService.generate_learning_path(db, repo_id, inp)

        assert res.repository_id == repo_id
        assert "test-learn-repo" in res.title or "Mastering" in res.title
        assert res.experience_level == "beginner"
        assert res.total_modules >= 2
        assert res.total_lessons >= 2
        assert res.progress_percent == 0.0

        # Verify DB records
        db_path = db.query(LearningPath).filter(LearningPath.id == res.id).first()
        assert db_path is not None
        assert len(db_path.modules) == res.total_modules
        assert len(db_path.lessons) == res.total_lessons
    finally:
        db.close()


def test_repository_specific_lesson_grounding(learning_test_repo):
    """Verifies that lessons reference actual repository files and symbols without hallucinations."""
    db = SessionLocal()
    try:
        repo_id = learning_test_repo["repo_id"]
        inp = LearningPathGenerateInput(experience_level="intermediate", learning_goal="backend")
        path_res = LearningService.generate_learning_path(db, repo_id, inp)

        first_module = path_res.modules[0]
        first_lesson = first_module.lessons[0]

        detail = LearningService.get_lesson_detail(db, path_res.id, first_lesson.id)
        assert detail.id == first_lesson.id
        assert len(detail.learning_objectives) > 0
        assert len(detail.explanation) > 50

        # Verify source references point to real files in the repo
        for ref in detail.source_references:
            assert ref.file_path in ["main.py", "services/calculator.py"]
            assert ref.start_line > 0
    finally:
        db.close()


def test_invalid_inputs_and_edge_cases(learning_test_repo):
    """Verifies graceful handling of invalid experience levels, goals, and nonexistent repo IDs."""
    db = SessionLocal()
    try:
        repo_id = learning_test_repo["repo_id"]

        # Nonexistent repository
        with pytest.raises(ValueError):
            LearningService.generate_learning_path(
                db, 999999, LearningPathGenerateInput(experience_level="beginner")
            )

        # Normalization of invalid level and goal
        inp = LearningPathGenerateInput(
            experience_level="super_expert_invalid",
            learning_goal="random_unknown_goal",
            daily_time_minutes=999,
        )
        res = LearningService.generate_learning_path(db, repo_id, inp)
        assert res.experience_level == "beginner"  # normalized
        assert res.learning_goal == "complete"    # normalized
        assert res.daily_time_minutes == 30       # normalized
    finally:
        db.close()


def test_lesson_completion_and_progress_recalculation(learning_test_repo):
    """Verifies marking lessons as complete/incomplete and progress percentage calculation."""
    db = SessionLocal()
    try:
        repo_id = learning_test_repo["repo_id"]
        inp = LearningPathGenerateInput(experience_level="beginner", learning_goal="complete")
        path_res = LearningService.generate_learning_path(db, repo_id, inp)

        first_lesson_id = path_res.modules[0].lessons[0].id

        # 1. Complete lesson 1
        updated = LearningService.complete_lesson(db, path_res.id, first_lesson_id, is_completed=True)
        assert updated.is_completed is True
        assert updated.completed_at is not None

        # Verify progress summary
        prog = LearningService.get_progress_summary(db, path_res.id)
        assert prog.completed_lessons == 1
        assert prog.progress_percent > 0.0

        # 2. Toggle back to incomplete
        updated_rev = LearningService.complete_lesson(db, path_res.id, first_lesson_id, is_completed=False)
        assert updated_rev.is_completed is False
        prog_rev = LearningService.get_progress_summary(db, path_res.id)
        assert prog_rev.completed_lessons == 0
        assert prog_rev.progress_percent == 0.0
    finally:
        db.close()


def test_quiz_answer_validation_and_scoring(learning_test_repo):
    """Verifies quiz grading, score calculation, pass criteria, and auto-completion."""
    db = SessionLocal()
    try:
        repo_id = learning_test_repo["repo_id"]
        inp = LearningPathGenerateInput(experience_level="beginner")
        path_res = LearningService.generate_learning_path(db, repo_id, inp)

        first_lesson_id = path_res.modules[0].lessons[0].id

        quiz_record = db.query(LearningQuiz).filter(LearningQuiz.lesson_id == first_lesson_id).first()
        assert quiz_record is not None
        questions = quiz_record.questions or []
        assert len(questions) > 0

        # Construct all correct answers
        correct_answers = {str(i): q["correct_index"] for i, q in enumerate(questions)}
        res_pass = LearningService.submit_quiz(db, path_res.id, first_lesson_id, correct_answers)

        assert res_pass.score == 100.0
        assert res_pass.passed is True
        assert res_pass.is_lesson_completed is True
        assert res_pass.attempt_count == 1
        assert len(res_pass.questions_with_explanations) == len(questions)
        for item in res_pass.questions_with_explanations:
            assert item["is_correct"] is True
            assert "explanation" in item

        # Construct wrong answers
        wrong_answers = {str(i): (q["correct_index"] + 1) % 4 for i, q in enumerate(questions)}
        res_fail = LearningService.submit_quiz(db, path_res.id, first_lesson_id, wrong_answers)
        assert res_fail.score == 0.0
        assert res_fail.passed is False
        assert res_fail.attempt_count == 2
    finally:
        db.close()


def test_regeneration_behavior(learning_test_repo):
    """Verifies that regenerate=False reuses existing path, while regenerate=True replaces it."""
    db = SessionLocal()
    try:
        repo_id = learning_test_repo["repo_id"]

        inp1 = LearningPathGenerateInput(experience_level="beginner", learning_goal="complete", regenerate=False)
        p1 = LearningService.generate_learning_path(db, repo_id, inp1)

        # Call again with regenerate=False -> same path ID
        inp2 = LearningPathGenerateInput(experience_level="beginner", learning_goal="complete", regenerate=False)
        p2 = LearningService.generate_learning_path(db, repo_id, inp2)
        assert p1.id == p2.id

        # Call with regenerate=True -> fresh path
        inp3 = LearningPathGenerateInput(experience_level="beginner", learning_goal="complete", regenerate=True)
        p3 = LearningService.generate_learning_path(db, repo_id, inp3)
        assert p3.id != p1.id
    finally:
        db.close()


def test_api_endpoints_learning(learning_test_repo):
    """Verifies all Phase 6 REST API endpoints."""
    repo_id = learning_test_repo["repo_id"]

    # 1. Generate learning path via POST
    post_res = client.post(
        f"/api/v1/repositories/{repo_id}/learning-path/generate",
        json={"experience_level": "intermediate", "learning_goal": "complete", "daily_time_minutes": 30},
    )
    assert post_res.status_code == 200
    data = post_res.json()
    path_id = data["id"]
    assert data["repository_id"] == repo_id
    assert len(data["modules"]) >= 1

    first_lesson_id = data["modules"][0]["lessons"][0]["id"]

    # 2. Get active learning path via GET
    get_res = client.get(f"/api/v1/repositories/{repo_id}/learning-path")
    assert get_res.status_code == 200
    assert get_res.json()["id"] == path_id

    # 3. Get learning path by ID
    by_id_res = client.get(f"/api/v1/learning-paths/{path_id}")
    assert by_id_res.status_code == 200
    assert by_id_res.json()["id"] == path_id

    # 4. Get lesson detail
    les_res = client.get(f"/api/v1/learning-paths/{path_id}/lessons/{first_lesson_id}")
    assert les_res.status_code == 200
    assert les_res.json()["id"] == first_lesson_id

    # 5. Complete lesson
    comp_res = client.post(f"/api/v1/learning-paths/{path_id}/lessons/{first_lesson_id}/complete")
    assert comp_res.status_code == 200
    assert comp_res.json()["is_completed"] is True

    # 6. Submit quiz
    quiz_res = client.post(
        f"/api/v1/learning-paths/{path_id}/lessons/{first_lesson_id}/quiz/submit",
        json={"answers": {"0": 0}},
    )
    assert quiz_res.status_code == 200
    assert "score" in quiz_res.json()

    # 7. Get progress summary
    prog_res = client.get(f"/api/v1/learning-paths/{path_id}/progress")
    assert prog_res.status_code == 200
    assert prog_res.json()["learning_path_id"] == path_id

    # 8. 404 for invalid repository
    res_404 = client.get("/api/v1/repositories/999999/learning-path")
    assert res_404.status_code == 404
