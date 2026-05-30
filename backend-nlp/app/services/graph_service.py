"""
Graph Service - Neo4j Knowledge Graph
Phase 2: CRUD operations for the knowledge graph

Manages nodes (entities) and edges (relations) in Neo4j.
"""

import os
import uuid
from typing import List, Dict, Any, Optional
from dataclasses import dataclass
from datetime import datetime
import logging

from neo4j import AsyncGraphDatabase, AsyncDriver
from neo4j.exceptions import ServiceUnavailable, ConstraintError

from app.models.schemas import Entity, Relation, KnowledgeGraph, GraphNode, GraphEdge

logger = logging.getLogger(__name__)


@dataclass
class GraphConfig:
    """Configuration for Neo4j connection."""
    uri: str = os.getenv("NEO4J_URI", "bolt://localhost:7687")
    user: str = os.getenv("NEO4J_USER", "neo4j")
    password: str = os.getenv("NEO4J_PASSWORD", "temporal_atlas")
    database: str = os.getenv("NEO4J_DATABASE", "neo4j")
    max_connection_lifetime: int = 3600
    max_connection_pool_size: int = 50
    connection_timeout: float = 5.0  # fast-fail when Neo4j is not running


class GraphService:
    """
    Neo4j knowledge graph service.
    
    Provides CRUD operations for:
    - Nodes: Entities (PER, LOC, ORG, EVT, DATE)
    - Edges: Relations between entities
    """

    def __init__(self, config: Optional[GraphConfig] = None):
        self.config = config or GraphConfig()
        self._driver: Optional[AsyncDriver] = None
        self._initialized = False
        self._use_fallback = False
        self._fallback_graphs: Dict[str, KnowledgeGraph] = {}
        self._fallback_sessions: Dict[str, Dict[str, Any]] = {}

    @property
    def use_fallback(self) -> bool:
        return self._use_fallback or self._driver is None

    async def initialize(self) -> None:
        """Initialize the Neo4j connection."""
        if self._initialized:
            return

        logger.info("Initializing Graph service...")
        
        try:
            self._driver = AsyncGraphDatabase.driver(
                self.config.uri,
                auth=(self.config.user, self.config.password),
                max_connection_lifetime=self.config.max_connection_lifetime,
                max_connection_pool_size=self.config.max_connection_pool_size,
            )
            # Hard cap: if Neo4j isn't reachable within 5 s, go straight to fallback.
            async with self._driver.session(database=self.config.database) as session:
                import asyncio
                await asyncio.wait_for(session.run("RETURN 1"), timeout=5.0)
            logger.info("Neo4j connection verified")

            await self._create_constraints()
        except Exception as e:
            logger.warning(f"Neo4j initialization failed, using fallback mode: {e}")
            await self._enable_fallback(e)

        self._initialized = True
        logger.info("Graph service initialized")

    async def _enable_fallback(self, error: Exception) -> None:
        """Switch to in-memory fallback mode when Neo4j is unavailable."""
        self._use_fallback = True
        if self._driver:
            try:
                await self._driver.close()
            except Exception:
                pass
        self._driver = None
        logger.warning(f"Neo4j fallback mode enabled: {error}")

    async def _create_constraints(self) -> None:
        """Create Neo4j constraints and indexes."""
        if self._driver is None:
            logger.warning("Skipping Neo4j constraint creation because driver is unavailable")
            return

        constraints = [
            "CREATE CONSTRAINT entity_unique IF NOT EXISTS FOR (e:Entity) REQUIRE (e.id, e.sessionId) IS UNIQUE",
            "CREATE CONSTRAINT session_unique IF NOT EXISTS FOR (s:Session) REQUIRE s.id IS UNIQUE",
        ]
        
        indexes = [
            "CREATE INDEX entity_type IF NOT EXISTS FOR (e:Entity) ON (e.type)",
            "CREATE INDEX entity_normalized IF NOT EXISTS FOR (e:Entity) ON (e.normalizedName)",
            "CREATE INDEX entity_session IF NOT EXISTS FOR (e:Entity) ON (e.sessionId)",
            "CREATE INDEX entity_date IF NOT EXISTS FOR (e:Entity) ON (e.date)",
        ]
        
        try:
            async with self._driver.session(database=self.config.database) as session:
                for constraint in constraints:
                    try:
                        await session.run(constraint)
                    except ConstraintError:
                        pass  # Already exists
                
                for index in indexes:
                    try:
                        await session.run(index)
                    except Exception:
                        pass  # Already exists or not supported
                        
            logger.info("Neo4j constraints and indexes created")
        except Exception as e:
            logger.warning(f"Failed to create constraints: {e}")

    def _get_fallback_graph(self, session_id: str) -> KnowledgeGraph:
        if session_id not in self._fallback_graphs:
            self._fallback_graphs[session_id] = KnowledgeGraph(nodes=[], edges=[], session_id=session_id)
        return self._fallback_graphs[session_id]

    def _ensure_fallback_session(self, session_id: str, name: str = 'Untitled') -> None:
        if session_id not in self._fallback_sessions:
            self._fallback_sessions[session_id] = {
                'id': session_id,
                'name': name,
                'createdAt': datetime.utcnow().isoformat() + 'Z',
                'status': 'active',
                'settings': {}
            }

    async def close(self) -> None:
        """Close the Neo4j connection."""
        if self._driver:
            await self._driver.close()
            self._initialized = False

    # ===============================
    # SESSION OPERATIONS
    # ===============================

    async def create_session(self, session_id: str, name: str = "Untitled") -> bool:
        """Create a new session node."""
        if self.use_fallback:
            self._ensure_fallback_session(session_id, name)
            return True

        query = """
        MERGE (s:Session {id: $sessionId})
        SET s.name = $name, s.createdAt = datetime()
        RETURN s
        """
        
        try:
            async with self._driver.session(database=self.config.database) as session:
                result = await session.run(query, sessionId=session_id, name=name)
                record = await result.single()
                return record is not None
        except Exception as e:
            logger.warning(f"Failed to create session in Neo4j: {e}")
            await self._enable_fallback(e)
            self._ensure_fallback_session(session_id, name)
            return True

    async def delete_session(self, session_id: str) -> bool:
        """Delete a session and all its entities/relations."""
        if self.use_fallback:
            self._fallback_graphs.pop(session_id, None)
            self._fallback_sessions.pop(session_id, None)
            return True

        query = """
        MATCH (s:Session {id: $sessionId})
        OPTIONAL MATCH (s)-[:CONTAINS]->(e:Entity {sessionId: $sessionId})
        OPTIONAL MATCH (e)-[r]-()
        DETACH DELETE e, r
        DELETE s
        RETURN count(s) as deleted
        """
        
        try:
            async with self._driver.session(database=self.config.database) as session:
                result = await session.run(query, sessionId=session_id)
                record = await result.single()
                return record and record.get('deleted', 0) >= 0
        except Exception as e:
            logger.warning(f"Failed to delete session in Neo4j: {e}")
            await self._enable_fallback(e)
            self._fallback_graphs.pop(session_id, None)
            self._fallback_sessions.pop(session_id, None)
            return True

    # ===============================
    # ENTITY OPERATIONS
    # ===============================

    async def add_entity(self, entity: Entity) -> bool:
        """Add a single entity to the graph."""
        if self.use_fallback:
            session_id = entity.id.split("_entity_")[0] if "_entity_" in entity.id else "default"
            self._ensure_fallback_session(session_id)
            graph = self._get_fallback_graph(session_id)
            existing_ids = {node.id for node in graph.nodes}
            if entity.id in existing_ids:
                return True

            graph.nodes.append(GraphNode(
                id=entity.id,
                label=entity.name,
                type=entity.type.value if hasattr(entity.type, 'value') else entity.type,
                properties={
                    "confidence": entity.confidence,
                    "date": entity.date_iso or "",
                    "latitude": entity.latitude,
                    "longitude": entity.longitude,
                }
            ))
            return True

        query = """
        MERGE (e:Entity {id: $id, sessionId: $sessionId})
        SET e.name = $name,
            e.type = $type,
            e.normalizedName = $normalizedName,
            e.confidence = $confidence,
            e.startPos = $startPos,
            e.endPos = $endPos,
            e.context = $context,
            e.date = $date,
            e.latitude = $latitude,
            e.longitude = $longitude,
            e.countryCode = $countryCode
        WITH e
        MATCH (s:Session {id: $sessionId})
        MERGE (s)-[:CONTAINS]->(e)
        RETURN e.id
        """
        
        try:
            async with self._driver.session(database=self.config.database) as session:
                await session.run(query, **{
                    "id": entity.id,
                    "sessionId": entity.id.split("_entity_")[0] if "_entity_" in entity.id else "default",
                    "name": entity.name,
                    "type": entity.type.value if hasattr(entity.type, 'value') else entity.type,
                    "normalizedName": entity.normalized_name or "",
                    "confidence": entity.confidence,
                    "startPos": entity.start_pos,
                    "endPos": entity.end_pos,
                    "context": entity.context,
                    "date": entity.date_iso or "",
                    "latitude": entity.latitude,
                    "longitude": entity.longitude,
                    "countryCode": entity.country_code or ""
                })
                return True
        except Exception as e:
            logger.warning(f"Failed to store entity in Neo4j: {e}")
            await self._enable_fallback(e)
            return await self.add_entity(entity)

    async def add_entities_batch(self, entities: List[Entity], session_id: str) -> int:
        """Add multiple entities in a batch for performance."""
        if not entities:
            return 0

        if self.use_fallback:
            self._ensure_fallback_session(session_id)
            graph = self._get_fallback_graph(session_id)
            existing_ids = {node.id for node in graph.nodes}
            added = 0
            for e in entities:
                if e.id in existing_ids:
                    continue
                graph.nodes.append(GraphNode(
                    id=e.id,
                    label=e.name,
                    type=e.type.value if hasattr(e.type, 'value') else e.type,
                    properties={
                        "confidence": e.confidence,
                        "date": e.date_iso or "",
                        "latitude": e.latitude,
                        "longitude": e.longitude,
                    }
                ))
                existing_ids.add(e.id)
                added += 1
            return added

        # Create session if needed
        await self.create_session(session_id)
        
        # Batch insert
        query = """
        UNWIND $entities AS entity
        MERGE (e:Entity {id: entity.id, sessionId: $sessionId})
        SET e.name = entity.name,
            e.type = entity.type,
            e.normalizedName = entity.normalizedName,
            e.confidence = entity.confidence,
            e.startPos = entity.startPos,
            e.endPos = entity.endPos,
            e.context = entity.context,
            e.date = entity.date,
            e.latitude = entity.latitude,
            e.longitude = entity.longitude,
            e.countryCode = entity.countryCode
        WITH e, entity
        MATCH (s:Session {id: $sessionId})
        MERGE (s)-[:CONTAINS]->(e)
        RETURN count(e) as count
        """
        
        entities_data = []
        for e in entities:
            entities_data.append({
                "id": e.id,
                "name": e.name,
                "type": e.type.value if hasattr(e.type, 'value') else e.type,
                "normalizedName": e.normalized_name or "",
                "confidence": e.confidence,
                "startPos": e.start_pos,
                "endPos": e.end_pos,
                "context": e.context,
                "date": e.date_iso or "",
                "latitude": e.latitude,
                "longitude": e.longitude,
                "countryCode": e.country_code or ""
            })
        
        try:
            async with self._driver.session(database=self.config.database) as session:
                result = await session.run(query, entities=entities_data, sessionId=session_id)
                record = await result.single()
                return record.get('count', 0) if record else 0
        except Exception as e:
            logger.warning(f"Failed to store entities in Neo4j: {e}")
            await self._enable_fallback(e)
            return await self.add_entities_batch(entities, session_id)

    async def get_entities(self, session_id: str) -> List[Entity]:
        """Get all entities for a session."""
        if self.use_fallback:
            self._ensure_fallback_session(session_id)
            graph = self._get_fallback_graph(session_id)
            return [
                Entity(
                    id=node.id,
                    name=node.label,
                    type=node.type,
                    confidence=node.properties.get('confidence', 0.8),
                    start_pos=0,
                    end_pos=0,
                    context='',
                    normalized_name=None,
                    date_iso=node.properties.get('date') or None,
                    latitude=node.properties.get('latitude'),
                    longitude=node.properties.get('longitude'),
                    country_code=None
                )
                for node in graph.nodes
            ]

        query = """
        MATCH (s:Session {id: $sessionId})-[:CONTAINS]->(e:Entity)
        RETURN e
        ORDER BY e.startPos
        """
        
        entities = []
        async with self._driver.session(database=self.config.database) as session:
            result = await session.run(query, sessionId=session_id)
            async for record in result:
                e = record.get('e')
                if e:
                    entities.append(Entity(
                        id=e.get('id', ''),
                        name=e.get('name', ''),
                        type=e.get('type', 'LOC'),
                        confidence=e.get('confidence', 0.8),
                        start_pos=e.get('startPos', 0),
                        end_pos=e.get('endPos', 0),
                        context=e.get('context', ''),
                        normalized_name=e.get('normalizedName'),
                        date_iso=e.get('date') if e.get('date') else None,
                        latitude=e.get('latitude'),
                        longitude=e.get('longitude'),
                        country_code=e.get('countryCode')
                    ))
        
        return entities

    # ===============================
    # RELATION OPERATIONS
    # ===============================

    async def add_relation(self, relation: Relation) -> bool:
        """Add a single relation to the graph."""
        session_id = relation.id.split("_rel_")[0] if "_rel_" in relation.id else "default"

        if self.use_fallback:
            self._ensure_fallback_session(session_id)
            graph = self._get_fallback_graph(session_id)
            existing_edge_ids = {edge.id for edge in graph.edges}
            edge_id = relation.id
            if edge_id in existing_edge_ids:
                return True

            graph.edges.append(GraphEdge(
                id=edge_id,
                source=relation.source_name,
                target=relation.target_name,
                label=relation.relation_type,
                properties={"confidence": relation.confidence}
            ))
            return True

        query = """
        MATCH (source:Entity {id: $sourceId, sessionId: $sessionId})
        MATCH (target:Entity {id: $targetId, sessionId: $sessionId})
        CALL apoc.create.relationship(source, $type, {
            id: $id,
            confidence: $confidence,
            source: $extractionMethod
        }, target) YIELD rel
        RETURN rel
        """
        
        # Find entities by name if IDs not available
        source_id = f"{session_id}_entity_{hash(relation.source_name) % 1000}"
        target_id = f"{session_id}_entity_{hash(relation.target_name) % 1000}"
        
        try:
            async with self._driver.session(database=self.config.database) as session:
                # Try to find entities by name
                find_query = """
                MATCH (e:Entity {sessionId: $sessionId})
                WHERE toLower(e.normalizedName) CONTAINS toLower($name)
                   OR toLower(e.name) CONTAINS toLower($name)
                RETURN e.id AS entityId LIMIT 1
                """
                
                source_result = await session.run(find_query, sessionId=session_id, name=relation.source_name)
                source_record = await source_result.single()
                if source_record:
                    source_id = source_record['entityId']
                
                target_result = await session.run(find_query, sessionId=session_id, name=relation.target_name)
                target_record = await target_result.single()
                if target_record:
                    target_id = target_record['entityId']
                
                # Create relation
                create_query = """
                MATCH (source:Entity {id: $sourceId, sessionId: $sessionId})
                MATCH (target:Entity {id: $targetId, sessionId: $sessionId})
                CREATE (source)-[r:RELATES_TO {
                    id: $id,
                    type: $type,
                    confidence: $confidence,
                    source: $extractionMethod,
                    sessionId: $sessionId
                }]->(target)
                RETURN r
                """
                await session.run(create_query,
                    sourceId=source_id,
                    targetId=target_id,
                    id=relation.id,
                    type=relation.relation_type,
                    confidence=relation.confidence,
                    extractionMethod=relation.extraction_method,
                    sessionId=session_id
                )
                return True
        except Exception as e:
            logger.warning(f"Failed to create relation in Neo4j: {e}")
            await self._enable_fallback(e)
            return await self.add_relation(relation)

    async def add_relations_batch(self, relations: List[Relation], session_id: str) -> int:
        """Add multiple relations in a batch."""
        if not relations:
            return 0

        if self.use_fallback:
            self._ensure_fallback_session(session_id)
            graph = self._get_fallback_graph(session_id)
            existing_edge_ids = {edge.id for edge in graph.edges}
            count = 0
            for rel in relations:
                if rel.id in existing_edge_ids:
                    continue
                graph.edges.append(GraphEdge(
                    id=rel.id,
                    source=rel.source_name,
                    target=rel.target_name,
                    label=rel.relation_type,
                    properties={"confidence": rel.confidence}
                ))
                count += 1
            return count
        
        count = 0
        for rel in relations:
            if await self.add_relation(rel):
                count += 1
        
        return count

    # ===============================
    # GRAPH EXPORT
    # ===============================

    async def get_graph(self, session_id: str) -> KnowledgeGraph:
        """Get the complete knowledge graph for a session."""
        if self.use_fallback:
            self._ensure_fallback_session(session_id)
            return self._get_fallback_graph(session_id)

        query = """
        MATCH (s:Session {id: $sessionId})-[:CONTAINS]->(e:Entity)
        OPTIONAL MATCH (e)-[r]->(other)
        WHERE other.sessionId = $sessionId
        RETURN e, collect({
            targetId: other.id,
            targetName: other.name,
            targetType: other.type,
            relationType: coalesce(r.type, type(r)),
            confidence: r.confidence
        }) as relations
        """
        
        nodes = []
        edges = []
        node_ids = set()
        
        try:
            async with self._driver.session(database=self.config.database) as session:
                result = await session.run(query, sessionId=session_id)
                async for record in result:
                    e = record.get('e')
                    if e and e.get('id') not in node_ids:
                        node_ids.add(e.get('id'))
                        nodes.append(GraphNode(
                            id=e.get('id', ''),
                            label=e.get('name', ''),
                            type=e.get('type', ''),
                            properties={
                                "confidence": e.get('confidence', 0),
                                "date": e.get('date', ''),
                                "latitude": e.get('latitude'),
                                "longitude": e.get('longitude')
                            }
                        ))
                        
                        # Add edges
                        for rel in record.get('relations', []):
                            if rel and rel.get('targetId'):
                                edge_id = f"{rel.get('relationType')}_{rel.get('targetId')}"
                                if edge_id not in [edge.id for edge in edges]:
                                    edges.append(GraphEdge(
                                        id=edge_id,
                                        source=e.get('id', ''),
                                        target=rel.get('targetId', ''),
                                        label=rel.get('relationType', 'RELATES_TO'),
                                        properties={
                                            "confidence": rel.get('confidence', 0)
                                        }
                                    ))
        except Exception as e:
            logger.warning(f"Failed to fetch graph from Neo4j: {e}")
            await self._enable_fallback(e)
            return self._get_fallback_graph(session_id)

        return KnowledgeGraph(nodes=nodes, edges=edges, session_id=session_id)

    async def clear_graph(self, session_id: str) -> bool:
        """Clear all entities and relations for a session."""
        if self.use_fallback:
            self._fallback_graphs.pop(session_id, None)
            self._fallback_sessions.pop(session_id, None)
            return True

        query = """
        MATCH (s:Session {id: $sessionId})
        OPTIONAL MATCH (s)-[:CONTAINS]->(e:Entity {sessionId: $sessionId})
        OPTIONAL MATCH (e)-[r]-()
        DETACH DELETE e, r
        DELETE s
        """
        
        try:
            async with self._driver.session(database=self.config.database) as session:
                await session.run(query, sessionId=session_id)
                return True
        except Exception as e:
            logger.warning(f"Failed to clear graph in Neo4j: {e}")
            await self._enable_fallback(e)
            self._fallback_graphs.pop(session_id, None)
            self._fallback_sessions.pop(session_id, None)
            return True


# Singleton instance
_graph_service: Optional[GraphService] = None


def get_graph_service() -> GraphService:
    """Get the singleton graph service instance."""
    global _graph_service
    if _graph_service is None:
        _graph_service = GraphService()
    return _graph_service
