# API endpoints

## Backend NLP (FastAPI) — port 8000

Documentation interactive : http://localhost:8000/docs

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| POST | `/api/v1/process` | Pipeline complet NER + relations + géocodage + graphe |
| POST | `/api/v1/process/batch` | Traitement batch |
| POST | `/api/v1/extract` | Extraction texte fichier |
| POST | `/api/v1/historical-graph/build` | Graphe historique typé |
| GET | `/api/v1/analytics/{session_id}` | Analytics complets |
| GET | `/api/v1/analytics/{session_id}/clusters` | Clusters seuls |
| GET | `/api/v1/analytics/{session_id}/pagerank` | PageRank seul |
| POST | `/api/v1/analytics/{session_id}/explain` | Explication entité (Mistral) |
| POST | `/api/v1/analytics/{session_id}/summarize` | Synthèse document |
| POST | `/api/v1/analytics/{session_id}/storypin` | Narration StoryPin |
| POST | `/api/v1/whatif` | Simulation contrefactuelle |
| POST | `/api/v1/propagate` | Propagation SIR |

## Backend API (Express) — port 3000

| Area | Routes | Description |
|------|--------|-------------|
| Auth | `/api/auth/*` | Register, login, magic-link, verify |
| Sessions | `/api/sessions/*` | CRUD sessions Classroom |
| Analysis | `/api/analysis/*` | Proxy / historique analyses |
| Export | `/api/export/*` | PDF / PNG |

## WebSocket

- Namespace Classroom : Socket.IO sur le serveur Express
- Events : `share_analysis`, `annotation`, `participants`, `sync`
