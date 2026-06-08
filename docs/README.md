# Documentation de Temporal Atlas

Bienvenue dans le dossier de documentation de **Temporal Atlas**, un projet de fin d'études dédié à l'extraction d'entités historiques et à la structuration de bases de connaissances pour les humanités numériques.

---

## 🗺️ Index de la Documentation

La documentation est organisée en quatre sections principales :

### 1. 🚀 Guides des Modules (Format IntellyWeave)
Chaque onglet et fonctionnalité de l'application dispose d'un guide explicatif complet structuré avec sa description ("Ce que ça fait"), son flux d'utilisation ("Quand et comment ça fonctionne") et ses schémas techniques Mermaid.

*   [Index des onglets de l'application](guides/index.md)
*   [Pipeline NLP & Résultats](guides/nlp-pipeline/index.md) : Extraction NER, extraction de relations et géocodage.
*   [Carte Interactive](guides/geospatial-mapping/index.md) : Visualisation spatiale 3D et animation des flux.
*   [Frise Chronologique](guides/timeline/index.md) : Chronologie narrative et ordonnancement des événements.
*   [Knowledge Graph](guides/knowledge-graph/index.md) : Graphe relationnel et analyses de réseaux.
*   [Analytics](guides/analytics/index.md) : Mesures de performance, détection d'anomalies et clusters.
*   [What-If Engine](guides/what-if-engine/index.md) : Simulations de scénarios alternatifs.
*   [Propagation Engine](guides/propagation-engine/index.md) : Diffusion d'événements ou phénomènes sur le réseau.
*   [Synthèse & Exports](guides/export-and-summary/index.md) : Rapports, exports PDF/PNG et résumés.
*   [Mode Classroom](guides/classroom-mode/index.md) : Environnement pédagogique collaboratif en temps réel.
*   [StoryPin](guides/storypin/index.md) : Narration immersive et repères historiques.

---

### 2. 🏛️ Architecture & Conception
*   [Architecture logicielle](architecture/index.md) : Vue d'ensemble de l'architecture physique, des protocoles de communication et des bases de données (Neo4j, PostgreSQL).

---

### 3. 🏁 Phases de Développement
*   [Suivi de projet](phases/README.md) : Index des rapports de phases mensuels.
    *   [Phase 1 : Initialisation & Spécifications](phases/phase-1/index.md)
    *   [Phase 2 : Pipeline NLP & FastAPI](phases/phase-2/index.md)
    *   [Phase 3 : Interface Graphique & D3.js](phases/phase-3/index.md)
    *   [Phase 4 : Base Graphe Neo4j & Classroom](phases/phase-4/index.md)
    *   [Phase 5 : Validation & Soutenance](phases/phase-5/index.md)

---

### 4. 🛠️ Guides Techniques & Démarrage
*   [Guide de démarrage](getting-started/index.md) : Explication pas-à-pas pour lancer la stack via Docker Compose et mener sa première analyse.
*   [Procédure de test & de benchmark](guides/testing-validation.md) : Lancement des suites de tests unitaires/intégration et du benchmark de latence.
