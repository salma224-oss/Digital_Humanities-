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
from app.models.schemas import Entity, Relation

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("/propagate")
async def run_propagation(
    session_id: str,
    source_entity_id: str = None,
    beta: float = 0.3,
    gamma: float = 0.1,
    iterations: int = 50
) -> Dict[str, Any]:
    """
    Run SIR model propagation on the knowledge graph.
    
    Simulates how an entity or concept spreads through the network
    using a discrete SIR (Susceptible-Infected-Recovered) model.
    
    Args:
        session_id: Session ID for the graph
        source_entity_id: Starting node ID for infection
        beta: Infection rate (0-1)
        gamma: Recovery rate (0-1)
        iterations: Maximum simulation steps
        
    Returns:
        Dict with simulation results and animation frames
    """
    start_time = time.time()

    logger.info(f"Running propagation: session={session_id}, source={source_entity_id}")

    try:
        # Get graph data
        graph_service = get_graph_service()
        graph = await graph_service.get_graph(session_id)

        if not graph.nodes:
            raise HTTPException(status_code=404, detail="No graph found for session")

        # Convert to entities and relations
        entities = [
            Entity(
                id=node.id,
                name=node.label,
                type=node.type,
                confidence=0.8,
                start_pos=0,
                end_pos=0,
                context=""
            )
            for node in graph.nodes
        ]

        relations = [
            Relation(
                id=edge.id,
                source_name=edge.source,
                target_name=edge.target,
                relation_type=edge.label,
                confidence=edge.properties.get("confidence", 0.75)
            )
            for edge in graph.edges
        ]

        # Run simulation
        engine = get_propagation_engine()
        engine.config.beta = beta
        engine.config.gamma = gamma
        engine.config.max_steps = iterations

        result = await engine.simulate(
            entities=entities,
            relations=relations,
            source_entity_id=source_entity_id,
            beta=beta,
            gamma=gamma
        )

        result["processing_time"] = time.time() - start_time

        logger.info(f"Propagation complete in {result['processing_time']:.2f}s")

        return result

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Propagation error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/propagate/{session_id}/history")
async def get_propagation_history(session_id: str) -> Dict[str, Any]:
    """Get propagation history for a session."""
    return {
        "session_id": session_id,
        "propagations": []
    }
