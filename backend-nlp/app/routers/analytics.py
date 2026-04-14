"""
Analytics router - Phase 2: ML Analytics
"""
from fastapi import APIRouter

router = APIRouter()


@router.get("/analytics/{session_id}")
async def get_analytics(session_id: str):
    """Endpoint placeholder pour les analytics ML"""
    return {"status": "placeholder", "message": "Analytics à implémenter en Phase 2"}
