"""Graph service tests — in-memory fallback (no Neo4j required)."""

import pytest

from app.models.schemas import Entity, EntityType, Relation
from app.services.graph_service import GraphConfig, GraphService


@pytest.fixture
async def graph() -> GraphService:
    svc = GraphService(GraphConfig(uri="bolt://127.0.0.1:19999", connection_timeout=0.1))
    await svc.initialize()
    assert svc.use_fallback
    yield svc
    await svc.close()


@pytest.mark.asyncio
async def test_create_session_fallback(graph: GraphService):
    ok = await graph.create_session("playtest_session", "Poitiers 732")
    assert ok is True


@pytest.mark.asyncio
async def test_add_entity_and_relation_fallback(graph: GraphService):
    session = "session_playtest"
    await graph.create_session(session, "Test")

    entity = Entity(
        id=f"{session}_entity_paris",
        name="Paris",
        type=EntityType.LOC,
        confidence=0.9,
        startPos=0,
        endPos=5,
        latitude=48.8566,
        longitude=2.3522,
    )
    assert await graph.add_entity(entity) is True

    rel = Relation(
        id=f"{session}_rel_peste_paris",
        sourceName="Peste Noire",
        targetName="Paris",
        type="affected",
        confidence=0.85,
    )
    assert await graph.add_relation(rel) is True

    kg = await graph.get_graph(session)
    assert len(kg.nodes) >= 1
    assert len(kg.edges) >= 1


@pytest.mark.asyncio
async def test_delete_session_fallback(graph: GraphService):
    sid = "to_delete"
    await graph.create_session(sid, "Temp")
    assert await graph.delete_session(sid) is True


@pytest.mark.asyncio
async def test_fallback_entites_sans_coordonnees(graph: GraphService):
    """Les entités sans coordonnées GPS sont stockées sans erreur en fallback."""
    sid = "session_nogeo"
    await graph.create_session(sid, "Test coordonnées manquantes")

    entity = Entity(
        id=f"{sid}_entity_napo",
        name="Napoléon",
        type=EntityType.PER,
        confidence=0.95,
        startPos=0,
        endPos=8,
    )
    assert await graph.add_entity(entity) is True

    entity2 = Entity(
        id=f"{sid}_entity_france",
        name="France",
        type=EntityType.LOC,
        confidence=0.9,
        startPos=20,
        endPos=26,
    )
    assert await graph.add_entity(entity2) is True

    kg = await graph.get_graph(sid)
    assert len(kg.nodes) == 2
    for node in kg.nodes:
        assert node.properties.get("latitude") is None
        assert node.properties.get("longitude") is None
