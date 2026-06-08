"""
Graph Analysis Router
POST /api/v1/graph-analysis  → analyse experte du graphe via LLM (Digital Humanities)
"""

import logging
from typing import Any, Dict, List, Optional

from fastapi import APIRouter
from pydantic import BaseModel

from app.services.llm_service import get_llm_service

logger = logging.getLogger(__name__)
router = APIRouter()


class GraphAnalysisRequest(BaseModel):
    entities: List[Dict[str, Any]]
    relations: List[Dict[str, Any]]
    original_text: str = ""
    communities: Optional[List[Dict[str, Any]]] = None
    language: str = "fr"


class GraphAnalysisResponse(BaseModel):
    success: bool
    narrative: str = ""
    central_entities: List[Dict[str, Any]] = []
    thematic_groups: List[Dict[str, Any]] = []
    conflicts: List[Dict[str, Any]] = []
    coherence_issues: List[str] = []
    anomalies: List[str] = []
    summary: str = ""
    error: Optional[str] = None


@router.post(
    "/graph-analysis",
    response_model=GraphAnalysisResponse,
    summary="Analyse experte du graphe de connaissances (Digital Humanities)",
)
async def analyze_graph(request: GraphAnalysisRequest) -> GraphAnalysisResponse:
    """
    Appelle Mistral avec un prompt d'expert en humanités numériques pour produire
    une interprétation historique structurée du graphe de connaissances :
    récit principal, entités centrales, groupes thématiques, conflits,
    cohérence sémantique, anomalies et résumé global.
    """
    if not request.entities:
        return GraphAnalysisResponse(
            success=False,
            error="Aucune entité fournie — analysez d'abord un texte.",
        )

    llm = get_llm_service()
    result = await llm.analyze_knowledge_graph(
        entities=request.entities,
        relations=request.relations,
        original_text=request.original_text,
        communities=request.communities,
        language=request.language,
    )

    return GraphAnalysisResponse(**result)
