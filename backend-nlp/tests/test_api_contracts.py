"""Tests des contrats API (format des requêtes/réponses)."""

import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


class TestHealthEndpoint:
    def test_health(self):
        resp = client.get("/health")
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "healthy"
        assert "service" in data
        assert "version" in data

    def test_health_detailed(self):
        resp = client.get("/health/detailed")
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "healthy"
        assert "services" in data


class TestProcessEndpoint:
    def test_process_text(self):
        resp = client.post("/api/v1/process", json={
            "text": "Napoléon est né à Ajaccio.",
            "language": "fr",
        })
        assert resp.status_code == 200
        data = resp.json()
        assert data["success"] is True
        assert "entities" in data
        assert "relations" in data
        assert "graph" in data

    def test_process_empty_text(self):
        resp = client.post("/api/v1/process", json={
            "text": "",
            "language": "fr",
        })
        assert resp.status_code == 422


class TestWhatIfEndpoint:
    def test_whatif(self):
        resp = client.post("/api/v1/whatif", json={
            "session_id": "test_session",
            "hypothesis": "Que se serait-il passé si Napoléon avait gagné à Waterloo?",
            "language": "fr",
        })
        data = resp.json()
        assert "success" in data
        assert "consequences" in data
        assert "reasoning" in data

    def test_whatif_hypothesis_trop_courte(self):
        resp = client.post("/api/v1/whatif", json={
            "session_id": "test_session",
            "hypothesis": "abc",
            "language": "fr",
        })
        assert resp.status_code == 422


class TestPropagationEndpoint:
    def test_propagation(self):
        resp = client.post("/api/v1/propagate", json={
            "session_id": "test_session_p",
            "entities_payload": [
                {"id": "e1", "name": "Paris", "type": "LOC",
                 "start_pos": 0, "end_pos": 5, "latitude": 48.85, "longitude": 2.35,
                 "confidence": 0.9},
                {"id": "e2", "name": "Lyon", "type": "LOC",
                 "start_pos": 10, "end_pos": 14, "latitude": 45.76, "longitude": 4.83,
                 "confidence": 0.9},
            ],
            "relations_payload": [
                {"id": "r1", "source_name": "Paris", "target_name": "Lyon",
                 "type": "connected_to", "confidence": 0.8},
            ],
            "beta": 0.3,
            "gamma": 0.1,
            "iterations": 20,
        })
        data = resp.json()
        assert "steps" in data
        assert "statistics" in data
        assert "animation_frames" in data

    def test_propagation_sans_donnees(self):
        resp = client.post("/api/v1/propagate", json={
            "session_id": "test_session_p2",
        })
        data = resp.json()
        assert resp.status_code == 404 or data.get("statistics", {}).get("attack_rate", -1) == 0.0


class TestRootEndpoint:
    def test_root(self):
        resp = client.get("/")
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "running"
        assert "name" in data
        assert "version" in data
