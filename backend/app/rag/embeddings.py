import logging
from typing import List, Optional
import numpy as np

logger = logging.getLogger(__name__)

DEFAULT_MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"

class EmbeddingService:
    _instance: Optional["EmbeddingService"] = None
    _model = None

    def __init__(self, model_name: str = DEFAULT_MODEL_NAME):
        self.model_name = model_name

    @classmethod
    def get_instance(cls, model_name: str = DEFAULT_MODEL_NAME) -> "EmbeddingService":
        if cls._instance is None:
            cls._instance = EmbeddingService(model_name)
        return cls._instance

    def _load_model(self):
        if self._model is None:
            logger.info(f"Loading local SentenceTransformer model: {self.model_name}...")
            from sentence_transformers import SentenceTransformer
            self._model = SentenceTransformer(self.model_name)
            logger.info("SentenceTransformer model loaded successfully.")
        return self._model

    def embed_documents(self, texts: List[str], batch_size: int = 32) -> List[List[float]]:
        """
        Generates dense vector embeddings for a list of document chunks.
        """
        if not texts:
            return []

        model = self._load_model()
        # Clean empty texts
        cleaned_texts = [t if t.strip() else "empty" for t in texts]
        
        embeddings = model.encode(
            cleaned_texts,
            batch_size=batch_size,
            show_progress_bar=False,
            convert_to_numpy=True,
            normalize_embeddings=True
        )
        return embeddings.tolist()

    def embed_query(self, query: str) -> List[float]:
        """
        Generates a vector embedding for a single user query.
        """
        cleaned_query = query.strip() if query.strip() else "codebase query"
        model = self._load_model()
        embedding = model.encode(
            cleaned_query,
            show_progress_bar=False,
            convert_to_numpy=True,
            normalize_embeddings=True
        )
        return embedding.tolist()
