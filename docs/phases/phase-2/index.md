# Phase 2 — Core Pipeline NLP + ML (Mois 3)

<p align="center">
  <img src="images/phase2_pipeline.svg" alt="Phase 2 NLP pipeline" width="700">
</p>

## Objectifs

- Mettre en place **React + FastAPI + Docker + Neo4j**
- Implémenter le **pipeline NER** multilingue (FR prioritaire)
- Extraire les **relations** historiographiques
- **Géocoder** les lieux et persister le graphe

## Capture — Résultats NLP

<p align="center">
  <img src="../../guides/nlp-pipeline/images/01_ner_results.svg" alt="NER results panel" width="700">
</p>

*Panneau entités et relations après `POST /api/v1/process` — temps typique 2,5–7 s (CPU).*

[Guide complet NLP →](../../guides/nlp-pipeline/index.md)

## Pipeline implémenté

| Étape | Fichier | Technologie |
|-------|---------|-------------|
| NER | `ner_service.py` | OntoNotes5 / GLiNER / règles |
| Relations | `relation_service.py` | Patterns FR/EN, REBEL optionnel |
| Géocodage | `geocoding_service.py` | Nominatim + cache |
| Graphe | `graph_service.py` | Neo4j 5.x |

## Endpoint

```
POST /api/v1/process
```

## ML Phase 2

- Clustering **DBSCAN** — `clustering_service.py`
- Anomalies **Isolation Forest**
- **PageRank** / betweenness — NetworkX

[Guide Analytics →](../../guides/analytics/index.md)

## Suite

→ [Phase 3 — Modules IA](../phase-3/index.md)
