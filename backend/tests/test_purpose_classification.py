import uuid
import pytest
from unittest.mock import patch
from fastapi.testclient import TestClient

from app.main import app
from app.core.config import settings
from app.database.session import SessionLocal
from app.models.repository import Repository
from app.repository_processing.classifier import (
    RepositoryClassifier,
    CANONICAL_REPOSITORY_TYPES,
)
from app.services.curriculum_synthesizers import CurriculumSynthesizer

client = TestClient(app)


def test_canonical_types_endpoint():
    """Verify GET /api/v1/repositories/canonical-types/list returns all 8 canonical types."""
    res = client.get("/api/v1/repositories/canonical-types/list")
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 8

    for expected in [
        "software_project",
        "dsa_collection",
        "educational_resource",
        "library_framework",
        "documentation",
        "research_dataset",
        "developer_tool",
        "general_other",
    ]:
        assert expected in data
        assert "display_name" in data[expected]
        assert "description" in data[expected]


def test_heuristic_dsa_classification():
    """Verify that a DSA repository structure (like DSA-python) is classified as dsa_collection."""
    intel = {
        "name": "DSA-python",
        "description": "Data structures and algorithms in Python",
        "file_paths": [
            "algorithms/sorting/quick_sort.py",
            "algorithms/sorting/merge_sort.py",
            "data_structures/linked_list/singly_linked_list.py",
            "data_structures/binary_tree/bst.py",
            "data_structures/graph/dijkstra.py",
            "algorithms/dynamic_programming/knapsack.py",
            "README.md",
        ],
        "readme": """
        # Python Data Structures and Algorithms
        A comprehensive collection of data structures, sorting algorithms, graph algorithms,
        and dynamic programming problems implemented in Python with Big-O time and space complexities.
        """,
        "symbols": [
            {"name": "QuickSort", "kind": "class", "file": "algorithms/sorting/quick_sort.py"},
            {"name": "SinglyLinkedList", "kind": "class", "file": "data_structures/linked_list/singly_linked_list.py"},
            {"name": "dijkstra", "kind": "function", "file": "data_structures/graph/dijkstra.py"},
        ],
        "imports": [],
    }

    result = RepositoryClassifier._classify_heuristic(intel)

    assert result["detected_type"] == "dsa_collection"
    assert result["confidence"] >= 0.70
    assert "DSA" in result["explanation"] or "data structure" in result["explanation"].lower() or "algorithm" in result["explanation"].lower()


def test_heuristic_software_project_classification():
    """Verify that a web application structure is classified as software_project."""
    intel = {
        "name": "FullStackPlatform",
        "description": "A fullstack web application",
        "file_paths": [
            "frontend/src/App.tsx",
            "frontend/package.json",
            "backend/app/main.py",
            "backend/app/api/routes.py",
            "backend/app/database/session.py",
            "docker-compose.yml",
            "backend/requirements.txt",
        ],
        "readme": """
        # FullStack Platform
        A web application for repository understanding with a FastAPI backend and React frontend.
        Run docker-compose up to start database and servers.
        """,
        "symbols": [],
        "imports": ["fastapi", "sqlalchemy", "react", "uvicorn"],
    }

    result = RepositoryClassifier._classify_heuristic(intel)

    assert result["detected_type"] == "software_project"
    assert result["confidence"] >= 0.70


def test_heuristic_library_classification():
    """Verify that a Python library structure is classified as library_framework."""
    intel = {
        "name": "my-library",
        "description": "A Python library for data processing",
        "file_paths": [
            "setup.py",
            "pyproject.toml",
            "my_library/__init__.py",
            "my_library/core.py",
            "my_library/utils.py",
            "tests/test_core.py",
        ],
        "readme": """
        # MyLibrary
        A lightweight, composable Python library for data transformations.
        Install via pip install my-library.
        """,
        "symbols": [{"name": "TransformEngine", "kind": "class", "file": "my_library/core.py"}],
        "imports": ["setuptools", "wheel"],
    }

    result = RepositoryClassifier._classify_heuristic(intel)

    assert result["detected_type"] == "library_framework"
    assert result["confidence"] >= 0.50


def test_heuristic_documentation_classification():
    """Verify that a documentation-heavy repository is classified as documentation."""
    intel = {
        "name": "dev-docs",
        "description": "Developer documentation",
        "file_paths": [
            "docs/index.md",
            "docs/getting_started.md",
            "docs/api_reference.md",
            "guides/architecture.md",
            "mkdocs.yml",
            "README.md",
        ],
        "readme": """
        # Developer Documentation and Guides
        Official handbook and documentation pages.
        """,
        "symbols": [],
        "imports": [],
    }

    result = RepositoryClassifier._classify_heuristic(intel)

    assert result["detected_type"] == "documentation"
    assert result["confidence"] >= 0.70


def test_deterministic_fallback_when_groq_fails():
    """Verify that when Groq raises an error, classification falls back smoothly to heuristics."""
    intel = {
        "name": "DSA-python",
        "description": "Data structures and algorithms",
        "file_paths": [
            "sorting/bubble_sort.py",
            "trees/avl.py",
            "data_structures/linked_list.py",
        ],
        "readme": "Algorithms and data structures collection in Python.",
        "symbols": [],
        "imports": [],
    }

    with patch.object(RepositoryClassifier, "_classify_with_groq", side_effect=RuntimeError("Groq service unavailable")):
        with patch.object(settings, "GROQ_API_KEY", "mock-groq-key"):
            result = RepositoryClassifier.classify_from_intelligence(intel)
            assert result["detected_type"] == "dsa_collection"
            assert result["confidence"] > 0.5


def test_dsa_curriculum_synthesis():
    """Verify that DSA curriculum contains algorithm/complexity concepts and NO fake architecture."""
    intel = {
        "repo_name": "DSA-python",
        "primary_language": "Python",
        "files": [
            "sorting/bubble_sort.py",
            "sorting/quick_sort.py",
            "structures/singly_linked_list.py",
            "structures/binary_tree.py",
            "dynamic_programming/fibonacci.py",
        ],
        "classes": [],
        "functions": [],
        "imports": [],
        "readme_summary": "Python algorithms and data structures collection.",
        "clone_root": "",
    }

    curriculum = CurriculumSynthesizer.synthesize(
        intel=intel,
        level="intermediate",
        goal="fundamentals",
        daily_time=30,
        repo_type="dsa_collection",
    )

    assert "modules" in curriculum
    modules = curriculum["modules"]
    assert len(modules) >= 2

    module_titles = [m["title"].lower() for m in modules]
    # Verify absence of web/software architecture modules
    assert not any("backend architecture" in t for t in module_titles)
    assert not any("database & persistence" in t for t in module_titles)
    assert not any("api & services" in t for t in module_titles)

    # Verify DSA topics are present
    assert any("data structure" in t or "algorithm" in t or "sorting" in t or "linked list" in t for t in module_titles)

    # Check lesson contents have explanation
    first_lesson = modules[0]["lessons"][0]
    explanation = first_lesson.get("explanation", "")
    assert len(explanation) > 0


def test_repository_purpose_override_and_api():
    """Verify PUT /api/v1/repositories/{id}/purpose allows user override and persists."""
    db = SessionLocal()
    try:
        repo = Repository(
            name="test_purpose_repo",
            owner="tester",
            url="https://github.com/tester/test_purpose_repo.git",
            clone_path="d:/Project/MiniProject/repos/test_purpose_repo",
            status="ready",
            repository_type="software_project",
            type_confidence=0.85,
            type_explanation="Detected fullstack software project",
        )
        db.add(repo)
        db.commit()
        db.refresh(repo)

        # 1. GET classification
        res = client.get(f"/api/v1/repositories/{repo.id}/classification")
        assert res.status_code == 200
        data = res.json()
        assert data["effective_type"] == "software_project"
        assert data["custom_type"] is None

        # 2. PUT purpose override to dsa_collection
        override_res = client.put(
            f"/api/v1/repositories/{repo.id}/purpose",
            json={"custom_type": "dsa_collection"},
        )
        assert override_res.status_code == 200
        override_data = override_res.json()
        assert override_data["repository_type"] == "software_project"
        assert override_data["custom_type"] == "dsa_collection"
        assert override_data["effective_type"] == "dsa_collection"
        assert override_data["type_display_name"] == "Algorithm & Data Structure Collection"

        # 3. Verify GET reflects custom override
        verify_res = client.get(f"/api/v1/repositories/{repo.id}/classification")
        assert verify_res.status_code == 200
        verify_data = verify_res.json()
        assert verify_data["effective_type"] == "dsa_collection"
        assert verify_data["custom_type"] == "dsa_collection"

        # Clean up
        db.delete(repo)
        db.commit()
    finally:
        db.close()


def test_learning_path_generation_with_purpose_override():
    """Verify that generating a learning path with repository_type override persists purpose and adapts curriculum."""
    db = SessionLocal()
    uid = uuid.uuid4().hex[:8]
    test_url = f"https://github.com/tester/test_dsa_path_repo_{uid}.git"
    try:
        # Clean up any leftover
        db.query(Repository).filter(Repository.name.like("test_dsa_path%")).delete(synchronize_session=False)
        db.commit()

        repo = Repository(
            name=f"test_dsa_path_{uid}",
            owner="tester",
            url=test_url,
            clone_path=f"d:/Project/MiniProject/repos/test_dsa_path_{uid}",
            status="ready",
            repository_type="software_project",  # Initially software
            type_confidence=0.80,
            type_explanation="Initial software project classification",
        )
        db.add(repo)
        db.commit()
        db.refresh(repo)

        # Generate learning path explicitly requesting dsa_collection
        from app.services.learning_service import LearningService
        from app.schemas.learning import LearningPathGenerateInput

        input_data = LearningPathGenerateInput(
            experience_level="intermediate",
            learning_goal="fundamentals",
            daily_time_minutes=30,
            repository_type="dsa_collection",
        )

        with patch.object(LearningService, "_generate_with_groq", return_value=None):
            path_response = LearningService.generate_learning_path(db, repo.id, input_data)

            assert path_response.repository_type == "dsa_collection"
            assert path_response.repository_type_display == "Algorithm & Data Structure Collection"
            assert len(path_response.modules) >= 1

            # Verify repository record custom_type is updated
            db.refresh(repo)
            assert repo.custom_type == "dsa_collection"

        # Clean up
        db.delete(repo)
        db.commit()
    finally:
        db.close()

