import os
import logging
from pathlib import Path
from typing import List, Dict, Any, Tuple

logger = logging.getLogger(__name__)

# Directory exclusion set
EXCLUDED_DIRECTORIES = {
    ".git",
    "__pycache__",
    ".pytest_cache",
    ".ruff_cache",
    ".mypy_cache",
    ".venv",
    "venv",
    "env",
    "node_modules",
    "dist",
    "build",
    ".idea",
    ".vscode",
    ".egg-info",
}

# Binary file extensions and non-code assets to skip
BINARY_EXTENSIONS = {
    ".pyc", ".pyo", ".pyd",
    ".so", ".dll", ".dylib", ".exe", ".bin",
    ".png", ".jpg", ".jpeg", ".gif", ".ico", ".svg", ".webp",
    ".mp3", ".mp4", ".wav", ".avi", ".mov",
    ".zip", ".tar", ".gz", ".bz2", ".7z", ".rar",
    ".pdf", ".docx", ".xlsx", ".pptx",
    ".sqlite", ".sqlite3", ".db", ".parquet",
    ".whl", ".egg", ".class", ".jar",
    ".lock", ".wasm"
}

# Mapping extensions to human-readable file types
EXTENSION_TYPE_MAP = {
    ".py": "python",
    ".pyi": "python",
    ".md": "markdown",
    ".txt": "text",
    ".rst": "text",
    ".json": "json",
    ".yaml": "yaml",
    ".yml": "yaml",
    ".toml": "toml",
    ".ini": "config",
    ".cfg": "config",
    ".sh": "shell",
    ".bat": "batch",
    ".ps1": "powershell",
    ".sql": "sql",
    ".html": "html",
    ".css": "css",
    ".js": "javascript",
    ".ts": "typescript",
    ".tsx": "typescript-react",
    ".jsx": "javascript-react",
}

# Safety Limits
MAX_SINGLE_FILE_SIZE = 2 * 1024 * 1024  # 2MB max for indexing
MAX_REPO_FILES = 3000                   # Maximum files to register
MAX_TOTAL_REPO_SIZE = 150 * 1024 * 1024 # 150MB total limit

class ScannedFileInfo:
    def __init__(
        self,
        relative_path: str,
        file_name: str,
        file_type: str,
        file_size: int,
        line_count: int,
        is_python: bool
    ):
        self.relative_path = relative_path
        self.file_name = file_name
        self.file_type = file_type
        self.file_size = file_size
        self.line_count = line_count
        self.is_python = is_python

class FileScanner:
    @staticmethod
    def is_safe_path(base_dir: Path, target_path: Path) -> bool:
        """Ensures that target_path is strictly within base_dir (prevents directory traversal)."""
        try:
            base_resolved = base_dir.resolve()
            target_resolved = target_path.resolve()
            return target_resolved.is_relative_to(base_resolved)
        except Exception:
            return False

    @staticmethod
    def count_file_lines(file_path: Path) -> int:
        """Safely counts lines in a text file using utf-8 with fallback."""
        try:
            with open(file_path, "r", encoding="utf-8", errors="replace") as f:
                return sum(1 for _ in f)
        except Exception:
            return 0

    @classmethod
    def scan(cls, repo_root: Path) -> Tuple[List[ScannedFileInfo], int, int]:
        """
        Recursively scans the cloned repository folder.
        Returns:
            (scanned_files, total_files_count, total_lines_count)
        """
        repo_root = repo_root.resolve()
        scanned_files: List[ScannedFileInfo] = []
        total_lines = 0
        total_size = 0

        for root, dirs, files in os.walk(repo_root):
            # Exclude folders in-place to prevent os.walk from recursing into them
            dirs[:] = [
                d for d in dirs
                if d not in EXCLUDED_DIRECTORIES
                and not d.endswith(".egg-info")
                and not d.startswith(".")
            ]

            for file_name in files:
                # Stop if max file count exceeded
                if len(scanned_files) >= MAX_REPO_FILES:
                    logger.warning(f"Reached maximum file scan limit ({MAX_REPO_FILES}). Stopping scan.")
                    break

                # Skip hidden files or files starting with .
                if file_name.startswith(".") and file_name not in {".env.example", ".gitignore"}:
                    continue

                full_path = Path(root) / file_name

                # Path traversal check
                if not cls.is_safe_path(repo_root, full_path):
                    logger.warning(f"Skipping potentially unsafe path: {full_path}")
                    continue

                # Extension check
                ext = full_path.suffix.lower()
                if ext in BINARY_EXTENSIONS:
                    continue

                try:
                    file_size = full_path.stat().st_size
                except OSError:
                    continue

                # Single file size check
                if file_size > MAX_SINGLE_FILE_SIZE:
                    continue

                total_size += file_size
                if total_size > MAX_TOTAL_REPO_SIZE:
                    logger.warning("Repository size exceeded safe limit. Truncating file scan.")
                    break

                # Compute relative path using POSIX forward slashes for cross-platform consistency
                rel_path = full_path.relative_to(repo_root).as_posix()
                file_type = EXTENSION_TYPE_MAP.get(ext, "text" if ext else "unknown")
                is_python = (ext in {".py", ".pyi"})

                line_count = cls.count_file_lines(full_path)
                total_lines += line_count

                scanned_files.append(ScannedFileInfo(
                    relative_path=rel_path,
                    file_name=file_name,
                    file_type=file_type,
                    file_size=file_size,
                    line_count=line_count,
                    is_python=is_python
                ))

        logger.info(f"Scanned {len(scanned_files)} files ({total_lines} total lines) in {repo_root}")
        return scanned_files, len(scanned_files), total_lines
