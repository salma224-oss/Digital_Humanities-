# Plan du Rapport PFE — Temporal Atlas
**ENSAM Meknès — PFE 2025-2026**
**Étudiant :** Salma Oulkiass

---

## Structure recommandée (80-100 pages)

---

### Page de garde
- Titre : **Temporal Atlas — Plateforme intelligente d'analyse de textes historiques**
- Sous-titre : Reconnaissance d'entités nommées multilingue, visualisation géospatiale et simulation contrefactuelle pour l'enseignement de l'histoire
- Établissement, année, encadrant

---

### Résumé (1 page — FR + EN + AR)

**FR :** Ce projet présente Temporal Atlas, une plateforme Digital Humanities / EdTech qui transforme des textes historiques en analyses visuelles interactives via un pipeline NLP : NER multilingue (XLM-RoBERTa fine-tuné), graphe de connaissances Neo4j, visualisation géospatiale Mapbox, et simulation contrefactuelle What-If (Mistral AI).

**EN :** This project presents Temporal Atlas, a Digital Humanities / EdTech platform that transforms historical texts into interactive visual analyses through an NLP pipeline: multilingual NER (fine-tuned XLM-RoBERTa), Neo4j knowledge graph, Mapbox geospatial visualization, and What-If counterfactual simulation (Mistral AI).

**Mots-clés :** NLP, NER, XLM-RoBERTa, Knowledge Graph, Neo4j, Digital Humanities, EdTech

---

## CHAPITRE 1 — Introduction (8-10 pages)

### 1.1 Contexte et motivation
- La révolution du numérique dans les humanités
- Le défi de l'analyse de corpus historiques volumineux
- Besoins des enseignants d'histoire et de géographie

### 1.2 Problématique
> *Comment automatiser l'extraction de connaissances historiques structurées à partir de textes libres multilingues, et les rendre accessibles sous forme d'outils pédagogiques interactifs ?*

### 1.3 Objectifs du projet
- Objectif principal : pipeline NER → graphe → visualisation en < 5 secondes
- Objectifs secondaires : multilingue (fr/en/ar/es), mode Classroom, What-If

### 1.4 Périmètre et contraintes
- Contraintes techniques : GPU Colab T4, déploiement local
- Hors périmètre : GPT-4, carte contrefactuelle double

### 1.5 Organisation du rapport

---

## CHAPITRE 2 — État de l'art (12-15 pages)

### 2.1 NER et traitement du langage historique
- Évolution des approches : règles → CRF → Transformers
- Datasets de référence : HIPE-2022, WikiANN, OntoNotes 5
- Défis spécifiques : OCR, graphies anciennes, multilingue

### 2.2 Modèles de langage multilingues
| Modèle | Architecture | Langues | F1 NER |
|--------|-------------|---------|--------|
| CamemBERT | BERT (fr) | FR | 0.89 |
| mBERT | BERT (multi) | 104 | 0.78 |
| **XLM-RoBERTa** | RoBERTa (multi) | **100** | **0.83** |
| GLiNER | NER zéro-shot | Multi | 0.71 |

### 2.3 Knowledge Graphs pour les humanités
- Wikidata, DBpedia, YAGO
- Approches NLP → KG : OpenIE, REBEL, ReFinED
- Neo4j dans les projets académiques

### 2.4 Outils Digital Humanities existants
| Outil | Forces | Faiblesses vs Temporal Atlas |
|-------|--------|------------------------------|
| Recogito | Annotation collaborative | Pas de NER automatique |
| HIPE | NER historique FR | Pas de visualisation |
| Stanford NLP | Maturité | Pas de mode pédagogique |
| **Temporal Atlas** | Pipeline complet, multilingue | Nouveau, en validation |

---

## CHAPITRE 3 — Architecture et Conception (15-18 pages)

### 3.1 Architecture globale

```
┌─────────────────────────────────────────────────────────┐
│                    TEMPORAL ATLAS                        │
│                                                          │
│  Frontend React/TS ←→ Backend API (Node.js/Express)     │
│         ↓                      ↓                         │
│  Backend NLP (FastAPI/Python)  PostgreSQL               │
│         ↓                      ↓                         │
│  XLM-RoBERTa NER           Neo4j Graph DB               │
│         ↓                                                │
│  Mapbox GL · D3.js · Mistral AI                         │
└─────────────────────────────────────────────────────────┘
```

### 3.2 Pipeline NLP (diagramme de séquence)
1. Texte brut → Préprocessing (7 étapes)
2. Chunking (≤ 1600 chars)
3. Tokenisation XLM-RoBERTa → BIO labels
4. Post-processing : reclassification, déduplication
5. Géocodage Nominatim (async)
6. Insertion Neo4j (batch)
7. Retour JSON → Frontend

### 3.3 Fine-tuning XLM-RoBERTa
- Corpus : HIPE-2022 + WikiANN + MultiNERD + EHRI + OntoNotes + corpus manuel
- 11 labels BIO : PER, LOC, ORG, DATE, EVT
- Hyperparamètres : LR=1.5e-5, Epochs=5, Dropout=0.2
- Résultats : F1 global 0.79, PER 0.91, DATE 0.73, EVT 0.72

### 3.4 Schéma Neo4j
- Nœuds : Entity (PER/LOC/ORG/DATE/EVT), Session
- Relations : RELATES_TO, HAPPENED_BEFORE, LOCATED_IN
- Index composites : (sessionId, type), (sessionId, date)

### 3.5 Architecture Frontend
- React 18 + TypeScript + Vite
- Lazy loading des vues lourdes (Mapbox, D3, vis-network)
- Socket.IO pour le mode Classroom temps réel

---

## CHAPITRE 4 — Implémentation (20-25 pages)

### 4.1 Préparation du corpus NER
- Sources utilisées et mappings de labels
- Ordre des opérations : oversampling → équilibrage
- Distribution finale : 65 075 phrases train, 8 061 dev

### 4.2 Fine-tuning et résultats
- Courbes d'apprentissage (3 runs comparés)
- Rapport détaillé par entité (tableau classification_report)
- Analyse des erreurs résiduelles (ORG 0.72 < cible)

### 4.3 Service NER production
- Pattern Singleton thread-safe
- Pipeline préprocessing (artefacts OCR, siècles, casse)
- Traitement parallèle des chunks (asyncio.gather)

### 4.4 Knowledge Graph et relations
- Extraction de relations (patterns + REBEL)
- Insertion batch Neo4j
- Algorithmes graphe : PageRank, DBSCAN, BFS propagation

### 4.5 Visualisations
- Mapbox GL : marqueurs, clusters, slider temporel
- D3.js : timeline interactive
- vis-network ForceAtlas2 : graphe de connaissances

### 4.6 Module What-If
- Prompt engineering Mistral AI
- Génération narrative contrefactuelle
- Limitations et garde-fous

### 4.7 Mode Classroom
- Authentification JWT
- Temps réel Socket.IO
- Gestion des sessions et annotations

---

## CHAPITRE 5 — Tests et Validation (10-12 pages)

### 5.1 Tests unitaires et d'intégration
- Couverture du service NER
- Tests de l'API REST
- Tests des schémas Pydantic

### 5.2 Évaluation NER (dev set)
- Tableau comparatif des 3 runs d'entraînement
- Analyse precision/recall par entité
- Cas d'erreurs représentatifs

### 5.3 Playtests utilisateurs
- Protocole (3 scénarios, 2 profils)
- Résultats qualitatifs des professeurs
- Feedbacks et ajustements réalisés

### 5.4 Métriques de performance
| Métrique | Valeur mesurée | Cible |
|----------|---------------|-------|
| Latence pipeline (200 mots) | < 3s | < 5s |
| Latence NER seule | ~1.2s | < 2s |
| Taille bundle frontend | ~420 KB gzippé | < 500 KB |
| F1 global NER | 0.79 | > 0.75 |

---

## CHAPITRE 6 — Conclusion et Perspectives (5-6 pages)

### 6.1 Bilan du projet
- Objectifs atteints vs non atteints
- Valeur apportée (pipeline complet, multilingue, pédagogique)

### 6.2 Difficultés rencontrées et solutions
- Overfitting (3 runs d'entraînement nécessaires)
- Données arabes sous-représentées
- Gestion des siècles en toutes lettres

### 6.3 Perspectives
- Amélioration ORG (F1 0.72 → cible 0.80) : +données annotées
- Déploiement cloud (Docker + Render/Railway)
- Interface mobile (PWA)
- Extension corpus arabe (ANERcorp, CAMeLBERT)
- Export vers Wikidata/DBpedia

---

## Bibliographie (format IEEE)

**Modèles de langage**
- Conneau et al. (2020) — Unsupervised Cross-lingual Representation Learning at Scale (XLM-RoBERTa)
- Devlin et al. (2019) — BERT: Pre-training of Deep Bidirectional Transformers

**NER historique**
- Ehrmann et al. (2022) — HIPE-2022: Named Entity Recognition and Linking in Multilingual Historical Documents
- Pan et al. (2017) — Cross-lingual Name Tagging and Linking for 282 Languages (WikiANN)

**Knowledge Graphs**
- Cabot & Navigli (2021) — REBEL: Relation Extraction By End-to-end Language generation
- Neo4j Documentation — Graph Data Science Library

---

## Annexes

- **A.** Spécification API REST (OpenAPI/Swagger export)
- **B.** Schéma complet Neo4j (contraintes + index)
- **C.** Configuration Docker Compose
- **D.** Fiches de retour playtests (3 professeurs)
- **E.** Courbes d'entraînement NER (3 runs)
- **F.** Diagramme UML complet (composants + séquence)
