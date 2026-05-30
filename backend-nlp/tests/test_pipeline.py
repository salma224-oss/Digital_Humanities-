"""
Tests for the NLP Pipeline - Phase 2

These tests will validate:
1. NER extraction (wikineural + spaCy)
2. Relation extraction (REBEL)
3. Geocoding (Nominatim)
4. Neo4j persistence
"""

import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app


@pytest.fixture
def sample_text():
    return """
    La Peste Noire frappa l'Europe en 1347, arrivant par les ports
    de Sicile. En 1348, elle atteignit Paris, tuant un tiers de la
    population. Le roi Philippe VI de France ordonna une enquête à
    la faculté de médecine de Paris.
    """


@pytest.fixture
def sample_entities():
    return [
        {"name": "Peste Noire", "type": "EVT", "startPos": 3, "endPos": 14},
        {"name": "Europe", "type": "LOC", "startPos": 28, "endPos": 34},
        {"name": "1347", "type": "DATE", "startPos": 43, "endPos": 47},
        {"name": "Sicile", "type": "LOC", "startPos": 82, "endPos": 88},
        {"name": "Paris", "type": "LOC", "startPos": 113, "endPos": 118},
        {"name": "Philippe VI", "type": "PER", "startPos": 156, "endPos": 167},
        {"name": "France", "type": "LOC", "startPos": 171, "endPos": 177},
        {"name": "Faculté de médecine de Paris", "type": "ORG", "startPos": 203, "endPos": 229},
    ]


@pytest.mark.asyncio
async def test_health_endpoint():
    """Test health check endpoint"""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/health")
        assert response.status_code == 200
        assert response.json()["status"] == "healthy"


@pytest.mark.asyncio
async def test_root_endpoint():
    """Test root endpoint"""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/")
        assert response.status_code == 200
        assert "The Temporal Atlas" in response.json()["name"]


@pytest.mark.integration
@pytest.mark.slow
@pytest.mark.asyncio
async def test_process_endpoint(sample_text):
    """Full pipeline — run with: pytest -m integration"""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test", timeout=120.0) as client:
        response = await client.post(
            "/api/v1/process",
            json={"text": sample_text, "language": "fr", "options": {"geocode": False}},
        )
        assert response.status_code == 200
        data = response.json()
        assert "entities" in data
        assert isinstance(data["entities"], list)
