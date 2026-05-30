# Environment variables

## Racine `.env` (Docker Compose)

Voir `.env.example` — variables partagées pour la stack.

## Frontend `frontend/.env`

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_API_URL` | Yes | URL FastAPI NLP (ex. `http://localhost:8000`) |
| `VITE_NODE_API_URL` | Yes | URL Express (ex. `http://localhost:3000`) |
| `VITE_MAPBOX_ACCESS_TOKEN` | Yes | Token public Mapbox |

## Backend NLP `backend-nlp/.env`

| Variable | Default | Description |
|----------|---------|-------------|
| `NEO4J_URI` | `bolt://localhost:7687` | Neo4j bolt URL |
| `NEO4J_USER` | `neo4j` | Utilisateur |
| `NEO4J_PASSWORD` | — | Mot de passe |
| `NER_BACKEND` | `ontonotes` | Backend NER |
| `MISTRAL_API_KEY` | — | Clé API Mistral (What-If, StoryPin, summarize) |
| `FRONTEND_URLS` | localhost:5173 | CORS |
| `TESTING` | — | `1` = skip preload NER (tests) |

## Backend API `backend-api/.env`

| Variable | Description |
|----------|-------------|
| `JWT_SECRET` | Secret signature JWT |
| `POSTGRES_URI` | Connection string PostgreSQL |
| `NEO4J_URI` | Neo4j (si utilisé côté API) |
| `NLP_API_URL` | URL du service FastAPI |
| `FRONTEND_URLS` | CORS |
