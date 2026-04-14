"""
Propagation router - Phase 3: SIR Model on Graph
"""
from fastapi import APIRouter

router = APIRouter()


@router.post("/propagate")
async def propagate_simulation(graph_id: str):
    """Endpoint placeholder pour Propagation Engine"""
    return {"status": "placeholder", "message": "Propagation Engine à implémenter en Phase 3"}
