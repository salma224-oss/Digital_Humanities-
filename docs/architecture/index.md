# Architecture

## Vue système

```mermaid
flowchart TB
    subgraph Client["Frontend — React 18 / Vite"]
        EX[Explorer Page]
        CL[Classroom Page]
        EX --> MV[MapView]
        EX --> HG[HistoricalGraphView]
        EX --> TL[TimelineView]
    end

    subgraph API["Backend API — Express"]
        AUTH[JWT Auth]
        SES[Sessions PostgreSQL]
        WS[Socket.IO Classroom]
    end

    subgraph NLP["Backend NLP — FastAPI"]
        PROC["/process"]
        ANA["/analytics"]
        WIF["/whatif"]
        PRO["/propagate"]
    end

    subgraph Data["Data layer"]
        PG[(PostgreSQL)]
        N4J[(Neo4j)]
        N4J -.->|fallback| MEM[In-memory graph]
    end

    Client -->|REST| API
    Client -->|REST| NLP
    API --> PG
    NLP --> N4J
    NLP --> MEM
    API -->|proxy| NLP
```

## Pipeline NLP

```mermaid
sequenceDiagram
    participant U as Utilisateur
    participant F as Frontend
    participant N as FastAPI
    participant G as Neo4j

    U->>F: Texte + options
    F->>N: POST /api/v1/process
    N->>N: NER (OntoNotes / GLiNER / règles)
    N->>N: Relations (patterns + REBEL opt.)
    N->>N: Géocodage Nominatim
    N->>G: Persistance entités / relations
    N-->>F: entities, relations, graph
    F->>U: Carte + Timeline + Graphe
```

## Découpage des dépôts

| Dossier | Responsabilité |
|---------|----------------|
| `frontend/` | UI, état zustand, appels API |
| `backend-nlp/` | ML, NLP, LLM, Neo4j driver |
| `backend-api/` | Auth, sessions Classroom, export, email |
| `database/` | Schémas SQL et Cypher |

## Sécurité

- JWT pour les routes protégées
- Rate limiting sur l'API Node
- CORS restreint via `FRONTEND_URLS`
- Les clés API (Mistral, Mapbox) restent côté serveur ou variables Vite publiques (Mapbox token public par design Mapbox)

## Performance

- **Code splitting** Vite : `vendor-vis`, `vendor-mapbox`, `vendor-d3` chargés à la demande
- **Préchargement NER** au démarrage FastAPI (sauf `TESTING=1`)
- Cache géocodage en base

Voir [Environment variables](../reference/environment-variables.md).
