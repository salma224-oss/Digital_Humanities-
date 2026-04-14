"""
Clustering Service - DBSCAN, Isolation Forest, PageRank
Phase 2: ML Analytics for knowledge graphs
"""

import numpy as np
import networkx as nx
from typing import List, Dict, Any, Optional, Tuple
import logging

from sklearn.cluster import DBSCAN, KMeans
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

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


from dataclasses import dataclass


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
        embeddings: Optional[np.ndarray] = None,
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
        embeddings: Optional[np.ndarray] = None,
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

    def _explain_anomaly(self, entity: Any, score: float) -> str:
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
