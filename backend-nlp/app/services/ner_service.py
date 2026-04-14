"""
Placeholder NER Service - Phase 2
"""
from typing import List, Dict, Any


async def extract_entities(text: str, language: str = "fr") -> List[Dict[str, Any]]:
    """
    Extrait les entités nommées du texte.
    
    Phase 2: Utilisera wikineural-multilingual-ner + spaCy
    """
    return []


async def clean_entities(entities: List[Dict]) -> List[Dict]:
    """
    Nettoie et déduplique les entités extraites.
    """
    return entities
