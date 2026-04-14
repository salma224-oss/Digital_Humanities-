"""
Placeholder Graph Service - Phase 2
"""
from typing import List, Dict, Any


async def init_graph():
    """Initialise la connexion Neo4j."""
    pass


async def add_entities(entities: List[Dict[str, Any]], session_id: str):
    """Ajoute des entités au graphe."""
    pass


async def add_relations(relations: List[Dict[str, Any]], session_id: str):
    """Ajoute des relations au graphe."""
    pass


async def get_graph(session_id: str) -> Dict[str, Any]:
    """Récupère le graphe complet pour une session."""
    return {"nodes": [], "edges": []}
