# The Temporal Atlas

<div align="center">

**Plateforme intelligente de transformation de textes historiques en graphes de connaissances interactifs**

[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Status](https://img.shields.io/badge/status-beta-orange)
[![Python](https://img.shields.io/badge/Python-3.11+-green)](https://python.org)
[![React](https://img.shields.io/badge/React-18-61dafb)](https://react.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.109-009688)](https://fastapi.tiangolo.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://typescriptlang.org)
[![Neo4j](https://img.shields.io/badge/Neo4j-5.18-008CC1)](https://neo4j.com)

[Démarrage rapide](#démarrage-rapide) · [Architecture](#architecture) · [Pipeline NLP](#phase-2--pipeline-nlp) · [API Reference](#api-reference) · [Évaluation](#évaluation)

</div>

---

## Qu'est-ce que Temporal Atlas ?

**Temporal Atlas** est une plateforme web académique qui transforme automatiquement des textes historiques en visualisations géospatiales et graphes de connaissances interactifs. Elle combine des modèles de NLP de pointe (CamemBERT, GLiNER, REBEL) avec des algorithmes de graphe (NetworkX, Neo4j) et une interface React moderne pour offrir une expérience d'analyse historique immersive.

Soumettez un texte historique. Obtenez un graphe de connaissances, une carte interactive, une simulation d'influence, et une synthèse narrative — en moins de 3 secondes.

## À qui s'adresse cette plateforme ?

| Profil | Usage |
|--------|-------|
| **Enseignants** | Créer des sessions partagées avec les étudiants, analyser des sources historiques en classe |
| **Étudiants** | Explorer les relations entre acteurs historiques via des visualisations interactives |
| **Chercheurs** | Extraire des triplets (sujet, relation, objet) de corpus historiques multilingues |
| **Explorateurs** | Analyser librement tout texte historique sans compte requis |

---

## Fonctionnalités

### Extraction d'entités nommées (NER Multi-backend)

Identification automatique de 14 types d'entités historiques avec 4 backends interchangeables.

```
Texte : "Charles Martel remporta la bataille de Poitiers en 732 face aux Omeyyades."
         |
         v  Pipeline NER (CamemBERT par défaut)
         |
         +-- Charles Martel          --> PER  (confiance: 0.94)
         +-- bataille de Poitiers    --> EVT  (confiance: 0.88)
         +-- 732                     --> DATE (confiance: 0.91)
         +-- Omeyyades               --> ORG  (confiance: 0.82)
```

| Type | Exemples | Type | Exemples |
|------|----------|------|----------|
| `PER` | Napoléon, Soliman | `EVT` | Révolution française |
| `LOC` | Anatolie, Poitiers | `TREATY` | Paix de Westphalie |
| `ORG` | Carolingiens | `DYNASTY` | Mérovingiens |
| `DATE` | 732, XVe siècle | `RELIGION` | Islam, Christianisme |
| `EMPIRE` | Empire Ottoman | `MILITARY` | Grande Armée |
| `KINGDOM` | Royaume de France | `TRADEROUTE` | Route de la Soie |
| `CITY` | Constantinople | `BATTLE` | Waterloo |

### Graphe de connaissances interactif

Knowledge Graph historique avec physique ForceAtlas2, détection de communautés géopolitiques et analyse d'influence NetworkX.

```
                    [Charles Martel]
                    PER · score: 0.91
                   /        |        \
           dirige /   combat|   allié_de\
                /           |            \
    [Francs]        [Omeyyades]        [Pépin III]
     ORG                ORG                PER
                         |
                   situé_à|
                         |
                     [Poitiers]
                      LOC · lat:46.58 lon:0.34
```

**13 relations canoniques :** `combat`, `dirige`, `gouverne`, `alliance`, `situé_à`, `appartient_à`, `succède_à`, `contemporain_de`, `commerce_avec`, `conquiert`, `fait_partie_de`, `allié_de`, `vassal_de`

### Simulation What-If

Supprimez ou ajoutez un acteur historique et observez l'impact sur le réseau :

```
Delta_S = (S_après - S_avant) / S_avant x 100%
```

### Propagation d'influence

Simulez la diffusion d'un événement via BFS pondéré (facteur de décroissance δ = 0.6) :

```
Source --> voisins (score x 0.6 x confidence) --> voisins2 (score x 0.36 x confidence)
```

### Mode Salle de classe (Temps réel)

Sessions partagées via Socket.IO. L'enseignant soumet une analyse — tous les étudiants connectés la reçoivent instantanément.

```
[Professeur]                            [Étudiants]
     |                                       |
     |-- join-session ---------------------->|
     |-- share-analysis ------------------->| (broadcast temps réel)
     |                            +---------+
     |<-- annotation ------------ |étudiant1|
     |<-- cursor-move ----------- |étudiant2|
                                  +---------+
```

---

## Architecture

### Vue d'ensemble — Architecture 3-tiers microservices

```
+---------------------------------------------------------------------+
|                         UTILISATEUR                                  |
|                    http://localhost:5173                             |
+-----------------------------+---------------------------------------+
                              |
+-----------------------------v---------------------------------------+
|               FRONTEND  (React 18 + Vite + TypeScript)             |
|                                                                     |
|   [Zustand store]   [React Query]   [React Router v6]              |
|   état global NLP   cache HTTP      / /explorer /classroom         |
|   + auth persist    + retry auto    /auth /verify                  |
|                                                                     |
|   Vite Proxy: /api/v1 --> :8000  |  /auth, /socket.io --> :3000   |
+----------+------------------------------------------+--------------+
           |                                          |
           v                                          v
+-------------------+                    +----------------------+
|   BACKEND NLP     |                    |   BACKEND API        |
|   FastAPI :8000   |                    |   Express.js :3000   |
|                   |                    |                      |
|  /api/v1/process  |                    |  /api/auth  JWT      |
|  /api/v1/whatif   |                    |  /api/sessions CRUD  |
|  /api/v1/propag.  |                    |  /api/export PDF     |
|  /api/v1/analytic |                    |  /socket.io  WS      |
|  /api/v1/extract  |                    |                      |
+--------+----------+                    +----------+-----------+
         |                                          |
    +----v----+                             +-------v----+
    |  Neo4j  |                             | PostgreSQL |
    |  :7687  |                             |   :5432    |
    |  Graph  |                             | Users +    |
    |  Store  |                             | Sessions   |
    +---------+                             +------------+
```

### Pipeline NLP — Flux de traitement séquentiel

```
POST /api/v1/process  { text, language, options }
         |
         v
+------------------------------------------------------------+
|  STEP 1 -- NER  (ner_service.py)              ~420ms      |
|                                                            |
|  NER_BACKEND=camembert (défaut)                           |
|  Jean-Baptiste/camembert-ner-with-dates                   |
|  --> entities: [{name, type, confidence, start, end}]     |
+--------------------+---------------------------------------+
                     |
                     v
+------------------------------------------------------------+
|  STEP 2 -- RELATIONS  (relation_service.py)   ~680ms      |
|                                                            |
|  Pattern-based (FR + EN regex) + REBEL (si dispo)        |
|  --> relations: [{source, predicate, target, confidence}] |
+--------------------+---------------------------------------+
                     |
                     v
+------------------------------------------------------------+
|  STEP 3 -- GEOCODAGE  (geocoding_service.py)   ~95ms      |
|                                                            |
|  Nominatim API + TTLCache(maxsize=1024, ttl=86400s)       |
|  --> entities enrichies: latitude, longitude              |
+--------------------+---------------------------------------+
                     |
                     v
+------------------------------------------------------------+
|  STEP 4 -- KNOWLEDGE GRAPH  (graph_service.py)  ~35ms     |
|                                                            |
|  Neo4j AsyncGraphDatabase (MERGE upsert)                  |
|  Fallback: graphe en mémoire si Neo4j indisponible        |
|  --> KnowledgeGraph: {nodes[], edges[], session_id}       |
+--------------------+---------------------------------------+
                     |
                     v
         ProcessResponse
         { entities, relations, graph,
           processing_times, metadata }
         Total: ~2.4s (CPU, texte 500 mots)
```

### Architecture Frontend — Flux de données

```
main.tsx
  +-- App.tsx
        +-- ErrorBoundary           (capture toutes les erreurs JS)
        +-- QueryClientProvider     (React Query - cache + retry)
        +-- BrowserRouter
              +-- AuthInitializer   (vérifie JWT localStorage au démarrage)
              +-- MainLayout
                    +-- Navbar      (login / logout / badge rôle)
                    +-- Routes
                          +-- /             --> HomePage
                          +-- /auth         --> LoginForm + RegisterForm
                          +-- /explorer     --> ImprovedExplorerPage [PRINCIPAL]
                          +-- /classroom    --> ClassroomPage (Socket.IO)
                    +-- Footer
        +-- Toaster                 (notifications toast)

ImprovedExplorerPage
  +-- État local (useState)
  |     text · language · activeTab · analysisDuration
  +-- État global (Zustand - persist localStorage)
  |     entities · relations · knowledgeGraph · sessionId · isProcessing
  +-- État auth (Zustand - persist localStorage)
  |     user · token · role · isAuthenticated
  +-- useMutation (React Query)
  |     POST /api/v1/process --> onSuccess --> update Zustand store
  +-- Panneau gauche
  |     Zone texte · import PDF/TXT/DOCX/PPTX · bouton analyser
  +-- Panneau droit -- 6 onglets (React.lazy + Suspense)
        +-- ResultsPanel          --> tableau entités (immédiat)
        +-- MapView               --> Mapbox GL       (lazy)
        +-- HistoricalGraphView   --> vis-network FA2 (lazy)
        +-- WhatIfPanel           --> simulation      (lazy)
        +-- PropagationPanel      --> BFS diffusion   (lazy)
        +-- SummaryPanel          --> Mistral LLM     (lazy)
```

---

## Structure du projet

```
temporal-atlas/
|
+-- frontend/                      # React 18 + Vite + TypeScript
|   +-- src/
|   |   +-- main.tsx               # Point d'entrée
|   |   +-- App.tsx                # Routes + providers + Navbar
|   |   +-- pages/
|   |   |   +-- ImprovedExplorerPage.tsx   # Page principale d'analyse
|   |   |   +-- ClassroomPage.tsx          # Mode salle de classe
|   |   |   +-- AuthPage.tsx               # Login / Register
|   |   |   +-- HomePage.tsx               # Page d'accueil
|   |   +-- components/
|   |   |   +-- HistoricalGraph/
|   |   |   |   +-- HistoricalGraphView.tsx # vis-network ForceAtlas2
|   |   |   |   +-- GraphFindings.tsx       # Analyse communautés
|   |   |   +-- Map/MapView.tsx             # Mapbox GL
|   |   |   +-- Timeline/TimelineView.tsx   # D3.js timeline
|   |   |   +-- WhatIf/WhatIfPanel.tsx      # Simulation contrefactuelle
|   |   |   +-- Propagation/PropagationPanel.tsx
|   |   |   +-- Summary/SummaryPanel.tsx    # Narrativisation Mistral
|   |   |   +-- History/HistoryPanel.tsx    # Historique local
|   |   |   +-- ResultsPanel.tsx            # Tableau entités
|   |   +-- store/
|   |   |   +-- index.ts           # Zustand état NLP (persist)
|   |   |   +-- authStore.ts       # Zustand auth JWT (persist)
|   |   +-- services/
|   |   |   +-- api.ts             # Axios client centralisé
|   |   |   +-- historicalGraphApi.ts
|   |   |   +-- historyStore.ts    # Historique local (localStorage)
|   |   +-- types/                 # TypeScript types partagés
|   +-- vite.config.ts             # Proxy + manualChunks (6 vendors)
|   +-- package.json
|
+-- backend-nlp/                   # FastAPI + Python 3.11
|   +-- app/
|   |   +-- main.py                # FastAPI + lifespan + CORS
|   |   +-- routers/
|   |   |   +-- process.py         # POST /api/v1/process (pipeline)
|   |   |   +-- whatif.py          # POST /api/v1/whatif
|   |   |   +-- propagation.py     # POST /api/v1/propagation
|   |   |   +-- analytics.py       # GET  /api/v1/analytics/{id}
|   |   |   +-- extract.py         # POST /api/v1/extract (PPTX/DOCX)
|   |   |   +-- historical_graph.py
|   |   |   +-- health.py
|   |   +-- services/
|   |   |   +-- ner_service.py           # NER multi-backend
|   |   |   +-- relation_service.py      # REBEL + patterns
|   |   |   +-- geocoding_service.py     # Nominatim + cache
|   |   |   +-- graph_service.py         # Neo4j AsyncDriver
|   |   |   +-- llm_service.py           # Mistral API
|   |   |   +-- propagation_service.py   # BFS diffusion
|   |   |   +-- clustering_service.py    # NetworkX communities
|   |   +-- models/schemas.py            # Pydantic models
|   +-- requirements.txt
|   +-- .env.example
|
+-- backend-api/                   # Express.js + Node.js
|   +-- src/
|   |   +-- index.js               # Express + Socket.IO server
|   |   +-- routes/
|   |   |   +-- auth.js            # POST /api/auth/login|register
|   |   |   +-- sessions.js        # CRUD /api/sessions
|   |   |   +-- export.js          # POST /api/export/pdf|json
|   |   +-- socket/
|   |   |   +-- classroom.js       # Socket.IO events temps réel
|   |   +-- middleware/
|   |       +-- auth.js            # JWT verify
|   |       +-- rateLimiter.js     # express-rate-limit
|   |       +-- errorHandler.js
|   +-- package.json
|
+-- .gitignore
+-- .env.example
+-- README.md
```

---

## Démarrage rapide

### Prérequis

| Outil | Version | Usage |
|-------|---------|-------|
| Python | 3.11+ | Backend NLP |
| Node.js | 18+ | Backend API + Frontend |
| Neo4j | 5.x | Graphe de connaissances (optionnel) |
| PostgreSQL | 14+ | Utilisateurs et sessions |

### Installation

**1. Cloner le dépôt**

```bash
git clone https://github.com/VOTRE-USERNAME/temporal-atlas.git
cd temporal-atlas
```

**2. Backend NLP**

```bash
cd backend-nlp

# Créer l'environnement virtuel
python -m venv .venv
.venv\Scripts\activate          # Windows
# source .venv/bin/activate     # Linux/Mac

# Installer les dépendances
pip install -r requirements.txt

# Configurer les variables d'environnement
cp .env.example .env
```

**3. Backend API**

```bash
cd backend-api
npm install
cp .env.example .env
```

**4. Frontend**

```bash
cd frontend
npm install
```

### Configuration

**`backend-nlp/.env`**
```env
NER_BACKEND=camembert
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=votre-mdp
MISTRAL_API_KEY=votre-cle-mistral
FRONTEND_URLS=http://localhost:5173
```

**`backend-api/.env`**
```env
DATABASE_URL=postgresql://user:password@localhost:5432/temporal_atlas
JWT_SECRET=votre-secret-jwt-fort
JWT_EXPIRES_IN=7d
FRONTEND_URLS=http://localhost:5173
PORT=3000
```

### Lancement

Ouvrir **3 terminaux** :

```bash
# Terminal 1 — Backend NLP (port 8000)
cd backend-nlp
.venv\Scripts\activate
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

```bash
# Terminal 2 — Backend API (port 3000)
cd backend-api
npm run dev
```

```bash
# Terminal 3 — Frontend (port 5173)
cd frontend
npm run dev
```

Ouvrir **http://localhost:5173**

> **Ordre recommandé :** backend-nlp en premier (chargement modèles NLP ~30s), puis backend-api, puis frontend.

### Vérification

```bash
curl http://localhost:8000/health
# {"status":"healthy","service":"temporal-atlas-nlp"}

curl http://localhost:3000/health
# {"status":"healthy","service":"temporal-atlas-api"}

# Documentation Swagger interactive
# http://localhost:8000/docs
```

---

## Phase 1 — Interface et authentification

### Système d'authentification

```
POST /api/auth/register  -->  Création compte (username, email, password, role)
POST /api/auth/login     -->  JWT access token + refresh token
GET  /api/auth/me        -->  Profil utilisateur (vérifié au démarrage)
POST /api/auth/logout    -->  Révocation token
```

**4 rôles disponibles :**

| Rôle | Accès | Description |
|------|-------|-------------|
| `explorer` | `/explorer` | Analyse libre |
| `student` | `/explorer` + `/classroom` | Étudiant connecté |
| `professor` | `/explorer` + `/classroom` | Création et partage de sessions |
| `admin` | Tout | Administration complète |

---

## Phase 2 — Pipeline NLP

### NER Multi-backend

| Backend | Modèle | Force |
|---------|--------|-------|
| `camembert` (défaut) | Jean-Baptiste/camembert-ner-with-dates | Meilleur pour le français |
| `gliner` | urchade/gliner_multi-v2.1 | Zéro-shot, labels libres |
| `wikineural` | Babelscape/wikineural-multilingual-ner | 9 langues |
| `custom` | XLM-RoBERTa fine-tuné local | Domaine spécifique |

### Score d'influence composite

```
S_influence(v) = 0.40 x degree_norm(v)
               + 0.35 x betweenness_norm(v)
               + 0.25 x pagerank_norm(v)
```

| Métrique | Poids | Signification |
|----------|-------|---------------|
| Degree | 40% | Nombre de connexions directes |
| Betweenness | 35% | Fréquence comme intermédiaire dans les chemins |
| PageRank | 25% | Importance pondérée par le prestige des voisins |

### API principale

```http
POST /api/v1/process
Content-Type: application/json

{
  "text": "Votre texte historique...",
  "language": "fr",
  "options": {
    "extractRelations": true,
    "geocode": true,
    "generateEmbeddings": false
  }
}
```

**Réponse :**
```json
{
  "success": true,
  "session_id": "session_a1b2c3d4",
  "entities": [
    { "name": "Charles Martel", "type": "PER", "confidence": 0.94 }
  ],
  "relations": [
    { "source_name": "Charles Martel", "relation_type": "combat",
      "target_name": "Omeyyades", "confidence": 0.82 }
  ],
  "graph": { "nodes": [...], "edges": [...] },
  "processing_time": {
    "ner": 0.42, "relations": 0.68, "geocoding": 0.09,
    "graph": 0.04, "total": 1.23
  }
}
```

---

## Phase 3 — Graphe de connaissances

### Stockage Neo4j

```cypher
-- Nœud entité (upsert MERGE)
MERGE (n:Entity {text: $text, label: $label})
ON CREATE SET n.id = $id, n.created_at = timestamp()
ON MATCH  SET n.updated_at = timestamp()

-- Relation typée (upsert MERGE)
MATCH (a:Entity {text: $source})
MATCH (b:Entity {text: $target})
MERGE (a)-[r:RELATION {type: $type}]->(b)
SET r.confidence = $confidence
```

> Si Neo4j est indisponible, un graphe NetworkX est construit en mémoire. **La plateforme fonctionne sans Neo4j.**

---

## Phase 4 — Modules de simulation

### What-If

```http
POST /api/v1/whatif
{ "session_id": "...", "action": "remove", "entity_name": "Charles Martel" }
```

### Propagation BFS

```http
POST /api/v1/propagation
{ "session_id": "...", "source_entity": "Bataille de Poitiers",
  "max_depth": 3, "decay": 0.6 }
```

---

## Phase 5 — Optimisations frontend

### Lazy loading (React.lazy + Suspense)

```typescript
const MapView          = lazy(() => import('@/components/Map/MapView'))
const HistoricalGraphView = lazy(() => import('@/components/HistoricalGraph/HistoricalGraphView'))
const WhatIfPanel      = lazy(() => import('@/components/WhatIf/WhatIfPanel'))
const PropagationPanel = lazy(() => import('@/components/Propagation/PropagationPanel'))
const SummaryPanel     = lazy(() => import('@/components/Summary/SummaryPanel'))
const TimelineView     = lazy(() => import('@/components/Timeline/TimelineView'))
```

### Bundle splitting Vite

| Chunk | Contenu | Taille approx. |
|-------|---------|----------------|
| `vendor-react` | react, react-dom | ~140 Ko |
| `vendor-vis` | vis-network, vis-data | ~820 Ko |
| `vendor-mapbox` | mapbox-gl | ~1.1 Mo |
| `vendor-d3` | d3 | ~300 Ko |
| `vendor-pdfjs` | pdfjs-dist | ~920 Ko |
| `vendor-ui` | @tanstack, framer-motion | ~180 Ko |

### Import de fichiers

| Format | Extraction | Méthode |
|--------|------------|---------|
| `.pdf` | Navigateur | pdfjs-dist (aucun envoi serveur) |
| `.txt` | Navigateur | FileReader API |
| `.pptx` / `.docx` | Serveur | python-pptx / python-docx |

---

## Phase 6 — Mode Salle de classe

### Événements Socket.IO

| Événement | Direction | Description |
|-----------|-----------|-------------|
| `join-session` | Client → Serveur | Rejoindre une session |
| `share-analysis` | Prof → Serveur | Partager analyse (broadcast) |
| `analysis-shared` | Serveur → Étudiants | Réception analyse |
| `annotation` | Étudiant → Serveur | Annotation collaborative |
| `request-sync` | Client → Serveur | Sync si arrivée tardive |
| `user-joined/left` | Serveur → Tous | Mise à jour participants |

---

## API Reference

### Backend NLP

| Méthode | Endpoint | Description |
|---------|----------|-------------|
| `GET` | `/health` | Health check |
| `POST` | `/api/v1/process` | Pipeline NLP complet |
| `POST` | `/api/v1/process/batch` | Traitement batch |
| `POST` | `/api/v1/extract` | Extraction depuis fichier |
| `POST` | `/api/v1/whatif` | Simulation contrefactuelle |
| `POST` | `/api/v1/propagation` | Propagation BFS |
| `GET` | `/api/v1/analytics/{session_id}` | Métriques ML |
| `GET` | `/docs` | Swagger UI |

### Backend API

| Méthode | Endpoint | Auth | Description |
|---------|----------|------|-------------|
| `POST` | `/api/auth/register` | Non | Inscription |
| `POST` | `/api/auth/login` | Non | Connexion JWT |
| `GET` | `/api/auth/me` | Oui | Profil |
| `GET` | `/api/sessions` | Oui | Lister sessions |
| `POST` | `/api/sessions` | Prof | Créer session |
| `POST` | `/api/export/pdf` | Oui | Export PDF |
| `GET` | `/health` | Non | Health + DB status |

---

## Évaluation

### Résultats NER — 3 scénarios historiques

| Scénario | Langue | Entités | Relations | F1 macro | Durée |
|----------|--------|---------|-----------|----------|-------|
| Bataille de Poitiers (732) | FR | 24 | 18 | **0.85** | 2.1s |
| Empire Ottoman — Soliman | FR | 31 | 27 | **0.83** | 2.6s |
| Révolution française (1789–1815) | FR | 42 | 38 | **0.85** | 3.2s |
| **Moyenne globale** | | | | **0.84** | **2.6s** |

### Performance par type d'entité (Révolution française)

| Type | Précision | Rappel | F1 |
|------|-----------|--------|----|
| Person | 0.94 | 0.91 | **0.92** |
| Location | 0.89 | 0.92 | **0.90** |
| Organization | 0.85 | 0.82 | **0.83** |
| Event | 0.83 | 0.80 | **0.81** |
| Date | 0.80 | 0.77 | **0.78** |

### Performance système

| Composant | Temps moyen (CPU) |
|-----------|-------------------|
| NER CamemBERT | 420ms |
| Extraction relations | 680ms |
| Géocodage (cache chaud) | 95ms |
| Insertion Neo4j | 35ms |
| Métriques NetworkX | 28ms |
| Narrativisation Mistral | 1 200ms |
| **Pipeline total** | **~2 460ms** |

---

## Stack technique

| Couche | Technologies |
|--------|-------------|
| **Frontend** | React 18, TypeScript 5.3, Vite 5, TailwindCSS 3 |
| **État global** | Zustand 4 (persist localStorage) |
| **Requêtes HTTP** | TanStack React Query 5, Axios |
| **Graphe** | vis-network 10 (ForceAtlas2) |
| **Carte** | Mapbox GL 3, Leaflet 1.9 |
| **Timeline** | D3.js 7 |
| **Temps réel** | Socket.IO 4 |
| **PDF** | pdfjs-dist 5 (client-side) |
| **Backend NLP** | Python 3.11, FastAPI 0.109, Uvicorn |
| **NER** | CamemBERT, GLiNER, WikiNeural, XLM-RoBERTa |
| **Relations** | REBEL (BART seq2seq) + Pattern matching FR/EN |
| **Graphe KG** | Neo4j 5.18 (AsyncGraphDatabase) |
| **Analyse réseau** | NetworkX 3.2 (PageRank, betweenness, communautés) |
| **LLM** | Mistral API (mistral-small-latest) |
| **Géocodage** | Nominatim (OpenStreetMap) + TTLCache |
| **Backend API** | Node.js 18, Express 4, Socket.IO 4 |
| **Base de données** | PostgreSQL 14, Neo4j 5 |
| **Auth** | JWT, bcryptjs, express-rate-limit |
| **Sécurité** | Helmet.js, CORS, rate limiting |

---

## Licence

MIT License — voir [LICENSE](LICENSE) pour les détails.

---

## Remerciements

- **[CamemBERT](https://camembert-model.fr/)** — Modèle de langue français (Inria, Facebook AI)
- **[GLiNER](https://github.com/urchade/GLiNER)** — NER zéro-shot multilingue
- **[REBEL](https://github.com/babelscape/rebel)** — Extraction de relations seq2seq
- **[vis-network](https://visjs.github.io/vis-network/)** — Visualisation de graphes
- **[Mapbox GL](https://www.mapbox.com/)** — Cartographie interactive
- **[NetworkX](https://networkx.org/)** — Analyse de graphes Python
- **[Mistral AI](https://mistral.ai/)** — LLM européen pour la narrativisation
- **[FastAPI](https://fastapi.tiangolo.com/)** — Framework API Python
- **[Neo4j](https://neo4j.com/)** — Base de données orientée graphe

---

<div align="center">

**The Temporal Atlas** — Où l'histoire rencontre l'intelligence artificielle.

*Projet de fin d'études — Université Mohammed V, Rabat · 2025–2026*

</div>
