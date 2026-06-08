# Knowledge Graph Historique

<p align="center">
  <img src="images/03_knowledge_graph.svg" alt="Knowledge graph" width="700">
</p>

Le **Knowledge Graph** (graphe de connaissances) de **Temporal Atlas** permet de modéliser visuellement les interactions sémantiques entre les différentes entités identifiées dans un document historique.

---

## Ce que ça fait

Ce module extrait et relie les concepts du texte sous forme de réseau dynamique à l'aide de la librairie vis-network. Il calcule automatiquement des métriques réseau (centralité, modularité de Louvain pour les communautés) et exécute des algorithmes de détection topologique (findings) pour identifier les hubs, les intermédiaires de réseau (brokers), les structures d'alliances ou de conflits.

### Schéma d'Organisation du Graphe
```mermaid
flowchart TD
    subgraph Extraction
        ENT[Entités historiques : 14 types]
        REL[Relations extraites : 13 types]
    end

    subgraph Analyse Topologique (NetworkX)
        DEG[Centralité de degré / PageRank]
        COM[Détection de communautés géopolitiques]
        FIND[Détection de patterns : Alliance, Conflit, Hub, Broker, Hiérarchie]
    end

    subgraph Rendu Visuel (vis-network)
        PHYS[Force-directed Layout ForceAtlas2]
        COLL[Code couleur par communauté]
        INTE[Explorateur de nœuds interactif]
    end

    ENT & REL --> DEG & COM & FIND
    DEG & COM & FIND --> PHYS & COLL & INTE
```

---

## Utilisation : Quand et comment ça fonctionne

### Quand l'utiliser ?
* **Cartographier les réseaux d'influence** : Identifier le personnage ou l'organisation centrale autour de laquelle pivotent les autres acteurs (ex: *le rôle pivot de Laurent de Médicis dans la Renaissance italienne*).
* **Détecter les blocs ou alliances** : Visualiser les regroupements naturels d'acteurs (les communautés) mis en évidence par les couleurs des nœuds.
* **Analyser la structure sémantique** : Comprendre en un coup d'œil les forces géopolitiques en présence à travers les "Findings" automatiques.

### Comment ça fonctionne (Étapes)
1. **Accéder à l'onglet** : Basculer vers l'onglet **Knowledge Graph** après analyse du texte.
2. **Explorer le réseau** :
   * **Glisser / Déplacer** : Cliquer sur le fond et déplacer pour naviguer. Utiliser le zoom pour isoler des clusters d'entités.
   * **Sélectionner un nœud** : Cliquer sur une entité pour mettre en évidence ses voisins directs et estomper le reste du graphe.
3. **Consulter les "Findings" (Analyses Expertes)** :
   * Regarder le panneau de droite **Graph Findings** pour lire les conclusions automatiques (ex: *Détection d'un conflit entre deux blocs, Identification d'un broker reliant deux communautés isolées*).
4. **Relancer la physique** : Si le graphe est trop dispersé, cliquer sur le bouton d'ajustement de la force pour réorganiser le layout ForceAtlas2.

### Schéma du Flux Utilisateur
```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant G as Interface Graphe (HistoricalGraphView)
    participant B as Backend API (/api/v1/historical-graph)
    participant N as Base Neo4j / Mémoire

    U->>G: Ouvre l'onglet Knowledge Graph
    G->>B: Requête de construction du graphe
    B->>N: Récupère les entités et relations de la session
    Note over B: Exécute l'analyse NetworkX (PageRank, Communautés, Patterns)
    B-->>G: Retourne les nœuds typés et les findings structurels
    G->>G: Initialise la physique ForceAtlas2 (vis-network)
    G->>U: Affiche le graphe coloré + le panneau analytique
    U->>G: Sélectionne le nœud "Laurent de Médicis"
    G->>U: Met en évidence les relations de ce nœud + détails
```

---

## Spécifications Techniques

### Persistance & Fallback
Le graphe s'appuie sur deux modes de fonctionnement :
1. **Neo4j (Recommandé en production)** : Les nœuds et les relations sont stockés de façon persistante à l'aide de requêtes Cypher.
2. **Fallback Mémoire (Local / Dev)** : Si la base Neo4j est hors ligne, un service de graphe en mémoire simule les opérations sans interruption pour l'utilisateur.

### Fichiers clés
* [HistoricalGraphView.tsx](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/frontend/src/components/HistoricalGraph/HistoricalGraphView.tsx) : Moteur de rendu graphique interactif.
* [historical_graph_service.py](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/services/historical_graph_service.py) : Calcul des centralités, détection de communautés et écriture du graphe.
* [historical_graph.py (router)](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/routers/historical_graph.py) : Point de contact API.
