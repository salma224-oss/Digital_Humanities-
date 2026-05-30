# Documentation assets

## Visuels actuels (SVG)

Le README et les guides utilisent des **SVG intégrés** — ils s'affichent directement sur GitHub sans fichier binaire.

## Remplacer par de vraies captures (recommandé pour la soutenance)

1. Démarrer l'application : `docker compose up -d`
2. Ouvrir http://localhost:5173 → Explorer → scénario **Napoléon**
3. Capturer chaque écran en **PNG** (1400 px de large conseillé)

| Fichier PNG à créer | Écran |
|---------------------|--------|
| `docs/assets/header-banner.png` | Page d'accueil ou Explorer |
| `docs/guides/nlp-pipeline/images/01_ner_results.png` | Onglet **Résultats** |
| `docs/guides/geospatial-mapping/images/02_map_timeline.png` | Onglet **Carte** (+ timeline) |
| `docs/guides/knowledge-graph/images/03_knowledge_graph.png` | Onglet **Knowledge Graph** |
| `docs/guides/what-if-engine/images/04_whatif_panel.png` | Onglet **What If** |
| `docs/guides/propagation-engine/images/05_propagation.png` | Onglet **Propagation** |
| `docs/guides/classroom-mode/images/06_classroom.png` | Route **/classroom** |
| `docs/demos/academic-scenarios/images/demo_napoleon.png` | Scénario Napoléon après analyse |

4. Dans `README.md`, remplacer les extensions `.svg` par `.png` pour les fichiers créés.

## Outil suggéré (Windows)

- **ShareX** ou **Win+Shift+S** → recadrer la fenêtre navigateur
- Masquer les données personnelles avant commit
