"""
Placeholder Embedding Service - Phase 2
"""
from typing import List, Any
import numpy as np


async def get_embeddings(texts: List[str]) -> List[np.ndarray]:
    """
    Génère des embeddings via sentence-transformers.
    """
    return []


async def compute_similarity(embedding1: np.ndarray, embedding2: np.ndarray) -> float:
    """Calcule la similarité cosinus entre deux embeddings."""
    return 0.0
