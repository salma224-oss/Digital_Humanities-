# Documentation de Temporal Atlas

Bienvenue dans le dossier de documentation de **Temporal Atlas**, un projet de fin d'études dédié à l'extraction d'entités historiques et à la structuration de bases de connaissances pour les humanités numériques.

---

## 🗺️ Index de la Documentation

La documentation est organisée en quatre sections principales :

### 1. 🚀 Guides des Modules (Format IntellyWeave)
Chaque onglet et fonctionnalité de l'application dispose d'un guide explicatif complet structuré avec sa description ("Ce que ça fait"), son flux d'utilisation ("Quand et comment ça fonctionne") et ses schémas techniques Mermaid :

*   [Pipeline NLP & Résultats](guides/nlp-pipeline/index.md) : Extraction NER (XLM-RoBERTa), extraction de relations (REBEL) et géocodage.
*   [Carte Interactive](guides/geospatial-mapping/index.md) : Visualisation spatiale 3D (Mapbox GL JS) et animations de flux.
*   [Frise Chronologique](guides/timeline/index.md) : Chronologie narrative D3.js et enrichissement par LLM.
*   [Knowledge Graph](guides/knowledge-graph/index.md) : Graphe relationnel (vis-network) et analyses de réseaux (Louvain/Louvain findings).
*   [ML Analytics](guides/analytics/index.md) : Isolation Forest (anomalies), DBSCAN (clusters), PageRank (pivots) et patterns trans-civilisations.
*   [What-If Engine](guides/what-if-engine/index.md) : Simulations historiques contrefactuelles via Mistral AI.
*   [Propagation Engine](guides/propagation-engine/index.md) : Diffusion d'épidémies et d'influences sur réseau (modèle SIR).
*   [Synthèse & Exports](guides/export-and-summary/index.md) : Résumés académiques Mistral et moteurs d'exports PDF/PNG (Puppeteer).
*   [Mode Classroom](guides/classroom-mode/index.md) : Sessions de cours collaboratives en temps réel synchronisées par WebSockets.
*   [StoryPin](guides/storypin/index.md) : Narration locale immersive à la première personne et exports SVG.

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
