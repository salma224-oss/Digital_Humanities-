# Development phases (PFE)

Plan de développement sur **6 mois** (début stage : 23/03/2026) — Centre d'Innovation Pédagogiques, UM5R.

## Phase 1 — Recherche & conception (mois 1–2)

| Livrable CDC | Statut |
|--------------|--------|
| Analyse Digital Humanities | Fait — README + docs |
| Architecture | Fait — `docs/architecture/` |
| Schéma Neo4j / PostgreSQL | Fait — `database/` |
| Design prompts What-If | Fait — `app/prompts/whatif_prompts.py` |

## Phase 2 — Pipeline NLP (mois 3)

| Livrable CDC | Statut |
|--------------|--------|
| Setup React + FastAPI + Docker | Fait |
| NER multilingue | Fait — OntoNotes5 / GLiNER / custom |
| Knowledge graph | Fait — Neo4j + fallback |
| ML clustering v1 | Fait — DBSCAN, Isolation Forest |

## Phase 3 — What-If & Propagation (mois 4)

| Livrable CDC | Statut |
|--------------|--------|
| What-If LLM | Fait — **Mistral** (pas GPT-4) |
| Propagation animée | Fait — SIR + Mapbox |
| Pattern detector | Fait — similarité inter-périodes |
| Visualisation complète | Fait |

## Phase 4 — Classroom & export (mois 5)

| Livrable CDC | Statut |
|--------------|--------|
| Auth multi-rôles | Fait |
| Sessions + WebSocket | Fait |
| Annotations collaboratives | Fait |
| Export PDF/PNG | Fait |
| Bibliothèque communautaire | **Non fait** |

## Phase 5 — Tests & finalisation (mois 6)

| Livrable CDC | Statut |
|--------------|--------|
| Playtests profs | Planifié |
| Optimisation perf | Benchmark script |
| Documentation | Ce dépôt `docs/` |
| Rapport + soutenance + vidéo | En cours |

## Écarts CDC ↔ implémentation

| Élément CDC | Implémentation réelle |
|-------------|----------------------|
| GPT-4 / Claude | **Mistral API** |
| Ollama principal | Optionnel / non branché en prod |
| XGBoost | **scikit-learn** |
| StoryPin BD + DALL·E | **Texte LLM** + SVG |
| Carte animée slider | **Oui** (MapView) |
| Double timeline What-If | **Non** |
| Redis cache | Docker profile optionnel seulement |

Cette table doit figurer dans le rapport PFE pour transparence académique.
