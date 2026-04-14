"""
Analytics Router - ML Analytics Endpoints
Phase 2: Clustering, Anomaly Detection, PageRank
"""

import time
import logging
from typing import Dict, Any, List
from fastapi import APIRouter, HTTPException

from app.models.schemas import (
    AnalyticsResponse, AnalyticsCluster, AnalyticsAnomaly, PageRankResult,
    ErrorResponse
)
from app.services.clustering_service import get_clustering_service
from app.services.graph_service import get_graph_service
from app.services.embedding_service import get_embedding_service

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

        # Compute PageRank
        step_start = time.time()
        pagerank_raw = await clustering_service.compute_pagerank(entities, relations)
        processing_times["pagerank"] = time.time() - step_start

        # Format PageRank results
        pagerank = [
            PageRankResult(
                node_id=node_id,
                score=score,
                rank=rank
            )
            for node_id, score, rank in pagerank_raw
        ]

        # Format clusters
        clusters_formatted = [
            AnalyticsCluster(
                id=c.id,
                label=c.label,
                event_ids=c.entity_ids,
                centroid={
                    "latitude": c.centroid_lat,
                    "longitude": c.centroid_lon
                },
                temporal_period=c.temporal_period
            )
            for c in clusters
        ]

        # Format anomalies
        anomalies_formatted = [
            AnalyticsAnomaly(
                entity_id=a.entity_id,
                anomaly_score=a.anomaly_score,
                reason=a.reason
            )
            for a in anomalies
        ]

        processing_times["total"] = time.time() - start_time

        logger.info(f"Analytics complete: {len(clusters)} clusters, {len(anomalies)} anomalies")

        return AnalyticsResponse(
            success=True,
            session_id=session_id,
            clusters=clusters_formatted,
            anomalies=anomalies_formatted,
            pagerank=pagerank,
            processing_time=processing_times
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
