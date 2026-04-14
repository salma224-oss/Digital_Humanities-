"""
Health check router - Phase 1
"""
from fastapi import APIRouter

router = APIRouter()


@router.get("/health/detailed")
async def detailed_health():
    """Health check détaillé avec statut des services"""
    return {
        "status": "healthy",
        "services": {
            "nlp": "operational",
            "neo4j": "checking...",
            "postgres": "checking..."
        }
    }
