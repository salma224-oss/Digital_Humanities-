# Knowledge graph

<p align="center">
  <img src="images/03_knowledge_graph.svg" alt="Knowledge graph" width="700">
</p>

Deux niveaux de graphe coexistent dans le projet :

| Vue | Usage | Composant |
|-----|-------|-----------|
| **Graphe session** | Nœuds/edges bruts du pipeline | Réponse `/process`, Neo4j |
| **Graphe historique** | Typologie riche (14 types) + findings | `HistoricalGraphView` |

## Graphe historique (Explorer)

Fichier : `frontend/src/components/HistoricalGraph/HistoricalGraphView.tsx`

- Layout **ForceAtlas2** (vis-network)
- Types : Person, Battle, Empire, City, Event, Date, …
- Panneau **GraphFindings** : hub, broker, alliance, conflict, cluster, hierarchy

```mermaid
flowchart TB
    T[Texte analysé] --> B[POST /api/v1/historical-graph/build]
    B --> NX[NetworkX analytics]
    NX --> V[vis-network UI]
```

Backend : `historical_graph_service.py`, `routers/historical_graph.py`

## Persistance Neo4j

Schéma : `database/neo4j/schema.cypher`

- Nœuds `:Entity` avec `sessionId`
- Relations `:RELATES_TO` + types sémantiques
- Index sur `entity_session`, `entity_type`

**Mode fallback :** si Neo4j est injoignable, `graph_service.py` stocke le graphe en mémoire (perdu au redémarrage).

## Métriques réseau

Calculées côté analytics / historical graph :

- Centralité de degré
- Betweenness
- PageRank
- Communautés (greedy modularity)

Formule d'influence documentée dans le README technique :

`0.40 × degree + 0.35 × betweenness + 0.25 × pagerank` (normalisés)

## Classroom

Le mode Classroom utilise aussi `GraphView.tsx` (graphe générique) pour les sessions partagées.
