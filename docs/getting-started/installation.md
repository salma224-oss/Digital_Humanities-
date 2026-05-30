# Installation

## Prérequis

| Outil | Version |
|-------|---------|
| Docker & Docker Compose | récent |
| Node.js | 20+ |
| Python | 3.11+ |
| Git | 2.x |

**Clés API recommandées**

- [Mapbox](https://account.mapbox.com/) → `VITE_MAPBOX_ACCESS_TOKEN`
- [Mistral](https://console.mistral.ai/) → `MISTRAL_API_KEY` (What-If, StoryPin, synthèse)

## Installation Docker (recommandée)

```bash
git clone <repo-url> temporal-atlas
cd temporal-atlas

cp .env.example .env
cp frontend/.env.example frontend/.env
cp backend-api/.env.example backend-api/.env
cp backend-nlp/.env.example backend-nlp/.env
```

Éditer au minimum :

```env
# frontend/.env
VITE_MAPBOX_ACCESS_TOKEN=pk....
VITE_API_URL=http://localhost:8000
VITE_NODE_API_URL=http://localhost:3000

# backend-nlp/.env
MISTRAL_API_KEY=...
NEO4J_PASSWORD=temporal_atlas

# backend-api/.env
JWT_SECRET=<long-random-string>
POSTGRES_URI=postgresql://postgres:temporal@postgres:5432/temporal_atlas
```

```bash
docker compose up -d --build
```

Vérifier :

```bash
curl http://localhost:8000/health
curl http://localhost:3000/health   # si route health exposée
```

## Installation locale (développement)

### PostgreSQL & Neo4j

Soit via Docker Compose (services `postgres` et `neo4j` uniquement), soit installations locales alignées sur `database/postgres/init.sql` et `database/neo4j/schema.cypher`.

### Backend NLP

```bash
cd backend-nlp
python -m venv .venv
# Windows
.venv\Scripts\activate
pip install -r requirements.txt
# Modèles spaCy optionnels
python -m spacy download fr_core_news_lg
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

**Note :** le premier chargement NER peut prendre 1–2 minutes (cache Hugging Face).

### Backend API

```bash
cd backend-api
npm ci
cp .env.example .env
node init-db.js    # initialisation schéma si nécessaire
npm run dev
```

### Frontend

```bash
cd frontend
npm ci
cp .env.example .env
npm run dev
```

## Modèle NER custom (optionnel)

Le dossier `backend-nlp/app/models/ner_model/` peut contenir un XLM-R fine-tuné. Les poids (`model.safetensors`) ne sont **pas** versionnés (voir `.gitignore`). Utiliser `NER_BACKEND=custom` après avoir placé les fichiers localement.

## Dépannage

| Problème | Solution |
|----------|----------|
| Carte vide | Vérifier `VITE_MAPBOX_ACCESS_TOKEN` |
| What-If vide | Vérifier `MISTRAL_API_KEY` |
| Neo4j down | Le service bascule en mode mémoire — relancer `docker compose up neo4j` |
| CORS | Aligner `FRONTEND_URLS` dans les backends |
