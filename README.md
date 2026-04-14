# The Temporal Atlas

**Plateforme web intelligente de transformation de textes historiques en visualisations géospatiales et knowledge graphs**

![Version](https://img.shields.io/badge/version-0.1.0--alpha-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Stage](https://img.shields.io/badge/stage-PFE-orange)

## 🎯 Présentation

The Temporal Atlas transforme automatiquement n'importe quel texte historique brut en :
- 🗺️ **Carte animée géospatiale** avec slider temporel
- 📅 **Timeline interactive** (D3.js)
- 🔗 **Knowledge Graph** de relations (Neo4j)

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         FRONTEND                                  │
│                    React + Vite + TypeScript                     │
│              Leaflet + OpenStreetMap │ D3.js │ Socket.io-client  │
└────────────────────────────┬────────────────────────────────────┘
                             │ HTTP / WebSocket
┌────────────────────────────┴────────────────────────────────────┐
│                      BACKEND SERVICES                            │
│  ┌──────────────────────┐      ┌──────────────────────┐          │
│  │   FastAPI (NLP/ML)   │      │  Node.js (Auth/API)  │          │
│  │   • wikineural-ner    │      │   • JWT Auth         │          │
│  │   • REBEL relation    │      │   • Sessions         │          │
│  │   • Mistral (Ollama)  │      │   • Socket.io        │          │
│  └──────────┬───────────┘      └──────────┬───────────┘          │
│             │                              │                      │
└─────────────┼──────────────────────────────┼──────────────────────┘
              │                              │
┌─────────────┴──────────────┐  ┌─────────────┴──────────────┐
│        Neo4j               │  │       PostgreSQL            │
│   Knowledge Graph          │  │   Users, Sessions, Cache    │
│   Relations & Entities     │  │                             │
└────────────────────────────┘  └─────────────────────────────┘
```

## 🚀 Démarrage Rapide

### Prérequis
- Docker & Docker Compose
- 8GB RAM minimum (pour les modèles ML)
- Python 3.11+
- Node.js 20+

### Lancement complet (dev)

```bash
# Cloner le repo
git clone https://github.com/yourusername/temporal-atlas.git
cd temporal-atlas

# Lancer tous les services
docker-compose up -d

# OU sans Docker (développement local)
cd backend-nlp && pip install -r requirements.txt && uvicorn app.main:app --reload &
cd backend-api && npm install && npm run dev &
cd frontend && npm install && npm run dev
```

### Accès aux services
- **Frontend** : http://localhost:5173
- **API FastAPI** : http://localhost:8000
- **API Node** : http://localhost:3000
- **Swagger Docs** : http://localhost:8000/docs
- **Neo4j Browser** : http://localhost:7474 (neo4j/temporal_atlas)
- **Grafana** : http://localhost:3001 (optionnel)

## 📂 Structure du Projet

```
temporal-atlas/
├── frontend/              # React + Vite + TypeScript
├── backend-nlp/           # FastAPI - NLP et ML
├── backend-api/           # Node.js - Auth et sessions
├── database/
│   ├── postgres/          # Schéma PostgreSQL
│   └── neo4j/             # Contraintes Cypher
├── docs/
│   └── rapport-pfe/       # Rapport de stage
└── docker-compose.yml    # Orchestration complète
```

## 🔧 Technologies

### Frontend
- React 18 + Vite + TypeScript
- Tailwind CSS + Framer Motion
- Leaflet + OpenStreetMap (gratuit, sans API key)
- D3.js v7 (visualisation)
- Socket.io-client

### Backend NLP
- FastAPI + Python 3.11
- HuggingFace Transformers (wikineural-multilingual-ner, rebel-large)
- spaCy (fr_core_news_lg, en_core_web_trf)
- sentence-transformers
- Neo4j Driver
- Mistral-7B-Instruct via Ollama

### Backend API
- Node.js 20 + Express
- Socket.io
- JWT (jsonwebtoken)
- Bcrypt

### Base de données
- PostgreSQL 15 (utilisateurs, sessions, cache)
- Neo4j Community (knowledge graph)

## 📊 Modèles NLP Utilisés

| Modèle | Rôle | Source |
|--------|------|--------|
| wikineural-multilingual-ner | NER multilingue | HuggingFace |
| rebel-large | Extraction de relations | HuggingFace |
| fr_core_news_lg | Post-processing NER FR | spaCy |
| en_core_web_trf | Post-processing NER EN | spaCy |
| paraphrase-multilingual-MiniLM | Embeddings | HuggingFace |
| Mistral-7B-Instruct | LLM (What If, StoryPin) | Ollama |

## 🎓 Phases du Projet

- **Phase 1** : Recherche & Architecture (Mois 1-2)
- **Phase 2** : Core Pipeline NLP + ML (Mois 3)
- **Phase 3** : Visualisation + What If + Propagation (Mois 4)
- **Phase 4** : Mode Classroom + StoryPin + Export (Mois 5)
- **Phase 5** : Tests, Optimisation & Soutenance (Mois 6)

## 📖 Documentation

- [Architecture technique](./docs/architecture.md)
- [Documentation API](./docs/api.md)
- [Guide de contribution](./CONTRIBUTING.md)

## 📝 License

MIT License - voir [LICENSE](LICENSE)

---

**Projet de Fin d'Études** - 2026
