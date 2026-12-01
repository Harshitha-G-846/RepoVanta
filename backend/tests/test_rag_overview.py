import pytest
from unittest.mock import MagicMock, patch
from pathlib import Path
from app.rag.overview_service import RepositoryOverviewService, QueryIntent, classify_query_intent
from app.rag.retriever import RAGRetriever, RetrievedContextItem
from app.rag.answer_generator import AnswerGenerator
from app.models.repository import Repository
from app.models.file import RepositoryFile
from app.models.symbol import CodeSymbol

@pytest.fixture
def mock_dsa_repo(tmp_path):
    """Creates a temporary DSA repository on disk with mock files and structure."""
    repo_dir = tmp_path / "DSA-python"
    repo_dir.mkdir(parents=True, exist_ok=True)

    # Create README
    readme_content = "# DSA in Python\nA collection of data structures and algorithms implemented in Python."
    (repo_dir / "README.md").write_text(readme_content, encoding="utf-8")

    # Create searching
    searching_dir = repo_dir / "searching"
    searching_dir.mkdir()
    (searching_dir / "binary_search.py").write_text(
        "def binary_search(arr, target):\n    low, high = 0, len(arr) - 1\n    while low <= high:\n        mid = (low + high) // 2\n        if arr[mid] == target:\n            return mid\n        elif arr[mid] < target:\n            low = mid + 1\n        else:\n            high = mid - 1\n    return -1\n",
        encoding="utf-8"
    )
    (searching_dir / "linear_search.py").write_text(
        "def linear_search(arr, target):\n    for i, val in enumerate(arr):\n        if val == target:\n            return i\n    return -1\n",
        encoding="utf-8"
    )

    # Create sorting
    sorting_dir = repo_dir / "sorting"
    sorting_dir.mkdir()
    (sorting_dir / "bubble_sort.py").write_text(
        "def bubble_sort(arr):\n    n = len(arr)\n    for i in range(n):\n        for j in range(0, n - i - 1):\n            if arr[j] > arr[j + 1]:\n                arr[j], arr[j + 1] = arr[j + 1], arr[j]\n    return arr\n",
        encoding="utf-8"
    )

    # Create linked_list
    ll_dir = repo_dir / "linked_list"
    ll_dir.mkdir()
    (ll_dir / "singly_linked_list.py").write_text(
        "class Node:\n    def __init__(self, data):\n        self.data = data\n        self.next = None\n\nclass LinkedList:\n    def __init__(self):\n        self.head = None\n",
        encoding="utf-8"
    )

    # Create dynamic_programming
    dp_dir = repo_dir / "dynamic_programming"
    dp_dir.mkdir()
    (dp_dir / "fibonacci.py").write_text(
        "def fib_memo(n, memo={}):\n    if n in memo:\n        return memo[n]\n    if n <= 1:\n        return n\n    memo[n] = fib_memo(n - 1, memo) + fib_memo(n - 2, memo)\n    return memo[n]\n",
        encoding="utf-8"
    )

    repo = Repository(
        id=152,
        name="DSA-python",
        owner="nbharathik",
        url="https://github.com/nbharathik/DSA-python",
        clone_path=str(repo_dir),
        repository_type="dsa_collection",
        type_confidence=0.95,
        type_explanation="Collection of algorithm and data structure implementations",
        chroma_collection=None,
    )
    return repo, repo_dir

@pytest.fixture
def mock_db_with_files(mock_dsa_repo):
    repo, repo_dir = mock_dsa_repo
    files = [
        RepositoryFile(id=1, repository_id=repo.id, file_path="README.md", file_name="README.md", line_count=2),
        RepositoryFile(id=2, repository_id=repo.id, file_path="searching/binary_search.py", file_name="binary_search.py", line_count=13),
        RepositoryFile(id=3, repository_id=repo.id, file_path="searching/linear_search.py", file_name="linear_search.py", line_count=6),
        RepositoryFile(id=4, repository_id=repo.id, file_path="sorting/bubble_sort.py", file_name="bubble_sort.py", line_count=8),
        RepositoryFile(id=5, repository_id=repo.id, file_path="linked_list/singly_linked_list.py", file_name="singly_linked_list.py", line_count=8),
        RepositoryFile(id=6, repository_id=repo.id, file_path="dynamic_programming/fibonacci.py", file_name="fibonacci.py", line_count=8),
    ]
    symbols = [
        CodeSymbol(id=1, repository_id=repo.id, file_id=2, name="binary_search", symbol_type="function", start_line=1, end_line=12),
        CodeSymbol(id=2, repository_id=repo.id, file_id=3, name="linear_search", symbol_type="function", start_line=1, end_line=5),
        CodeSymbol(id=3, repository_id=repo.id, file_id=4, name="bubble_sort", symbol_type="function", start_line=1, end_line=7),
        CodeSymbol(id=4, repository_id=repo.id, file_id=5, name="LinkedList", symbol_type="class", start_line=5, end_line=8),
        CodeSymbol(id=5, repository_id=repo.id, file_id=6, name="fib_memo", symbol_type="function", start_line=1, end_line=7),
    ]

    mock_db = MagicMock()

    def mock_query(model):
        query_mock = MagicMock()
        if model == RepositoryFile:
            query_mock.filter.return_value.order_by.return_value.all.return_value = files
            query_mock.filter.return_value.all.return_value = files
            query_mock.filter.return_value.limit.return_value.all.return_value = files
            query_mock.filter.return_value.first.side_effect = lambda: files[0]
        elif model == CodeSymbol:
            query_mock.filter.return_value.order_by.return_value.all.return_value = symbols
            query_mock.filter.return_value.all.return_value = symbols
            query_mock.filter.return_value.limit.return_value.all.return_value = symbols
            query_mock.filter.return_value.first.side_effect = lambda: symbols[0]
        else:
            query_mock.filter.return_value.order_by.return_value.first.return_value = None
            query_mock.filter.return_value.first.return_value = None
            query_mock.filter.return_value.all.return_value = []
        return query_mock

    mock_db.query.side_effect = mock_query
    return mock_db, repo, files, symbols


# ---------------------------------------------------------------------------
# Test 1: Broad question ("Where should I start learning DSA?")
# ---------------------------------------------------------------------------
def test_broad_learning_sequence_intent_and_overview(mock_db_with_files):
    db, repo, files, symbols = mock_db_with_files

    question = "From where should I start to learn DSA in Python?"
    intent = classify_query_intent(question)
    assert intent == QueryIntent.LEARNING_SEQUENCE

    inventory = RepositoryOverviewService.get_repository_inventory(db, repo)
    topics = inventory["topic_groups"]
    assert "searching" in topics
    assert "sorting" in topics
    assert "linked_list" in topics
    assert "dynamic_programming" in topics

    context = RepositoryOverviewService.build_overview_context(inventory, intent, question)
    assert "pedagogical learning sequence" in context.lower()
    assert "searching" in context.lower() or "sorting" in context.lower()

    citations = RepositoryOverviewService.get_representative_citations(
        db, repo, inventory, intent, question
    )
    assert len(citations) >= 1
    assert any(c.file_path.startswith("searching/") or c.file_path.startswith("sorting/") for c in citations)
    assert len(citations[0].content) > 0


# ---------------------------------------------------------------------------
# Test 2: Topic question ("Explain searching in this repository")
# ---------------------------------------------------------------------------
def test_topic_presence_and_retrieval(mock_db_with_files):
    db, repo, files, symbols = mock_db_with_files

    question = "What searching algorithms are covered in this repository?"
    intent = classify_query_intent(question)
    assert intent in (QueryIntent.TOPIC_INVENTORY, QueryIntent.LEARNING_SEQUENCE, QueryIntent.GENERAL_OVERVIEW, QueryIntent.SPECIFIC_CODE)

    inventory = RepositoryOverviewService.get_repository_inventory(db, repo)
    searching_topic = inventory["topic_groups"]["searching"]
    assert len(searching_topic) == 2
    fnames = [f["file_name"] for f in searching_topic]
    assert "binary_search.py" in fnames
    assert "linear_search.py" in fnames

    citations = RepositoryOverviewService.get_representative_citations(
        db, repo, inventory, intent, question
    )
    paths = [c.file_path for c in citations]
    assert any("binary_search.py" in p or "linear_search.py" in p for p in paths)


# ---------------------------------------------------------------------------
# Test 3: Specific code question ("Explain the implementation of binary search")
# ---------------------------------------------------------------------------
def test_specific_code_question_fallback(mock_db_with_files):
    db, repo, files, symbols = mock_db_with_files
    retriever = RAGRetriever()

    # Unindexed repo without chroma_collection
    question = "Explain the implementation of binary search in this repository"
    retrieved, intent, overview_context = retriever.retrieve_multi_strategy(
        db=db,
        repo=repo,
        question=question,
        top_k=4
    )

    # Should locate binary_search.py via file/symbol search or representative citations
    assert len(retrieved) > 0
    matched_files = [item.file_path for item in retrieved]
    assert any("binary_search.py" in f for f in matched_files)
    binary_item = next(item for item in retrieved if "binary_search.py" in item.file_path)
    assert "def binary_search" in binary_item.content


# ---------------------------------------------------------------------------
# Test 4: Structure question ("List the topics covered in this repository")
# ---------------------------------------------------------------------------
def test_structure_topic_inventory_question(mock_db_with_files):
    db, repo, files, symbols = mock_db_with_files

    question = "What topics and modules are covered in this repository?"
    intent = classify_query_intent(question)
    assert intent == QueryIntent.TOPIC_INVENTORY

    inventory = RepositoryOverviewService.get_repository_inventory(db, repo)
    context = RepositoryOverviewService.build_overview_context(inventory, intent, question)
    assert "Repository Structure & Available Topics" in context or "REPOSITORY TOPIC INVENTORY" in context
    assert "searching" in context
    assert "sorting" in context
    assert "linked_list" in context
    assert "dynamic_programming" in context


# ---------------------------------------------------------------------------
# Test 5: Missing topic question vs present topic question
# ---------------------------------------------------------------------------
def test_topic_presence_verification(mock_db_with_files):
    db, repo, files, symbols = mock_db_with_files

    inventory = RepositoryOverviewService.get_repository_inventory(db, repo)
    present_topics = inventory["topic_groups"]

    # Dynamic programming is present in the repository
    assert "dynamic_programming" in present_topics

    # Graphs and Trie are NOT present in this mock repo
    assert "graphs" not in present_topics
    assert "graph" not in present_topics
    assert "trie" not in present_topics

    # Context generation should clearly present available topics
    context = RepositoryOverviewService.build_overview_context(
        inventory, QueryIntent.TOPIC_INVENTORY, "Does this repo contain graph algorithms?"
    )
    assert "searching" in context
    assert "sorting" in context


# ---------------------------------------------------------------------------
# Test 6: Unindexed repository answers without blocking error
# ---------------------------------------------------------------------------
def test_unindexed_repository_answers_broad_question(mock_db_with_files):
    db, repo, files, symbols = mock_db_with_files
    retriever = RAGRetriever()

    assert repo.chroma_collection is None  # Unindexed

    retrieved, intent, overview_context = retriever.retrieve_multi_strategy(
        db=db,
        repo=repo,
        question="Where should I start learning DSA?",
        top_k=4
    )

    assert overview_context is not None
    assert len(retrieved) > 0

    mock_choice = MagicMock()
    mock_choice.message.content = "To learn DSA in Python, start with basic searching and sorting before advancing to linked lists and dynamic programming."
    mock_completion = MagicMock(choices=[mock_choice])

    with patch("app.rag.answer_generator.settings.GROQ_API_KEY", "mock_key"), \
         patch("groq.Groq") as mock_groq_class:
        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = mock_completion
        mock_groq_class.return_value = mock_client

        answer, citations = AnswerGenerator.generate_answer(
            question="Where should I start learning DSA?",
            retrieved_items=retrieved,
            repo_name=repo.name,
            overview_context=overview_context,
            intent=intent,
            is_indexed=False
        )

        # Must give useful answer without blocking
        assert "To learn DSA in Python" in answer
        assert len(citations) > 0
        # Non-intrusive reminder for indexing should be appended
        assert "Vector Indexing Available" in answer
        assert "No relevant code chunks were found" not in answer


# ---------------------------------------------------------------------------
# Test 7: Indexed repository with no semantic matches does not claim unindexed
# ---------------------------------------------------------------------------
def test_indexed_repo_no_matches_avoids_false_unindexed_claim():
    with patch("app.rag.answer_generator.settings.GROQ_API_KEY", "mock_key"):
        answer, citations = AnswerGenerator.generate_answer(
            question="Tell me about quantum computing cryptography in this repo",
            retrieved_items=[],
            repo_name="my-repo",
            overview_context=None,
            is_indexed=True  # Truly indexed!
        )

        assert "No relevant code chunks were found" in answer
        # Must NOT claim repository has not been indexed!
        assert "has not yet been indexed" not in answer
        assert "Please click the Index Repository button" not in answer
