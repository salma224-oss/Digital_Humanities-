"""
Clustering Service - DBSCAN, Isolation Forest, PageRank
Phase 2: ML Analytics for knowledge graphs
"""

import numpy as np
import networkx as nx
from typing import List, Dict, Any, Optional, Tuple
from dataclasses import dataclass
import logging

from sklearn.cluster import DBSCAN
from sklearn.ensemble import IsolationForest

logger = logging.getLogger(__name__)


@dataclass
class Cluster:
    """Represents a cluster of entities."""
    id: str
    label: str
    entity_ids: List[str]
    centroid_lat: float
    centroid_lon: float
    temporal_period: str


@dataclass
class Anomaly:
    """Represents an anomalous entity."""
    entity_id: str
    anomaly_score: float  # 0-1, higher = more anomalous
    reason: str


@dataclass
class Pattern:
    """Recurring pattern detected across civilizations/epochs."""
    id: str
    period_1: str
    period_2: str
    similarity: float
    pattern_type: str
    entity_ids_1: List[str]
    entity_ids_2: List[str]
    description: str


class ClusteringService:
    """
    Clustering and anomaly detection service.
    
    Provides:
    - DBSCAN clustering for spatio-temporal grouping
    - Isolation Forest for anomaly detection
    - NetworkX PageRank for entity importance
    """

    def __init__(self):
        self._initialized = False

    def initialize(self) -> None:
        """Initialize the service."""
        self._initialized = True
        logger.info("Clustering service initialized")

    async def cluster_entities(
        self,
        entities: List[Any],
        embeddings: Optional[np.ndarray] = None,  # reserved for future embedding-based clustering
        eps: float = 0.5,
        min_samples: int = 2
    ) -> List[Cluster]:
        """
        Cluster entities using DBSCAN on spatio-temporal features.
        
        Args:
            entities: List of Entity objects
            embeddings: Optional pre-computed embeddings
            eps: DBSCAN epsilon parameter
            min_samples: Minimum samples per cluster
            
        Returns:
            List of Cluster objects
        """
        if not self._initialized:
            self.initialize()

        if not entities:
            return []

        logger.info(f"Clustering {len(entities)} entities with DBSCAN")

        # Build feature matrix
        features = []
        entity_indices = []
        
        for i, entity in enumerate(entities):
            # Extract features: latitude, longitude, date
            lat = entity.latitude if entity.latitude else 0
            lon = entity.longitude if entity.longitude else 0
            
            # Parse date to year
            date_year = 0
            if entity.date_iso:
                try:
                    date_year = int(entity.date_iso[:4])
                except:
                    date_year = 0
            
            # Normalize year to 0-1 range (1000-2000)
            if date_year > 0:
                date_year = (date_year - 1000) / 1000
            
            features.append([lat / 90, lon / 180, date_year])
            entity_indices.append(i)

        features = np.array(features)
        
        # Apply DBSCAN
        clustering = DBSCAN(eps=eps, min_samples=min_samples).fit(features)
        
        # Build clusters
        clusters = []
        labels = clustering.labels_
        
        for cluster_id in set(labels):
            if cluster_id == -1:
                continue  # Noise points
            
            indices = [i for i, l in enumerate(labels) if l == cluster_id]
            
            if len(indices) >= 2:
                cluster_entities = [entities[entity_indices[i]] for i in indices]
                
                # Compute centroid
                lats = [e.latitude for e in cluster_entities if e.latitude]
                lons = [e.longitude for e in cluster_entities if e.longitude]
                
                centroid_lat = np.mean(lats) if lats else 0
                centroid_lon = np.mean(lons) if lons else 0
                
                # Temporal period
                dates = [e.date_iso for e in cluster_entities if e.date_iso]
                temporal_period = self._get_temporal_period(dates)
                
                # Generate label
                names = [e.name for e in cluster_entities[:3]]
                label = f"Cluster: {', '.join(names[:2])}"
                
                cluster = Cluster(
                    id=f"cluster_{cluster_id}",
                    label=label,
                    entity_ids=[e.id for e in cluster_entities],
                    centroid_lat=centroid_lat,
                    centroid_lon=centroid_lon,
                    temporal_period=temporal_period
                )
                clusters.append(cluster)

        logger.info(f"Found {len(clusters)} clusters")
        return clusters

    async def detect_anomalies(
        self,
        entities: List[Any],
        embeddings: Optional[np.ndarray] = None,  # reserved for future embedding-based clustering
        contamination: float = 0.1
    ) -> List[Anomaly]:
        """
        Detect anomalies using Isolation Forest.
        
        Args:
            entities: List of Entity objects
            embeddings: Optional pre-computed embeddings
            contamination: Expected proportion of anomalies
            
        Returns:
            List of Anomaly objects
        """
        if not self._initialized:
            self.initialize()

        if len(entities) < 3:
            return []

        logger.info(f"Detecting anomalies in {len(entities)} entities")

        # Build feature matrix
        features = []
        for entity in entities:
            lat = (entity.latitude or 0) / 90
            lon = (entity.longitude or 0) / 180
            conf = entity.confidence
            
            # Entity type as one-hot
            type_scores = {"PER": 0, "LOC": 0, "ORG": 0, "EVT": 0, "DATE": 0}
            type_str = entity.type.value if hasattr(entity.type, 'value') else entity.type
            if type_str in type_scores:
                type_scores[type_str] = 1
            
            features.append([
                lat, lon, conf,
                type_scores["PER"], type_scores["LOC"],
                type_scores["ORG"], type_scores["EVT"], type_scores["DATE"]
            ])

        features = np.array(features)
        
        # Apply Isolation Forest
        iso_forest = IsolationForest(
            contamination=contamination,
            random_state=42
        )
        predictions = iso_forest.fit_predict(features)
        scores = iso_forest.decision_function(features)
        
        # Normalize scores to 0-1
        scores = (scores - scores.min()) / (scores.max() - scores.min())
        
        # Build anomalies (negative predictions are anomalies)
        anomalies = []
        for i, (pred, score) in enumerate(zip(predictions, scores)):
            if pred == -1:  # Anomaly
                entity = entities[i]
                anomalies.append(Anomaly(
                    entity_id=entity.id,
                    anomaly_score=float(1 - score),  # Higher = more anomalous
                    reason=self._explain_anomaly(entity, score)
                ))

        anomalies.sort(key=lambda x: x.anomaly_score, reverse=True)
        
        logger.info(f"Found {len(anomalies)} anomalies")
        return anomalies

    async def compute_pagerank(
        self,
        entities: List[Any],
        relations: List[Any]
    ) -> List[Tuple[str, float, int]]:
        """
        Compute PageRank on the entity graph.
        
        Args:
            entities: List of Entity objects
            relations: List of Relation objects
            
        Returns:
            List of (entity_id, score, rank) tuples
        """
        if not self._initialized:
            self.initialize()

        if not entities or not relations:
            return []

        logger.info(f"Computing PageRank for {len(entities)} entities")

        # Build NetworkX graph
        G = nx.DiGraph()
        
        # Add nodes
        for entity in entities:
            G.add_node(entity.id, label=entity.name, type=entity.type)
        
        # Add edges
        for relation in relations:
            # Find source and target IDs
            source_id = self._find_entity_id(relation.source_name, entities)
            target_id = self._find_entity_id(relation.target_name, entities)
            
            if source_id and target_id:
                G.add_edge(source_id, target_id, 
                          weight=relation.confidence,
                          type=relation.relation_type)

        # Compute PageRank
        try:
            pagerank = nx.pagerank(G, weight='weight')
            
            # Sort by score
            ranked = sorted(pagerank.items(), key=lambda x: x[1], reverse=True)
            
            # Add ranks
            result = [(entity_id, score, rank + 1) 
                     for rank, (entity_id, score) in enumerate(ranked)]
            
            logger.info(f"PageRank computed, top entity: {result[0] if result else 'None'}")
            return result
            
        except Exception as e:
            logger.error(f"PageRank computation failed: {e}")
            return []

    async def detect_cross_civilization_patterns(
        self,
        entities: List[Any],
    ) -> List[Pattern]:
        """
        Detect recurring structural patterns across civilizations and epochs.

        Algorithm:
        1. Group entities by temporal period (Antiquity, Middle Ages, etc.)
        2. Build a feature vector per period: entity-type distribution + geo centroid
        3. Cosine similarity between all period pairs
        4. Return pairs with similarity > 0.65 as cross-civilisation patterns
        """
        if len(entities) < 4:
            return []

        from sklearn.metrics.pairwise import cosine_similarity as cos_sim

        type_order = ["PER", "LOC", "ORG", "EVT", "DATE"]

        # Group entities by temporal period
        period_groups: Dict[str, List[Any]] = {}
        for entity in entities:
            period = self._get_temporal_period(
                [entity.date_iso] if entity.date_iso else []
            )
            period_groups.setdefault(period, []).append(entity)

        # Need at least 2 non-trivial periods
        valid_periods = {p: ents for p, ents in period_groups.items() if len(ents) >= 2}
        if len(valid_periods) < 2:
            return []

        def _feature_vector(ents: List[Any]) -> np.ndarray:
            total = len(ents)
            type_dist = []
            for t in type_order:
                count = sum(
                    1 for e in ents
                    if (e.type.value if hasattr(e.type, "value") else str(e.type)) == t
                )
                type_dist.append(count / total)

            lats = [e.latitude for e in ents if e.latitude]
            lons = [e.longitude for e in ents if e.longitude]
            avg_lat = (np.mean(lats) / 90) if lats else 0.0
            avg_lon = (np.mean(lons) / 180) if lons else 0.0
            avg_conf = float(np.mean([e.confidence for e in ents]))
            # Normalize entity count (log scale, capped at 10)
            count_feat = min(np.log1p(total) / np.log1p(50), 1.0)

            return np.array(type_dist + [avg_lat, avg_lon, avg_conf, count_feat])

        period_data = {
            p: {"vector": _feature_vector(ents), "entities": ents}
            for p, ents in valid_periods.items()
        }

        periods = list(period_data.keys())
        patterns: List[Pattern] = []

        for i in range(len(periods)):
            for j in range(i + 1, len(periods)):
                p1, p2 = periods[i], periods[j]
                v1 = period_data[p1]["vector"].reshape(1, -1)
                v2 = period_data[p2]["vector"].reshape(1, -1)
                similarity = float(cos_sim(v1, v2)[0][0])

                if similarity >= 0.65:
                    ents1 = period_data[p1]["entities"]
                    ents2 = period_data[p2]["entities"]
                    ptype = self._classify_pattern(ents1, ents2)
                    patterns.append(Pattern(
                        id=f"pattern_{i}_{j}",
                        period_1=p1,
                        period_2=p2,
                        similarity=round(similarity, 3),
                        pattern_type=ptype,
                        entity_ids_1=[e.id for e in ents1],
                        entity_ids_2=[e.id for e in ents2],
                        description=(
                            f"{ptype} détecté entre {p1} et {p2} "
                            f"(similarité {round(similarity * 100)}%)"
                        ),
                    ))

        patterns.sort(key=lambda x: x.similarity, reverse=True)
        logger.info(f"Cross-civilisation patterns found: {len(patterns)}")
        return patterns

    def _classify_pattern(self, ents1: List[Any], ents2: List[Any]) -> str:
        """Classify the type of cross-period structural similarity."""
        def type_ratio(ents: List[Any], t: str) -> float:
            types = [(e.type.value if hasattr(e.type, "value") else str(e.type)) for e in ents]
            return types.count(t) / len(types) if types else 0.0

        lats1 = [e.latitude for e in ents1 if e.latitude]
        lats2 = [e.latitude for e in ents2 if e.latitude]
        if lats1 and lats2 and abs(np.mean(lats1) - np.mean(lats2)) < 15:
            return "Récurrence géographique"

        if type_ratio(ents1, "PER") > 0.5 and type_ratio(ents2, "PER") > 0.5:
            return "Structure de pouvoir similaire"

        if type_ratio(ents1, "EVT") > 0.3 and type_ratio(ents2, "EVT") > 0.3:
            return "Événements historiques récurrents"

        if type_ratio(ents1, "ORG") > 0.3 and type_ratio(ents2, "ORG") > 0.3:
            return "Dynamique organisationnelle similaire"

        return "Similarité structurelle"

    async def compute_centrality(
        self,
        entities: List[Any],
        relations: List[Any],
    ) -> List[Tuple[str, float, float]]:
        """
        Compute betweenness centrality alongside PageRank.

        Returns list of (entity_id, pagerank_score, betweenness_score).
        """
        if not entities or not relations:
            return []

        G = nx.DiGraph()
        for entity in entities:
            G.add_node(entity.id)
        for relation in relations:
            src = self._find_entity_id(relation.source_name, entities)
            tgt = self._find_entity_id(relation.target_name, entities)
            if src and tgt:
                G.add_edge(src, tgt, weight=relation.confidence)

        try:
            pr = nx.pagerank(G, weight="weight")
            bc = nx.betweenness_centrality(G, normalized=True, weight="weight")
            return [
                (eid, float(pr.get(eid, 0)), float(bc.get(eid, 0)))
                for eid in pr
            ]
        except Exception as e:
            logger.error(f"Centrality computation failed: {e}")
            return []

    def _get_temporal_period(self, dates: List[str]) -> str:
        """Determine the temporal period from dates."""
        if not dates:
            return "Unknown period"
        
        years = []
        for date in dates:
            try:
                year = int(date[:4])
                years.append(year)
            except:
                pass
        
        if not years:
            return "Unknown period"
        
        avg_year = int(np.mean(years))
        
        if avg_year < 500:
            return "Antiquity"
        elif avg_year < 1000:
            return "Early Middle Ages"
        elif avg_year < 1300:
            return "High Middle Ages"
        elif avg_year < 1500:
            return "Late Middle Ages"
        elif avg_year < 1700:
            return "Early Modern Period"
        elif avg_year < 1900:
            return "Modern Period"
        else:
            return "Contemporary Period"

    def _explain_anomaly(self, entity: Any, score: float = 0.0) -> str:  # noqa: ARG002
        """Generate explanation for anomaly."""
        reasons = []
        
        if not entity.latitude and not entity.longitude:
            reasons.append("no geolocation")
        
        if entity.confidence < 0.6:
            reasons.append("low confidence")
        
        if not entity.date_iso:
            reasons.append("no temporal data")
        
        if not reasons:
            reasons.append("isolated in feature space")
        
        return f"Anomaly due to: {', '.join(reasons)}"

    def _find_entity_id(self, name: str, entities: List[Any]) -> Optional[str]:
        """Find entity ID by name."""
        name_lower = name.lower()
        for entity in entities:
            if entity.name.lower() == name_lower:
                return entity.id
            if entity.normalized_name and entity.normalized_name.lower() == name_lower:
                return entity.id
        return None


# Singleton
_clustering_service: Optional[ClusteringService] = None


def get_clustering_service() -> ClusteringService:
    """Get the singleton clustering service instance."""
    global _clustering_service
    if _clustering_service is None:
        _clustering_service = ClusteringService()
        _clustering_service.initialize()
    return _clustering_service
