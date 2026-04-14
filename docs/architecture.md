# ===========================================
# THE TEMPORAL ATLAS
# Architecture Technique
# ===========================================

**Version**: 0.1.0-alpha  
**Date**: 14 Avril 2026  
**Statut**: Phase 1 - Recherche & Architecture

---

## 1. Vue d'Ensemble

### 1.1 Objectif du Projet

The Temporal Atlas est une plateforme web intelligente qui transforme automatiquement des textes historiques bruts en :
- **Carte géospatiale animée** avec slider temporel
- **Timeline interactive** (D3.js)
- **Knowledge Graph** de relations (Neo4j)

L'objectif est de rendre accessible l'analyse de textes historiques aux non-développeurs, avec un effort minimal d'installation et de configuration.

### 1.2 Contraintes Techniques

| Contrainte | Solution |
|------------|----------|
| Aucune API payante | Ollama local (Mistral-7B), Pollinations.ai |
| Aucun fine-tuning | Modèles pré-entraînés uniquement |
| Accessibilité | Interface web, rien à installer côté client |
| Performance | Docker Compose pour orchestration locale |
| Budget PFE | 100% gratuit (Render free tier, Railway free tier) |

---

## 2. Architecture Système

### 2.1 Diagramme de Composants

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              FRONTEND (React)                                │
│                                                                              │
│  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐            │
│  │   Map   │  │Timeline │  │  Graph  │  │StoryPin │  │Classroom│            │
│  │ (Mapbox)│  │  (D3)   │  │  (D3)   │  │(Popup)  │  │(Socket) │            │
│  └────┬────┘  └────┬────┘  └────┬────┘  └────┬────┘  └────┬────┘            │
│       └───────────┴───────────┴───────────┴──────────────┘                │
│                                │                                             │
│                           ┌────┴────┐                                        │
│                           │ Zustand │ (State Management)                     │
│                           └─────────┘                                        │
└────────────────────────────────┬────────────────────────────────────────────┘
                                 │ HTTP/REST + WebSocket
┌────────────────────────────────┴────────────────────────────────────────────┐
│                             BACKEND SERVICES                                 │
│                                                                              │
│  ┌────────────────────────────────────┐  ┌─────────────────────────────────┐ │
│  │         FASTAPI (NLP/ML)           │  │      NODE.JS (Auth/API)         │ │
│  │            Port: 8000               │  │          Port: 3000              │ │
│  │                                      │  │                                  │ │
│  │  ┌─────────┐  ┌─────────────────┐   │  │  ┌──────┐  ┌────────┐           │ │
│  │  │ /process│  │ /whatif         │   │  │  /auth│  │/sessions│           │ │
│  │  │ /ner    │  │ /propagate      │   │  │  JWT  │  │ Socket  │           │ │
│  │  └────┬────┘  └────────┬────────┘   │  └────┬───┘  └────┬───┘           │ │
│  │       │                 │            │       │          │               │ │
│  │  ┌────┴─────────────────┴────┐       │       │          │               │ │
│  │  │      NLP SERVICES         │       │       │          │               │ │
│  │  │  ┌──────┐ ┌─────┐ ┌────┐│       │       │          │               │ │
│  │  │  │ wikin │ │REBEL│ │Mistral│     │       │          │               │ │
│  │  │  │  eural│ │     │ │(Ollama)│     │       │          │               │ │
│  │  │  └──────┘ └─────┘ └────┘│       │       │          │               │ │
│  │  │  ┌──────┐ ┌────────────┐│       │       │          │               │ │
│  │  │  │ spaCy│ │ Geocoding ││       │       │          │               │ │
│  │  │  │  FR/EN│ │Nominatim ││       │       │          │               │ │
│  │  │  └──────┘ └────────────┘│       │       │          │               │ │
│  │  └────────────────────────────┘       │       │          │               │ │
│  └────────────────────────────────────┘  └───────┴──────────┴───────────────┘ │
│                                        │                    │                │
└────────────────────────────────────────┼────────────────────┼────────────────┘
                                         │                    │
          ┌────────────────────────────────┴┐    ┌────────────┴───────────┐
          │            NEO4J (Knowledge Graph)   │    │    POSTGRESQL        │
          │              Port: 7687             │    │      Port: 5432       │
          │                                        │    │                       │
          │  Nodes: Entity (PER,LOC,ORG,EVENT)    │    │  Tables:              │
          │  Relations: RELATES_TO, temporal       │    │  - users              │
          │  Properties: confidence, context        │    │  - sessions           │
          │                                          │    │  - processing_jobs    │
          │  Requetes Cypher:                       │    │  - annotations        │
          │  - PageRank, clustering spatial          │    │  - entities_cache     │
          │  - Recherche de chemins                 │    │  - visualizations     │
          └──────────────────────────────────────────┘    └──────────────────────┘
                                              │
                          ┌───────────────────┘
                          │ (Optionnel Phase 3+)
                          ▼
                   ┌─────────────┐
                   │    REDIS    │
                   │   Cache     │
                   └─────────────┘
```

### 2.2 Flux de Données

```
[USER INPUT]
     │
     ▼
┌─────────────────┐
│  Texte/PDF/URL  │
└────────┬────────┘
         │
         ▼
┌─────────────────────────────────────────────────────┐
│                  FRONTEND (React)                    │
│  - Recoit le texte de l'utilisateur                  │
│  - Affiche les visualisations                         │
│  - Gere les interactions (zoom, filtres)              │
└─────────────────────────────┬───────────────────────┘
                              │
                              │ POST /api/v1/process
                              ▼
┌─────────────────────────────────────────────────────┐
│              BACKEND NLP (FastAPI)                   │
│                                                      │
│  Etape 1: Pretraitement                              │
│    - Nettoyage texte                                 │
│    - Decoupage en chunks (512 tokens)                │
│    - Detection langue                                │
│    └──────────────────┐                              │
│                       ▼                              │
│  Etape 2: NER (wikineural + spaCy)                   │
│    - Extraction PER, LOC, ORG, EVT, DATE             │
│    - Confiance par entite                            │
│    └──────────────────┐                              │
│                       ▼                              │
│  Etape 3: Relation Extraction (REBEL)                  │
│    - Triplets (sujet, relation, objet)                │
│    └──────────────────┐                              │
│                       ▼                              │
│  Etape 4: Geocodage (Nominatim)                       │
│    - LOC -> (lat, lon)                                │
│    - Cache PostgreSQL                                 │
│    └──────────────────┐                              │
│                       ▼                              │
│  Etape 5: Knowledge Graph (Neo4j)                     │
│    - Nodes = Entites                                  │
│    - Edges = Relations                                │
│    └──────────────────┐                              │
│                       ▼                              │
│  Etape 6: ML Analytics                                │
│    - Embeddings (sentence-transformers)               │
│    - Clustering DBSCAN                                │
│    - Isolation Forest (anomalies)                     │
│    - PageRank (NetworkX)                              │
│                                                      │
└─────────────────────────────┬───────────────────────┘
                              │
                              │ JSON Response
                              ▼
┌─────────────────────────────────────────────────────┐
│                  FRONTEND (React)                    │
│                                                      │
│  - Mapbox GL JS: markers + cluster + animation        │
│  - D3.js Timeline: zoom + filtres + navigation        │
│  - D3.js Graph: force-directed + interactions         │
│                                                      │
└─────────────────────────────────────────────────────┘
```

---

## 3. Architecture des Données

### 3.1 Modèle Conceptuel Neo4j

```
┌──────────────────────────────────────────────────────────────────────┐
│                           KNOWLEDGE GRAPH                              │
│                                                                      │
│  ┌─────────┐                                   ┌─────────┐          │
│  │ :Person │                                   │ :Person │          │
│  │  (PER)  │                                   │  (PER)  │          │
│  └────┬────┘                                   └────┬────┘          │
│       │                                             │               │
│       │ :ruled_by                                  │ :married_to   │
│       │ :father_of                                 │               │
│       │ :contemporary_with                         │               │
│       ▼                                             ▼               │
│  ┌─────────┐  ──────────── :located_in ─────────▶ ┌─────────┐      │
│  │ :Location│                                    │ :Location│     │
│  │  (LOC)  │                                     │  (LOC)  │     │
│  └────┬────┘  ◀────────── :capital_of ─────────── └─────────┘      │
│       │                                                       │
│       │ :event_happened_in                                     │
│       ▼                                                       │
│  ┌─────────┐                                                  │
│  │ :Event  │                                                  │
│  │  (EVT)  │                                                  │
│  └─────────┘                                                  │
│       │                                                        │
│       │ :occurs_on                                             │
│       ▼                                                        │
│  ┌─────────┐                                                  │
│  │  :Date  │                                                  │
│  │ (DATE)  │                                                  │
│  └─────────┘                                                  │
│                                                                      │
└──────────────────────────────────────────────────────────────────────┘
```

### 3.2 Schéma Relationnel PostgreSQL

```
┌─────────────────┐       ┌─────────────────┐       ┌─────────────────┐
│     users       │       │    sessions     │       │processing_jobs  │
├─────────────────┤       ├─────────────────┤       ├─────────────────┤
│ id (PK)         │       │ id (PK)         │       │ id (PK)         │
│ email           │◀──────│ professor_id(FK)│       │ session_id (FK) │
│ username        │       │ name            │       │ input_text      │
│ password_hash   │       │ settings (JSON) │       │ status          │
│ role            │       │ status          │       │ progress (%)     │
│ created_at      │       │ created_at      │       │ result (JSON)    │
└────────┬────────┘       └─────────────────┘       │ error_message   │
         │                                             └────────┬────────┘
         │                                                      │
         │ 1:N              N:M                    N:1          │
         ▼               ┌──────────┐                ▼           │
┌─────────────────┐      │participants│      ┌─────────────────┐│
│  annotations    │◀─────│            │─────▶│ entities_cache  ││
├─────────────────┤      └──────────┘      ├─────────────────┤│
│ id (PK)         │                       │ entity_name     ││
│ session_id (FK) │                       │ latitude        ││
│ user_id (FK)    │                       │ longitude       ││
│ type            │                       │ confidence      ││
│ data (JSON)     │                       └─────────────────┘│
└─────────────────┘                                            │
                                                               │
                                                      ┌────────┴────────┐
                                                      │ visualizations  │
                                                      ├─────────────────┤
                                                      │ id (PK)         │
                                                      │ session_id (FK) │
                                                      │ data (JSON)     │
                                                      │ is_public       │
                                                      │ share_token     │
                                                      └─────────────────┘
```

---

## 4. Architecture des Services NLP

### 4.1 Pipeline de Traitement

```
INPUT: "La Peste Noire frappa l'Europe en 1347..."
  │
  ▼
┌────────────────────────────────────────────────────┐
│ ETAPE 1: Pretraitement                              │
│ - Tokenisation (512 tokens max)                     │
│ - Nettoyage (URLs, caracteres speciaux)              │
│ - Detection langue (heuristique + modele)            │
└─────────────────────────────┬──────────────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────┐
│ ETAPE 2: NER (wikineural + spaCy)                   │
│                                                     │
│ wikineural-multilingual-ner (HuggingFace)           │
│   - 9 langues: FR, EN, AR, ES, DE, IT, NL, PL, RU  │
│   - Labels: PER, LOC, ORG                           │
│                                                     │
│ spaCy post-processing                                │
│   - fr_core_news_lg (Precision elevee pour FR)      │
│   - en_core_web_trf (Precision elevee pour EN)      │
│   - Desambiguation, resolution de corref.           │
│                                                     │
│ OUTPUT: List[Entity]                                │
│   {name, type, confidence, start_pos, end_pos}      │
└─────────────────────────────┬──────────────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────┐
│ ETAPE 3: Relation Extraction (REBEL)                  │
│                                                     │
│ Babelscape/rebel-large (HuggingFace)                 │
│   - Triplets (sujet, relation, objet)                │
│   - Format: <triplet> X <relation> Y </triplet>     │
│   - 171 types de relations (PBO)                    │
│                                                     │
│ OUTPUT: List[Relation]                               │
│   {source, type, target, confidence}                │
└─────────────────────────────┬──────────────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────┐
│ ETAPE 4: Geocodage (Nominatim)                      │
│                                                     │
│ API: https://nominatim.openstreetmap.org/search      │
│   - Gratuit, sans cle API                           │
│   - Rate limit: 1 req/sec                           │
│   - Cache PostgreSQL pour eviter re-geocodage       │
│                                                     │
│ OUTPUT: Entity.latitude, Entity.longitude           │
└─────────────────────────────┬──────────────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────┐
│ ETAPE 5: Knowledge Graph (Neo4j)                     │
│                                                     │
│ Nodes:                                              │
│   MERGE (e:Entity {id, name, type, sessionId})     │
│                                                     │
│ Relations:                                          │
│   MATCH (s), MATCH (t)                              │
│   CREATE (s)-[:RELATES_TO {type}]->(t)            │
│                                                     │
│ OUTPUT: Graph Data                                  │
└─────────────────────────────┬──────────────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────┐
│ ETAPE 6: ML Analytics                               │
│                                                     │
│ sentence-transformers                                │
│ paraphrase-multilingual-MiniLM-L12-v2                │
│   - Embeddings 384 dimensions                       │
│   - Multilingue (100+ langues)                     │
│                                                     │
│ Clustering:                                          │
│   DBSCAN (scikit-learn)                            │
│   - Groupes spatio-temporels                       │
│   - eps=0.3, min_samples=3                          │
│                                                     │
│ Anomalies:                                          │
│   Isolation Forest (scikit-learn)                   │
│   - Score anomalie par entite                     │
│                                                     │
│ PageRank:                                           │
│   NetworkX sur le graphe de personnages             │
│   - Importance relative des personnages            │
│                                                     │
└────────────────────────────────────────────────────┘
```

### 4.2 Choix des Modèles NLP

| Modele | Usage | Justification |
|--------|-------|---------------|
| wikineural-multilingual-ner | NER multilingue | 9 langues, pre-entraine sur WikiNEUR, meilleur que generic NER |
| fr_core_news_lg | NER post-processing FR | Precision elevee pour FR, desambiguation |
| en_core_web_trf | NER post-processing EN | Transformer-based, precision max pour EN |
| Babelscape/rebel-large | Relation Extraction | 171 relations, predit des triplets complets |
| paraphrase-multilingual-MiniLM | Embeddings | Compact (384d), rapide, multilingue |
| Mistral-7B-Instruct | LLM (What If, StoryPin) | Local via Ollama, gratuit, performances comparables GPT-3.5 |

### 4.3 Alternatives Considerees

| Alternative | Raison du Rejet |
|------------|-----------------|
| spaCy NER uniquement | Moins bon pour AR, multilingue |
| GPT-3.5/GPT-4 API | Couteux, dependance externe |
| spaCy REL | 37 relations seulement vs 171 pour REBEL |
| BERT-based embeddings | Plus lourd, pas plus precis |
| Claude API | Couteux, pas de version locale |

---

## 5. Architecture des Visualisations

### 5.1 Carte Mapbox GL JS

```
┌─────────────────────────────────────────────────────────────────┐
│                        MAPBOX GL JS                              │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                      EUROPE                                │   │
│  │                                                              │   │
│  │         ● Paris           ● Rome                            │   │
│  │       (1348)              (1347)                           │   │
│  │                                                              │   │
│  │                        ● Sicile                             │   │
│  │                         (1347)                              │   │
│  │                                                              │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  [◀] ═══════════●═══════════════════════════════ [▶]      │   │
│  │       1345              1347                   1350       │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
│  [■ PER]  [■ LOC]  [■ ORG]  [■ EVT]     [Zoom +]  [Zoom -]      │
└─────────────────────────────────────────────────────────────────┘
```

**Fonctionnalités:**
- Markers colores par type d'entite
- Cluster automatique pour grands datasets
- Slider temporel pour filtrer par date
- Popup au clic avec details + lien vers graphe
- Mode sombre (optionnel)

### 5.2 Timeline D3.js

```
┌─────────────────────────────────────────────────────────────────┐
│                         TIMELINE D3.JS                           │
│                                                                  │
│  1345 ─────●────────────●──────────●───────────●────────── 1355 │
│           │            │          │          │                  │
│           │            │          │          │                  │
│           │            │          │          │                  │
│           ▼            ▼          ▼          ▼                  │
│       ┌───────┐  ┌─────────┐ ┌──────┐  ┌─────────┐             │
│       │Peste  │  │Peste    │ │Peste │  │Enquete  │             │
│       │Sicile │  │atteint  │ │atteint│ │Paris    │             │
│       │arrive │  │Paris    │ │Florence│ │ordonnee │             │
│       └───────┘  └─────────┘ └──────┘  └─────────┘             │
│                                                                  │
│  [+] [−] [Fit All] [Filter by type ▼]                          │
└─────────────────────────────────────────────────────────────────┘
```

**Fonctionnalités:**
- Zoom horizontal (mouse wheel)
- Navigation par drag
- Filtrage par type d'entite
- Aggregation par periode
- Clic sur evenement -> carte + graphe

### 5.3 Graphe Force-Directed D3.js

```
┌─────────────────────────────────────────────────────────────────┐
│                    KNOWLEDGE GRAPH (D3)                         │
│                                                                  │
│                         ┌─────────┐                             │
│                         │Philippe │                             │
│                         │   VI    │                             │
│                         └───┬─────┘                             │
│                             │                                   │
│              ┌─────────────┼─────────────┐                     │
│              │             │             │                      │
│              ▼             ▼             ▼                      │
│         ┌─────────┐  ┌─────────┐  ┌─────────────┐             │
│         │ France  │  │ Ordonne │  │ Faculte     │             │
│         │         │  │         │  │ Medecine    │             │
│         └─────────┘  └────┬────┘  └─────────────┘             │
│                           │                                    │
│                           ▼                                    │
│                      ┌─────────┐                               │
│                      │ Peste   │                               │
│                      │ Noire   │                               │
│                      └───┬─────┘                               │
│                          │                                     │
│         ┌────────────────┼────────────────┐                    │
│         │                │                │                    │
│         ▼                ▼                ▼                    │
│    ┌─────────┐     ┌─────────┐     ┌─────────┐              │
│    │ Europe  │     │ Paris   │     │ Sicile  │              │
│    └─────────┘     └─────────┘     └─────────┘              │
│                                                                  │
│  [Center]  [Fullscreen]  [Export PNG]  [Zoom +]  [Zoom -]      │
└─────────────────────────────────────────────────────────────────┘
```

**Fonctionnalités:**
- Layout force-directed (D3 force simulation)
- Drag & drop des nodes
- Zoom & pan
- Clic sur node -> highlight + details
- Couleurs par type d'entite
- Epaisseur des edges par confiance
- Export PNG

---

## 6. Architecture What If Engine

### 6.1 Flux de Traitement

```
┌──────────────────────────────────────────────────────────────────┐
│                      WHAT IF ENGINE                               │
│                                                                   │
│  ┌─────────────┐                                                 │
│  │ Hypothese   │                                                 │
│  │ utilisateur │                                                 │
│  └──────┬──────┘                                                 │
│         │                                                         │
│         ▼                                                         │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ PROMPT ENGINEERING (Template + Contexte)                     ││
│  │                                                              ││
│  │ System: Tu es un historien expert...                         ││
│  │ User: Contexte: [Graphe Neo4j JSON]                         ││
│  │        Hypothese: "Et si la Peste Noire n'avait pas         ││
│  │        atteint Paris?"                                       ││
│  │                                                              ││
│  └─────────────────────────────┬───────────────────────────────┘│
│                                │                                   │
│                                ▼                                   │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ MISTRAL-7B-INSTRUCT (via Ollama)                             ││
│  │                                                              ││
│  │ Output JSON:                                                 ││
│  │ {                                                           ││
│  │   "consequences": [                                         ││
│  │     {"event": "morts evitées", "impact": 500000},           ││
│  │     {"event": "economie preservee", "impact": 0.8}          ││
│  │   ],                                                         ││
│  │   "timeline_modifiee": [...],                               ││
│  │   "raisonnement": "..."                                     ││
│  │ }                                                           ││
│  │                                                              ││
│  └─────────────────────────────┬───────────────────────────────┘│
│                                │                                   │
│                                ▼                                   │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ NEO4J PATCH                                                  ││
│  │                                                              ││
│  │ - Creer nouveaux nodes pour timeline alternative              ││
│  │ - Marquer comme "whatif_scenario"                            ││
│  │ - Ajouter relation "derived_from"                            ││
│  │                                                              ││
│  └─────────────────────────────┬───────────────────────────────┘│
│                                │                                   │
│                                ▼                                   │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ VISUALISATION ALTERNATIVE                                    ││
│  │                                                              ││
│  │ - Carte: timeline alternative                                ││
│  │ - Timeline: comparaison cote a cote                         ││
│  │ - Graphe: diff highlight                                    ││
│  │                                                              ││
│  └─────────────────────────────────────────────────────────────┘│
└──────────────────────────────────────────────────────────────────┘
```

### 6.2 Prompt Templates

**System Prompt:**
```
Tu es un historien expert specialise dans l'analyse contrefactuelle.
Tu analyses des scenarios "Et si?" en te basant sur des faits historiques
documents. Tes analyses doivent etre:
- Realistes: cohérentes avec les connaissances historiques
- Specifiques: citations de consequences directes
- Quantifiees: estimations numeric quand possible
- Nuancees: reconnaissance des incertitudes

Reponds uniquement en JSON avec le format specifie.
```

**User Prompt Template:**
```
Contexte historique:
{graph_json}

Hypothese contrefactuelle:
{user_hypothesis}

Reponds en JSON avec le format suivant:
{
  "consequences": [
    {
      "type": "positive|negative|uncertain",
      "description": "description de la consequence",
      "magnitude": "major|moderate|minor|unknown",
      "estimation_quantitative": "estimation numeric si possible"
    }
  ],
  "timeline_modifiee": [
    {
      "date": "date ISO",
      "evenement": "description",
      "probabilite": 0.0-1.0
    }
  ],
  "chaines_causales": [
    {
      "cause": "...",
      "effet": "...",
      "fiabilite": "high|medium|low"
    }
  ],
  "raisonnement": "explication detaillee du raisonnement",
  "incertitudes": ["limites et incertitudes de l'analyse"]
}
```

---

## 7. Architecture Classroom

### 7.1 Diagramme de Sequence

```
┌─────────┐         ┌─────────┐         ┌─────────┐         ┌─────────┐
│Professor│         │ Frontend│         │Node API │         │ Socket  │
└────┬────┘         └────┬────┘         └────┬────┘         └────┬────┘
     │                   │                   │                   │
     │ 1. Create Session │                   │                   │
     │──────────────────>│                   │                   │
     │                   │ POST /sessions    │                   │
     │                   │──────────────────>│                   │
     │                   │                   │                   │
     │                   │  Session ID       │                   │
     │                   │<──────────────────│                   │
     │                   │                   │                   │
     │ 2. Share Code     │                   │                   │
     │<──────────────────│                   │                   │
     │                   │                   │                   │
     │                   │                   │                   │
     │ 3. Student Join   │                   │                   │
     │     + Code        │                   │                   │
     │──────────────────>│                   │                   │
     │                   │ POST /sessions/join│                   │
     │                   │──────────────────>│                   │
     │                   │                   │                   │
     │                   │ socket.join(code)  │                   │
     │                   │───────────────────────────────────────>
     │                   │                   │                   │
     │ 4. Broadcast Join  │                   │                   │
     │<───────────────────────────────────────────────────────────│
     │                   │                   │                   │
     │                   │                   │                   │
     │ 5. Add Annotation │                   │                   │
     │──────────────────>│                   │                   │
     │                   │ annotation        │                   │
     │                   │───────────────────────────────────────>
     │                   │                   │                   │
     │ 6. Broadcast      │                   │                   │
     │<───────────────────────────────────────────────────────────│
     │                   │                   │                   │
```

### 7.2 Roles et Permissions

| Role | Permissions |
|------|-------------|
| Professor | Create session, voir contributions etudiants, annotations, supprimer session |
| Student | Rejoindre session, ajouter annotations, voir contributions autres |
| Observer | Rejoindre session, voir (pas d'annotations) |
| Explorer | Mode solo (pas de session) |

---

## 8. Infrastructure et DevOps

### 8.1 Docker Compose - Services

| Service | Image | Ports | Resources |
|---------|-------|-------|-----------|
| frontend | temporal-atlas-frontend | 5173 | ~200MB |
| backend-nlp | temporal-atlas-nlp | 8000 | ~4GB (modeles ML) |
| backend-api | temporal-atlas-api | 3000 | ~200MB |
| neo4j | neo4j:5.15-community | 7474, 7687 | ~1GB |
| postgres | postgres:15-alpine | 5432 | ~100MB |
| ollama | ollama/ollama | 11434 | ~3GB (modeles LLM) |
| redis | redis:7-alpine | 6379 | ~50MB (optionnel) |

### 8.2 Configuration Environment

```bash
# Neo4j
NEO4J_URI=bolt://neo4j:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=temporal_atlas

# PostgreSQL
POSTGRES_URI=postgresql://postgres:temporal@postgres:5432/temporal_atlas

# Ollama
OLLAMA_BASE_URL=http://ollama:11434
OLLAMA_MODEL=mistral

# HuggingFace Cache
HF_HOME=/root/.cache/huggingface
```

### 8.3 CI/CD GitHub Actions

```yaml
Jobs:
  lint:      # ESLint, Ruff, TypeScript check
  test:      # pytest, Jest
  build:     # Docker build
  deploy:    # Render (main branch only)
```

---

## 9. Considerations de Securite

### 9.1 Authentication

- JWT avec refresh tokens
- Roles: explorer, student, professor, admin
- Rate limiting: 100 req/15min par IP
- Validation des inputs (express-validator)

### 9.2 Protection des Donnees

- Mots de passe: bcrypt (cost factor 12)
- HTTPS obligatoire en production
- Pas de secrets dans le code (env vars)
- Validation et sanitization des inputs ML

### 9.3 Limites

- Limite de taille de texte: 100KB
- Limite de requetes API: 100/min
- Session expire: 24h
- Rate limit Nominatim: 1 req/sec

---

## 10. Performance et Optimisation

### 10.1 Points de Bottleneck

| Etape | Temps Moyen | Optimisation |
|-------|-------------|--------------|
| Telechargement modeles | 5-10 min | Cache Docker |
| NER (wikineural) | 2-5 sec | Batch processing |
| REBEL | 3-8 sec | GPU acceleration |
| Geocodage | 1 sec/lieu | Cache PostgreSQL |
| Neo4j insert | 100ms | Batch MERGE |
| Embeddings | 1 sec/100 tokens | Quantization |

### 10.2 Strategie de Cache

```
Request ──> [Redis Cache] ──> Cache Hit? ──> Return cached
                    │
                    ▼
              Cache Miss
                    │
                    ▼
              [Process NLP]
                    │
                    ▼
              [Save to Redis]
                    │
                    ▼
              [Return Result]
```

---

## 11. Limitations et Risques

### 11.1 Limitations Connues

| Limitation | Impact | Mitigation |
|------------|--------|------------|
| Memoire GPU | Performance NER | Modeles quantifies |
| Rate limit Nominatim | Geocodage lent | Cache agressif |
| Pas de fine-tuning | Precision variable | Prompt engineering |
| Mistral 7B vs GPT-4 | Qualite LLM | Prompts optimises |
| Neo4j Community (single instance) | Scalabilite | Sharding futur |

### 11.2 Risques Identifies

| Risque | Probabilite | Impact | Mitigation |
|--------|-------------|--------|------------|
| Modeles non disponibles | Faible | Critique | Mirror HuggingFace |
| Neo4j OOM | Moyen | Majeur | Indexes + limite sessions |
| Ollama crash | Moyen | Mineur | Restart automatique Docker |
| Rate limit API | Eleve | Mineur | Cache + queue |

---

## 12. Glossaire

| Terme | Definition |
|-------|------------|
| NER | Named Entity Recognition - Extraction d'entites nommees |
| REBEL | Relation Extraction By Joint Learning - Extraction de relations |
| PageRank | Algorithme de Google pour calculer l'importance des nodes |
| DBSCAN | Density-Based Spatial Clustering - Clustering non supervise |
| Isolation Forest | Algorithme de detection d'anomalies |
| Embedding | Representation vectorielle de texte |
| Knowledge Graph | Graphe de connaissances avec nodes et relations |
| Counterfactual | Raisonnement "Et si?" - analyse de scenarios alternatifs |
| Ollama | Outil pour executer des LLMs localement |
| Nominatim | Service de geocodage OpenStreetMap |

---

## 13. Annexes

### 13.1 Schema des Entites JSON

```typescript
interface Entity {
  id: string;
  name: string;
  type: 'PER' | 'LOC' | 'ORG' | 'EVT' | 'DATE';
  confidence: number; // 0.0 - 1.0
  start_pos: number;
  end_pos: number;
  context: string;
  normalized_name: string;
  date_iso?: string; // ISO 8601
  latitude?: number;
  longitude?: number;
  country_code?: string;
}
```

### 13.2 Schema des Relations JSON

```typescript
interface Relation {
  id: string;
  source_name: string;
  target_name: string;
  relation_type: string;
  confidence: number;
  extraction_method: 'rebel' | 'llm';
}
```

### 13.3 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/v1/process | Pipeline NLP complet |
| POST | /api/v1/whatif | Simulation What If |
| POST | /api/v1/propagate | Modele SIR |
| GET | /api/v1/analytics/:id | Clustering, PageRank |
| GET | /health | Health check |

---

**Document prepares pour**: Rapport PFE - Chapitre 3: Conception et Architecture  
**Derniere mise a jour**: 14 Avril 2026  
**Version**: 0.1.0-alpha
