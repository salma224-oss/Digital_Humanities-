"""
Process router - Phase 2: Pipeline NLP principal
"""
from fastapi import APIRouter

router = APIRouter()


@router.post("/process")
async def process_text(text: str):
    """Endpoint placeholder pour le pipeline NLP"""
    return {"status": "placeholder", "message": "Pipeline à implémenter en Phase 2"}
