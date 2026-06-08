"""
Timeline Router — POST /api/v1/timeline

Pipeline :
  1. build_timeline()         — synchronous, finds complete sentences in original text
  2. enrich_titles_with_llm() — async, single Mistral batch call for narrative content
                                Falls back silently if MISTRAL_API_KEY absent.

IMPORTANT: this router uses TimelineEntityInput (NOT the complex Entity schema from
schemas.py). The Entity schema has strict alias requirements (startPos/endPos/date)
that cause silent 422 errors when the frontend sends a slightly different payload.
TimelineEntityInput is intentionally lenient: extra fields are ignored, all fields
except name are optional, and both camelCase and snake_case are accepted.
"""

import logging
from typing import List, Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.services.timeline_service import TimelineEventOut, build_timeline, enrich_titles_with_llm
from app.services.llm_service import get_llm_service

logger = logging.getLogger(__name__)
logging.getLogger(__name__).setLevel(logging.DEBUG)
logging.getLogger("app.services.timeline_service").setLevel(logging.DEBUG)

router = APIRouter()


# ── Minimal entity input (avoids 422 from complex aliases in schemas.Entity) ──

class TimelineEntityInput(BaseModel):
    """
    Flat, alias-free entity model for the timeline endpoint.
    extra="ignore" ensures any extra fields from the frontend are silently dropped.
    """
    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    name:       str
    type:       str             = "DATE"
    context:    str             = ""
    confidence: float           = 0.8
    # Accept "date" (alias sent by frontend) OR "date_iso" (internal name)
    date_iso:   Optional[str]   = Field(None, alias="date")


class TimelineRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    text:     str
    entities: List[TimelineEntityInput]


class TimelineResponse(BaseModel):
    success: bool
    events:  List[TimelineEventOut]
    total:   int


@router.post("/timeline", response_model=TimelineResponse)
async def generate_timeline(request: TimelineRequest) -> TimelineResponse:
    """
    Build a clean, narrative timeline from a historical text.

    Step 1 — Pure Python (build_timeline):
      Splits the ORIGINAL TEXT into complete sentences.
      For each DATE entity finds the full sentence containing its year.
      Validates quality: no fragments, no NER labels, no lowercase-start text.

    Step 2 — Mistral (enrich_titles_with_llm):
      Replaces regex titles AND descriptions with vivid narrative content.
      Single batch API call. Silent fallback if key absent or API fails.
    """
    # ── Log raw request ───────────────────────────────────────────────────
    logger.info(
        "Timeline request: text=%d chars, %d entities",
        len(request.text), len(request.entities)
    )
    logger.debug("[ROUTER] Text first 500: [%s]", request.text[:500])
    logger.debug(
        "[ROUTER] Entities (first 10): %s",
        [(e.name, e.type, e.date_iso) for e in request.entities[:10]]
    )

    if not request.text or not request.text.strip():
        raise HTTPException(status_code=422, detail="Le champ 'text' est requis.")

    if not request.entities:
        logger.info("No entities — returning empty timeline")
        return TimelineResponse(success=True, events=[], total=0)

    try:
        # Step 1: synchronous NLP pipeline
        events = build_timeline(request.text, request.entities)
        logger.info("Pipeline: %d entities → %d raw events", len(request.entities), len(events))

        # Step 2: async Mistral enrichment (title + description)
        if events:
            llm = get_llm_service()
            events = await enrich_titles_with_llm(events, llm)
            logger.info("After LLM enrichment: %d events", len(events))

        return TimelineResponse(success=True, events=events, total=len(events))

    except Exception as exc:
        logger.exception("Timeline generation failed: %s", exc)
        raise HTTPException(status_code=500, detail=f"Erreur génération timeline: {exc}")
