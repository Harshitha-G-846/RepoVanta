import pytest
from unittest.mock import MagicMock, patch
from pathlib import Path
from app.rag.chunker import CodeChunker, CodeChunk
from app.rag.embeddings import EmbeddingService
from app.rag.vector_store import VectorStoreService
from app.rag.retriever import RAGRetriever, RetrievedContextItem
from app.rag.answer_generator import AnswerGenerator
from app.models.symbol import CodeSymbol

def test_chunking_python_file():
    code = """import os
import sys

class Worker:
    def __init__(self, name: str):
        self.name = name

    def execute(self, task: str) -> bool:
        print(f"Running {task}")
        return True

def standalone_func():
    return 42
"""
    lines = [l + "\n" for l in code.split("\n")]
    symbols = [
        CodeSymbol(id=1, repository_id=1, file_id=1, name="Worker", symbol_type="class", start_line=4, end_line=11),
        CodeSymbol(id=2, repository_id=1, file_id=1, name="Worker.__init__", symbol_type="method", start_line=5, end_line=6),
        CodeSymbol(id=3, repository_id=1, file_id=1, name="Worker.execute", symbol_type="method", start_line=8, end_line=10),
        CodeSymbol(id=4, repository_id=1, file_id=1, name="standalone_func", symbol_type="function", start_line=12, end_line=13),
    ]

    chunks = CodeChunker.chunk_python_file(
        repo_id=1,
        file_path="src/worker.py",
        lines=lines,
        symbols=symbols
    )

    assert len(chunks) > 0
    # Every chunk has valid file path and line numbers
    for c in chunks:
        assert c.repository_id == 1
        assert c.file_path == "src/worker.py"
        assert c.start_line >= 1
        assert c.end_line >= c.start_line
        assert len(c.content.strip()) > 0

    chunk_ids = [c.chunk_id for c in chunks]
    # Check deterministic chunk IDs
    assert len(chunk_ids) == len(set(chunk_ids))

def test_chunking_empty_file():
    chunks = CodeChunker.chunk_python_file(repo_id=1, file_path="empty.py", lines=[], symbols=[])
    assert chunks == []

def test_vector_store_operations(tmp_path):
    store = VectorStoreService(chroma_dir=tmp_path / "chroma")
    repo_id = 9999

    c1 = CodeChunk(
        chunk_id="c1",
        repository_id=repo_id,
        file_path="src/app.py",
        content="def start_server(): pass",
        start_line=1,
        end_line=5,
        chunk_type="function",
        symbol_name="start_server",
        language="python"
    )
    c2 = CodeChunk(
        chunk_id="c2",
        repository_id=repo_id,
        file_path="src/auth.py",
        content="class AuthManager: pass",
        start_line=10,
        end_line=20,
        chunk_type="class",
        symbol_name="AuthManager",
        language="python"
    )

    dummy_emb1 = [0.1] * 384
    dummy_emb2 = [0.2] * 384

    # Upsert
    added = store.add_chunks(repo_id, [c1, c2], [dummy_emb1, dummy_emb2])
    assert added == 2
    assert store.count(repo_id) == 2

    # Query
    results = store.search(repo_id, dummy_emb1, top_k=2)
    assert len(results) == 2
    assert results[0]["metadata"]["repository_id"] == repo_id

    # Repository isolation check: search different repo returns empty
    other_results = store.search(8888, dummy_emb1, top_k=2)
    assert len(other_results) == 0

    # Clean up collection
    deleted = store.delete_collection(repo_id)
    assert deleted is True
    assert store.count(repo_id) == 0

def test_answer_generator_missing_api_key():
    with patch("app.rag.answer_generator.settings.GROQ_API_KEY", ""):
        items = [
            RetrievedContextItem(
                file_path="app.py",
                start_line=1,
                end_line=10,
                content="def init(): pass",
                chunk_type="function",
                symbol_name="init"
            )
        ]
        answer, citations = AnswerGenerator.generate_answer(
            question="Where is init?",
            retrieved_items=items,
            repo_name="test/repo"
        )
        assert "Groq API Key Required" in answer
        assert len(citations) == 1
        assert citations[0]["file_path"] == "app.py"

def test_answer_generator_insufficient_context():
    with patch("app.rag.answer_generator.settings.GROQ_API_KEY", "dummy_key"):
        answer, citations = AnswerGenerator.generate_answer(
            question="How does auth work?",
            retrieved_items=[],
            repo_name="test/repo"
        )
        assert "No relevant code chunks were found" in answer
        assert citations == []

def test_answer_generator_with_mocked_groq():
    mock_choice = MagicMock()
    mock_choice.message.content = "Authentication is implemented in `src/auth.py:10-20` using `AuthManager`."
    mock_completion = MagicMock()
    mock_completion.choices = [mock_choice]

    with patch("app.rag.answer_generator.settings.GROQ_API_KEY", "gsk_test_mock_key"), \
         patch("groq.Groq") as mock_groq_class:
        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = mock_completion
        mock_groq_class.return_value = mock_client

        items = [
            RetrievedContextItem(
                file_path="src/auth.py",
                start_line=10,
                end_line=20,
                content="class AuthManager:\n    def verify(self): pass",
                chunk_type="class",
                symbol_name="AuthManager"
            )
        ]

        answer, citations = AnswerGenerator.generate_answer(
            question="Where is authentication handled?",
            retrieved_items=items,
            repo_name="test/repo"
        )

        assert "Authentication is implemented" in answer
        assert len(citations) == 1
        assert citations[0]["file_path"] == "src/auth.py"
        assert citations[0]["start_line"] == 10
        assert citations[0]["end_line"] == 20
