import logging
from pathlib import Path
from typing import List, Dict, Any, Optional
import chromadb
from chromadb.config import Settings as ChromaSettings
from app.core.config import settings
from app.rag.chunker import CodeChunk

logger = logging.getLogger(__name__)

class VectorStoreService:
    _instance: Optional["VectorStoreService"] = None

    def __init__(self, chroma_dir: Optional[Path] = None):
        self.chroma_dir = chroma_dir or settings.chroma_abs_path
        self.chroma_dir.mkdir(parents=True, exist_ok=True)
        logger.info(f"Initializing Persistent ChromaDB client at {self.chroma_dir}...")
        self.client = chromadb.PersistentClient(
            path=str(self.chroma_dir),
            settings=ChromaSettings(anonymized_telemetry=False)
        )

    @classmethod
    def get_instance(cls) -> "VectorStoreService":
        if cls._instance is None:
            cls._instance = VectorStoreService()
        return cls._instance

    @staticmethod
    def get_collection_name(repo_id: int) -> str:
        """Generates deterministic collection name for ChromaDB."""
        return f"repovanta_repo_{repo_id}"

    def get_or_create_collection(self, repo_id: int):
        col_name = self.get_collection_name(repo_id)
        # Using cosine distance for normalized embeddings
        return self.client.get_or_create_collection(
            name=col_name,
            metadata={"repository_id": repo_id, "hnsw:space": "cosine"}
        )

    def add_chunks(
        self, 
        repo_id: int, 
        chunks: List[CodeChunk], 
        embeddings: List[List[float]],
        batch_size: int = 100
    ) -> int:
        """
        Upserts code chunks and their precomputed embeddings into ChromaDB.
        Uses deterministic chunk IDs so re-indexing never creates duplicates.
        """
        if not chunks:
            return 0

        collection = self.get_or_create_collection(repo_id)
        total_chunks = len(chunks)

        for i in range(0, total_chunks, batch_size):
            batch_chunks = chunks[i : i + batch_size]
            batch_embeddings = embeddings[i : i + batch_size]

            ids = [c.chunk_id for c in batch_chunks]
            documents = [c.content for c in batch_chunks]
            metadatas = [c.to_metadata() for c in batch_chunks]

            collection.upsert(
                ids=ids,
                documents=documents,
                embeddings=batch_embeddings,
                metadatas=metadatas
            )

        logger.info(f"Successfully upserted {total_chunks} chunks into collection {collection.name}")
        return total_chunks

    def search(
        self, 
        repo_id: int, 
        query_embedding: List[float], 
        top_k: int = 6
    ) -> List[Dict[str, Any]]:
        """
        Performs semantic similarity search restricted to the specified repository.
        Returns list of matched chunks with metadata, content, and similarity distance.
        """
        col_name = self.get_collection_name(repo_id)
        try:
            collection = self.client.get_collection(col_name)
        except Exception:
            logger.warning(f"Collection {col_name} not found. Repository may not be indexed.")
            return []

        if collection.count() == 0:
            return []

        results = collection.query(
            query_embeddings=[query_embedding],
            n_results=min(top_k, collection.count()),
            include=["documents", "metadatas", "distances"]
        )

        matches: List[Dict[str, Any]] = []
        if results and "documents" in results and results["documents"]:
            docs = results["documents"][0]
            metas = results["metadatas"][0] if "metadatas" in results and results["metadatas"] else []
            distances = results["distances"][0] if "distances" in results and results["distances"] else []
            ids = results["ids"][0] if "ids" in results and results["ids"] else []

            for idx in range(len(docs)):
                matches.append({
                    "id": ids[idx] if idx < len(ids) else "",
                    "content": docs[idx],
                    "metadata": metas[idx] if idx < len(metas) else {},
                    "distance": distances[idx] if idx < len(distances) else 1.0,
                })

        return matches

    def count(self, repo_id: int) -> int:
        """Returns the number of indexed chunks for the repository."""
        col_name = self.get_collection_name(repo_id)
        try:
            col = self.client.get_collection(col_name)
            return col.count()
        except Exception:
            return 0

    def delete_collection(self, repo_id: int) -> bool:
        """Deletes the vector collection for a repository."""
        col_name = self.get_collection_name(repo_id)
        try:
            self.client.delete_collection(col_name)
            logger.info(f"Deleted ChromaDB collection: {col_name}")
            return True
        except Exception as e:
            logger.info(f"Collection {col_name} did not exist or could not be deleted: {e}")
            return False
