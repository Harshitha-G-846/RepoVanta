import os
import logging
from pathlib import Path
from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session
from app.models.file import RepositoryFile
from app.models.symbol import CodeSymbol

logger = logging.getLogger(__name__)

# Supported text files to chunk alongside Python
ELIGIBLE_TEXT_EXTENSIONS = {
    ".py", ".pyi", ".md", ".txt", ".rst", ".toml", ".yaml", ".yml", ".json", ".cfg", ".ini"
}

# Maximum lines per text chunk when doing windowed chunking
MAX_CHUNK_LINES = 60
CHUNK_OVERLAP_LINES = 10
MIN_CHUNK_LINES = 3

class CodeChunk:
    def __init__(
        self,
        chunk_id: str,
        repository_id: int,
        file_path: str,
        content: str,
        start_line: int,
        end_line: int,
        chunk_type: str, # "function", "class", "method", "module", "documentation", "config"
        symbol_name: Optional[str] = None,
        language: str = "python"
    ):
        self.chunk_id = chunk_id
        self.repository_id = repository_id
        self.file_path = file_path
        self.content = content
        self.start_line = start_line
        self.end_line = end_line
        self.chunk_type = chunk_type
        self.symbol_name = symbol_name
        self.language = language

    def to_metadata(self) -> Dict[str, Any]:
        return {
            "repository_id": self.repository_id,
            "file_path": self.file_path,
            "start_line": self.start_line,
            "end_line": self.end_line,
            "chunk_type": self.chunk_type,
            "symbol_name": self.symbol_name or "",
            "language": self.language
        }

    def to_embedding_text(self) -> str:
        """Formatted text optimized for semantic embedding."""
        header = f"File: {self.file_path} (Lines {self.start_line}-{self.end_line})"
        if self.symbol_name:
            header += f" [{self.chunk_type.upper()}: {self.symbol_name}]"
        return f"{header}\n\n{self.content}"

class CodeChunker:
    @staticmethod
    def chunk_python_file(
        repo_id: int, 
        file_path: str, 
        lines: List[str], 
        symbols: List[CodeSymbol]
    ) -> List[CodeChunk]:
        """
        Chunks a Python file using AST symbols for logical boundaries.
        Falls back to line windowing for large functions or code outside symbols.
        """
        chunks: List[CodeChunk] = []
        total_lines = len(lines)
        if total_lines == 0:
            return []

        # Sort symbols by start_line
        sorted_symbols = sorted(symbols, key=lambda s: (s.start_line, s.end_line))
        covered_lines = set()

        # 1. Chunk distinct AST symbols (classes, functions, methods)
        for sym in sorted_symbols:
            if sym.symbol_type not in ["class", "function", "method"]:
                continue

            s_start = max(1, sym.start_line)
            s_end = min(total_lines, sym.end_line)
            
            # Extract content lines (1-indexed)
            symbol_lines = lines[s_start - 1 : s_end]
            if len(symbol_lines) < MIN_CHUNK_LINES and not sym.signature:
                continue

            # If symbol is very large, split it with overlap
            if len(symbol_lines) > MAX_CHUNK_LINES:
                for i in range(0, len(symbol_lines), MAX_CHUNK_LINES - CHUNK_OVERLAP_LINES):
                    sub_lines = symbol_lines[i : i + MAX_CHUNK_LINES]
                    if len(sub_lines) < MIN_CHUNK_LINES:
                        continue
                    sub_start = s_start + i
                    sub_end = sub_start + len(sub_lines) - 1
                    content = "".join(sub_lines).strip()
                    if content:
                        chunk_id = f"repo_{repo_id}:{file_path}:{sub_start}_{sub_end}"
                        chunks.append(CodeChunk(
                            chunk_id=chunk_id,
                            repository_id=repo_id,
                            file_path=file_path,
                            content=content,
                            start_line=sub_start,
                            end_line=sub_end,
                            chunk_type=sym.symbol_type,
                            symbol_name=sym.name,
                            language="python"
                        ))
            else:
                content = "".join(symbol_lines).strip()
                if content:
                    chunk_id = f"repo_{repo_id}:{file_path}:{s_start}_{s_end}"
                    chunks.append(CodeChunk(
                        chunk_id=chunk_id,
                        repository_id=repo_id,
                        file_path=file_path,
                        content=content,
                        start_line=s_start,
                        end_line=s_end,
                        chunk_type=sym.symbol_type,
                        symbol_name=sym.name,
                        language="python"
                    ))

            for l in range(s_start, s_end + 1):
                covered_lines.add(l)

        # 2. Chunk module-level header / remaining lines not covered by classes/funcs
        uncovered_start = None
        for line_num in range(1, total_lines + 1):
            if line_num not in covered_lines:
                if uncovered_start is None:
                    uncovered_start = line_num
            else:
                if uncovered_start is not None:
                    CodeChunker._add_windowed_chunks(
                        chunks, repo_id, file_path, lines, uncovered_start, line_num - 1, "module", "python"
                    )
                    uncovered_start = None

        if uncovered_start is not None:
            CodeChunker._add_windowed_chunks(
                chunks, repo_id, file_path, lines, uncovered_start, total_lines, "module", "python"
            )

        return chunks

    @staticmethod
    def chunk_text_file(
        repo_id: int, 
        file_path: str, 
        lines: List[str], 
        chunk_type: str = "documentation", 
        language: str = "text"
    ) -> List[CodeChunk]:
        """Chunks non-Python text files (README.md, requirements.txt, configs) using windowing."""
        chunks: List[CodeChunk] = []
        total_lines = len(lines)
        if total_lines == 0:
            return []

        CodeChunker._add_windowed_chunks(
            chunks, repo_id, file_path, lines, 1, total_lines, chunk_type, language
        )
        return chunks

    @staticmethod
    def _add_windowed_chunks(
        chunks: List[CodeChunk],
        repo_id: int,
        file_path: str,
        lines: List[str],
        start_line: int,
        end_line: int,
        chunk_type: str,
        language: str
    ):
        span_lines = lines[start_line - 1 : end_line]
        if not span_lines:
            return

        stride = MAX_CHUNK_LINES - CHUNK_OVERLAP_LINES
        for i in range(0, len(span_lines), stride):
            sub_lines = span_lines[i : i + MAX_CHUNK_LINES]
            # Strip empty lines check
            text = "".join(sub_lines).strip()
            if not text or len(text) < 15:
                continue

            c_start = start_line + i
            c_end = min(end_line, c_start + len(sub_lines) - 1)
            chunk_id = f"repo_{repo_id}:{file_path}:{c_start}_{c_end}"

            chunks.append(CodeChunk(
                chunk_id=chunk_id,
                repository_id=repo_id,
                file_path=file_path,
                content=text,
                start_line=c_start,
                end_line=c_end,
                chunk_type=chunk_type,
                symbol_name=None,
                language=language
            ))

    @classmethod
    def chunk_repository(
        cls, 
        db: Session, 
        repo_id: int, 
        repo_root: Path
    ) -> List[CodeChunk]:
        """
        Reads eligible files for a completed repository and generates all chunks.
        """
        files = db.query(RepositoryFile).filter(RepositoryFile.repository_id == repo_id).all()
        all_chunks: List[CodeChunk] = []

        for f in files:
            full_path = repo_root / f.file_path
            if not full_path.is_file():
                continue

            ext = full_path.suffix.lower()
            if ext not in ELIGIBLE_TEXT_EXTENSIONS and f.file_name not in ["requirements.txt", "Dockerfile"]:
                continue

            try:
                with open(full_path, "r", encoding="utf-8", errors="replace") as fp:
                    lines = fp.readlines()
            except Exception as e:
                logger.warning(f"Could not read {f.file_path} for chunking: {e}")
                continue

            if f.file_type == "python":
                symbols = db.query(CodeSymbol).filter(CodeSymbol.file_id == f.id).all()
                chunks = cls.chunk_python_file(repo_id, f.file_path, lines, symbols)
            else:
                chunk_type = "documentation" if ext in [".md", ".rst", ".txt"] else "config"
                chunks = cls.chunk_text_file(repo_id, f.file_path, lines, chunk_type=chunk_type, language=f.file_type)

            all_chunks.extend(chunks)

        logger.info(f"Generated {len(all_chunks)} code chunks for repository {repo_id}")
        return all_chunks
