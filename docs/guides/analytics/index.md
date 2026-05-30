# Analytics

Analyses automatiques sur les entités et le graphe d'une session.

## Endpoint

`GET /api/v1/analytics/{session_id}`

Service : `clustering_service.py` — **scikit-learn** + **NetworkX** (pas XGBoost).

## Modules

| Module | Algorithme | Sortie |
|--------|------------|--------|
| Clustering spatio-temporel | DBSCAN | Groupes d'événements |
| Anomalies | Isolation Forest | Dates / entités atypiques |
| PageRank | NetworkX | Acteurs influents |
| Betweenness | NetworkX | Nœuds-ponts |
| Cross-civilization patterns | Cosine similarity embeddings | Paires de périodes similaires |

```mermaid
flowchart LR
    E[Entités] --> C[Clusters]
    E --> A[Anomalies]
    E --> P[PageRank]
    E --> X[Patterns inter-périodes]
```

## Cross-civilization detector

Implémenté dans `detect_cross_civilization_patterns()` :

- Regroupe les entités par période détectée
- Compare les vecteurs (sentence-transformers)
- Seuil similarité ≥ 0.65 → pattern `military`, `trade`, etc.

## Endpoints complémentaires

| Route | Rôle |
|-------|------|
| `POST .../explain` | Explication Mistral d'une entité |
| `POST .../summarize` | Synthèse académique du document |
| `POST .../storypin` | Narration StoryPin |

## UI

- Explorer : analytics consommés pour anomalies sur timeline
- Classroom : onglet **Analytics** dédié (`ClassroomAnalyticsPanel`)
