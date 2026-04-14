"""
Placeholder LLM Service - Phase 3
"""
from typing import Dict, Any


async def generate_response(prompt: str, system: str = "") -> str:
    """
    Génère une réponse via Mistral-7B via Ollama.
    """
    return ""


async def whatif_analysis(text: str, hypothesis: str) -> Dict[str, Any]:
    """
    What If Engine - raisonnement contrefactuel.
    """
    return {}


async def summarize_graph(graph_data: Dict) -> str:
    """
    Résume le knowledge graph.
    """
    return ""
