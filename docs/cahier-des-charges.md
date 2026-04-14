# ===========================================
# CAHIER DES CHARGES
# THE TEMPORAL ATLAS
# ===========================================

**Version**: 1.0  
**Date**: 14 Avril 2026  
**Statut**: Approuvé  
**Auteur**: Equipe The Temporal Atlas

---

## 1. Contexte et Enjeux

### 1.1 Probleme observe

Les chercheurs en sciences humaines et les enseignants en histoire sont confrontes a un probleme majeur : transformer des corpus de textes historiques en donnees exploitables pour l'analyse et la visualisation. Les outils existants presentent des limitations significatives :

| Outil | Limitation principale |
|-------|----------------------|
| Palladio | Visualisation uniquement, pas de traitement automatique |
| Recogito | Annotation manuelle, pas d'extraction automatique |
| Gephi | Analyse de graphes, mais decouple du texte source |
| Google Ngram | Donnees limitees, pas de relations |

### 1.2 Solution proposee

The Temporal Atlas est une plateforme web qui automatise completement le pipeline NLP pour transformer des textes historiques en :

1. **Carte geospatiale animee** avec slider temporel
2. **Timeline interactive** (zoom, filtres, navigation)
3. **Knowledge Graph** de relations (personnages, lieux, evenements)

La plateforme doit etre accessible aux non-developpeurs tout en etant puissance enough pour des analyses serieuses.

### 1.3 Enjeux

| Enjeu | Description |
|-------|-------------|
| **Accessibilite** | Interface intuitive, pas d'installation requise |
| **Performance** | Traitement rapide (< 30s pour un texte de 10KB) |
| **Qualite** | Extraction fiable d'entites et de relations |
| **Collaboratif** | Mode Classroom pour l'enseignement |
| **Pedagogique** | What If Engine pour l'apprentissage par l'exploration |

---

## 2. Objectifs du Projet

### 2.1 Objectif principal

Developper une plateforme web fonctionnelle qui transforme automatiquement des textes historiques bruts en visualisations geospatiales et knowledge graphs interactifs.

### 2.2 Objectifs secondaires

1. **Pipeline NLP automatique**
   - NER multilingue (FR, EN, AR, ES, DE, IT)
   - Extraction de relations (171 types)
   - Geocodage automatique des lieux

2. **Visualisation interactive**
   - Carte Mapbox GL JS avec markers et clusters
   - Timeline D3.js avec zoom et filtres
   - Graphe force-directed D3

3. **Modules IA avances**
   - What If Engine (raisonnement contrefactuel)
   - Propagation Engine (modele SIR sur graphe)
   - StoryPin (narration immersive)

4. **Mode collaboratif**
   - Sessions Classroom (professeur/etudiants)
   - Annotations temps reel
   - Suivi des contributions

---

## 3. Perimetre Fonctionnel

### 3.1 Fonctionnalites in-scope

#### Mode Explorer
| Fonctionnalite | Description | Priorite |
|----------------|-------------|----------|
| Upload texte | Copier-coller texte ou upload PDF | Haute |
| Selection langue | Auto-detect ou selection manuelle | Haute |
| Extraction NER | Entites PER, LOC, ORG, EVT, DATE | Haute |
| Extraction relations | Triplets via REBEL | Haute |
| Geocodage | Lieux -> coordonnees GPS | Haute |
| Carte interactive | Mapbox avec markers et slider | Haute |
| Timeline | D3.js avec zoom et filtres | Haute |
| Graphe | D3 force-directed | Moyenne |
| Export PNG | Capture de la carte | Moyenne |

#### Mode Classroom
| Fonctionnalite | Description | Priorite |
|----------------|-------------|----------|
| Creation session | Professeur cree une session | Haute |
| Code de session | Partage du code aux etudiants | Haute |
| Join session | Etudiant rejoint avec code | Haute |
| Annotations | Marqueur, commentaire, lien | Moyenne |
| Dashboard prof | Suivi contributions | Moyenne |

#### Modules IA
| Fonctionnalite | Description | Priorite |
|----------------|-------------|----------|
| What If Engine | Simulation contrefactuelle | Moyenne |
| Propagation | Diffusion sur graphe | Basse |
| StoryPin | Narration immersive | Basse |

### 3.2 Fonctionnalites out-of-scope

- Fine-tuning des modeles (contrainte : modeles pre-entraines)
- Application mobile native
- Traitement OCR de documents manuscrits
- Support de langues non-latines (hors AR)
- Analyse de sentiment
- Traduction automatique

### 3.3 Contraintes techniques

| Contrainte | Valeur |
|------------|--------|
| Taille max texte | 100 KB |
| Nombre de markers carte | 1000 max (clustering) |
| Sessions simultanees | 50 max |
| Duree vie session | 24h |
| Rate limit API | 100 req/min |
| Rate limit geocoding | 1 req/sec (Nominatim) |

---

## 4. Architecture Technique

### 4.1 Stack technique

#### Frontend
- **React 18** + Vite + TypeScript
- **Tailwind CSS** + Framer Motion
- **Mapbox GL JS** (free tier 50k/mois)
- **D3.js** v7 (timeline + graphe)
- **Socket.io-client** (temps reel)

#### Backend NLP
- **FastAPI** (Python 3.11)
- **HuggingFace Transformers** (wikineural, rebel)
- **spaCy** (fr_core_news_lg, en_core_web_trf)
- **sentence-transformers** (paraphrase-multilingual)
- **Neo4j Driver** (knowledge graph)
- **scikit-learn** (clustering, anomalies)

#### Backend API
- **Node.js 20** + Express
- **Socket.io** (annotations temps reel)
- **JWT** (authentification)
- **Bcrypt** (mots de passe)

#### Base de donnees
- **PostgreSQL 15** (users, sessions, cache)
- **Neo4j 5.15** (knowledge graph)

#### Infrastructure
- **Docker Compose** (orchestration locale)
- **GitHub Actions** (CI/CD)
- **Render.com** (deploiement demo)

### 4.2 Modeles NLP utilises

| Modele | Role | Source |
|--------|------|--------|
| wikineural-multilingual-ner | NER 9 langues | HuggingFace |
| fr_core_news_lg | NER post-proc FR | spaCy |
| en_core_web_trf | NER post-proc EN | spaCy |
| rebel-large | Extraction relations | HuggingFace |
| paraphrase-multilingual-MiniLM | Embeddings | HuggingFace |
| Mistral-7B-Instruct | LLM (What If) | Ollama |

---

## 5. Maquettes et Screenshots

### 5.1 Page d'accueil

```
+--------------------------------------------------+
|  [Logo] The Temporal Atlas           [Connexion]  |
+--------------------------------------------------+
|                                                    |
|     +------------------------------------------+   |
|     |                                          |   |
|     |      "Transformez l'histoire en         |   |
|     |           visualisations"               |   |
|     |                                          |   |
|     |   [Commencer]  [Voir la demo]           |   |
|     |                                          |   |
|     +------------------------------------------+   |
|                                                    |
|     +--------+   +--------+   +--------+           |
|     | Carte  |   |Timeline|   | Graphe |           |
|     | Geo    |   |        |   |        |           |
|     +--------+   +--------+   +--------+           |
|                                                    |
+--------------------------------------------------+
```

### 5.2 Mode Explorer

```
+--------------------------------------------------+
|  [Logo]   [Explorer]  [Classroom]   [Compte]   |
+--------------------------------------------------+
|                                                    |
|  +--------------------------------------------+   |
|  | [Collez votre texte historique...]         |   |
|  |                                            |   |
|  |                                            |   |
|  +--------------------------------------------+   |
|  Langue: [Auto]  [Analyser]                    |
|                                                    |
|  +--------------------------------------------+   |
|  |              CARTE MAPBOX                   |   |
|  |    [markers colores par type]              |   |
|  |                                            |   |
|  |    [slider temporel 1345----|-----1350]   |   |
|  +--------------------------------------------+   |
|                                                    |
|  +--------------------------------------------+   |
|  |           TIMELINE D3                      |   |
|  |    [zoomable, filtrable]                   |   |
|  +--------------------------------------------+   |
|                                                    |
|  +--------------------------------------------+   |
|  |           KNOWLEDGE GRAPH                  |   |
|  |    [force-directed]                        |   |
|  +--------------------------------------------+   |
|                                                    |
+--------------------------------------------------+
```

### 5.3 Mode Classroom

```
+--------------------------------------------------+
|  [Logo]   [Explorer]  [Classroom]   [Compte]   |
+--------------------------------------------------+
|                                                    |
|  Bienvenue, Professeur                             |
|                                                    |
|  +------------------+  +----------------------+    |
|  | Creer une        |  | Rejoindre une       |    |
|  | nouvelle session  |  | session existante   |    |
|  |                  |  |                      |    |
|  | Nom: [________]  |  | Code: [________]    |    |
|  | [Creer]          |  | [Rejoindre]          |    |
|  +------------------+  +----------------------+    |
|                                                    |
|  +--------------------------------------------+   |
|  | Session: Peste Noire - 1347                |   |
|  | Code: ABC123 | Etudiants: 5 | Status: Actif|   |
|  | +---------------------------------------+ |   |
|  | | Carte collaborative (annotations)      | |   |
|  | +---------------------------------------+ |   |
|  | [Terminer session]                      |   |
|  +--------------------------------------------+   |
|                                                    |
+--------------------------------------------------+
```

---

## 6. Diagrammes Techniques

### 6.1 Diagramme de sequence - Pipeline NLP

```
Utilisateur        Frontend         Backend NLP         Neo4j
    |                 |                 |                |
    |--Input texte--->|                 |                |
    |                 |--POST /process-->|                |
    |                 |                 |--Extract NER--->|
    |                 |                 |<--Entites-------||
    |                 |                 |                 |
    |                 |                 |--Extract REL--->|
    |                 |                 |<--Relations-----||
    |                 |                 |                 |
    |                 |                 |--Geocode------->|
    |                 |                 |<--Coords--------|
    |                 |                 |                 |
    |                 |<--Result JSON---|                 |
    |                 |                 |                 |
    |<--Affichage----|                 |                 |
```

### 6.2 Diagramme de composants

```
[React Frontend]
    |
    +-- Mapbox GL JS (Carte)
    +-- D3.js (Timeline, Graphe)
    +-- Zustand (State)
    +-- React Query (API)
    +-- Socket.io-client (Real-time)
    |
    v
[FastAPI Backend NLP]
    |
    +-- /process (Pipeline NER)
    +-- /whatif (What If Engine)
    +-- /propagate (Propagation)
    +-- /analytics (ML Analytics)
    |
    +-----------v-----------+
    |                       |
[Neo4j]              [PostgreSQL]
(Knowledge Graph)    (Users, Cache)
```

---

## 7. Planning et Jalons

### 7.1 Phases de developpement

| Phase | Dates | Livrables |
|-------|-------|-----------|
| Phase 1 | Avril - Mai | Architecture, Docker, Benchmarks |
| Phase 2 | Mai - Juin | Pipeline NLP, ML Analytics |
| Phase 3 | Juin - Juillet | Visualisations, What If |
| Phase 4 | Juillet - Aout | Classroom, StoryPin |
| Phase 5 | Aout - Septembre | Tests, Documentation, Soutenance |

### 7.2 Jalons (Milestones)

| Jalon | Date | Critere de validation |
|-------|------|----------------------|
| M1 | 28 Avril | Docker Compose fonctionnel |
| M2 | 12 Mai | Pipeline NLP bout-en-bout |
| M3 | 26 Mai | Visualisations interactives |
| M4 | 9 Juin | What If Engine operationnel |
| M5 | 23 Juin | Mode Classroom fonctionnel |
| M6 | 7 Juillet | Version beta complete |
| M7 | 21 Juillet | Tests utilisateurs |
| M8 | 4 Aout | Version finale |

### 7.3 Risques et mitigations

| Risque | Probabilite | Impact | Mitigation |
|--------|-------------|--------|------------|
| Modeles ML indisponibles | Faible | Critique | Mirror HuggingFace, cache local |
| Neo4j OOM | Moyen | Majeur | Indexes, limites de session |
| Ollama lent | Moyen | Mineur | Timeout, fallback |
| Rate limit Nominatim | Eleve | Mineur | Cache agressif |

---

## 8. Budget et Ressources

### 8.1 Budget previsionnel

| Poste | Cout | Justification |
|-------|------|---------------|
| Developpement | 0 | Temps PFE |
| Infrastructure dev | 0 | Docker local |
| Hebergement prod | 0 | Render free tier |
| Domaines | 0 | Sous-domaine gratuit |
| **Total** | **0** | **100% gratuit** |

### 8.2 Ressources humaines

| Role | Charge estimee |
|------|---------------|
| Developpeur principal | 6 mois full-time |
| Encadrant academique | 2h/semaine |
| Testeurs (beta) | 5-10 personnes |

### 8.3 Ressources materielles

| Ressource | Specification |
|-----------|---------------|
| Developpement local | 8GB RAM minimum |
| Serveur de demo | Render free tier |
| GPU (optionnel) | Pour inference LLM locale |

---

## 9. Criteria d'acceptation

### 9.1 Criteria de succes

| ID | Critere | Methode de verification |
|----|---------|------------------------|
| CA1 | Texte de 5KB traite en < 30s | Mesure du temps de reponse |
| CA2 | F1 NER > 85% sur textes FR | Benchmark sur corpus test |
| CA3 | Carte affiche 100+ markers | Test de performance |
| CA4 | Timeline zoomable et filtrable | Test fonctionnel |
| CA5 | Graphe interactive (drag, zoom) | Test fonctionnel |
| CA6 | Session Classroom avec 5+ utilisateurs | Test charge |
| CA7 | Export PNG fonctionnel | Test fonctionnel |
| CA8 | What If Engine retourne JSON valide | Test fonctionnel |

### 9.2 Criteria de qualite

| ID | Critere | Objectif |
|----|---------|----------|
| CQ1 | Couverture des tests | > 80% endpoints |
| CQ2 | Temps de reponse moyen | < 5s (sans LLM) |
| CQ3 | Uptime production | > 95% |
| CQ4 | Satisfaction utilisateurs | > 4/5 |

---

## 10. Annexes

### 10.1 Glossaire

| Terme | Definition |
|-------|------------|
| NER | Named Entity Recognition |
| REBEL | Relation Extraction By Joint Learning |
| Knowledge Graph | Graphe de connaissances |
| Counterfactual | Raisonnement "Et si?" |
| Ollama | Outil pour LLM local |
| Nominatim | Geocodage OpenStreetMap |

### 10.2 References

- [HuggingFace Hub](https://huggingface.co/models)
- [spaCy Models](https://spacy.io/models)
- [Mapbox GL JS](https://docs.mapbox.com/mapbox-gl-js/)
- [D3.js](https://d3js.org/)
- [Neo4j Documentation](https://neo4j.com/docs/)

### 10.3 Contact

| Role | Nom | Email |
|------|-----|-------|
| Developpeur principal | A completer | A completer |
| Encadrant | A completer | A completer |

---

**Document approuve par**: ____________________  
**Date**: ____________________
