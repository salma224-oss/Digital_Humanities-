# Chapitre 1: Introduction et Contexte

## 1.1 Problématique

### 1.1.1 Le contexte des Digital Humanities

Les Digital Humanities (DH) représentent un domaine de recherche en pleine expansion, situé à l'intersection des sciences humaines et sociales et des technologies numériques. Ce domaine vise à appliquer les méthodes computationnelles à l'analyse des sources historiques, littéraires et culturelles.

Dans le domaine de l'histoire et des sciences sociales, les chercheurs sont confrontés à un défi majeur : la transformation de vastes corpus de textes historiques en données exploitables pour l'analyse. Les documents historiques, qu'ils soient manuscrits ou imprimés, regorgent d'informations sur les personnages, les lieux, les événements et leurs relations mutuelles.

### 1.1.2 Les limitations des outils actuels

Les outils existants pour l'analyse de textes historiques présentent plusieurs limitations :

| Outil | Limitations |
|-------|-------------|
| **Palladio** | Visualisation uniquement, pas de traitement automatique du texte |
| **Recogito (Perseids)** | Annotation manuelle requise, pas d'extraction automatique |
| **Google Ngram Viewer** | Données limitées, pas d'analyse de relations |
| **Gephi** | Analyse de graphes uniquement, pas de lien avec le texte source |

### 1.1.3 Le gap identifié

Il existe un fossé significatif entre :
- **Les outils de NLP avancés** (NER, extraction de relations) qui nécessitent des compétences techniques
- **Les outils de visualisation** qui sont accessibles mais limités fonctionnellement

Ce gap empêche les historiens, enseignants et étudiants non-développeurs d'exploiter pleinement le potentiel des techniques modernes de traitement du langage naturel pour l'analyse historique.

## 1.2 Objectifs du projet

### 1.2.1 Objectif principal

Développer une plateforme web accessible qui transforme automatiquement des textes historiques bruts en visualisations géospatiales et knowledge graphs interactifs, sans nécessiter de compétences en programmation ou en apprentissage automatique.

### 1.2.2 Objectifs spécifiques

1. **Automatisation du pipeline NLP**
   - Extraction d'entités nommées (personnes, lieux, organisations, événements, dates)
   - Extraction de relations sémantiques
   - Géocodage automatique des lieux mentionnés

2. **Visualisation interactive**
   - Carte géospatiale animée avec slider temporel
   - Timeline interactive avec zoom et filtres
   - Knowledge graph de relations entre entités

3. **Modules IA avancés**
   - What If Engine : raisonnement contrefactuel
   - Propagation Engine : simulation de diffusion sur graphe
   - StoryPin : narration immersive

4. **Mode collaboratif Classroom**
   - Sessions professeur/étudiants
   - Annotations temps réel
   - Suivi des contributions

### 1.2.3 Contraintes du projet

Le projet est soumis aux contraintes suivantes :

| Contrainte | Description |
|------------|-------------|
| **Budget** | Projet de fin d'études (PFE), budget limité |
| **Temps** | 6 mois de développement |
| **Technologies** | 100% open source et gratuit |
| **Accessibilité** | Interface accessible aux non-développeurs |

## 1.3 Périmètre du projet

### 1.3.1 Fonctionnalités incluses

**Phase 1 (Mois 1-2)** : Recherche et Architecture
- [x] Étude de faisabilité
- [x] Architecture technique
- [x] Setup Docker Compose
- [x] Benchmark des modèles NER

**Phase 2 (Mois 3)** : Pipeline NLP + ML
- [ ] NER multilingue (wikineural + spaCy)
- [ ] Extraction de relations (REBEL)
- [ ] Géocodage (Nominatim)
- [ ] Intégration Neo4j
- [ ] ML Analytics (clustering, PageRank)

**Phase 3 (Mois 4)** : Visualisation + IA
- [ ] Carte Mapbox GL JS animée
- [ ] Timeline D3.js interactive
- [ ] Knowledge Graph D3
- [ ] What If Engine
- [ ] Propagation Engine

**Phase 4 (Mois 5)** : Mode Classroom + StoryPin
- [ ] Authentification JWT
- [ ] Sessions Classroom
- [ ] StoryPin MVP
- [ ] Export PDF/PNG

**Phase 5 (Mois 6)** : Tests et soutenance
- [ ] Tests utilisateurs
- [ ] Optimisation
- [ ] Documentation
- [ ] Rapport PFE

### 1.3.2 Fonctionnalités exclues

- Fine-tuning des modèles (contrainte : modèles pré-entraînés uniquement)
- Application mobile native
- Traitement de documents manuscrits (OCR)
- Support de langues non-latines au-delà de l'arabe

## 1.4 Méthodologie

### 1.4.1 Approche de développement

Le projet adopte une méthodologie agile simplifiée, adaptée au contexte PFE :

1. **Sprints hebdomadaires**
   - Planification le lundi
   - Développement incrémental
   - Revue le vendredi

2. **Livrables à chaque étape**
   - Chaque phase produit un livrable fonctionnel
   - Démonstration filmée à chaque milestone

3. **Tests continus**
   - Tests unitaires pour chaque endpoint
   - Tests d'intégration pour le pipeline
   - Tests utilisateurs en Phase 5

### 1.4.2 Outils de collaboration

| Outil | Usage |
|-------|-------|
| GitHub | Gestion de version, CI/CD |
| Discord | Communication équipe |
| Notion | Documentation, suivi des tâches |
| Docker | Orchestration des services |

## 1.5 Structure du document

Ce rapport est organisé comme suit :

- **Chapitre 2** : État de l'art - Analyse des outils existants et technologies utilisées
- **Chapitre 3** : Conception et architecture - Description détaillée de l'architecture technique
- **Chapitre 4** : Implémentation - Détail des modules développés
- **Chapitre 5** : Évaluation et résultats - Benchmarks et tests utilisateurs
- **Chapitre 6** : Conclusion et perspectives - Bilan et évolutions futures

---

*Ce chapitre a posé les bases de la problématique et des objectifs du projet. Le chapitre suivant présente l'état de l'art des technologies utilisées.*
