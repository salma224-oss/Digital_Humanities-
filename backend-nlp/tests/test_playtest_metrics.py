"""
Integration tests — academic playtest scenarios.

Run locally when NLP API and models are available:
  set TESTING=
  pytest -m integration tests/test_playtest_metrics.py -v
"""

import json
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app

FIXTURES = Path(__file__).parent / "fixtures" / "playtest_scenarios.json"

# Full texts live in frontend; integration test uses API with excerpt or loaded file
SCENARIO_TEXTS = {
    "bataille-poitiers-732": (
        "En octobre 732, Charles Martel affronta Abd el-Rahman entre Poitiers et Tours. "
        "La victoire des Francs consolida le pouvoir carolingien en Gaule."
    ),
}


def _load_scenarios():
    with open(FIXTURES, encoding="utf-8") as f:
        return json.load(f)


def _count_by_type(entities: list, entity_type: str) -> int:
    return sum(1 for e in entities if (e.get("type") or e.get("entity_type")) == entity_type)


@pytest.mark.integration
@pytest.mark.slow
@pytest.mark.asyncio
@pytest.mark.parametrize("scenario", _load_scenarios())
async def test_playtest_entity_recall(scenario: dict):
    """Recall per entity type vs expected counts (with tolerance)."""
    text = SCENARIO_TEXTS.get(scenario["id"])
    if not text:
        pytest.skip(f"No embedded text for {scenario['id']} — load full text from frontend")

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test", timeout=120.0) as client:
        response = await client.post(
            "/api/v1/process",
            json={
                "text": text,
                "language": scenario.get("language", "fr"),
                "options": {"extract_relations": True, "geocode": False},
            },
        )

    assert response.status_code == 200, response.text
    data = response.json()
    entities = data.get("entities") or []
    expected = scenario["expectedEntities"]
    tol = scenario.get("tolerance_per_type", 2)

    for etype, target in expected.items():
        found = _count_by_type(entities, etype)
        assert found >= max(0, target - tol), (
            f"{scenario['id']}: {etype} expected >={target - tol}, got {found}"
        )
