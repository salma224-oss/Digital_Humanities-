"""Unit tests for Pydantic schemas."""

import pytest
from pydantic import ValidationError

from app.models.schemas import Entity, EntityType, ProcessRequest, Relation


def test_entity_valid():
    e = Entity(
        id="e1",
        name="Paris",
        type=EntityType.LOC,
        confidence=0.95,
        startPos=0,
        endPos=5,
        latitude=48.85,
        longitude=2.35,
    )
    assert e.type == EntityType.LOC
    assert e.confidence == 0.95


def test_entity_confidence_bounds():
    with pytest.raises(ValidationError):
        Entity(
            id="e1",
            name="X",
            type=EntityType.PER,
            confidence=1.5,
            startPos=0,
            endPos=1,
        )


def test_process_request_defaults():
    req = ProcessRequest(text="Test historique en 1789.")
    assert req.language == "auto"
    assert req.options["extract_relations"] is True


def test_relation_aliases():
    r = Relation(
        id="r1",
        sourceName="Napoléon",
        targetName="France",
        type="gouverne",
        confidence=0.8,
    )
    assert r.source_name == "Napoléon"
    assert r.relation_type == "gouverne"
