"""
What If Router - Counterfactual Engine
Phase 3: Mistral-powered What If analysis
"""

import time
import logging
from typing import Dict, Any
from fastapi import APIRouter, HTTPException

from app.models.schemas import WhatIfRequest, WhatIfResponse
from app.services.llm_service import get_llm_service
from app.services.graph_service import get_graph_service

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("/whatif", response_model=WhatIfResponse)
async def whatif_simulation(request: WhatIfRequest) -> WhatIfResponse:
    """
    Run a What If counterfactual simulation.
    
    Takes a hypothesis and analyzes its potential consequences
    using the LLM with the knowledge graph context.
    
    Args:
        request: WhatIfRequest with hypothesis and session ID
        
    Returns:
        WhatIfResponse with consequences, modified timeline, and reasoning
    """
    start_time = time.time()

    logger.info(f"What If simulation: {request.hypothesis}")

    try:
        # Get graph data
        graph_service = get_graph_service()
        graph = await graph_service.get_graph(request.session_id)

        # Format graph context for LLM
        graph_context = _format_graph_context(graph)

        # Run LLM analysis
        llm_service = get_llm_service()
        result = await llm_service.whatif_analysis(
            hypothesis=request.hypothesis,
            graph_context=graph_context,
            parameters=request.parameters,
            language=request.language,
        )

        processing_time = time.time() - start_time

        llm_available = result.get("llm_available", True)
        success = result.get("success", True)

        # Build response
        return WhatIfResponse(
            success=success and llm_available,
            session_id=request.session_id,
            hypothesis=request.hypothesis,
            consequences=result.get("consequences", []),
            timeline_modified=result.get("timeline_modified", result.get("timeline_modifiee", [])),
            causal_chains=result.get("causal_chains", result.get("chaines_causales", [])),
            impacted_entities=result.get("impacted_entities", []),
            reasoning=result.get("reasoning", result.get("raisonnement", "")),
            uncertainties=result.get("uncertainties", result.get("incertitudes", [])),
            processing_time=processing_time
        )

    except Exception as e:
        logger.error(f"What If error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/whatif/{session_id}/scenarios")
async def get_whatif_scenarios(session_id: str) -> Dict[str, Any]:
    """Get all What If scenarios for a session."""
    # In production, this would query the database
    return {
        "session_id": session_id,
        "scenarios": []
    }


def _format_graph_context(graph: Any) -> str:
    """Format the knowledge graph as text for the LLM prompt."""
    lines = []

    # Nodes
    for node in graph.nodes:
        entity_type = {
            "PER": "Personne",
            "LOC": "Lieu",
            "ORG": "Organisation",
            "EVT": "Evenement",
            "DATE": "Date"
        }.get(node.type, node.type)

        line = f"- {node.label} ({entity_type})"
        
        if node.properties.get("date"):
            line += f": {node.properties['date']}"
        
        if node.properties.get("latitude"):
            lat = node.properties["latitude"]
            lon = node.properties.get("longitude", 0)
            line += f" [{lat:.2f}, {lon:.2f}]"

        lines.append(line)

    # Edges
    for edge in graph.edges:
        lines.append(f"  - {edge.source} --[{edge.label}]--> {edge.target}")

    return "\n".join(lines) if lines else "Aucun element dans le graphe."
