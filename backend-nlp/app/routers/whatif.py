"""
What If router - Phase 3: What If Engine
"""
from fastapi import APIRouter

router = APIRouter()


@router.post("/whatif")
async def whatif_simulation(hypothesis: str):
    """Endpoint placeholder pour What If Engine"""
    return {"status": "placeholder", "message": "What If Engine à implémenter en Phase 3"}
