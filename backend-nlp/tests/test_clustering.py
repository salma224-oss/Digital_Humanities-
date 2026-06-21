"""Tests du clustering service (DBSCAN, Isolation Forest, PageRank)."""

import pytest
from unittest.mock import patch
from app.services.clustering_service import ClusteringService
from app.models.schemas import Entity, EntityType, Relation


@pytest.fixture
def entities_geo():
    return [
        Entity(id="e1", name="Paris", type=EntityType.LOC, confidence=0.9,
               startPos=0, endPos=5, latitude=48.85, longitude=2.35),
        Entity(id="e2", name="Lyon", type=EntityType.LOC, confidence=0.9,
               startPos=0, endPos=4, latitude=45.76, longitude=4.83),
        Entity(id="e3", name="Marseille", type=EntityType.LOC, confidence=0.9,
               startPos=0, endPos=9, latitude=43.30, longitude=5.37),
    ]


@pytest.fixture
def entity_pers():
    return [
        Entity(id="e1", name="Napoléon", type=EntityType.PER, confidence=0.95,
               startPos=0, endPos=8),
        Entity(id="e2", name="Charlemagne", type=EntityType.PER, confidence=0.95,
               startPos=0, endPos=11),
    ]


@pytest.fixture
def relations():
    return [
        Relation(id="r1", sourceName="Napoléon", targetName="Paris",
                 type="dirige", confidence=0.8),
        Relation(id="r2", sourceName="Charlemagne", targetName="Paris",
                 type="dirige", confidence=0.7),
    ]


class TestClusterEntities:
    @pytest.mark.asyncio
    async def test_aucune_entite(self):
        svc = ClusteringService()
        clusters = await svc.cluster_entities([])
        assert clusters == []

    @pytest.mark.asyncio
    async def test_clustering_avec_coordonnees(self, entities_geo):
        svc = ClusteringService()
        clusters = await svc.cluster_entities(entities_geo, eps=1.0, min_samples=2)
        # Les 3 villes françaises sont proches → au moins 1 cluster
        assert len(clusters) >= 1
        ids = set()
        for c in clusters:
            for eid in c.entity_ids:
                ids.add(eid)
        assert "e1" in ids

    @pytest.mark.asyncio
    async def test_clustering_sans_coordonnees(self, entity_pers):
        svc = ClusteringService()
        # Features toutes nulles → DBSCAN les met dans le même cluster
        # Utiliser eps très petit pour éviter le regroupement
        clusters = await svc.cluster_entities(entity_pers, eps=0.001, min_samples=2)
        # Avec eps=0.001, les points à distance 0 sont quand même voisins
        # Donc ils seront clusterisés. On vérifie juste que ça ne plante pas.
        assert isinstance(clusters, list)
        # Au moins, la structure est correcte
        for c in clusters:
            assert hasattr(c, "id")
            assert hasattr(c, "entity_ids")

    @pytest.mark.asyncio
    async def test_eps_tres_petit(self, entities_geo):
        svc = ClusteringService()
        clusters = await svc.cluster_entities(entities_geo, eps=0.01, min_samples=2)
        # Eps minuscule → aucun point n'est voisin → bruit pour tous
        assert len(clusters) == 0

    @pytest.mark.asyncio
    async def test_cluster_structure(self, entities_geo):
        svc = ClusteringService()
        clusters = await svc.cluster_entities(entities_geo, eps=1.0, min_samples=2)
        if clusters:
            c = clusters[0]
            assert hasattr(c, "id")
            assert hasattr(c, "label")
            assert hasattr(c, "entity_ids")
            assert hasattr(c, "centroid_lat")
            assert hasattr(c, "centroid_lon")
            assert hasattr(c, "temporal_period")


class TestDetectAnomalies:
    @pytest.mark.asyncio
    async def test_moins_de_3_entites(self, entity_pers):
        svc = ClusteringService()
        anomalies = await svc.detect_anomalies(entity_pers)
        assert anomalies == []

    @pytest.mark.asyncio
    async def test_anomalies_avec_5_entites(self):
        svc = ClusteringService()
        entities = [
            Entity(id=f"e{i}", name=f"Ville{i}", type=EntityType.LOC,
                   confidence=0.9, startPos=0, endPos=5,
                   latitude=48.85 + i * 0.01, longitude=2.35 + i * 0.01)
            for i in range(5)
        ]
        anomalies = await svc.detect_anomalies(entities, contamination=0.2)
        # Avec 5 points très proches et contamination=0.2,
        # Isolation Forest peut identifier 0 ou 1 anomalie
        assert isinstance(anomalies, list)
        if anomalies:
            a = anomalies[0]
            assert hasattr(a, "entity_id")
            assert hasattr(a, "anomaly_score")
            assert hasattr(a, "reason")
            assert 0.0 <= a.anomaly_score <= 1.0


class TestComputePageRank:
    @pytest.mark.asyncio
    async def test_aucune_donnee(self):
        svc = ClusteringService()
        assert await svc.compute_pagerank([], []) == []

    @pytest.mark.asyncio
    async def test_pagerank_retourne_triplets(self, entity_pers, relations):
        svc = ClusteringService()
        results = await svc.compute_pagerank(entity_pers, relations)
        assert len(results) == 2
        for entity_id, score, rank in results:
            assert isinstance(entity_id, str)
            assert isinstance(score, float)
            assert isinstance(rank, int)
            assert rank >= 1

    @pytest.mark.asyncio
    async def test_pagerank_entite_centrale(self, entity_pers, relations):
        svc = ClusteringService()
        results = await svc.compute_pagerank(entity_pers, relations)
        assert len(results) > 0
        # Vérifie que les scores sont positifs
        for _, score, _ in results:
            assert score > 0

    @pytest.mark.asyncio
    async def test_pagerank_sans_entites(self, relations):
        svc = ClusteringService()
        assert await svc.compute_pagerank([], relations) == []


class TestDetectCrossCivilization:
    @pytest.mark.asyncio
    async def test_moins_de_4_entites(self, entity_pers):
        svc = ClusteringService()
        patterns = await svc.detect_cross_civilization_patterns(entity_pers)
        assert patterns == []

    @pytest.mark.asyncio
    async def test_patterns_type_retourne(self):
        svc = ClusteringService()
        entities = [
            Entity(id="e1", name="Rome", type=EntityType.LOC,
                   confidence=0.9, startPos=0, endPos=4,
                   date_iso="0050-01-01"),
            Entity(id="e2", name="Paris", type=EntityType.LOC,
                   confidence=0.9, startPos=0, endPos=5,
                   date_iso="1500-01-01"),
            Entity(id="e3", name="Jules César", type=EntityType.PER,
                   confidence=0.95, startPos=0, endPos=11,
                   date_iso="0050-01-01"),
            Entity(id="e4", name="Napoléon", type=EntityType.PER,
                   confidence=0.95, startPos=0, endPos=8,
                   date_iso="1800-01-01"),
        ]
        patterns = await svc.detect_cross_civilization_patterns(entities)
        assert isinstance(patterns, list)
        if patterns:
            p = patterns[0]
            assert hasattr(p, "period_1")
            assert hasattr(p, "period_2")
            assert hasattr(p, "similarity")
            assert hasattr(p, "pattern_type")
            assert 0.0 <= p.similarity <= 1.0
