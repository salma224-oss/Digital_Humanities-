"""Pytest configuration — fast unit tests without NER preload."""

import os
import pytest
from unittest.mock import AsyncMock

# Must be set before app.main is imported
os.environ.setdefault("TESTING", "1")
os.environ.setdefault("NEO4J_URI", "bolt://127.0.0.1:19999")  # unreachable → fallback mode


@pytest.fixture
def mock_httpx_post():
    """Fixture that patches httpx.AsyncClient.post and returns the mock."""
    with pytest.MonkeyPatch().context() as mp:
        mock_resp = AsyncMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "choices": [{"message": {"content": "ok"}, "finish_reason": "stop"}]
        }
        mock_client = AsyncMock()
        mock_client.post.return_value = mock_resp
        mock_httpx = AsyncMock()
        mock_httpx.return_value.__aenter__.return_value = mock_client
        mp.setattr("httpx.AsyncClient", mock_httpx)
        yield mock_httpx


@pytest.fixture
def entity_paris():
    from app.models.schemas import Entity, EntityType
    return Entity(
        id="e_paris", name="Paris", type=EntityType.LOC,
        confidence=0.9, startPos=0, endPos=5,
        latitude=48.85, longitude=2.35,
    )


@pytest.fixture
def entity_napoleon():
    from app.models.schemas import Entity, EntityType
    return Entity(
        id="e_napo", name="Napoléon", type=EntityType.PER,
        confidence=0.95, startPos=0, endPos=8,
    )
