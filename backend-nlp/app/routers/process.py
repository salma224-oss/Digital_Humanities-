"""
Process Router - Main NLP Pipeline Endpoint
Phase 2: Orchestrates NER + Relations + Geocoding + Neo4j
"""

import time
import uuid
import logging
from typing import Dict, Any
from fastapi import APIRouter, HTTPException

from app.models.schemas import (
    ProcessRequest, ProcessResponse, Entity, Relation,
    KnowledgeGraph, GraphNode, GraphEdge, ErrorResponse
)
from app.services.ner_service import get_ner_service
from app.services.relation_service import get_relation_service
from app.services.geocoding_service import get_geocoding_service
from app.services.graph_service import get_graph_service

logger = logging.getLogger(__name__)

router = APIRouter()


def _normalize_options(options: Dict[str, Any] | None) -> Dict[str, bool]:
    raw_options = options or {}
    return {
        "extract_relations": bool(raw_options.get("extract_relations", raw_options.get("extractRelations", True))),
        "geocode": bool(raw_options.get("geocode", True)),
        "generate_embeddings": bool(raw_options.get("generate_embeddings", raw_options.get("generateEmbeddings", False))),
    }


@router.post("/process", response_model=ProcessResponse)
async def process_text(request: ProcessRequest) -> ProcessResponse:
    """
    Process a historical text through the complete NLP pipeline.
    
    Pipeline steps:
    1. NER (wikineural + spaCy)
    2. Relation extraction (REBEL)
    3. Geocoding (Nominatim)
    4. Knowledge Graph (Neo4j)
    
    Args:
        request: ProcessRequest with text and options
        
    Returns:
        ProcessResponse with entities, relations, and graph
    """
    start_time = time.time()
    processing_times = {}
    options = _normalize_options(request.options)
    
    # Generate session ID if not provided
    session_id = request.session_id or f"session_{uuid.uuid4().hex[:8]}"
    
    logger.info(f"Processing text ({len(request.text)} chars) for session {session_id}")
    
    try:
        # ===== STEP 1: NER =====
        step_start = time.time()
        ner_service = get_ner_service()
        entities = await ner_service.extract_entities(
            text=request.text,
            language=request.language,
            session_id=session_id
        )
        processing_times["ner"] = time.time() - step_start
        logger.info(f"Step 1 NER: {len(entities)} entities in {processing_times['ner']:.2f}s")
        
        # ===== STEP 2: Relations =====
        step_start = time.time()
        relations = []
        if options.get("extract_relations", True):
            try:
                rel_service = get_relation_service()
                relations = await rel_service.extract_relations(
                    text=request.text,
                    entities=entities,
                    session_id=session_id,
                    language=language if language != "auto" else "fr",
                )
            except Exception as e:
                logger.warning(f"Relation extraction failed: {e}")
        processing_times["relations"] = time.time() - step_start
        logger.info(f"Step 2 Relations: {len(relations)} relations in {processing_times['relations']:.2f}s")
        
        # ===== STEP 3: Geocoding =====
        step_start = time.time()
        geocoded_count = 0
        if options.get("geocode", True):
            try:
                geo_service = get_geocoding_service()
                entities = await geo_service.geocode_entities(entities)
                geocoded_count = sum(1 for e in entities if e.latitude is not None)
            except Exception as e:
                logger.warning(f"Geocoding failed: {e}")
        processing_times["geocoding"] = time.time() - step_start
        logger.info(f"Step 3 Geocoding: {geocoded_count} geocoded in {processing_times['geocoding']:.2f}s")
        
        # ===== STEP 4: Knowledge Graph =====
        step_start = time.time()
        graph = None
        try:
            graph_service = get_graph_service()
            
            # Add entities
            if entities:
                await graph_service.add_entities_batch(entities, session_id)
            
            # Add relations
            if relations:
                await graph_service.add_relations_batch(relations, session_id)
            
            # Get the complete graph
            graph = await graph_service.get_graph(session_id)
            if (not graph or not graph.nodes) and entities:
                graph = _create_simple_graph(entities, relations, session_id)
            
        except Exception as e:
            logger.warning(f"Graph storage failed: {e}")
            # Create a simple graph from entities/relations
            graph = _create_simple_graph(entities, relations, session_id)
            
        processing_times["graph"] = time.time() - step_start
        logger.info(f"Step 4 Graph: stored in {processing_times['graph']:.2f}s")
        
        # ===== DETECT LANGUAGE =====
        language = request.language
        if language == "auto":
            language = ner_service.detect_language(request.text)
        
        # ===== BUILD RESPONSE =====
        total_time = time.time() - start_time
        processing_times["total"] = total_time
        
        # Compute metadata
        entity_types = {}
        for e in entities:
            type_str = e.type.value if hasattr(e.type, 'value') else e.type
            entity_types[type_str] = entity_types.get(type_str, 0) + 1
        
        metadata = {
            "total_entities": len(entities),
            "total_relations": len(relations),
            "entity_types": entity_types,
            "geocoded_count": geocoded_count,
            "text_length": len(request.text)
        }
        
        logger.info(f"Pipeline complete: {len(entities)} entities, {len(relations)} relations in {total_time:.2f}s")
        
        return ProcessResponse(
            success=True,
            session_id=session_id,
            entities=entities,
            relations=relations,
            graph=graph,
            language_detected=language,
            processing_time=processing_times,
            metadata=metadata
        )
        
    except Exception as e:
        logger.error(f"Pipeline error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/process/batch")
async def process_batch(
    texts: list[str],
    language: str = "auto",
    session_id: str = None
) -> Dict[str, Any]:
    """
    Process multiple texts in batch.
    
    Useful for processing multiple documents.
    """
    results = []
    
    for i, text in enumerate(texts):
        req = ProcessRequest(
            text=text,
            language=language,
            session_id=f"{session_id}_batch_{i}" if session_id else None
        )
        try:
            result = await process_text(req)
            results.append({
                "index": i,
                "success": True,
                "entities_count": len(result.entities),
                "relations_count": len(result.relations)
            })
        except Exception as e:
            results.append({
                "index": i,
                "success": False,
                "error": str(e)
            })
    
    return {
        "total": len(texts),
        "processed": sum(1 for r in results if r.get("success")),
        "results": results
    }


def _normalize_key(name: str) -> str:
    """Normalize a name to an accent-free lowercase key for graph lookup."""
    import unicodedata
    text = name.lower().strip()
    text = unicodedata.normalize('NFD', text)
    text = ''.join(c for c in text if unicodedata.category(c) != 'Mn')
    return ' '.join(text.split())


def _create_simple_graph(
    entities: list[Entity],
    relations: list[Relation],
    session_id: str,
) -> KnowledgeGraph:
    """Create a simple graph from entities and relations without Neo4j."""
    nodes = []
    edges = []
    entity_name_to_id: dict[str, str] = {}

    for e in entities:
        nodes.append(GraphNode(
            id=e.id,
            label=e.name,
            type=e.type.value if hasattr(e.type, 'value') else e.type,
            properties={
                "confidence": e.confidence,
                "date": e.date_iso or "",
                "latitude": e.latitude,
                "longitude": e.longitude,
            },
        ))
        # Index by both normalized_name and fallback key so accent variants resolve
        key = e.normalized_name or _normalize_key(e.name)
        entity_name_to_id[key] = e.id
        entity_name_to_id[_normalize_key(e.name)] = e.id

    for r in relations:
        source_id = entity_name_to_id.get(_normalize_key(r.source_name))
        target_id = entity_name_to_id.get(_normalize_key(r.target_name))
        if not source_id or not target_id or source_id == target_id:
            continue

        edges.append(GraphEdge(
            id=r.id,
            source=source_id,
            target=target_id,
            label=r.relation_type,
            properties={"confidence": r.confidence},
        ))

    return KnowledgeGraph(nodes=nodes, edges=edges, session_id=session_id)
