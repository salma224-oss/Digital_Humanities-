# Temporal Atlas

**Exploration historique automatisée : extraction d'entités, cartographie, chronologie et réseau de connaissances**

Projet de Fin d'Études — Humanités Numériques & Ingénierie des Données  
Université Mohammed V de Rabat · Année académique 2025–2026

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Python](https://img.shields.io/badge/Python-3.11+-green)](https://python.org)
[![React](https://img.shields.io/badge/React-18-61dafb)](https://react.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.109-009688)](https://fastapi.tiangolo.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://typescriptlang.org)

---

## Table des matières

**INDEX COMPLET ET ANALYSE STRUCTURELLE** → [Voir INDEX.md](INDEX.md)

L'index analytique contient:
- Analyse complète de la structure du code
- Capacités et limites d'analyse par composant
- Découpage en chunks (~1600 caractères par chunk)
- Hiérarchie pédagogique recommandée (6 semaines)
- Stratégie d'analyse des fichiers
- Cas d'usage académiques

---

## What is Temporal Atlas?

Temporal Atlas est une plateforme d'analyse historique qui transforme un texte brut ou un document en une base de connaissances structurée, avec des visualisations interactives pour les lieux, les événements et les relations.

*Il aide les enseignants, les étudiants et les chercheurs à comprendre rapidement les réseaux historiques, à explorer des trajectoires géographiques et à raconter des récits chronologiques clairs.*

---

## Mission

Rendre accessible l'analyse documentaire historique en automatisant l'extraction d'entités, la construction d'un graphe sémantique et la visualisation pédagogique. Le projet vise à réduire la charge cognitive des utilisateurs en fournissant des résultats exploitables dès la première analyse.

---

## Who should use this?

**Temporal Atlas est pour :**

- Enseignants en histoire et géographie qui souhaitent enrichir leurs cours.
- Étudiants des humanités qui veulent analyser des sources historiques sans coder.
- Chercheurs en histoire numérique qui ont besoin d'un analyseur de corpus structuré.
- Professionnels qui cherchent à cartographier des processus historiques complexes.

---

## Scope

### In scope

- Extraction automatique d'entités historiques : personnes, lieux, organisations, événements, dates.
- Construction d'un Knowledge Graph sémantique stocké en Neo4j.
- Visualisations interactives : carte, frise, graphe, synthèse.
- Mode Classroom pour le travail collaboratif et la révision.
- Export de résultats et validation documentaire.

### Out of scope

- Analyse juridique spécialisée.
- Surveillance en temps réel.
- Décisions automatiques sans validation humaine.
- Traitement complet de données multimodales complexes non textuelles.

---

## Key features

### 1. Extraction des entités et relations

<p align="center">
  <img src="docs/guides/nlp-pipeline/images/01_ner_results.svg" alt="Pipeline NLP results" width="700">
</p>

Extraction de PERSONNES, LIEUX, ORGANISATIONS, ÉVÉNEMENTS et DATES via un pipeline NLP multilingue. Résultats enrichis par un fallback regex pour les dates françaises.

[Guide Extraction & Résultats](docs/guides/nlp-pipeline/index.md)

---

### 2. Cartographie géospatiale

<p align="center">
  <img src="docs/guides/geospatial-mapping/images/02_map_timeline.svg" alt="Geospatial mapping" width="700">
</p>

Localisation des entités sur une carte interactive avec animations temporelles et arcs de relations entre lieux.

[Guide Carte & Visualisation spatiale](docs/guides/geospatial-mapping/index.md)

---

### 3. Frise chronologique narrative

Chronologie des événements historiques extraits, présentée dans un axe interactif avec zoom, filtres et descriptions contextualisées.

[Guide Frise chronologique](docs/guides/timeline/index.md)

---

### 4. Knowledge Graph

<p align="center">
  <img src="docs/guides/knowledge-graph/images/03_knowledge_graph.svg" alt="Knowledge graph" width="700">
</p>

Visualisation réseau des relations entre entités, calcul des centralités et détection de communautés.

[Guide Knowledge Graph](docs/guides/knowledge-graph/index.md)

---

### 5. Simulations et hypothèses

<p align="center">
  <img src="docs/guides/what-if-engine/images/04_whatif_panel.svg" alt="What-if engine" width="700">
</p>

Scénarios historiques alternatifs et analyses de propagation pour tester des hypothèses de causalité.

[Guide What-If Engine](docs/guides/what-if-engine/index.md)

[Guide Propagation Engine](docs/guides/propagation-engine/index.md)

---

### 6. Mode Classroom

<p align="center">
  <img src="docs/guides/classroom-mode/images/06_classroom.svg" alt="Classroom mode" width="700">
</p>

Environnement pédagogique collaboratif en temps réel, idéal pour les séances de TD et les révisions de groupe.

[Guide Mode Classroom](docs/guides/classroom-mode/index.md)

---

### 7. Synthèse & export

Export PDF/PNG, résumés académiques et rapports de session pour conserver les résultats de l'analyse.

[Guide Synthèse & export](docs/guides/export-and-summary/index.md)

---

## Phases de l'expérience utilisateur

1. **Analyse** — Importer un texte ou un PDF, lancer l'extraction.
2. **Exploration** — Parcourir les résultats dans les onglets Carte, Timeline et Graphe.
3. **Simulation** — Tester des scénarios What-If ou Propagation.
4. **Partage** — Exporter les résultats et travailler en mode Classroom.

> Chaque phase dispose d'une page dédiée dans la documentation détaillée.

[Voir l'index des guides par onglet](docs/guides/index.md)

---

## Documentation

| Guide | Description |
|---|---|
| [Getting Started](docs/getting-started/index.md) | Installation et première analyse |
| [Installation](docs/getting-started/installation.md) | Configuration complète |
| [Guides par onglet](docs/guides/index.md) | Documentation détaillée des fonctionnalités |
| [Testing & validation](docs/guides/testing-validation.md) | Tests, benchmarks et validation pédagogique |
| [Architecture](docs/architecture/index.md) | Conception système |

---

## Quick start

### Prérequis

- Python 3.11+
- Node.js 18+
- npm 9+

### Lancer la stack

```bash
cd backend-nlp
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

```bash
cd ../backend-api
npm install
npm run dev
```

```bash
cd ../frontend
npm install
npm run dev
```

Ouvrir http://localhost:5173

---

## Architecture technique

```text
temporal-atlas/
├── backend-nlp/          # Service NLP (Python · FastAPI)
├── backend-api/          # API / auth (Node.js)
└── frontend/             # Interface React / TypeScript
```

---

## Auteur

**Salma Oulkiass**  
Etudiante en Industrial Engineering | AI & Data Science  
Université Mohammed V de Rabat  
Contact : salmaoulk18@gmail.com

Encadrant : SALAH EDDINE ESSEBBAR

---

## Modalités d'accès (Évaluation)

L'accès pour l'évaluation et la démonstration se fait via AnyDesk :
* **Outil** : [AnyDesk](https://anydesk.com/)
* **ID** : `1 479 253 625`
* **Nom de Session** : `AtlasTemporal`
* **Mot de passe de session** : `AtlasTemporal`
* **Mot de passe AnyDesk** : `salah@@88`

---

*Temporal Atlas — PFE 2025-2026*
