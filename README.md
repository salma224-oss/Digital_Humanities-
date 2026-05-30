# Temporal Atlas

<div align="center">

<p align="center">
  <img src="docs/assets/header-banner.svg" alt="Temporal Atlas — Plateforme d'analyse historique" width="700">
</p>

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Status](https://img.shields.io/badge/status-beta-orange)
[![Python](https://img.shields.io/badge/Python-3.11+-green)](https://python.org)
[![React](https://img.shields.io/badge/React-18-61dafb)](https://react.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.109-009688)](https://fastapi.tiangolo.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://typescriptlang.org)
[![Neo4j](https://img.shields.io/badge/Neo4j-5.18-008CC1)](https://neo4j.com)

**Plateforme intelligente qui transforme des textes historiques en cartes, timelines et knowledge graphs — avec modules IA (What-If, propagation, narrativisation Mistral).**

*PFE 2026 — Centre d'Innovation Pédagogiques, Université Mohammed V de Rabat*

</div>

---

[Démarrage rapide](#démarrage-rapide) · [Installation détaillée](docs/getting-started/installation.md) · [Guides par phase](#guides-par-phase) · [Guides fonctionnalités](#guides-par-fonctionnalité) · [Démo académique](#démo-académique) · [API Reference](#api-reference)

---

## Qu'est-ce que Temporal Atlas ?

**Temporal Atlas** est une plateforme **Digital Humanities / EdTech** qui enchaîne automatiquement : extraction d'entités nommées (NER), relations historiographiques, géocodage, knowledge graph Neo4j, et visualisations interactives (Mapbox GL, D3.js, vis-network ForceAtlas2).

Chargez un texte historique. Obtenez une **carte géospatiale**, une **frise chronologique**, un **graphe de connaissances** et des **analyses IA** — en moins de 3 secondes, sans écrire de code.

## Mission

Démocratiser l'analyse de sources historiques pour les **enseignants**, **étudiants** et **chercheurs**, en regroupant dans une seule interface ce que les outils existants offrent de façon fragmentée : NER multilingue, visualisation géospatiale, graphe relationnel et simulation contrefactuelle.

## À qui s'adresse cette plateforme ?

| Profil | Usage principal |
|--------|----------------|
| **Enseignants d'histoire / géographie** | Créer des sessions Classroom, projeter la carte et le graphe en amphithéâtre |
| **Étudiants** | Explorer une analyse partagée par le professeur en temps réel |
| **Chercheurs** | Prototyper NER + graphe sur corpus historiques FR/EN |
| **Encadrants / jury PFE** | Parcours documenté phase par phase avec schémas et captures |

## Périmètre fonctionnel

### Ce qui est implémenté

- Pipeline NLP `POST /api/v1/process` — NER, relations, géocodage, graphe Neo4j
- Carte **Mapbox GL** + slider temporel + **timeline D3**
- **Knowledge Graph** ForceAtlas2 + Narrative Findings (hub, conflit, alliance, cluster)
- Analytics — DBSCAN, anomalies, PageRank, patterns inter-périodes
- **What-If** contrefactuel — hypothèse → conséquences narratives (Mistral API)
- **Propagation BFS** sur graphe avec facteur de décroissance configurable
- Mode **Classroom** — JWT, Socket.IO, annotations collaboratives
- Export PDF/PNG + import PDF/PPTX/DOCX côté client et serveur
- CI GitHub Actions + Docker Compose

### Hors périmètre

- GPT-4 / Claude comme LLM principal → **Mistral API** (souveraineté données académiques)
- Double carte contrefactuelle What-If (carte modifiée vs. réelle)
- Bibliothèque communautaire publique de corpus

---

## Fonctionnalités clés

### 1 — Extraction d'entités nommées (NER multi-backend)

Identification automatique de **14 types d'entités historiques** avec 4 backends NER interchangeables via une seule variable d'environnement.

<p align="center">
  <img src="docs/guides/nlp-pipeline/images/01_ner_results.svg" alt="NER results panel — entities and relations extracted" width="700">
</p>

*Panneau Résultats : entités typées par couleur, relations extraites, temps de pipeline affiché (2.4s pour 24 entités et 8 relations).*

| Backend | Modèle | Langue | Cas d'usage |
|---------|--------|--------|-------------|
| `camembert` *(défaut)* | Jean-Baptiste/camembert-ner-with-dates | Français | Corpus historiques FR |
| `gliner` | urchade/gliner_multi-v2.1 | Multilingue | Labels libres, zéro-shot |
| `wikineural` | Babelscape/wikineural-multilingual-ner | 9 langues | Corpus multilingues |
| `custom` | XLM-RoBERTa fine-tuné local | FR/EN/AR | Domaine spécifique |

| Type d'entité | Exemples | Type d'entité | Exemples |
|---------------|----------|---------------|----------|
| `PER` | Charles Martel, Napoléon | `EMPIRE` | Empire Ottoman |
| `LOC` | Poitiers, Anatolie | `KINGDOM` | Royaume de France |
| `ORG` | Carolingiens, Église | `MILITARY` | Grande Armée |
| `EVT` | Révolution française | `BATTLE` | Waterloo |
| `DATE` | 732, XVe siècle | `DYNASTY` | Mérovingiens |
| `CITY` | Constantinople | `TREATY` | Paix de Westphalie |
| `RELIGION` | Islam, Christianisme | `TRADEROUTE` | Route de la Soie |

[→ Guide complet NLP Pipeline](docs/guides/nlp-pipeline/index.md)

---

### 2 — Cartographie géospatiale + Timeline D3

Carte **Mapbox GL JS** avec marqueurs géocodés (Nominatim/OpenStreetMap), arcs entre lieux, et frise chronologique D3.js interactive avec slider temporel.

<p align="center">
  <img src="docs/guides/geospatial-mapping/images/02_map_timeline.svg" alt="Geospatial map with geocoded markers and D3 timeline" width="700">
</p>

*Carte interactive (Mapbox GL) avec 5 lieux géolocalisés — route historique tracée automatiquement. Frise D3 avec slider de date en bas.*

**Géocodage :** Les entités de type `LOC` et `CITY` sont résolues vers des coordonnées GPS via l'API Nominatim. Un cache `TTLCache` (maxsize=1024, TTL=24h) évite les appels redondants et réduit la latence de 95ms à <5ms pour les toponymes récurrents.

[→ Guide complet Cartographie](docs/guides/geospatial-mapping/index.md)

---

### 3 — Knowledge Graph historique (vis-network ForceAtlas2)

Graphe interactif **vis-network** avec physique ForceAtlas2, 14 types de nœuds colorés, 13 relations canoniques, filtrage dynamique, et panneau **Narrative Findings** qui identifie automatiquement hubs, conflits et alliances.

<p align="center">
  <img src="docs/guides/knowledge-graph/images/03_knowledge_graph.svg" alt="Knowledge Graph with ForceAtlas2 physics and Narrative Findings" width="700">
</p>

*Graphe ForceAtlas2 (24 nœuds, 18 arcs) — panneau droit : findings automatiques (hub Charles Martel, conflit Francs/Omeyyades). Score d'influence composite affiché par nœud.*

**Score d'influence composite (NetworkX) :**

```
S(v) = 0.40 × degree_norm(v)
     + 0.35 × betweenness_norm(v)
     + 0.25 × pagerank_norm(v)
```

**6 types de Narrative Findings :** `hub`, `broker`, `alliance`, `conflict`, `cluster`, `hierarchy`

[→ Guide complet Knowledge Graph](docs/guides/knowledge-graph/index.md)

---

### 4 — Moteur What-If (simulation contrefactuelle)

Supprimez ou ajoutez un acteur historique — le système recalcule les métriques du graphe et génère via **Mistral API** (`mistral-small-latest`) les conséquences narratives à court, moyen et long terme.

<p align="center">
  <img src="docs/guides/what-if-engine/images/04_whatif_panel.svg" alt="What-If counterfactual panel with Mistral narrative" width="700">
</p>

*Scénario « Et si Charles Martel avait perdu à Poitiers ? » — impact réseau ΔS = −87.3%, timeline modifiée, 3 horizons temporels narratifs générés par Mistral.*

**Impact quantifié :**

```
ΔS = (S_après − S_avant) / S_avant × 100%
```

[→ Guide complet What-If Engine](docs/guides/what-if-engine/index.md)

---

### 5 — Propagation d'influence (BFS pondéré)

Simulez la diffusion d'un événement historique dans le réseau d'entités. Le moteur BFS pondéré propage l'influence avec un facteur de décroissance configurable à chaque degré de séparation.

<p align="center">
  <img src="docs/guides/propagation-engine/images/05_propagation.svg" alt="BFS propagation engine with decay factor" width="700">
</p>

*Diffusion depuis « Bataille de Poitiers » (score=1.0) — profondeur 1 (0.6), profondeur 2 (0.36). 7 entités atteintes au seuil min=0.05.*

**Algorithme BFS pondéré :**
```
score(voisin) = score(source) × δ × confidence(arc)
δ = 0.6 (décroissance par défaut, configurable)
seuil_min = 0.05 (entités sous ce seuil filtrées)
```

[→ Guide complet Propagation](docs/guides/propagation-engine/index.md)

---

### 6 — Mode Salle de Classe (Socket.IO temps réel)

Un professeur crée une session (code à 4 caractères) — les étudiants rejoignent, reçoivent instantanément l'analyse partagée via Socket.IO, et peuvent envoyer des annotations collaboratives.

<p align="center">
  <img src="docs/guides/classroom-mode/images/06_classroom.svg" alt="Classroom mode — real-time Socket.IO session" width="700">
</p>

*Dashboard professeur (gauche) : sessions actives, liste participants. Centre : graphe partagé en temps réel. Vue étudiant (droite) : résultats reçus + zone annotation.*

**Événements Socket.IO :**

| Événement | Émetteur | Récepteur | Description |
|-----------|----------|-----------|-------------|
| `join-session` | Client | Serveur | Rejoindre par code |
| `share-analysis` | Professeur | Serveur | Partager l'analyse |
| `analysis-shared` | Serveur | Tous étudiants | Broadcast résultats |
| `annotation` | Étudiant | Serveur | Envoi annotation |
| `request-sync` | Client tardif | Serveur | Récupérer état actuel |
| `user-joined/left` | Serveur | Tous | Mise à jour participants |

[→ Guide complet Classroom](docs/guides/classroom-mode/index.md)

---

## Guides par phase

Chaque phase du PFE dispose d'un **guide détaillé** avec objectifs, livrables, schémas et captures — pour l'encadrant et le rapport.

<p align="center">
  <img src="docs/phases/phase-2/images/phase2_pipeline.svg" alt="Phases du PFE — vue d'ensemble" width="700">
</p>

| Phase | Période | Contenu | Guide |
|-------|---------|---------|-------|
| **Phase 1** | Mois 1–2 | Recherche bibliographique, conception UML, choix technologiques | [Guide Phase 1](docs/phases/phase-1/index.md) |
| **Phase 2** | Mois 3 | Pipeline NLP : NER, relations, géocodage, Neo4j | [Guide Phase 2](docs/phases/phase-2/index.md) |
| **Phase 3** | Mois 4 | Modules IA : What-If, propagation, narrativisation Mistral | [Guide Phase 3](docs/phases/phase-3/index.md) |
| **Phase 4** | Mois 5 | Mode Classroom, export PDF/PNG, authentification JWT | [Guide Phase 4](docs/phases/phase-4/index.md) |
| **Phase 5** | Mois 6 | Tests, lazy loading, bundle splitting, documentation finale | [Guide Phase 5](docs/phases/phase-5/index.md) |

[→ Index complet des phases](docs/phases/README.md)

---

## Démo académique

Trois textes historiques préchargés pour démonstration en soutenance ou en cours.

| Scénario | Période | Entités | Relations | F1 macro | Recommandé |
|----------|---------|---------|-----------|----------|------------|
| [Bataille de Poitiers (732)](docs/demos/academic-scenarios/index.md) | VIIIe s. | 24 | 18 | 0.85 | Démo intermédiaire |
| [Empire ottoman — Soliman](docs/demos/academic-scenarios/index.md) | XVIe s. | 31 | 27 | 0.83 | Démo avancée |
| [Révolution & Napoléon](docs/demos/academic-scenarios/index.md) | XVIIIe–XIXe s. | 42 | 38 | 0.85 | ⭐ **Recommandé soutenance** |

[→ Documentation complète des scénarios](docs/demos/academic-scenarios/index.md)

---

## Démarrage rapide

### Option 1 — Docker (recommandé)

```bash
git clone <repo-url> temporal-atlas
cd temporal-atlas

# Copier les fichiers de configuration
cp .env.example .env
cp frontend/.env.example frontend/.env
cp backend-api/.env.example backend-api/.env
cp backend-nlp/.env.example backend-nlp/.env

# Éditer les clés obligatoires
# MISTRAL_API_KEY, VITE_MAPBOX_ACCESS_TOKEN, JWT_SECRET

docker compose up -d --build
```

| Service | URL | Description |
|---------|-----|-------------|
| Frontend | http://localhost:5173 | Interface React |
| API NLP | http://localhost:8000 | FastAPI + Swagger |
| API Backend | http://localhost:3000 | Express.js |
| Neo4j Browser | http://localhost:7474 | Base graphe |

### Option 2 — Développement local (3 terminaux)

```bash
# Terminal 1 — Backend NLP (port 8000)
cd backend-nlp
python -m venv .venv && .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env   # configurer MISTRAL_API_KEY
uvicorn app.main:app --reload --port 8000
```

```bash
# Terminal 2 — Backend API (port 3000)
cd backend-api
npm install
cp .env.example .env   # configurer DATABASE_URL, JWT_SECRET
npm run dev
```

```bash
# Terminal 3 — Frontend (port 5173)
cd frontend
npm install
npm run dev
# → http://localhost:5173
```

> **Ordre de démarrage :** backend-nlp en premier (chargement des modèles NLP ~30s), puis backend-api, puis frontend.

### Vérification

```bash
curl http://localhost:8000/health
# {"status":"healthy","service":"temporal-atlas-nlp","version":"0.2.0-alpha"}

curl http://localhost:3000/health
# {"status":"healthy","service":"temporal-atlas-api"}

# Documentation Swagger interactive
# → http://localhost:8000/docs
```

---

## Architecture système

```
┌─────────────────────────────────────────────────────────────────────┐
│                  NAVIGATEUR  http://localhost:5173                  │
│                                                                     │
│  React 18 + TypeScript + Vite                                       │
│  ┌──────────┐ ┌──────────────┐ ┌───────────────────────────────┐   │
│  │ Zustand  │ │ React Query  │ │ React Router v6               │   │
│  │ (persist)│ │ (cache HTTP) │ │ / /explorer /classroom /auth  │   │
│  └──────────┘ └──────────────┘ └───────────────────────────────┘   │
│                                                                     │
│  6 vues lazy-loaded (vis-network · Mapbox GL · D3 · Mistral)       │
└──────────────┬──────────────────────────────┬───────────────────────┘
               │  Vite Proxy /api/v1           │  Vite Proxy /auth,/socket.io
               ▼                              ▼
┌──────────────────────┐         ┌──────────────────────────┐
│   BACKEND NLP        │         │   BACKEND API             │
│   FastAPI  :8000     │         │   Express.js  :3000       │
│                      │         │                           │
│  POST /api/v1/process│         │  POST /api/auth/login     │
│  POST /api/v1/whatif │         │  GET  /api/sessions       │
│  POST /api/v1/propag.│         │  POST /api/export/pdf     │
│  GET  /api/v1/analyt.│         │  WS   /socket.io          │
│  POST /api/v1/extract│         │                           │
│                      │         │  JWT · Helmet · CORS      │
│  Lifespan: pré-charge│         │  Rate limiting · Morgan   │
│  modèles au démarrage│         │                           │
└───────────┬──────────┘         └──────────┬────────────────┘
            │                               │
       ┌────▼────┐                   ┌──────▼──────┐
       │  Neo4j  │                   │ PostgreSQL   │
       │  :7687  │                   │   :5432      │
       │ Graphe  │                   │ Users        │
       │ upsert  │                   │ Sessions     │
       │  MERGE  │                   │ Tokens       │
       └─────────┘                   └─────────────┘
```

### Pipeline NLP — Flux détaillé

```
POST /api/v1/process  {text, language, options}
          │
          ▼  ~420ms
┌─────────────────────────────────────────────┐
│  ÉTAPE 1 — NER  (ner_service.py)            │
│  NER_BACKEND=camembert (Jean-Baptiste/...)  │
│  → entities: [{name, type, confidence}]     │
└──────────────────────┬──────────────────────┘
                       │  ~680ms
          ▼
┌─────────────────────────────────────────────┐
│  ÉTAPE 2 — RELATIONS  (relation_service.py) │
│  Patterns regex FR/EN + REBEL (si dispo)   │
│  → relations: [{source, pred, target, conf}]│
└──────────────────────┬──────────────────────┘
                       │  ~95ms (cache chaud <5ms)
          ▼
┌─────────────────────────────────────────────┐
│  ÉTAPE 3 — GÉOCODAGE (geocoding_service.py) │
│  Nominatim + TTLCache(1024, ttl=86400)      │
│  → entities enrichies: lat, lon             │
└──────────────────────┬──────────────────────┘
                       │  ~35ms
          ▼
┌─────────────────────────────────────────────┐
│  ÉTAPE 4 — GRAPH  (graph_service.py)        │
│  Neo4j MERGE upsert (AsyncGraphDatabase)    │
│  Fallback: NetworkX en mémoire              │
│  → KnowledgeGraph: {nodes[], edges[]}       │
└──────────────────────┬──────────────────────┘
                       │
          ▼  Total ~2.4s (CPU, 500 mots)
    ProcessResponse {entities, relations, graph,
                     processing_times, metadata}
```

---

## Guides par fonctionnalité

| Guide | Description |
|-------|-------------|
| [NLP Pipeline](docs/guides/nlp-pipeline/index.md) | NER multi-backend, REBEL, géocodage |
| [Cartographie](docs/guides/geospatial-mapping/index.md) | Mapbox GL, Nominatim, timeline D3 |
| [Knowledge Graph](docs/guides/knowledge-graph/index.md) | vis-network, ForceAtlas2, NetworkX |
| [What-If Engine](docs/guides/what-if-engine/index.md) | Simulation contrefactuelle, Mistral |
| [Propagation](docs/guides/propagation-engine/index.md) | BFS pondéré, décroissance, SIR |
| [Classroom](docs/guides/classroom-mode/index.md) | Socket.IO, rôles, annotations |
| [Analytics](docs/guides/analytics/index.md) | PageRank, DBSCAN, anomalies |
| [Export & Synthèse](docs/guides/export-and-summary/index.md) | PDF, PNG, narrativisation |
| [StoryPin](docs/guides/storypin/index.md) | Épingles narratives sur la carte |
| [Tests & Validation](docs/guides/testing-validation.md) | Pytest, benchmark, métriques |

### Référence

| Document | Description |
|----------|-------------|
| [Architecture](docs/architecture/index.md) | Décisions techniques, schémas |
| [API Endpoints](docs/reference/api-endpoints.md) | Référence complète REST |
| [Variables d'environnement](docs/reference/environment-variables.md) | Configuration complète |
| [Installation détaillée](docs/getting-started/installation.md) | Prérequis, Docker, local |
| [Première analyse](docs/getting-started/first-analysis.md) | Walkthrough pas-à-pas |

---

## API Reference

### Backend NLP (port 8000)

| Méthode | Endpoint | Description |
|---------|----------|-------------|
| `GET` | `/health` | Health check |
| `GET` | `/docs` | Swagger UI interactif |
| `POST` | `/api/v1/process` | Pipeline NLP complet (NER + relations + géocodage + graphe) |
| `POST` | `/api/v1/process/batch` | Traitement batch de plusieurs textes |
| `POST` | `/api/v1/extract` | Extraction texte depuis fichier (PPTX, DOCX) |
| `POST` | `/api/v1/whatif` | Simulation contrefactuelle What-If |
| `POST` | `/api/v1/propagation` | Propagation BFS sur le graphe |
| `GET` | `/api/v1/analytics/{session_id}` | Métriques ML (PageRank, clusters, anomalies) |
| `GET` | `/api/v1/historical-graph/{session_id}` | Graphe enrichi avec findings |

**Exemple de requête :**

```bash
curl -X POST http://localhost:8000/api/v1/process \
  -H "Content-Type: application/json" \
  -d '{
    "text": "Charles Martel remporta la bataille de Poitiers en 732.",
    "language": "fr",
    "options": {"extractRelations": true, "geocode": true}
  }'
```

### Backend API (port 3000)

| Méthode | Endpoint | Auth | Description |
|---------|----------|------|-------------|
| `POST` | `/api/auth/register` | Non | Inscription |
| `POST` | `/api/auth/login` | Non | Connexion → JWT |
| `GET` | `/api/auth/me` | Oui | Profil utilisateur |
| `POST` | `/api/auth/logout` | Oui | Déconnexion |
| `GET` | `/api/sessions` | Oui | Lister les sessions |
| `POST` | `/api/sessions` | Prof | Créer une session Classroom |
| `POST` | `/api/export/pdf` | Oui | Export PDF |
| `GET` | `/health` | Non | Health + statut base de données |

---

## Évaluation

### Résultats NER — 3 scénarios historiques

| Scénario | Entités | Relations | F1 macro | Durée totale |
|----------|---------|-----------|----------|--------------|
| Bataille de Poitiers (732) | 24 | 18 | **0.85** | 2.1s |
| Empire Ottoman — Soliman | 31 | 27 | **0.83** | 2.6s |
| Révolution française (1789–1815) | 42 | 38 | **0.85** | 3.2s |
| **Moyenne globale** | | | **0.84** | **2.6s** |

### Performance par type d'entité (Révolution française)

| Type | Précision | Rappel | F1 |
|------|-----------|--------|----|
| Person | 0.94 | 0.91 | **0.92** |
| Location | 0.89 | 0.92 | **0.90** |
| Organization | 0.85 | 0.82 | **0.83** |
| Event | 0.83 | 0.80 | **0.81** |
| Date | 0.80 | 0.77 | **0.78** |

### Benchmark pipeline par composant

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

| Couche | Technologie | Version |
|--------|-------------|---------|
| **Frontend** | React + TypeScript + Vite | 18 / 5.3 / 5 |
| **Style** | TailwindCSS | 3.4 |
| **État global** | Zustand (persist localStorage) | 4.5 |
| **Cache HTTP** | TanStack React Query | 5.24 |
| **Routing** | React Router | 6.22 |
| **Knowledge Graph** | vis-network (ForceAtlas2) | 10.1 |
| **Carte** | Mapbox GL + Leaflet | 3.1 / 1.9 |
| **Timeline** | D3.js | 7.8 |
| **Animations** | Framer Motion | 11 |
| **PDF client** | pdfjs-dist | 5.6 |
| **Temps réel** | Socket.IO client | 4.7 |
| **Backend NLP** | Python + FastAPI + Uvicorn | 3.11 / 0.109 |
| **NER** | CamemBERT / GLiNER / WikiNeural / XLM-R | — |
| **Relations** | REBEL (BART seq2seq) + Patterns FR/EN | — |
| **Graphe KG** | Neo4j AsyncGraphDatabase | 5.18 |
| **Analyse réseau** | NetworkX | 3.2 |
| **LLM** | Mistral API (mistral-small-latest) | — |
| **Géocodage** | Nominatim (OpenStreetMap) + cachetools TTL | — |
| **Backend API** | Node.js + Express + Socket.IO | 18 / 4.18 / 4.7 |
| **Base de données** | PostgreSQL | 14 |
| **Auth** | JWT + bcryptjs + express-rate-limit | — |
| **Sécurité** | Helmet.js + CORS | — |
| **CI/CD** | GitHub Actions + Docker Compose | — |

---

## Support

- **[GitHub Issues](../../issues)** — Rapports de bugs et demandes de fonctionnalités
- **[GitHub Discussions](../../discussions)** — Questions et discussion communautaire

---

## Contribuer

1. Fork le dépôt
2. Créer une branche : `git checkout -b feature/ma-fonctionnalite`
3. Commiter : `git commit -m "feat: description claire"`
4. Pousser : `git push origin feature/ma-fonctionnalite`
5. Ouvrir une Pull Request

---

## Licence

MIT License — voir [LICENSE](LICENSE) pour les détails.

---

## Remerciements

Temporal Atlas est construit sur :

- **[CamemBERT](https://camembert-model.fr/)** — Modèle de langue français (Inria, Facebook AI Research)
- **[GLiNER](https://github.com/urchade/GLiNER)** — Zero-shot Named Entity Recognition (Zaratiana et al., 2023)
- **[REBEL](https://github.com/babelscape/rebel)** — Relation Extraction By End-to-end Language generation (Babelscape)
- **[vis-network](https://visjs.github.io/vis-network/)** — Visualisation de graphes avec physics engine
- **[Mapbox GL](https://www.mapbox.com/)** — Cartographie interactive haute performance
- **[NetworkX](https://networkx.org/)** — Analyse de graphes et métriques de centralité (Python)
- **[Mistral AI](https://mistral.ai/)** — LLM européen pour la narrativisation et le What-If
- **[FastAPI](https://fastapi.tiangolo.com/)** — Framework API Python asynchrone
- **[Neo4j](https://neo4j.com/)** — Base de données orientée graphe

---

<div align="center">

**The Temporal Atlas** — Où l'histoire rencontre l'intelligence artificielle.

*Projet de Fin d'Études — Université Mohammed V de Rabat · CIIP · 2025–2026*

</div>
