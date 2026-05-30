# Phase 1 — Recherche et conception (Mois 1–2)

<p align="center">
  <img src="images/phase1_overview.svg" alt="Phase 1 overview" width="700">
</p>

## Objectifs

- Analyser les outils **Digital Humanities** (Palladio, Recogito, spaCy seul, etc.)
- Définir le **positionnement** de Temporal Atlas (pipeline end-to-end)
- Concevoir l'**architecture** 3-tiers et le schéma **Neo4j / PostgreSQL**
- Préparer les **prompts What-If** et le cahier des charges

## Livrables

| Livrable | Emplacement dépôt |
|----------|-------------------|
| Rapport d'analyse | Rapport PFE ch. 2 |
| Cahier des charges | `docs/project/development-phases.md` |
| Architecture système | [Architecture](../../architecture/index.md) |
| Schéma graphe | `database/neo4j/schema.cypher` |
| Prompts LLM | `backend-nlp/app/prompts/whatif_prompts.py` |

## Architecture cible (Phase 1)

```mermaid
flowchart TB
    U[Utilisateur] --> F[React Frontend]
    F --> NLP[FastAPI NLP]
    F --> API[Express API]
    NLP --> N4J[(Neo4j)]
    API --> PG[(PostgreSQL)]
```

## Décisions de conception

1. **Séparation NLP / Auth** — FastAPI pour ML, Express pour sessions Classroom
2. **Neo4j** pour le knowledge graph queryable + fallback mémoire
3. **Mistral** retenu pour le LLM en production (coût, JSON mode)
4. **Mapbox + D3 + vis-network** pour les trois vues principales

## Interface (wireframe → Phase 2)

L'Explorer adopte une barre d'onglets : Résultats | Carte | Knowledge Graph | What-If | Propagation | Synthèse.

## Suite

→ [Phase 2 — Pipeline NLP](../phase-2/index.md)
