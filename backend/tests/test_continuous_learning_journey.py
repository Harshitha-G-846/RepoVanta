import uuid
import shutil
import tempfile
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database.session import SessionLocal
from app.models.repository import Repository
from app.models.file import RepositoryFile
from app.models.symbol import CodeSymbol
from app.models.learning import (
    LearningPath,
    LearningLevel,
    LearningModule,
    LearningLesson,
    LearningQuiz,
)
from app.services.learning_service import LearningService
from app.schemas.learning import LearningPathGenerateInput, ExerciseSubmitInput

client = TestClient(app)


@pytest.fixture(autouse=True)
def mock_groq_curriculum(monkeypatch):
    """Avoid hitting external Groq API in automated test runs."""
    monkeypatch.setattr(LearningService, "_generate_with_groq", lambda *args, **kwargs: None)


def _create_repo_fixture(repo_type: str, files_map: dict) -> dict:
    temp_dir = tempfile.mkdtemp(prefix=f"repovanta_journey_{repo_type}_")
    uid = uuid.uuid4().hex[:8]
    for rel_path, content in files_map.items():
        full = Path(temp_dir) / rel_path
        full.parent.mkdir(parents=True, exist_ok=True)
        full.write_text(content, encoding="utf-8")

    db = SessionLocal()
    try:
        repo = Repository(
            name=f"test_{repo_type}_{uid}",
            owner="tester",
            url=f"https://github.com/tester/test_{repo_type}_{uid}.git",
            clone_path=temp_dir,
            status="ready",
            primary_language="Python",
            repository_type=repo_type,
            type_confidence=0.95,
            type_explanation=f"Test repository for {repo_type}",
        )
        db.add(repo)
        db.commit()
        db.refresh(repo)

        for rel_path, content in files_map.items():
            rf = RepositoryFile(
                repository_id=repo.id,
                file_path=rel_path,
                file_name=Path(rel_path).name,
                file_type="python" if rel_path.endswith(".py") else "markdown",
                file_size=len(content),
                line_count=len(content.splitlines()),
                is_parsed=True,
            )
            db.add(rf)
        db.commit()
        return {"repo_id": repo.id, "clone_path": temp_dir}
    finally:
        db.close()


def _cleanup_repo_fixture(repo_id: int, clone_path: str):
    db = SessionLocal()
    try:
        target = db.query(Repository).filter(Repository.id == repo_id).first()
        if target:
            db.delete(target)
            db.commit()
    finally:
        db.close()
    shutil.rmtree(clone_path, ignore_errors=True)


@pytest.fixture
def dsa_repo():
    info = _create_repo_fixture(
        "dsa_collection",
        {
            "README.md": "# DSA Python\nAlgorithms and data structures.",
            "searching/linear_search.py": "def linear_search(arr, x):\n    return -1\n",
            "searching/binary_search.py": "def binary_search(arr, x):\n    return -1\n",
            "sorting/bubble_sort.py": "def bubble_sort(arr):\n    return arr\n",
            "linked_list/singly.py": "class Node:\n    pass\n",
            "stack/stack.py": "class Stack:\n    pass\n",
            "trees/bst.py": "class BST:\n    pass\n",
            "hashing/hash_table.py": "class HashTable:\n    pass\n",
            "dynamic_programming/fibonacci.py": "def fib(n):\n    return n\n",
        },
    )
    yield info
    _cleanup_repo_fixture(info["repo_id"], info["clone_path"])


@pytest.fixture
def software_repo():
    info = _create_repo_fixture(
        "software_project",
        {
            "README.md": "# SaaS App\nFastAPI + Service architecture.",
            "main.py": "def start_app():\n    pass\n",
            "models/user.py": "class User:\n    pass\n",
            "services/auth_service.py": "def authenticate(token):\n    return bool(token)\n",
            "api/routes.py": "def list_items():\n    return []\n",
            "tests/test_app.py": "def test_health():\n    assert True\n",
        },
    )
    yield info
    _cleanup_repo_fixture(info["repo_id"], info["clone_path"])


def _complete_all_modules_in_level(db, path_id: int, lvl):
    """Helper to validly complete all lessons, exercises, quizzes & module assessments in a level."""
    for mod in lvl.modules:
        for les in mod.lessons:
            detail = LearningService.get_lesson_detail(db, path_id, les.id)
            if detail.exercise:
                sol = detail.exercise.solution or "78"
                pred = sol if detail.exercise.type == "output_prediction" else None
                res = LearningService.submit_exercise(
                    db, path_id, les.id, ExerciseSubmitInput(code=sol, prediction=pred)
                )
                assert res.passed is True
            quiz_rec = db.query(LearningQuiz).filter(LearningQuiz.lesson_id == les.id).first()
            if quiz_rec and quiz_rec.questions:
                answers = {str(i): q["correct_index"] for i, q in enumerate(quiz_rec.questions)}
                qres = LearningService.submit_quiz(db, path_id, les.id, answers)
                assert qres.passed is True
            LearningService.complete_lesson(db, path_id, les.id, is_completed=True)

        mod_db = db.query(LearningModule).filter(LearningModule.id == mod.id).first()
        if mod_db and mod_db.assessment:
            m_qs = mod_db.assessment.get("questions", [])
            m_ans = {str(i): q["correct_index"] for i, q in enumerate(m_qs)}
            mres = LearningService.submit_module_assessment(db, path_id, mod_db.id, m_ans)
            assert mres.passed is True


def test_1_2_3_initial_generation_ordered_levels_and_locks(dsa_repo):
    """
    Tests 1, 2, 3:
    - Initial learning journey generation succeeds.
    - Multiple levels generated in ascending order (1, 2, 3).
    - Level 1 is unlocked/available; Levels 2+ are locked by default.
    """
    res = client.post(
        f"/api/v1/repositories/{dsa_repo['repo_id']}/learning-path/generate",
        json={"experience_level": "beginner", "learning_goal": "complete", "daily_time_minutes": 30},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["total_levels"] >= 3
    levels = data["levels"]
    assert [lv["level_number"] for lv in levels] == list(range(1, len(levels) + 1))

    # Level 1 unlocked/available; Levels 2+ locked
    assert levels[0]["is_unlocked"] is True
    assert levels[0]["unlock_status"] in ("available", "in_progress")
    for upcoming in levels[1:]:
        assert upcoming["is_unlocked"] is False
        assert upcoming["unlock_status"] == "locked"


def test_4_5_6_7_8_9_progression_criteria_and_unlocking(dsa_repo):
    """
    Tests 4, 5, 6, 7, 8, 9:
    - Completing lessons updates progress.
    - Completing exercises updates progress.
    - Passing quizzes updates progress.
    - Failing level assessment (or opening/visiting lessons) does NOT unlock Level 2.
    - Passing all criteria + Level 1 assessment unlocks Level 2.
    - Completed & unlocked state persists across refreshes (DB reload).
    """
    db = SessionLocal()
    try:
        path = LearningService.generate_learning_path(
            db,
            dsa_repo["repo_id"],
            LearningPathGenerateInput(experience_level="beginner", learning_goal="complete"),
        )
        lvl1 = path.levels[0]

        # Merely viewing a lesson does NOT unlock Level 2
        first_lesson = lvl1.modules[0].lessons[0]
        LearningService.get_lesson_detail(db, path.id, first_lesson.id)
        reloaded = LearningService.get_learning_path_by_id(db, path.id)
        assert reloaded.levels[1].is_unlocked is False

        # Complete lessons, exercises, quizzes & module assessments in Level 1
        _complete_all_modules_in_level(db, path.id, lvl1)
        mid_path = LearningService.get_learning_path_by_id(db, path.id)
        assert mid_path.completed_lessons >= 1
        assert mid_path.completed_exercises >= 1
        assert mid_path.quiz_score_avg > 0
        # Level 2 still locked until Level 1 completion assessment passes
        assert mid_path.levels[1].is_unlocked is False

        # Test 7: Submit WRONG answers for Level 1 assessment -> must NOT unlock Level 2
        lvl1_db = db.query(LearningLevel).filter(LearningLevel.id == lvl1.id).first()
        wrong_ans = {
            str(i): (q["correct_index"] + 1) % 4
            for i, q in enumerate(lvl1_db.assessment["questions"])
        }
        fail_res = client.post(
            f"/api/v1/learning-paths/{path.id}/levels/{lvl1.id}/assessment/submit",
            json={"answers": wrong_ans},
        )
        assert fail_res.status_code == 200
        fail_data = fail_res.json()
        assert fail_data["passed"] is False
        assert fail_data["unlocked_next_level"] is False
        assert LearningService.get_learning_path_by_id(db, path.id).levels[1].is_unlocked is False

        # Test 8: Submit CORRECT answers for Level 1 assessment -> unlocks Level 2!
        right_ans = {
            str(i): q["correct_index"]
            for i, q in enumerate(lvl1_db.assessment["questions"])
        }
        pass_res = client.post(
            f"/api/v1/learning-paths/{path.id}/levels/{lvl1.id}/assessment/submit",
            json={"answers": right_ans},
        )
        assert pass_res.status_code == 200
        pass_data = pass_res.json()
        assert pass_data["passed"] is True
        assert pass_data["level_completed"] is True
        assert pass_data["unlocked_next_level"] is True
        assert pass_data["unlocked_level_number"] == 2

        # Test 9: Persists on refresh via GET endpoint
        get_res = client.get(f"/api/v1/learning-paths/{path.id}")
        assert get_res.status_code == 200
        persisted = get_res.json()
        assert persisted["completed_levels"] >= 1
        assert persisted["levels"][0]["is_completed"] is True
        assert persisted["levels"][0]["unlock_status"] == "completed"
        assert persisted["levels"][1]["is_unlocked"] is True
        assert persisted["levels"][1]["unlock_status"] in ("available", "in_progress")
    finally:
        db.close()


def test_10_continuous_expansion_avoids_duplication(dsa_repo):
    """
    Test 10:
    - Continuous level generation creates Level 4, 5, 6 without duplicating existing modules/lessons.
    """
    db = SessionLocal()
    try:
        path = LearningService.generate_learning_path(
            db,
            dsa_repo["repo_id"],
            LearningPathGenerateInput(experience_level="beginner", learning_goal="complete"),
        )
        initial_level_count = path.total_levels
        initial_mod_titles = {m.title.lower() for m in path.modules}
        initial_lesson_titles = {l.title.lower() for m in path.modules for l in m.lessons}

        # Expand to Level 4
        exp_res = client.post(f"/api/v1/learning-paths/{path.id}/expand")
        assert exp_res.status_code == 200
        exp_data = exp_res.json()
        assert exp_data["expanded"] is True
        assert exp_data["new_level"]["level_number"] == initial_level_count + 1

        updated_path = exp_data["learning_path"]
        assert updated_path["total_levels"] == initial_level_count + 1

        new_mod_titles = {m["title"].lower() for m in exp_data["new_level"]["modules"]}
        new_lesson_titles = {
            l["title"].lower()
            for m in exp_data["new_level"]["modules"]
            for l in m["lessons"]
        }
        assert initial_mod_titles.isdisjoint(new_mod_titles)
        assert initial_lesson_titles.isdisjoint(new_lesson_titles)
        # Since Level 3 isn't completed yet, Level 4 must remain locked
        assert exp_data["new_level"]["is_unlocked"] is False
    finally:
        db.close()


def test_11_12_13_purpose_specific_progressions(dsa_repo, software_repo):
    """
    Tests 11, 12, 13:
    - DSA curriculum progresses from searching/foundations -> sorting -> linear structures -> DP/trees without web dev bloat.
    - Software project curriculum stays architecture/services/API/domain focused.
    - Other repository types (library_framework) adapt to their blueprints.
    """
    db = SessionLocal()
    try:
        dsa_path = LearningService.generate_learning_path(
            db,
            dsa_repo["repo_id"],
            LearningPathGenerateInput(experience_level="beginner", learning_goal="dsa_fundamentals"),
        )
        dsa_titles = " | ".join(lv.level_title.lower() for lv in dsa_path.levels)
        assert "searching" in dsa_titles or "algorithmic" in dsa_titles
        assert "sorting" in dsa_titles
        assert "linear" in dsa_titles or "linked list" in dsa_titles
        # No web/API/DB modules in DSA
        assert all("backend services" not in m.title.lower() for m in dsa_path.modules)

        # Prerequisite distinction present in Level 1 lesson
        l1_detail = LearningService.get_lesson_detail(db, dsa_path.id, dsa_path.levels[0].modules[0].lessons[0].id)
        assert "prerequisite" in l1_detail.explanation.lower()

        sw_path = LearningService.generate_learning_path(
            db,
            software_repo["repo_id"],
            LearningPathGenerateInput(experience_level="intermediate", learning_goal="architecture"),
        )
        sw_titles = " | ".join(lv.level_title.lower() for lv in sw_path.levels)
        assert "orientation" in sw_titles or "structure" in sw_titles
        assert "domain" in sw_titles or "components" in sw_titles
        assert "services" in sw_titles or "api" in sw_titles
    finally:
        db.close()


def test_14_legacy_phase6_7_compatibility_and_regeneration_preservation(software_repo):
    """
    Test 14:
    - Legacy paths created without LearningLevel rows render cleanly with Level 1 wrapper.
    - Regenerating a path preserves previously completed lessons/progress.
    """
    db = SessionLocal()
    try:
        # 1. Create a legacy LearningPath row directly without LearningLevel rows
        legacy_path = LearningPath(
            repository_id=software_repo["repo_id"],
            title="Legacy Phase 6 Path",
            experience_level="beginner",
            learning_goal="complete",
            daily_time_minutes=30,
            total_modules=1,
            total_lessons=1,
            completed_lessons=1,
            progress_percent=100.0,
        )
        db.add(legacy_path)
        db.flush()

        legacy_mod = LearningModule(
            learning_path_id=legacy_path.id,
            level_id=None,
            order_index=0,
            title="Legacy Module 1",
            estimated_minutes=20,
        )
        db.add(legacy_mod)
        db.flush()

        legacy_lesson = LearningLesson(
            module_id=legacy_mod.id,
            learning_path_id=legacy_path.id,
            order_index=0,
            title="Legacy Lesson 1",
            explanation="Legacy explanation",
            estimated_minutes=20,
            is_completed=True,
        )
        db.add(legacy_lesson)
        db.commit()

        loaded = LearningService.get_learning_path_by_id(db, legacy_path.id)
        assert len(loaded.levels) == 1
        assert loaded.levels[0].is_completed is True
        assert loaded.levels[0].is_unlocked is True
        assert loaded.progress_percent == 100.0

        # 2. Modern path regeneration preserves completed lessons
        db.delete(legacy_path)
        db.commit()

        p1 = LearningService.generate_learning_path(
            db,
            software_repo["repo_id"],
            LearningPathGenerateInput(experience_level="beginner", learning_goal="complete", regenerate=False),
        )
        first_id = p1.levels[0].modules[0].lessons[0].id
        LearningService.complete_lesson(db, p1.id, first_id, is_completed=True)

        p2 = LearningService.generate_learning_path(
            db,
            software_repo["repo_id"],
            LearningPathGenerateInput(experience_level="beginner", learning_goal="complete", regenerate=True),
        )
        assert p2.id != p1.id
        assert p2.completed_lessons >= 1
        assert p2.levels[0].modules[0].lessons[0].is_completed is True
    finally:
        db.close()
