"""
Analytics Router - ML Analytics Endpoints
Phase 2: Clustering, Anomaly Detection, PageRank
"""

import time
import logging
from typing import Dict, Any
from fastapi import APIRouter, HTTPException

from app.models.schemas import (
    AnalyticsResponse, AnalyticsCluster, AnalyticsAnomaly,
    PageRankResult, AnalyticsCentrality, CrossCivPattern,
)
from app.services.clustering_service import get_clustering_service
from app.services.graph_service import get_graph_service
from app.services.embedding_service import get_embedding_service
from app.services.llm_service import get_llm_service

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/analytics/{session_id}", response_model=AnalyticsResponse)
async def get_analytics(session_id: str) -> AnalyticsResponse:
    """
    Get complete analytics for a session.
    
    Includes:
    - Clusters (DBSCAN)
    - Anomalies (Isolation Forest)
    - PageRank scores
    """
    start_time = time.time()
    processing_times = {}

    logger.info(f"Computing analytics for session: {session_id}")

    try:
        # Get graph data
        graph_service = get_graph_service()
        graph = await graph_service.get_graph(session_id)

        if not graph.nodes:
            return AnalyticsResponse(
                success=True,
                session_id=session_id,
                clusters=[],
                anomalies=[],
                pagerank=[],
                processing_time={"total": 0}
            )

        # Get entities and relations
        entities = []
        from app.models.schemas import Entity, EntityType
        for node in graph.nodes:
            entities.append(Entity(
                id=node.id,
                name=node.label,
                type=node.type,
                confidence=node.properties.get("confidence", 0.8),
                start_pos=0,
                end_pos=0,
                context="",
                normalized_name=node.label.lower(),
                date_iso=node.properties.get("date") if node.properties.get("date") else None,
                latitude=node.properties.get("latitude"),
                longitude=node.properties.get("longitude")
            ))

        relations = []
        from app.models.schemas import Relation
        for edge in graph.edges:
            relations.append(Relation(
                id=edge.id,
                source_name=edge.source,
                target_name=edge.target,
                relation_type=edge.label,
                confidence=edge.properties.get("confidence", 0.75)
            ))

        # Compute clustering
        step_start = time.time()
        clustering_service = get_clustering_service()
        
        # Get embeddings if available
        embeddings = None
        try:
            embedding_service = get_embedding_service()
            embeddings = await embedding_service.get_entity_embeddings(entities)
        except Exception as e:
            logger.warning(f"Embedding failed: {e}")

        clusters = await clustering_service.cluster_entities(entities, embeddings)
        processing_times["clustering"] = time.time() - step_start

        # Compute anomalies
        step_start = time.time()
        anomalies = await clustering_service.detect_anomalies(entities, embeddings)
        processing_times["anomalies"] = time.time() - step_start

        # Compute PageRank + betweenness centrality
        step_start = time.time()
        pagerank_raw = await clustering_service.compute_pagerank(entities, relations)
        centrality_raw = await clustering_service.compute_centrality(entities, relations)
        processing_times["pagerank"] = time.time() - step_start

        # Build pagerank score lookup for cross-ranking
        pr_lookup = {eid: score for eid, score, _ in pagerank_raw}

        pagerank = [
            PageRankResult(node_id=node_id, score=score, rank=rank)
            for node_id, score, rank in pagerank_raw
        ]

        centrality = [
            AnalyticsCentrality(
                node_id=eid,
                pagerank_score=pr_lookup.get(eid, 0.0),
                betweenness_score=bc,
                rank=idx + 1,
            )
            for idx, (eid, _pr, bc) in enumerate(
                sorted(centrality_raw, key=lambda x: x[2], reverse=True)
            )
        ]

        # Detect cross-civilisation patterns
        step_start = time.time()
        patterns_raw = await clustering_service.detect_cross_civilization_patterns(entities)
        processing_times["patterns"] = time.time() - step_start

        patterns = [
            CrossCivPattern(
                id=p.id,
                period_1=p.period_1,
                period_2=p.period_2,
                similarity=p.similarity,
                pattern_type=p.pattern_type,
                entity_ids_1=p.entity_ids_1,
                entity_ids_2=p.entity_ids_2,
                description=p.description,
            )
            for p in patterns_raw
        ]

        # Format clusters
        clusters_formatted = [
            AnalyticsCluster(
                id=c.id,
                label=c.label,
                event_ids=c.entity_ids,
                centroid={"latitude": c.centroid_lat, "longitude": c.centroid_lon},
                temporal_period=c.temporal_period,
            )
            for c in clusters
        ]

        # Format anomalies
        anomalies_formatted = [
            AnalyticsAnomaly(
                entity_id=a.entity_id,
                anomaly_score=a.anomaly_score,
                reason=a.reason,
            )
            for a in anomalies
        ]

        processing_times["total"] = time.time() - start_time

        logger.info(
            f"Analytics complete: {len(clusters)} clusters, {len(anomalies)} anomalies, "
            f"{len(patterns)} cross-civ patterns"
        )

        return AnalyticsResponse(
            success=True,
            session_id=session_id,
            clusters=clusters_formatted,
            anomalies=anomalies_formatted,
            pagerank=pagerank,
            centrality=centrality,
            patterns=patterns,
            processing_time=processing_times,
        )

    except Exception as e:
        logger.error(f"Analytics error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/analytics/{session_id}/clusters")
async def get_clusters(session_id: str) -> Dict[str, Any]:
    """Get only clustering results."""
    try:
        graph_service = get_graph_service()
        graph = await graph_service.get_graph(session_id)
        
        # Build entity list
        entities = []
        from app.models.schemas import Entity
        for node in graph.nodes:
            entities.append(Entity(
                id=node.id,
                name=node.label,
                type=node.type,
                confidence=node.properties.get("confidence", 0.8),
                start_pos=0,
                end_pos=0,
                context=""
            ))
        
        clustering_service = get_clustering_service()
        clusters = await clustering_service.cluster_entities(entities)
        
        return {
            "success": True,
            "session_id": session_id,
            "clusters": [
                {
                    "id": c.id,
                    "label": c.label,
                    "entity_ids": c.entity_ids,
                    "centroid_lat": c.centroid_lat,
                    "centroid_lon": c.centroid_lon,
                    "temporal_period": c.temporal_period
                }
                for c in clusters
            ]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/analytics/{session_id}/pagerank")
async def get_pagerank(session_id: str) -> Dict[str, Any]:
    """Get only PageRank results."""
    try:
        graph_service = get_graph_service()
        graph = await graph_service.get_graph(session_id)
        
        # Build entities and relations
        entities = []
        from app.models.schemas import Entity
        for node in graph.nodes:
            entities.append(Entity(
                id=node.id,
                name=node.label,
                type=node.type,
                confidence=0.8,
                start_pos=0,
                end_pos=0,
                context=""
            ))

        relations = []
        from app.models.schemas import Relation
        for edge in graph.edges:
            relations.append(Relation(
                id=edge.id,
                source_name=edge.source,
                target_name=edge.target,
                relation_type=edge.label,
                confidence=0.75
            ))
        
        clustering_service = get_clustering_service()
        pagerank = await clustering_service.compute_pagerank(entities, relations)
        
        return {
            "success": True,
            "session_id": session_id,
            "pagerank": [
                {"node_id": node_id, "score": score, "rank": rank}
                for node_id, score, rank in pagerank
            ]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/analytics/{session_id}/anomalies")
async def get_anomalies(session_id: str) -> Dict[str, Any]:
    """Get only anomaly detection results."""
    try:
        graph_service = get_graph_service()
        graph = await graph_service.get_graph(session_id)

        entities = []
        from app.models.schemas import Entity
        for node in graph.nodes:
            entities.append(Entity(
                id=node.id,
                name=node.label,
                type=node.type,
                confidence=node.properties.get("confidence", 0.8),
                start_pos=0,
                end_pos=0,
                context=""
            ))

        clustering_service = get_clustering_service()
        anomalies = await clustering_service.detect_anomalies(entities)

        return {
            "success": True,
            "session_id": session_id,
            "anomalies": [
                {
                    "entity_id": a.entity_id,
                    "anomaly_score": a.anomaly_score,
                    "reason": a.reason
                }
                for a in anomalies
            ]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/analytics/{session_id}/explain")
async def explain_entity(session_id: str, request: Dict[str, Any]) -> Dict[str, Any]:
    """Explain an entity using Mistral, grounded in the source document."""
    try:
        entity_data = request.get("entity", {})
        entities = request.get("entities", [])
        relations = request.get("relations", [])
        original_text = request.get("original_text", "")

        if not entity_data:
            raise HTTPException(status_code=400, detail="Entity data required")

        entity_id = entity_data.get("id")
        entity_name = entity_data.get("name", "Unknown")
        entity_type = entity_data.get("type", "Unknown")
        entity_context = entity_data.get("context", "")

        logger.info(f"Explaining entity '{entity_name}' ({entity_type}) — text length: {len(original_text)}")

        # Build related entities and relations for this entity
        related_entities = []
        entity_relations = []
        for rel in relations:
            if rel.get("sourceId") == entity_id or rel.get("targetId") == entity_id:
                entity_relations.append(rel)
                for ent in entities:
                    if (
                        (ent.get("id") == rel.get("sourceId") or ent.get("id") == rel.get("targetId"))
                        and ent.get("id") != entity_id
                        and not any(e["id"] == ent["id"] for e in related_entities)
                    ):
                        related_entities.append({
                            "id": ent["id"],
                            "name": ent.get("name", "?"),
                            "type": ent.get("type", "?"),
                        })

        from app.services.llm_service import _detect_language
        lang = request.get("language") or _detect_language(original_text)
        llm_service = get_llm_service()
        explanation = await llm_service.explain_entity(
            entity_name=entity_name,
            entity_type=entity_type,
            entity_context=entity_context,
            original_text=original_text,
            related_entities=related_entities,
            entity_relations=entity_relations,
            language=lang,
        )

        if not explanation:
            return {"success": False, "explanation": "Clé MISTRAL_API_KEY non configurée ou service indisponible."}

        return {
            "success": True,
            "session_id": session_id,
            "entity_id": entity_id,
            "entity_name": entity_name,
            "explanation": explanation.strip(),
        }

    except Exception as e:
        logger.error(f"explain_entity error: {e}", exc_info=True)
        return {"success": False, "explanation": f"Erreur : {str(e)}"}


@router.post("/analytics/{session_id}/summarize")
async def summarize_text(session_id: str, request: Dict[str, Any]) -> Dict[str, Any]:
    """Generate an academic Mistral summary of the analysed text."""
    try:
        original_text = request.get("original_text", "")
        entities = request.get("entities", [])
        relations = request.get("relations", [])

        if not original_text:
            return {"success": False, "summary": "Aucun texte source fourni."}

        from app.services.llm_service import _detect_language
        lang = request.get("language") or _detect_language(original_text)
        llm_service = get_llm_service()
        summary = await llm_service.generate_text_summary(
            original_text=original_text,
            entities=entities,
            relations=relations,
            language=lang,
        )

        if not summary:
            return {"success": False, "summary": "Service Mistral non disponible."}

        return {"success": True, "session_id": session_id, "summary": summary.strip()}

    except Exception as e:
        logger.error(f"summarize error: {e}", exc_info=True)
        return {"success": False, "summary": f"Erreur : {str(e)}"}


def _storypin_fallback(name: str, entity_type: str, language: str = "fr") -> str:
    fallbacks_by_lang = {
        "fr": {
            "PER": f"Je suis {name}. L'histoire m'a forgé dans le feu des événements. Ce moment changera tout ce qui viendra après.",
            "LOC": f"Je suis {name}. Des générations entières m'ont traversé, laissant leurs traces dans mes pierres et ma mémoire.",
            "ORG": f"Nous sommes {name}. Notre force réside dans notre unité face aux tempêtes de l'histoire.",
            "EVT": f"Cet événement — {name} — éclate comme un coup de tonnerre. Rien ne sera plus jamais comme avant.",
            "DATE": f"En cette époque, l'histoire s'écrit sous mes yeux. Chaque jour apporte son lot de bouleversements.",
        },
        "en": {
            "PER": f"I am {name}. History forged me in the fire of great events. This moment will change everything that comes after.",
            "LOC": f"I am {name}. Countless generations have passed through me, leaving their mark on my stones and memory.",
            "ORG": f"We are {name}. Our strength lies in our unity against the storms of history.",
            "EVT": f"This event — {name} — strikes like a thunderclap. Nothing will ever be the same again.",
            "DATE": f"In this era, history writes itself before my eyes. Each day brings its share of upheaval.",
        },
        "ar": {
            "PER": f"أنا {name}. صنعتني التاريخ في نار الأحداث العظيمة. هذه اللحظة ستغير كل ما يأتي بعدها.",
            "LOC": f"أنا {name}. أجيال لا تُحصى مرّت عبري، تاركةً آثارها في حجارتي وذاكرتي.",
            "ORG": f"نحن {name}. قوتنا تكمن في وحدتنا في مواجهة عواصف التاريخ.",
            "EVT": f"هذا الحدث — {name} — يضرب كالصاعقة. لن يكون شيء كما كان من قبل.",
            "DATE": f"في هذا العصر، يكتب التاريخ نفسه أمام عيني. كل يوم يجلب تقلباته.",
        },
        "es": {
            "PER": f"Soy {name}. La historia me forjó en el fuego de los grandes eventos. Este momento cambiará todo lo que vendrá después.",
            "LOC": f"Soy {name}. Incontables generaciones han pasado a través de mí, dejando su huella en mis piedras y mi memoria.",
            "ORG": f"Somos {name}. Nuestra fuerza reside en nuestra unidad frente a las tormentas de la historia.",
            "EVT": f"Este evento — {name} — estalla como un trueno. Nada volverá a ser como antes.",
            "DATE": f"En esta época, la historia se escribe ante mis ojos. Cada día trae sus propias convulsiones.",
        },
    }
    fallbacks = fallbacks_by_lang.get(language, fallbacks_by_lang["fr"])
    default = fallbacks_by_lang["fr"]
    return fallbacks.get(entity_type, default.get(entity_type, f"Je suis {name}. Mon rôle dans ces événements est fondamental pour comprendre cette époque."))


@router.post("/analytics/{session_id}/storypin")
async def generate_storypin(session_id: str, request: Dict[str, Any]) -> Dict[str, Any]:
    """Generate a first-person comic-style StoryPin narrative for a map entity."""
    try:
        entity_data = request.get("entity", {})
        original_text = request.get("original_text", "")
        entity_name = entity_data.get("name", "Inconnu")
        entity_type = entity_data.get("type", "EVT")
        entity_context = entity_data.get("context", "")

        logger.info(f"StoryPin: '{entity_name}' ({entity_type})")

        from app.services.llm_service import _detect_language
        lang = request.get("language") or _detect_language(original_text)
        llm_service = get_llm_service()
        narrative = await llm_service.generate_storypin_narrative(
            entity_name=entity_name,
            entity_type=entity_type,
            entity_context=entity_context,
            original_text=original_text,
            language=lang,
        )

        if not narrative:
            narrative = _storypin_fallback(entity_name, entity_type, lang)

        return {
            "success": True,
            "session_id": session_id,
            "entity_name": entity_name,
            "entity_type": entity_type,
            "narrative": narrative.strip(),
        }

    except Exception as e:
        logger.error(f"storypin error: {e}", exc_info=True)
        entity_data = request.get("entity", {})
        return {
            "success": True,
            "narrative": _storypin_fallback(
                entity_data.get("name", "?"),
                entity_data.get("type", "EVT"),
            ),
        }
