import os
import logging
from pathlib import Path
from typing import Dict, Any, List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.models.repository import Repository
from app.models.file import RepositoryFile
from app.models.symbol import CodeSymbol
from app.database.session import SessionLocal
from app.repository_processing.cloner import GitCloner, delete_cloned_directory
from app.repository_processing.scanner import FileScanner
from app.repository_processing.parser import PythonASTParser

logger = logging.getLogger(__name__)

class RepositoryProcessor:
    @classmethod
    def process(cls, repo_id: int) -> bool:
        """
        Executes end-to-end repository processing:
        1. Status -> 'cloning'
        2. Git clone repository
        3. Status -> 'processing'
        4. Scan and register files in MySQL
        5. Parse Python AST symbols in MySQL
        6. Status -> 'completed'
        """
        db: Session = SessionLocal()
        try:
            repo = db.query(Repository).filter(Repository.id == repo_id).first()
            if not repo:
                logger.error(f"Repository ID {repo_id} not found for processing.")
                return False

            # Step 1: Update status to cloning
            repo.status = "cloning"
            repo.status_message = "Cloning repository from GitHub..."
            db.commit()

            # Step 2: Git Clone
            logger.info(f"Starting clone for repository {repo.owner}/{repo.name} (ID {repo.id})")
            target_dir, default_branch = GitCloner.clone(
                url=repo.url,
                owner=repo.owner,
                name=repo.name,
                repo_id=repo.id
            )

            repo.clone_path = str(target_dir)
            repo.default_branch = default_branch
            repo.status = "processing"
            repo.status_message = "Scanning files and analyzing code structure..."
            db.commit()

            # Step 3: Scan Files
            logger.info(f"Scanning directory: {target_dir}")
            scanned_files, total_file_count, total_line_count = FileScanner.scan(target_dir)

            # Store files in MySQL
            db_files_map: Dict[str, RepositoryFile] = {}
            for s_file in scanned_files:
                file_record = RepositoryFile(
                    repository_id=repo.id,
                    file_path=s_file.relative_path,
                    file_name=s_file.file_name,
                    file_type=s_file.file_type,
                    file_size=s_file.file_size,
                    line_count=s_file.line_count,
                    is_parsed=False
                )
                db.add(file_record)
                db_files_map[s_file.relative_path] = file_record

            db.commit()
            for rec in db_files_map.values():
                db.refresh(rec)

            # Step 4: Python AST Parsing
            logger.info(f"Parsing AST for Python files in repository {repo.id}")
            total_symbols = 0
            symbols_batch: List[CodeSymbol] = []

            for s_file in scanned_files:
                if not s_file.is_python:
                    continue

                full_path = target_dir / s_file.relative_path
                file_record = db_files_map.get(s_file.relative_path)
                if not file_record:
                    continue

                parsed_symbols = PythonASTParser.parse_file(full_path)
                for sym in parsed_symbols:
                    symbols_batch.append(CodeSymbol(
                        repository_id=repo.id,
                        file_id=file_record.id,
                        name=sym.name,
                        symbol_type=sym.symbol_type,
                        start_line=sym.start_line,
                        end_line=sym.end_line,
                        signature=sym.signature,
                        docstring=sym.docstring,
                        parameters=sym.parameters
                    ))

                file_record.is_parsed = True
                total_symbols += len(parsed_symbols)

                # Commit in chunks of 200 symbols to manage memory and performance
                if len(symbols_batch) >= 200:
                    db.bulk_save_objects(symbols_batch)
                    db.commit()
                    symbols_batch.clear()

            if symbols_batch:
                db.bulk_save_objects(symbols_batch)
                db.commit()

            # Step 5: Repository Purpose Classification (Phase 8)
            try:
                from app.repository_processing.classifier import RepositoryClassifier
                RepositoryClassifier.classify_repository(db, repo)
            except Exception as class_err:
                logger.warning(f"Purpose classification notice for repo {repo.id}: {class_err}")

            # Step 6: Mark Completed
            repo.file_count = total_file_count
            repo.total_lines = total_line_count
            repo.status = "completed"
            repo.status_message = f"Successfully processed {total_file_count} files ({total_line_count} lines, {total_symbols} code symbols)."
            db.commit()

            logger.info(f"Repository {repo.owner}/{repo.name} successfully processed (ID {repo.id})")
            return True

        except Exception as e:
            logger.error(f"Error processing repository {repo_id}: {e}", exc_info=True)
            db.rollback()
            try:
                repo = db.query(Repository).filter(Repository.id == repo_id).first()
                if repo:
                    repo.status = "failed"
                    repo.status_message = f"Processing failed: {str(e)}"
                    db.commit()
            except Exception as inner_e:
                logger.error(f"Failed to record failure status: {inner_e}")
            return False
        finally:
            db.close()

    @staticmethod
    def build_tree(db: Session, repo_id: int) -> List[Dict[str, Any]]:
        """
        Builds a hierarchical folder and file tree for the repository explorer.
        """
        files = db.query(RepositoryFile).filter(RepositoryFile.repository_id == repo_id).order_by(RepositoryFile.file_path).all()
        if not files:
            return []

        tree_root: Dict[str, Any] = {}

        for f in files:
            parts = f.file_path.split("/")
            current = tree_root
            for i, part in enumerate(parts):
                is_file = (i == len(parts) - 1)
                if part not in current:
                    current[part] = {
                        "name": part,
                        "path": "/".join(parts[:i + 1]),
                        "type": "file" if is_file else "directory",
                    }
                    if is_file:
                        current[part]["file_id"] = f.id
                        current[part]["file_type"] = f.file_type
                        current[part]["file_size"] = f.file_size
                        current[part]["line_count"] = f.line_count
                    else:
                        current[part]["children"] = {}
                
                if not is_file:
                    current = current[part]["children"]

        def format_node(node_dict: Dict[str, Any]) -> List[Dict[str, Any]]:
            nodes = []
            for item in node_dict.values():
                formatted: Dict[str, Any] = {
                    "name": item["name"],
                    "path": item["path"],
                    "type": item["type"],
                }
                if item["type"] == "directory":
                    formatted["children"] = format_node(item["children"])
                else:
                    formatted["file_id"] = item.get("file_id")
                    formatted["file_type"] = item.get("file_type")
                    formatted["file_size"] = item.get("file_size")
                    formatted["line_count"] = item.get("line_count")
                nodes.append(formatted)

            # Sort directories first, then alphabetically
            nodes.sort(key=lambda x: (0 if x["type"] == "directory" else 1, x["name"].lower()))
            return nodes

        return format_node(tree_root)

    @staticmethod
    def read_file_content(db: Session, repo_id: int, relative_path: str) -> Dict[str, Any]:
        """
        Safely reads file content from the cloned repository.
        Prevents directory traversal and confirms file is within clone_path.
        """
        repo = db.query(Repository).filter(Repository.id == repo_id).first()
        if not repo:
            raise FileNotFoundError("Repository not found.")
        if not repo.clone_path or not Path(repo.clone_path).exists():
            raise FileNotFoundError("Repository source directory is not available on disk.")

        repo_root = Path(repo.clone_path).resolve()
        target_file = (repo_root / relative_path).resolve()

        if not target_file.is_relative_to(repo_root):
            raise PermissionError("Access denied: Path traversal detected.")

        if not target_file.is_file():
            raise FileNotFoundError(f"File not found: {relative_path}")

        try:
            with open(target_file, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()
        except Exception as e:
            raise IOError(f"Could not read file: {e}")

        file_record = db.query(RepositoryFile).filter(
            RepositoryFile.repository_id == repo_id,
            RepositoryFile.file_path == relative_path
        ).first()

        return {
            "repository_id": repo_id,
            "file_id": file_record.id if file_record else None,
            "file_path": relative_path,
            "file_name": target_file.name,
            "file_type": file_record.file_type if file_record else "text",
            "file_size": target_file.stat().st_size,
            "line_count": len(content.splitlines()),
            "content": content
        }

    @staticmethod
    def get_symbols(
        db: Session, 
        repo_id: int, 
        file_path: Optional[str] = None, 
        symbol_type: Optional[str] = None
    ) -> List[CodeSymbol]:
        """Queries extracted code symbols for a repository or specific file."""
        query = db.query(CodeSymbol).filter(CodeSymbol.repository_id == repo_id)
        if file_path:
            file_rec = db.query(RepositoryFile).filter(
                RepositoryFile.repository_id == repo_id,
                RepositoryFile.file_path == file_path
            ).first()
            if file_rec:
                query = query.filter(CodeSymbol.file_id == file_rec.id)
            else:
                return []

        if symbol_type:
            query = query.filter(CodeSymbol.symbol_type == symbol_type)

        return query.order_by(CodeSymbol.start_line).all()
