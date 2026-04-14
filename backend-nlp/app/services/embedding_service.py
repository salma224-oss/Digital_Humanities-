"""
Embedding Service - Sentence Transformers
Phase 2: Generates embeddings for entities and text
"""

import numpy as np
from typing import List, Optional, Dict, Any
import logging

from sentence_transformers import SentenceTransformer

logger = logging.getLogger(__name__)


class EmbeddingService:
    """
    Embedding service using sentence-transformers.
    
    Uses paraphrase-multilingual-MiniLM-L12-v2 for:
    - Entity embeddings (384 dimensions)
    - Clustering similarity
    - Cross-civilization pattern detection
    """

    def __init__(self, model_name: str = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"):
        self.model_name = model_name
        self.model = None
        self._initialized = False

    def initialize(self) -> None:
        """Load the embedding model."""
        if self._initialized:
            return

        logger.info(f"Loading embedding model: {self.model_name}")
        self.model = SentenceTransformer(self.model_name)
        self._initialized = True
        logger.info("Embedding model loaded successfully")

    async def get_embeddings(self, texts: List[str]) -> np.ndarray:
        """
        Generate embeddings for a list of texts.
        
        Args:
            texts: List of text strings
            
        Returns:
            numpy array of shape (n, 384)
        """
        if not self._initialized:
            self.initialize()

        if not texts:
            return np.array([])

        embeddings = self.model.encode(texts, show_progress_bar=False)
        return embeddings

    async def get_entity_embeddings(self, entities: List[Any]) -> np.ndarray:
        """
        Generate embeddings for entities.
        
        Uses entity name + context as input.
        """
        if not entities:
            return np.array([])

        texts = []
        for e in entities:
            # Combine name and context for richer embedding
            text = f"{e.name}"
            if e.context:
                text += f" - {e.context[:100]}"
            texts.append(text)

        return await self.get_embeddings(texts)

    async def compute_similarity(
        self, 
        embedding1: np.ndarray, 
        embedding2: np.ndarray
    ) -> float:
        """Compute cosine similarity between two embeddings."""
        if embedding1 is None or embedding2 is None:
            return 0.0
        
        # Normalize
        e1 = embedding1 / np.linalg.norm(embedding1)
        e2 = embedding2 / np.linalg.norm(embedding2)
        
        return float(np.dot(e1, e2))

    async def find_similar(
        self, 
        query_embedding: np.ndarray,
        corpus_embeddings: np.ndarray,
        top_k: int = 5
    ) -> List[tuple]:
        """
        Find the most similar items in the corpus.
        
        Returns:
            List of (index, similarity_score) tuples
        """
        # Compute similarities
        similarities = np.dot(corpus_embeddings, query_embedding) / (
            np.linalg.norm(corpus_embeddings, axis=1) * np.linalg.norm(query_embedding)
        )
        
        # Get top k
        top_indices = np.argsort(similarities)[-top_k:][::-1]
        
        return [(int(idx), float(similarities[idx])) for idx in top_indices]


# Singleton
_embedding_service: Optional[EmbeddingService] = None


def get_embedding_service() -> EmbeddingService:
    """Get the singleton embedding service instance."""
    global _embedding_service
    if _embedding_service is None:
        _embedding_service = EmbeddingService()
        _embedding_service.initialize()
    return _embedding_service
