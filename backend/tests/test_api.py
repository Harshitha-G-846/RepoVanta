import pytest
from app.services.repository_service import RepositoryService

def test_parse_github_url_valid():
    owner, name = RepositoryService.parse_github_url("https://github.com/psf/requests")
    assert owner == "psf"
    assert name == "requests"

    owner, name = RepositoryService.parse_github_url("https://github.com/pallets/flask.git")
    assert owner == "pallets"
    assert name == "flask"

    owner, name = RepositoryService.parse_github_url("https://github.com/tiangolo/fastapi/")
    assert owner == "tiangolo"
    assert name == "fastapi"

def test_parse_github_url_invalid():
    with pytest.raises(ValueError):
        RepositoryService.parse_github_url("https://gitlab.com/owner/repo")

    with pytest.raises(ValueError):
        RepositoryService.parse_github_url("invalid-url")

    with pytest.raises(ValueError):
        RepositoryService.parse_github_url("https://github.com/onlyowner")
