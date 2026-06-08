# Temporal Atlas

**Extraction automatique d'entités historiques et structuration en base de connaissances**

Projet de Fin d'Études — Ingénierie des Données et Humanités Numériques  
Université Mohammed V de Rabat · Année académique 2025–2026

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Python](https://img.shields.io/badge/Python-3.11+-green)](https://python.org)
[![React](https://img.shields.io/badge/React-18-61dafb)](https://react.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.109-009688)](https://fastapi.tiangolo.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://typescriptlang.org)

---

## Problématique

Comment extraire automatiquement les entités nommées (personnes, lieux, organisations, événements, dates) à partir de textes historiques en français, les structurer dans une base de connaissances, et les rendre exploitables pédagogiquement via des visualisations interactives accessibles à des non-informaticiens ?

---

## Objectif

Temporal Atlas est un système de traitement automatique du langage naturel (TALN) appliqué aux sources historiques. Il enchaîne automatiquement :

1. L'extraction d'entités nommées (NER) à partir d'un texte brut ou d'un PDF
2. La structuration des entités et relations dans une base de connaissances (Neo4j)
3. La visualisation pédagogique via timeline, carte géospatiale et graphe de relations
4. L'analyse statistique et l'aide à la révision pour les étudiants (mode Classroom)

Ce projet s'inscrit dans le champ des **Humanités Numériques (Digital Humanities)** et répond à un besoin identifié dans l'enseignement de l'histoire : rendre les analyses de corpus accessibles sans compétences techniques préalables.

---

## Pipeline complet

```
Entrée utilisateur
    |
    +-- Texte brut     --+
    +-- Fichier PDF    --+-- Extraction du texte
    +-- URL web        --+
         |
         v
    Prétraitement NLP
    (nettoyage OCR, normalisation dates, siècles romains -> arabes)
         |
         v
    Modèle NER (XLM-RoBERTa fine-tuné)
    Labels : PER · LOC · ORG · EVT · DATE
    + Fallback regex pour les dates françaises
         |
         v
    Post-traitement
    (reclassification, déduplication, nettoyage des spans)
         |
         +-- Géocodage (Mapbox API)  --> coordonnées lat/lng
         +-- Extraction de relations (REBEL) --> triplets (sujet, relation, objet)
         +-- Analyse graphe (PageRank, DBSCAN) --> clusters, anomalies
         |
         v
    Base de connaissances (Neo4j)
    Noeuds : entités · Arêtes : relations
         |
         v
    Visualisations interactives
    +-- Timeline D3.js         (chronologie des entités datées)
    +-- Carte Mapbox GL        (localisation géospatiale)
    +-- Graphe vis-network     (réseau de relations)
    +-- Dashboard analytique   (PageRank, clusters, anomalies)
    +-- Mode Classroom         (correction manuelle, révision, export PDF)
```

---

## Architecture technique

```
temporal-atlas/
|
+-- backend-nlp/          Service NLP (Python · FastAPI · port 8000)
|   +-- app/
|       +-- models/
|       |   +-- ner_model/      Modèle XLM-RoBERTa fine-tuné (sauvegardes)
|       |   +-- schemas.py      Modèles Pydantic (Entity, Relation, ...)
|       +-- services/
|       |   +-- ner_service.py       Inference NER + fallback regex dates
|       |   +-- relation_service.py  Extraction de relations (REBEL)
|       |   +-- geocoding_service.py Géocodage Mapbox
|       |   +-- clustering_service.py DBSCAN spatio-temporel
|       +-- routers/
|           +-- analysis.py     POST /process (point d'entrée principal)
|           +-- analytics.py    GET/POST analytics, PageRank, résumé Mistral
|
+-- backend-api/          Proxy Node.js / authentification (port 3000)
|   +-- src/
|       +-- routes/       Endpoints REST (auth, sessions, history)
|       +-- middleware/    JWT, CORS, rate limiting
|
+-- frontend/             Application React (port 5173)
|   +-- src/
|       +-- components/   Timeline, Map, Graph, ResultsPanel, Summary...
|       +-- pages/        ExplorerPage, ClassroomPage, AuthPage
|       +-- store/        Zustand (état global : entités, relations, graphe)
|       +-- services/     Clients API, DocumentInsights, HistoricalGraphApi
|       +-- types/        Interfaces TypeScript (Entity, Relation, ...)
|
+-- notebook_ner_*.ipynb  Notebooks Google Colab (entraînement, évaluation)
```

---

## Modele NER

### Architecture

- **Modèle de base** : `xlm-roberta-base` (Hugging Face)
- **Tâche** : Token Classification (BIO tagging)
- **Labels** : B-PER, I-PER, B-LOC, I-LOC, B-ORG, I-ORG, B-EVT, I-EVT, B-DATE, I-DATE, O (11 labels)
- **Langues** : français, anglais, espagnol, arabe (multilingue)

### Données d'entraînement

| Corpus | Langue | Taille | Labels utilisés |
|---|---|---|---|
| HIPE-2022 | Français historique (presse 1840-1900) | ~15 000 phrases | PER, LOC, ORG, TIME→DATE |
| OntoNotes 5.0 | Anglais professionnel | ~8 000 phrases | PER, LOC, ORG, DATE, EVENT→EVT |
| MultiNERD | Multilingue | ~30 000 phrases | PER, LOC, ORG, TIME→DATE |
| EHRI-NER | Anglais historique (Holocauste) | ~5 000 phrases | PER, LOC, ORG, DATE |
| Corpus custom | Français historique (annoté manuellement) | ~500 phrases | PER, LOC, ORG, EVT, DATE |

**Total entraînement** : 68 676 phrases (après sur-échantillonnage DATE x4, EVT x3)

### Performances (ensemble de validation)

| Label | F1 | Précision | Rappel |
|---|---|---|---|
| PER | 0.91 | 0.93 | 0.89 |
| LOC | 0.85 | 0.87 | 0.83 |
| ORG | 0.72 | 0.75 | 0.69 |
| EVT | 0.72 | 0.74 | 0.70 |
| DATE | 0.73 | 0.78 | 0.68 |
| **Macro avg** | **0.79** | **0.81** | **0.76** |

### Améliorations post-entraînement

1. **Fallback regex DATE** : 3 patterns couvrant les formats français (date complète, mois+année, année avec mot-clé). Améliore le rappel DATE de 0.07 en pratique.
2. **Seuils de confiance par type** : LOC=0.52, PER/ORG/EVT/DATE=0.62 (vs. seuil global 0.85 initial).
3. **Correction OCR** : normalisation des chiffres romains, espaces parasites, ligatures typographiques.

---

## Validation des résultats

La validation est conduite sur trois niveaux :

1. **Validation automatique** : F1-score sur l'ensemble de validation HIPE-2022 (non vu à l'entraînement).
2. **Validation manuelle** : 3 cas d'usage concrets testés (Première Guerre mondiale, Révolution française, Renaissance italienne) avec correction humaine via l'interface.
3. **Validation pédagogique** : test en mode Classroom avec le texte WWI — 17/18 personnes détectées, 14/15 dates, 9/12 événements.

---

## Lancer le projet

### Prérequis

```
Python 3.11+
Node.js 18+
npm 9+
```

### Démarrage rapide (3 terminaux)

**Terminal 1 — Backend NLP**
```bash
cd backend-nlp
python -m venv .venv
.venv\Scripts\activate          # Windows
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**Terminal 2 — Backend API**
```bash
cd backend-api
npm install
npm run dev                     # port 3000
```

**Terminal 3 — Frontend**
```bash
cd frontend
npm install
npm run dev                     # port 5173
```

Ouvrir http://localhost:5173

### Variables d'environnement

Copier `.env.example` en `.env` dans chaque répertoire et renseigner :

| Variable | Description |
|---|---|
| `MAPBOX_TOKEN` | Clé API Mapbox (géocodage et cartes) |
| `NEO4J_URI` | URI de la base Neo4j |
| `NEO4J_PASSWORD` | Mot de passe Neo4j |
| `MISTRAL_API_KEY` | Clé API Mistral (synthèses académiques) |
| `JWT_SECRET` | Secret JWT pour l'authentification |

---

## Cas d'usage validés

| Texte | Entités détectées | Dates | Performances |
|---|---|---|---|
| Napoléon Bonaparte (texte biographique, fr) | 53 | 14/18 | PER 0.89, LOC 0.92 |
| Premiere Guerre mondiale (cours narratif, fr) | 55 | 14/15 | PER 0.94, EVT 0.75 |
| Routes commerciales historiques (fr) | 61 | 16/18 | LOC 0.96, ORG 0.60 |

---

## Choix technologiques justifiés

| Composant | Technologie | Justification |
|---|---|---|
| NER | XLM-RoBERTa | Meilleure performance multilingue sur les corpus historiques vs. CamemBERT (fr seul) |
| Graphe de connaissances | Neo4j | Requêtes de traversée (Cypher) naturelles pour les relations historiques |
| Carte | Mapbox GL JS | Géocodage intégré + support globe 3D + animations d'arcs entre lieux |
| Timeline | D3.js | Contrôle total du rendu SVG, zoom/pan natif, swimlanes par type |
| État global | Zustand | Légèreté vs. Redux, persistance localStorage native |
| Extraction relations | REBEL | Modèle seq2seq fine-tuné relation extraction, open source |

---

## Structure des résultats JSON

```json
{
  "sessionId": "abc123",
  "entities": [
    {
      "id": "ent_0",
      "name": "Napoléon Bonaparte",
      "type": "PER",
      "confidence": 0.97,
      "startPos": 0,
      "endPos": 18,
      "context": "Napoléon Bonaparte est né le 15 août 1769...",
      "date": null,
      "latitude": null,
      "longitude": null
    }
  ],
  "relations": [
    {
      "id": "rel_0",
      "sourceName": "Napoléon Bonaparte",
      "targetName": "Waterloo",
      "type": "combat",
      "confidence": 0.85,
      "source": "rebel"
    }
  ],
  "languageDetected": "fr",
  "processingTime": { "ner": 1.2, "geocoding": 0.8, "relations": 2.1 }
}
```

---

## Auteur

**Salma Oulkiass**  
Etudiante en Industrial Engineering | AI & Data Science 
Université Mohammed V de Rabat  
Contact : salmaoulk18@gmail.com

Encadrant : SALAH EDDINE ESSEBBAR

---

*Temporal Atlas — PFE 2025-2026*


 cd C:\Users\hp\Desktop\PFE\temporal-atlas\backend-nlp
 .venv\Scripts\activate
 uvicorn app.main:app --reload --port 8000

 cd C:\Users\hp\Desktop\PFE\temporal-atlas\backend-api
 npm run dev

 cd C:\Users\hp\Desktop\PFE\temporal-atlas\frontend
 npm run dev
