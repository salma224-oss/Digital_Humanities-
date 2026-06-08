"""
Propagation Router - SIR Model on Graph
Phase 3: Epidemic/Influence spreading simulation
"""

import time
import logging
from typing import Dict, Any

from fastapi import APIRouter, HTTPException

from app.services.propagation_service import get_propagation_engine
from app.services.graph_service import get_graph_service
from app.models.schemas import Entity, Relation, PropagationRequest

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("/propagate")
async def run_propagation(request: PropagationRequest) -> Dict[str, Any]:
    """
    Run SIR model propagation on the knowledge graph.

    Accepts entities directly in the request body (entitiesPayload) to avoid
    dependency on the in-memory graph service, which is lost on server restart.
    Falls back to graph service lookup if entitiesPayload is not provided.
    """
    start_time = time.time()

    beta       = request.parameters.get("beta",       request.beta)       if request.parameters else request.beta
    gamma      = request.parameters.get("gamma",      request.gamma)      if request.parameters else request.gamma
    iterations = request.parameters.get("iterations", request.iterations) if request.parameters else request.iterations

    logger.info(f"Propagation: session={request.session_id}, source={request.source_entity_id}")

    try:
        entities: list[Entity] = []
        relations: list[Relation] = []

        # ── Priority 1 : entities sent directly from the frontend ────────────
        if request.entities_payload:
            for ep in request.entities_payload:
                lat = ep.get("latitude") or ep.get("lat")
                lon = ep.get("longitude") or ep.get("lon")
                e = Entity(
                    id=str(ep.get("id", "")),
                    name=str(ep.get("name", "")),
                    type=str(ep.get("type", "LOC")),
                    confidence=float(ep.get("confidence", 0.8)),
                    start_pos=int(ep.get("startPos", ep.get("start_pos", 0))),
                    end_pos=int(ep.get("endPos", ep.get("end_pos", 0))),
                    context=str(ep.get("context", "")),
                )
                if lat is not None: e.latitude  = float(lat)
                if lon is not None: e.longitude = float(lon)
                entities.append(e)

        # ── Relations envoyées par le frontend (relationsPayload) ────────────
        if request.relations_payload:
            for rp in request.relations_payload:
                try:
                    relations.append(Relation(
                        id=str(rp.get("id", f"r_{len(relations)}")),
                        source_name=str(rp.get("sourceName", rp.get("source_name", ""))),
                        target_name=str(rp.get("targetName", rp.get("target_name", ""))),
                        relation_type=str(rp.get("type", rp.get("relation_type", "connected_to"))),
                        confidence=float(rp.get("confidence", 0.75)),
                    ))
                except Exception:
                    pass

        # ── Priority 2 : graph service (in-memory or Neo4j) ─────────────────
        if not entities:
            graph_service = get_graph_service()
            graph = await graph_service.get_graph(request.session_id)

            if not graph.nodes:
                raise HTTPException(
                    status_code=404,
                    detail="Aucune entité trouvée pour cette session. Relancez l'analyse puis réessayez."
                )

            for node in graph.nodes:
                entities.append(Entity(
                    id=node.id,
                    name=node.label,
                    type=node.type,
                    confidence=0.8,
                    start_pos=0,
                    end_pos=0,
                    context="",
                ))
            for edge in graph.edges:
                relations.append(Relation(
                    id=edge.id,
                    source_name=edge.source,
                    target_name=edge.target,
                    relation_type=edge.label,
                    confidence=edge.properties.get("confidence", 0.75),
                ))

        if not entities:
            raise HTTPException(status_code=404, detail="Aucune entité disponible pour la simulation.")

        # ── Run SIR simulation ───────────────────────────────────────────────
        engine = get_propagation_engine()
        engine.config.beta      = beta
        engine.config.gamma     = gamma
        engine.config.max_steps = int(iterations)

        # Résoudre les sources multiples ou la source unique (legacy)
        source_ids: list[str] = []
        if request.source_entity_ids:
            source_ids = request.source_entity_ids
        elif request.source_entity_id:
            source_ids = [request.source_entity_id]

        result = await engine.simulate(
            entities=entities,
            relations=relations,
            source_entity_ids=source_ids if source_ids else None,
            beta=beta,
            gamma=gamma,
        )

        result["processing_time"] = time.time() - start_time
        result["session_id"]      = request.session_id

        logger.info(f"Propagation complete in {result['processing_time']:.2f}s — {len(entities)} entities")
        return result

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Propagation error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/propagate/{session_id}/history")
async def get_propagation_history(session_id: str) -> Dict[str, Any]:
    return {"session_id": session_id, "propagations": []}
