import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.database.session import SessionLocal
from app.models.repository import Repository
from app.models.file import RepositoryFile
from app.models.symbol import CodeSymbol

client = TestClient(app)

def test_list_repositories_endpoint():
    response = client.get("/api/v1/repositories")
    assert response.status_code == 200
    assert isinstance(response.json(), list)

def test_nonexistent_repository_status():
    response = client.get("/api/v1/repositories/999999/status")
    assert response.status_code == 404

def test_nonexistent_repository_tree():
    response = client.get("/api/v1/repositories/999999/tree")
    assert response.status_code == 404

def test_invalid_import_url():
    response = client.post("/api/v1/repositories", json={"url": "not-a-valid-github-url"})
    assert response.status_code == 400
    assert "Invalid GitHub repository URL" in response.json()["detail"]
