import pytest
from pathlib import Path
from app.repository_processing.parser import PythonASTParser
from app.repository_processing.scanner import FileScanner
from app.repository_processing.cloner import GitCloner

def test_ast_parsing_valid_code(tmp_path):
    code_content = '''
import os
from sys import version_info

class DataHandler:
    """Handles data transformations."""
    def __init__(self, name: str):
        self.name = name

    def process(self, items: list, limit: int = 10) -> int:
        """Processes items and returns count."""
        return len(items[:limit])

def standalone_helper(x: int) -> int:
    return x * 2
'''
    test_file = tmp_path / "sample.py"
    test_file.write_text(code_content, encoding="utf-8")

    symbols = PythonASTParser.parse_file(test_file)
    assert len(symbols) > 0

    symbol_names = [s.name for s in symbols]
    assert "os" in symbol_names
    assert "sys.version_info" in symbol_names
    assert "DataHandler" in symbol_names
    assert "DataHandler.__init__" in symbol_names
    assert "DataHandler.process" in symbol_names
    assert "standalone_helper" in symbol_names

    # Check class docstring
    class_sym = next(s for s in symbols if s.name == "DataHandler")
    assert class_sym.symbol_type == "class"
    assert "Handles data transformations" in class_sym.docstring

    # Check function signature
    func_sym = next(s for s in symbols if s.name == "standalone_helper")
    assert func_sym.symbol_type == "function"
    assert "def standalone_helper(x: int) -> int" in func_sym.signature

def test_ast_parsing_syntax_error(tmp_path):
    # Syntax errors must be caught gracefully and return empty list rather than crashing
    bad_code = "def broken_func(:\n    print('error')"
    bad_file = tmp_path / "broken.py"
    bad_file.write_text(bad_code, encoding="utf-8")

    symbols = PythonASTParser.parse_file(bad_file)
    assert symbols == []

def test_path_traversal_prevention(tmp_path):
    base_dir = tmp_path / "repo_root"
    base_dir.mkdir()

    inside_file = base_dir / "safe.py"
    inside_file.write_text("print(1)", encoding="utf-8")

    outside_file = tmp_path / "secret.txt"
    outside_file.write_text("secret", encoding="utf-8")

    # Safe path is inside base_dir
    assert FileScanner.is_safe_path(base_dir, inside_file) is True

    # Path outside base_dir is blocked
    assert FileScanner.is_safe_path(base_dir, outside_file) is False

    # Path traversal with ../ is blocked
    traversal_path = base_dir / ".." / "secret.txt"
    assert FileScanner.is_safe_path(base_dir, traversal_path) is False
