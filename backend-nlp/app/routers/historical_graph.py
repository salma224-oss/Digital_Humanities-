"""
Historical Knowledge Graph — API Router
POST /historical-graph/build   → build enriched KG from session entities
GET  /historical-graph/:id     → retrieve built graph (future: from Neo4j)
GET  /historical-graph/:id/findings → narrative analysis findings only
"""

import logging
from fastapi import APIRouter, HTTPException

from app.models.historical_schemas import (
    HistoricalGraphRequest,
    HistoricalGraphResponse,
)
from app.services.historical_graph_service import get_historical_graph_service

logger = logging.getLogger(__name__)
router = APIRouter()


@router.post(
    '/historical-graph/build',
    response_model=HistoricalGraphResponse,
    summary='Build historical knowledge graph',
)
async def build_historical_graph(request: HistoricalGraphRequest) -> HistoricalGraphResponse:
    """
    Accepts entities + relations from a processing session and returns an enriched
    HistoricalGraph with:
    - 14 historical node types (Person, Empire, Kingdom, Battle, …)
    - Canonical relation types (allied_with, fought_against, …)
    - NetworkX centrality metrics (degree, betweenness, PageRank)
    - Community detection (greedy modularity)
    - Narrative findings (top influencer, key alliances, conflicts, …)
    """
    svc = get_historical_graph_service()
    result = await svc.build_graph(request)
    if not result.success:
        logger.warning('Historical graph build failed: %s', result.error)
    return result


@router.get(
    '/historical-graph/{session_id}/findings',
    response_model=HistoricalGraphResponse,
    summary='Get graph findings (narrative analysis)',
)
async def get_findings(session_id: str) -> HistoricalGraphResponse:
    """
    Placeholder: in a full deployment this would load the persisted graph from
    Neo4j and return only the findings section. For now, returns an empty response.
    """
    raise HTTPException(
        status_code=404,
        detail='Use POST /historical-graph/build to generate a graph first.',
    )
