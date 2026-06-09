# Schémas Expliquant Chaque Phase — Temporal Atlas

Ce document explique visuellement chaque phase du projet avec des diagrammes Mermaid pour présenter à votre encadrant.

---

## PHASE 1: Fondations (Semaines 1-2)

### Ce que ça fait
**Compréhension générale du projet, installation de l'environnement, et exploration de l'architecture système.**

### Schéma d'Architecture Globale

```mermaid
graph TB
    subgraph User["Utilisateur"]
        BR[Ouvre le navigateur]
    end
    
    subgraph Frontend["Frontend (React + TypeScript)"]
        UI[Interface utilisateur]
        STORE[Zustand Store]
        VIZ[Visualisations]
    end
    
    subgraph Backend["Backend NLP (Python + FastAPI)"]
        NLP[Pipeline NLP]
        MODELS[Modèles ML]
        CACHE[Cache Local]
    end
    
    subgraph Data["Données"]
        NEO[Neo4j Graph]
        FILES[Fichiers]
    end
    
    BR -->|http://localhost:5173| UI
    UI -->|POST /api/v1/process| NLP
    NLP -->|Utilise| MODELS
    NLP -->|Cache résultats| CACHE
    NLP -->|Persist| NEO
    NEO -->|Requête| VIZ
    STORE -->|Gère| VIZ
```

### Qu'apprendre à cette phase
- Structure du projet (3 composants: Backend NLP, Backend API, Frontend)
- Technologies utilisées: Python, FastAPI, React, TypeScript, Neo4j, Docker
- Comment lancer la stack en local
- Concepts clés: Pipeline NLP, Knowledge Graph, Visualisation

### Points d'entrée
```bash
# 1. Lire la documentation
README.md
docs/getting-started/index.md
docs/architecture/index.md

# 2. Lancer l'app
docker-compose up
# ou
cd backend-nlp && python -m uvicorn app.main:app --reload
cd backend-api && npm run dev
cd frontend && npm run dev
```

---

## PHASE 2: Pipeline NLP (Semaines 3-6)

### Ce que ça fait
**Transformation d'un texte brut en entités structurées (personnes, lieux, dates, organisations, événements) et leurs relations.**

### Schéma Principal: Flux du Texte au Knowledge Graph

```mermaid
flowchart TD
    START["Utilisateur soumet un texte ou PDF"]
    
    subgraph INPUT["ÉTAPE 1: ENTRÉE"]
        TEXT["Texte brut ou PDF"]
        TYPE["Type de doc: Cours/Article/Chapitre"]
        LANG["Langue: FR/EN/Auto"]
    end
    
    subgraph CLEAN["ÉTAPE 2: NETTOYAGE & PRÉTRAITEMENT"]
        OCR["Correction OCR<br/>(ex: Mehmed II correctement<br/>reconnu)"]
        ROMAN["Normalisation des chiffres<br/>romains<br/>(XIIe siècle → 12)"]
        NORM["Normalisation du texte"]
    end
    
    subgraph EXTRACT["ÉTAPE 3: EXTRACTION D'ENTITÉS"]
        NER["XLM-RoBERTa + Fallback Regex"]
        PER["Extraction PERSONNES<br/>(seuil: 0.62)"]
        LOC["Extraction LIEUX<br/>(seuil: 0.52)"]
        ORG["Extraction ORGANISATIONS<br/>(seuil: 0.62)"]
        EVT["Extraction ÉVÉNEMENTS<br/>(seuil: 0.62)"]
        DATE["Extraction DATES<br/>(Regex FR spécialisée)"]
    end
    
    subgraph RELATE["ÉTAPE 4: EXTRACTION DE RELATIONS"]
        REBEL["Modèle REBEL (seq2seq)"]
        REL["Triplets: SUJET-RELATION-OBJET<br/>Ex: Napoléon - Emperor - France"]
    end
    
    subgraph GEO["ÉTAPE 5: GÉOCODAGE"]
        NOMINATIM["Nominatim API<br/>(OpenStreetMap)"]
        CACHE["Cache SQLite local"]
        COORD["Latitude/Longitude"]
    end
    
    subgraph GRAPH["ÉTAPE 6: CONSTRUCTION GRAPHE"]
        NEO["Neo4j Knowledge Graph"]
        NODES["Nodes: Entités"]
        EDGES["Edges: Relations"]
    end
    
    subgraph OUTPUT["ÉTAPE 7: SORTIE"]
        JSON["JSON Structuré"]
        FRONTEND["Envoi au Frontend"]
    end
    
    START --> INPUT
    INPUT --> CLEAN
    CLEAN --> EXTRACT
    EXTRACT --> NER
    NER --> PER & LOC & ORG & EVT & DATE
    PER & LOC & ORG & EVT & DATE --> RELATE
    RELATE --> REBEL
    REBEL --> REL
    REL --> GEO
    GEO --> NOMINATIM & CACHE
    NOMINATIM --> COORD
    COORD --> GRAPH
    GRAPH --> NEO
    NEO --> NODES & EDGES
    NODES & EDGES --> OUTPUT
    OUTPUT --> FRONTEND
```

### Types d'Entités Extraites

| Entité | Exemple | Seuil | Usage |
|--------|---------|-------|-------|
| **PER** | Napoléon Bonaparte | 0.62 | Acteurs historiques |
| **LOC** | Austerlitz, France | 0.52 | Localisation sur carte |
| **ORG** | Empire Ottoman | 0.62 | Institutions |
| **EVT** | Bataille de Waterloo | 0.62 | Événements clés |
| **DATE** | 15 août 1769 | Regex | Chronologie |

### Flux Détaillé: De l'Upload à la Visualisation

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant F as Frontend React
    participant API as Backend NLP
    participant MODEL as Modèles ML
    participant GEO as Nominatim
    participant DB as Neo4j
    
    U->>F: Upload PDF ou colle texte
    F->>F: Extraction texte (pdfjs-dist)
    F->>API: POST /api/v1/process
    Note over API: {"text": "...", "language": "fr", "doc_type": "course"}
    
    API->>API: Étape 1: Nettoyage OCR
    API->>MODEL: Étape 2: Inférence NER
    MODEL-->>API: [{"entity": "Napoléon", "type": "PER", "score": 0.87}]
    
    API->>MODEL: Étape 3: Extraction relations REBEL
    MODEL-->>API: [{"subject": "Napoléon", "relation": "conquered", "object": "Egypt"}]
    
    API->>GEO: Étape 4: Géocodage de "Egypt"
    GEO-->>API: {"lat": 26.8, "lon": 30.8}
    
    API->>DB: Étape 5: Persister dans Neo4j
    DB-->>API: OK
    
    API-->>F: Response JSON (250-500ms)
    F->>F: Mettre à jour Zustand Store
    F->>U: Affiche Onglet "Résultats"
    
    U->>F: Corrige: ajoute relation "Napoléon - marié-avec - Josephine"
    F->>F: Met à jour Store avec badge "Manuel"
    F->>U: Toutes vues mises à jour (Carte, Timeline, Graphe)
```

### Fichiers Clés Phase 2

```
backend-nlp/
├── app/
│   ├── services/
│   │   ├── ner_service.py          [Extraction entités]
│   │   ├── relation_service.py     [Extraction relations]
│   │   ├── geocoding_service.py    [Géocodage]
│   │   └── graph_service.py        [Construction graphe]
│   └── routers/
│       └── process.py              [Endpoint /api/v1/process]
```

---

## PHASE 3: Backend API (Semaines 7-8)

### Ce que ça fait
**Gestion des utilisateurs, authentification, stockage des sessions d'analyse, et endpoints pour les visualisations.**

### Architecture du Backend API

```mermaid
graph TB
    subgraph Client["Client Frontend"]
        APP[React App]
    end
    
    subgraph Auth["Authentification"]
        JWT["JWT Tokens"]
        MIDDLEWARE["Middleware Auth"]
    end
    
    subgraph API["Express API Routes"]
        USERS["/users - Registration/Login"]
        SESSION["/sessions - Save/Load Analysis"]
        RESULTS["/results - Fetch Entities & Relations"]
        CLASSROOM["/classroom - Real-time Collab"]
    end
    
    subgraph DB["Database"]
        POSTGRES["PostgreSQL Users/Sessions"]
        NEO4J["Neo4j Knowledge Graphs"]
    end
    
    APP -->|POST /login| USERS
    USERS -->|Create JWT| JWT
    APP -->|Bearer Token| MIDDLEWARE
    MIDDLEWARE -->|Verify| JWT
    MIDDLEWARE -->|OK| SESSION & RESULTS & CLASSROOM
    SESSION -->|Store| POSTGRES
    RESULTS -->|Query| NEO4J
    CLASSROOM -->|WebSocket| BROADCAST["Real-time"]
```

### Endpoints Principaux

```
POST   /auth/register              [Créer utilisateur]
POST   /auth/login                 [Connexion]
POST   /sessions                   [Créer une session d'analyse]
GET    /sessions/:id               [Récupérer session]
GET    /sessions/:id/entities      [Lister entités]
GET    /sessions/:id/relations     [Lister relations]
POST   /classroom/:id/join         [Rejoindre mode classroom]
WS     /ws/classroom/:id           [WebSocket temps réel]
```

---

## PHASE 4: Frontend & Visualisations (Semaines 9-11)

### Ce que ça fait
**Interface utilisateur interactive avec 4 vues principales: Résultats, Carte, Timeline, Graphe.**

### Architecture des Visualisations

```mermaid
graph TB
    subgraph Store["Zustand Store (État Global)"]
        ENTITIES["entities[]"]
        RELATIONS["relations[]"]
        MAP_DATA["mapData"]
        TIMELINE_DATA["timelineData"]
        GRAPH_DATA["graphData"]
    end
    
    subgraph Views["Vues Utilisateur"]
        RESULTS["Onglet 1: RÉSULTATS<br/>(Tableau entités/relations)"]
        MAP["Onglet 2: CARTE<br/>(Léaflet + animations)"]
        TIMELINE["Onglet 3: FRISE<br/>(Timeline interactive)"]
        GRAPH["Onglet 4: GRAPHE<br/>(D3.js / Cytoscape)"]
    end
    
    subgraph Tools["Outils d'Analyse"]
        WHATIF["What-If Engine<br/>(Scénarios alternatifs)"]
        PROPAGATION["Propagation Engine<br/>(Chaînes causales)"]
        EXPORT["Export PDF/PNG"]
    end
    
    STORE -->|Subscribe| RESULTS & MAP & TIMELINE & GRAPH
    MAP -->|Use| ENTITIES & RELATIONS
    TIMELINE -->|Filter by| DATE
    GRAPH -->|Render| RELATIONS
    TOOLS -->|Read/Modify| STORE
```

### Composants React Clés

```
frontend/src/
├── components/
│   ├── AnalysisPanel.tsx          [Input texte/PDF]
│   ├── ResultsPanel.tsx           [Tableau résultats]
│   ├── MapView.tsx                [Carte géospatiale]
│   ├── TimelineView.tsx           [Frise chronologique]
│   └── GraphView.tsx              [Réseau sémantique]
├── hooks/
│   ├── useAnalysis.ts             [Logic extraction]
│   ├── useEntities.ts             [Gestion entités]
│   └── useVisualization.ts        [Logique viz]
└── store/
    └── index.ts                   [Zustand store]
```

---

## PHASE 5: Knowledge Graph & Analyses Avancées (Semaines 12-13)

### Ce que ça fait
**Modélisation des relations sémantiques, simulation de scénarios What-If, et analyse de propagation d'événements.**

### Schéma Knowledge Graph

```mermaid
graph TB
    subgraph Entities["Entités (Nodes)"]
        PER1["(Napoléon)"]
        LOC1["(France)"]
        ORG1["(Grande Armée)"]
        EVT1["(Bataille d'Austerlitz)"]
        DATE1["(2 décembre 1805)"]
    end
    
    subgraph Relations["Relations (Edges)"]
        R1["led_by"]
        R2["in_location"]
        R3["occurred_on"]
        R4["commanded"]
    end
    
    subgraph Analytics["Analyses"]
        CENTRALITY["Calcul de centralité<br/>(Qui est clé?)"]
        COMMUNITY["Détection communautés<br/>(Clusters d'événements)"]
        PATHS["Chemins les plus courts<br/>(Connexions causales)"]
    end
    
    PER1 -->|led_by| ORG1
    EVT1 -->|commanded_by| PER1
    EVT1 -->|in_location| LOC1
    EVT1 -->|occurred_on| DATE1
    ORG1 -->|operates_in| LOC1
    
    R1 & R2 & R3 & R4 -->|Analyser| Analytics
```

### What-If Engine: Simulation de Scénarios

```mermaid
flowchart LR
    START["Scénario original:<br/>Napoléon gagne<br/>à Austerlitz"]
    
    WHATIF["Question What-If:<br/>Et si Napoléon PERD<br/>à Austerlitz?"]
    
    MODIFY["Modification du graphe:<br/>- Inverse victoire"]
    PROPAGATE["Propagation d'effets:<br/>- Pas de traité de Pressbourg<br/>- Recul français<br/>- Ascension britannique"]
    
    COMPARE["Comparaison:"]
    ORIGINAL["Monde Original"]
    MODIFIED["Monde Alternatif"]
    
    INSIGHTS["Insights:<br/>- 15 événements affectés<br/>- 8 puissances influencées"]
    
    START --> WHATIF
    WHATIF --> MODIFY
    MODIFY --> PROPAGATE
    PROPAGATE --> COMPARE
    COMPARE --> ORIGINAL & MODIFIED
    ORIGINAL & MODIFIED --> INSIGHTS
```

---

## PHASE 6: Intégration & Déploiement (Semaines 14-15)

### Ce que ça fait
**Orchestration Docker, configuration d'environnement, tests de bout en bout, et déploiement en production.**

### Architecture Déploiement Docker

```mermaid
graph TB
    subgraph Docker["Docker Compose"]
        BE_NLP["Service Backend NLP<br/>(Python · Port 8000)"]
        BE_API["Service Backend API<br/>(Node.js · Port 3000)"]
        FE["Service Frontend<br/>(React · Port 5173)"]
        NEO4J["Service Neo4j<br/>(Port 7687)"]
    end
    
    subgraph Network["Docker Network"]
        BRIDGE["bridge network"]
    end
    
    subgraph Host["Host Machine"]
        BROWSER["http://localhost:5173"]
    end
    
    BE_NLP -->|Service Discovery| BRIDGE
    BE_API -->|Service Discovery| BRIDGE
    FE -->|Service Discovery| BRIDGE
    NEO4J -->|Service Discovery| BRIDGE
    FE -->|http://localhost:5173| BROWSER
    FE -->|http://backend-api:3000| BE_API
    BE_API -->|http://backend-nlp:8000| BE_NLP
    BE_NLP -->|bolt://neo4j:7687| NEO4J
```

### Commandes de Déploiement

```bash
# Démarrer tout
docker-compose up -d

# Logs
docker-compose logs -f backend-nlp
docker-compose logs -f backend-api
docker-compose logs -f frontend

# Arrêter
docker-compose down
```

---

## Résumé des 6 Phases

| Phase | Semaines | Objectif | Livrables |
|-------|----------|----------|-----------|
| 1 | 1-2 | Architecture & Setup | Env fonctionnel |
| 2 | 3-6 | Pipeline NLP complet | Extraction working |
| 3 | 7-8 | Backend API & Auth | API endpoints |
| 4 | 9-11 | Frontend & Visualisations | 4 onglets actifs |
| 5 | 12-13 | Knowledge Graph avancé | What-If + Analytics |
| 6 | 14-15 | Intégration & Deploy | Docker working |

**Total**: ~4 mois pour un MVP complet fonctionnel.

---

## Pour expliquer à votre encadrant

Utilisez ces diagrammes Mermaid dans un slide deck:
- Passez les schémas à votre encadrant
- Expliquez phase par phase: "Voici comment fonctionne le pipeline..."
- Montrez le flux réel: "Un utilisateur upload un PDF, puis voici ce qui se passe..."
- Démonstration live si possible: lancer l'app et montrer les résultats
