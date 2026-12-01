import logging
from pathlib import Path
from typing import Dict, Any, Optional, Set
from datetime import datetime
from sqlalchemy.orm import Session
from app.database.session import SessionLocal
from app.models.repository import Repository
from app.rag.chunker import CodeChunker
from app.rag.embeddings import EmbeddingService
from app.rag.vector_store import VectorStoreService

logger = logging.getLogger(__name__)

# In-memory tracking for indexing state and concurrency prevention
class IndexingStatusTracker:
    def __init__(self):
        # repo_id -> dict with status, message, chunk_count, updated_at, error
        self._states: Dict[int, Dict[str, Any]] = {}
        self._active_jobs: Set[int] = set()

    def get_status(self, repo_id: int) -> Dict[str, Any]:
        if repo_id in self._states:
            return self._states[repo_id]

        # Check ChromaDB directly if no cached state
        vector_store = VectorStoreService.get_instance()
        chunk_count = vector_store.count(repo_id)
        if chunk_count > 0:
            return {
                "repository_id": repo_id,
                "status": "indexed",
                "message": f"Repository indexed with {chunk_count} code chunks.",
                "chunk_count": chunk_count,
                "error": None,
                "updated_at": datetime.utcnow().isoformat()
            }
        else:
            return {
                "repository_id": repo_id,
                "status": "not_indexed",
                "message": "Repository is ready for AI vector indexing.",
                "chunk_count": 0,
                "error": None,
                "updated_at": datetime.utcnow().isoformat()
            }

    def set_status(
        self, 
        repo_id: int, 
        status: str, 
        message: str, 
        chunk_count: int = 0, 
        error: Optional[str] = None
    ):
        self._states[repo_id] = {
            "repository_id": repo_id,
            "status": status,
            "message": message,
            "chunk_count": chunk_count,
            "error": error,
            "updated_at": datetime.utcnow().isoformat()
        }

    def is_active(self, repo_id: int) -> bool:
        return repo_id in self._active_jobs

    def mark_active(self, repo_id: int):
        self._active_jobs.add(repo_id)

    def mark_inactive(self, repo_id: int):
        self._active_jobs.discard(repo_id)

tracker = IndexingStatusTracker()

class RepositoryIndexer:
    @classmethod
    def index_repository(cls, repo_id: int) -> bool:
        """
        Orchestrates full RAG vector indexing:
        1. Checks concurrency (prevents simultaneous duplicate indexing)
        2. Chunks codebase using logical AST boundaries
        3. Computes dense embeddings in batches with SentenceTransformers
        4. Upserts vectors and metadata into persistent ChromaDB
        5. Updates indexing status tracker and repo.chroma_collection in MySQL
        """
        if tracker.is_active(repo_id):
            logger.warning(f"Indexing already in progress for repository {repo_id}")
            return False

        tracker.mark_active(repo_id)
        tracker.set_status(repo_id, "indexing", "Preparing repository source files for indexing...")

        db: Session = SessionLocal()
        try:
            repo = db.query(Repository).filter(Repository.id == repo_id).first()
            if not repo:
                raise ValueError(f"Repository {repo_id} not found.")

            if not repo.clone_path or not Path(repo.clone_path).exists():
                raise ValueError("Repository source files are not available on disk. Clone may be missing.")

            repo_root = Path(repo.clone_path)

            # Step 1: Chunking
            tracker.set_status(repo_id, "indexing", "Chunking codebase using AST and logical blocks...")
            logger.info(f"Chunking repository {repo_id} at {repo_root}")
            chunks = CodeChunker.chunk_repository(db, repo_id, repo_root)

            if not chunks:
                tracker.set_status(
                    repo_id, 
                    "indexed", 
                    "No eligible code files found to index.", 
                    chunk_count=0
                )
                return True

            # Step 2: Embedding Generation
            tracker.set_status(
                repo_id, 
                "indexing", 
                f"Generating embeddings for {len(chunks)} code chunks with local Sentence Transformers...",
                chunk_count=len(chunks)
            )
            embedding_service = EmbeddingService.get_instance()
            chunk_texts = [c.to_embedding_text() for c in chunks]
            embeddings = embedding_service.embed_documents(chunk_texts, batch_size=32)

            # Step 3: Storing in ChromaDB
            tracker.set_status(
                repo_id, 
                "indexing", 
                f"Saving {len(chunks)} vectors and citation metadata into ChromaDB...",
                chunk_count=len(chunks)
            )
            vector_store = VectorStoreService.get_instance()
            vector_store.add_chunks(repo_id, chunks, embeddings)

            # Step 4: Finalize
            col_name = vector_store.get_collection_name(repo_id)
            repo.chroma_collection = col_name
            db.commit()

            tracker.set_status(
                repo_id, 
                "indexed", 
                f"Successfully indexed {len(chunks)} code chunks with vector embeddings.",
                chunk_count=len(chunks)
            )
            logger.info(f"Repository {repo_id} successfully indexed with {len(chunks)} vectors.")
            return True

        except Exception as e:
            logger.error(f"Error indexing repository {repo_id}: {e}", exc_info=True)
            tracker.set_status(
                repo_id, 
                "failed", 
                f"Indexing failed: {str(e)}", 
                error=str(e)
            )
            return False
        finally:
            tracker.mark_inactive(repo_id)
            db.close()
