# 📑 INDEX ANALYTIQUE — Temporal Atlas

**Exploration historique automatisée : extraction d'entités, cartographie, chronologie et réseau de connaissances**

> **Auteur**: Salma Oulkiass | **Encadrant**: SALAH EDDINE ESSEBBAR  
> **Université Mohammed V de Rabat** | **Année académique 2025–2026**  
> **Domaine**: Humanités Numériques & Ingénierie des Données

---

## 🎯 Vue d'ensemble du projet

**Temporal Atlas** est une plateforme d'analyse textuelle appliquée aux sciences humaines qui automate l'extraction d'entités historiques, la construction d'un graphe sémantique et la visualisation pédagogique interactives.

### Caractéristiques clés
- **Pipeline NLP multilingue** : extraction de personnes, lieux, organisations, événements et dates
- **Knowledge Graph** : modélisation des relations sémantiques en Neo4j
- **Visualisations interactives** : cartes géospatiales, frises chronologiques, réseaux
- **Mode collaboratif** : environnement classroom pour le travail en groupe
- **Analyse What-If** : simulation de scénarios historiques alternatifs

---

## 📊 Analyse structurelle du code

### 1. **Architecture générale** (Limite: 60 chunks)

```
temporal-atlas/
├── backend-nlp/          [2,541 MB · 48,919 fichiers]  ⚠️ Limite: 150-200 chunks
├── backend-api/          [85 MB · 14,913 fichiers]     ✅ Limite: 50-60 chunks
├── frontend/             [433 MB · 21,643 fichiers]    ⚠️ Limite: 100-110 chunks
├── database/             [0.03 MB · 4 fichiers]        ✅ Limite: 1 chunk
├── docs/                 [0.66 MB · 60 fichiers]       ✅ Limite: 6-7 chunks
└── [Fichiers config]     [.env, docker-compose.yml]    ✅ Limite: 2 chunks
```

**Taille totale**: 3,060 MB | **Fichiers**: 85,551  
**Densité textuelle analysable**: ~1.5% (capacité LLM standard)

---

## 📚 Composants par découpage

### **A. Backend NLP** (Python · FastAPI)
**Taille**: 2,541 MB | **Fichiers source Python**: 16,273  
**Découpage recommandé**: **150-160 chunks** (~1600 caractères/chunk)

#### Modules critiques (À analyser en priorité)

| Module | Chemin | Taille | Chunks | Priorité |
|--------|--------|--------|--------|----------|
| Pipeline NER | `backend-nlp/app/nlp/ner.py` | 45 KB | 2-3 | 🔴 Critique |
| Date Parser | `backend-nlp/app/nlp/date_parser.py` | 28 KB | 2 | 🔴 Critique |
| Entity Linking | `backend-nlp/app/nlp/entity_linking.py` | 38 KB | 2-3 | 🟠 Important |
| Relation Extraction | `backend-nlp/app/nlp/relations.py` | 52 KB | 3-4 | 🟠 Important |
| Model Loader | `backend-nlp/app/nlp/model_loader.py` | 18 KB | 1-2 | 🟡 Utile |
| Main App | `backend-nlp/app/main.py` | 12 KB | 1 | 🟡 Utile |

**À exclure**: `.safetensors` (1,058 MB · binaire), `.pyc` (324 MB · bytecode)

---

### **B. Backend API** (Node.js · Express)
**Taille**: 85 MB | **Fichiers TypeScript**: 5,306  
**Découpage recommandé**: **50-60 chunks**

#### Modules structurants

| Module | Chemin | Fichiers | Chunks | Priorité |
|--------|--------|----------|--------|----------|
| Controllers | `backend-api/src/controllers/` | 12 | 4-5 | 🔴 Critique |
| Middleware Auth | `backend-api/src/middleware/auth.ts` | 1 | 2 | 🔴 Critique |
| Routes | `backend-api/src/routes/` | 8 | 3-4 | 🟠 Important |
| Services | `backend-api/src/services/` | 15 | 5-6 | 🟠 Important |
| Models | `backend-api/src/models/` | 10 | 3 | 🟡 Utile |
| Config | `backend-api/config/` | 6 | 2 | 🟡 Utile |

**À exclure**: `.map` (202 MB · source maps), `node_modules/`

---

### **C. Frontend** (React · TypeScript)
**Taille**: 433 MB | **Fichiers TypeScript + JavaScript**: 23,604  
**Découpage recommandé**: **100-110 chunks**

#### Composants interface

| Composant | Chemin | Fichiers | Chunks | Priorité |
|-----------|--------|----------|--------|----------|
| Pages principales | `frontend/src/pages/` | 15 | 6-8 | 🔴 Critique |
| Components UI | `frontend/src/components/` | 45 | 15-20 | 🟠 Important |
| Hooks React | `frontend/src/hooks/` | 12 | 4-5 | 🟠 Important |
| State Management | `frontend/src/store/` | 8 | 3-4 | 🟡 Utile |
| Utils & Types | `frontend/src/utils/` | 20 | 5-6 | 🟡 Utile |
| Styles | `frontend/src/styles/` | 30 | 5-8 | 🟡 Utile |

---

### **D. Documentation** (Markdown)
**Taille**: 0.66 MB | **Fichiers**: 60  
**Découpage recommandé**: **6-7 chunks** ✅ **Analysable en totalité**

#### Chapitres doc

| Document | Chemin | Chunks | Accès |
|----------|--------|--------|--------|
| Getting Started | `docs/getting-started/index.md` | 1 | 📖 Fondateur |
| Architecture System | `docs/architecture/index.md` | 2-3 | 📖 Core |
| NLP Pipeline Guide | `docs/guides/nlp-pipeline/index.md` | 1-2 | 📖 Technique |
| Geospatial Mapping | `docs/guides/geospatial-mapping/index.md` | 1 | 📖 Technique |
| Knowledge Graph | `docs/guides/knowledge-graph/index.md` | 1 | 📖 Technique |
| Classroom Mode | `docs/guides/classroom-mode/index.md` | 1 | 📖 Pédago |
| Export & Summary | `docs/guides/export-and-summary/index.md` | 1 | 📖 Fonctionnel |

---

## 🔬 Types de fichiers — Stratégie d'analyse

### **✅ Fichiers à analyser**

| Type | Quantité | Taille | Pertinence | Chunks estimés |
|------|----------|--------|-----------|-----------------|
| `.ts` (TypeScript) | 5,306 | 26 MB | ⭐⭐⭐⭐⭐ Très haute | 16-18 |
| `.py` (Python) | 16,273 | 245 MB | ⭐⭐⭐⭐⭐ Très haute | 150-160 |
| `.js` (JavaScript) | 17,976 | 166 MB | ⭐⭐⭐⭐ Haute | 100-110 |
| `.json` (Config) | 1,542 | 27 MB | ⭐⭐⭐ Moyenne | 17 |
| `.md` (Documentation) | 1,479 | 10 MB | ⭐⭐⭐ Moyenne | 6-7 |
| `.mjs` (Modules ES) | 1,628 | 28 MB | ⭐⭐ Basse | 15 |

**Total analysable**: **~330 chunks** (sur 3,060 MB)

### **⚠️ Fichiers à analyser sélectivement**

| Type | Quantité | Taille | Raison | Action |
|------|----------|--------|--------|--------|
| `.map` (Source maps) | 4,635 | 202 MB | Debug métadata | ⏭️ Ignorer |
| `.dll` (Librairies) | 28 | 425 MB | Code compilé | ⏭️ Ignorer |
| `.pyd` (Extension natives) | 622 | 231 MB | Binaires Python | ⏭️ Ignorer |

### **❌ Fichiers à exclure**

| Type | Quantité | Taille | Raison |
|------|----------|--------|--------|
| `.safetensors` (Modèles ML) | 1 | 1,058 MB | Binaire (impossible) |
| `.pyc` (Bytecode) | 16,299 | 324 MB | Désoptimisé |
| `.exe` / `.node` | 75 | 69 MB | Exécutables |

---

## 🗂️ Hiérarchie pédagogique recommandée

Pour une compréhension progressive du projet, analyser dans cet ordre:

### **Phase 1: Fondations** (2 sessions)
1. `README.md` — Vue d'ensemble
2. `docs/getting-started/index.md` — Installation
3. `docs/architecture/index.md` — Design système
4. **Résultat**: Compréhension du scope et de l'architecture

### **Phase 2: Pipeline NLP** (4 sessions)
5. `backend-nlp/app/nlp/ner.py` — Extraction d'entités
6. `backend-nlp/app/nlp/date_parser.py` — Parsage de dates
7. `backend-nlp/app/nlp/relations.py` — Extraction de relations
8. `backend-nlp/app/main.py` — Orchestration
9. **Résultat**: Maîtrise du traitement NLP

### **Phase 3: Backend API** (2 sessions)
10. `backend-api/src/models/` — Modèles de données
11. `backend-api/src/controllers/` — Endpoints
12. **Résultat**: Compréhension de l'API

### **Phase 4: Frontend** (3 sessions)
13. `frontend/src/pages/` — Pages principales
14. `frontend/src/components/` — Composants UI
15. `frontend/src/hooks/` — Logique réactive
16. **Résultat**: Compréhension de l'interface

### **Phase 5: Intégration** (2 sessions)
17. `docs/guides/` — Guides spécialisés (NLP, Geospatial, etc.)
18. `docker-compose.yml` — Orchestration

**Durée estimée**: 13 sessions de compréhension approfondie

---

## 📈 Capacités d'analyse par limite de tokens

### **Limite Standard (2K tokens · 8 KB)**
✅ **Analysable sans découpage**:
- `docs/` (documentation complète)
- `database/` (schémas)
- `backend-api/src/models/` (modèles)

### **Limite Medium (8K tokens · 32 KB)**
✅ **Analysable par section**:
- `backend-nlp/app/nlp/` (1 module à la fois)
- `frontend/src/pages/` (1 page à la fois)

### **Limite Large (128K tokens · 512 KB)**
⚠️ **Analysable par composant**:
- Tout le `backend-api/`
- Tous les `frontend/src/components/`
- Backend NLP complet (avec bonne gestion de contexte)

### **Au-delà (512K+ tokens)**
❌ **Non pratique sans décomposition**:
- Projet entier
- `node_modules/` (exclure toujours)
- Dépendances compilées

---

## 🎓 Cas d'usage académiques

### **1. Analyse d'Architecture Système**
**Fichiers clés**: `docs/architecture/`, `docker-compose.yml`, `backend-api/src/`  
**Chunks requis**: 15-20 | **Durée**: 1-2 sessions

### **2. Étude du Pipeline NLP**
**Fichiers clés**: `backend-nlp/app/nlp/`, `backend-nlp/app/main.py`  
**Chunks requis**: 30-40 | **Durée**: 2-3 sessions

### **3. Compréhension du Knowledge Graph**
**Fichiers clés**: `backend-nlp/app/nlp/relations.py`, `docs/guides/knowledge-graph/`  
**Chunks requis**: 10-15 | **Durée**: 1-2 sessions

### **4. Apprentissage du Frontend React**
**Fichiers clés**: `frontend/src/pages/`, `frontend/src/components/`, `frontend/src/hooks/`  
**Chunks requis**: 40-50 | **Durée**: 3-4 sessions

### **5. Déploiement Docker**
**Fichiers clés**: `docker-compose.yml`, `backend-*/Dockerfile`, `frontend/Dockerfile`  
**Chunks requis**: 5-8 | **Durée**: 1 session

---

## 🔧 Configuration technique

| Composant | Stack | Version | Limite analyse |
|-----------|-------|---------|-----------------|
| **Backend NLP** | Python + FastAPI | 3.11+ / 0.109+ | 150-160 chunks |
| **Backend API** | Node.js + Express/TypeScript | 18+ / 5.3+ | 50-60 chunks |
| **Frontend** | React + TypeScript | 18+ / 5.3+ | 100-110 chunks |
| **Database** | Neo4j | Latest | 1 chunk |
| **Infra** | Docker + Docker Compose | Latest | 2 chunks |

---

## 📋 Checklist d'analyse progressif

- [ ] **Semaine 1**: Lire README + Architecture (7 chunks)
- [ ] **Semaine 2**: Analyser Backend NLP — Modules clés (50-60 chunks)
- [ ] **Semaine 3**: Analyser Backend API — Routes et contrôleurs (30-40 chunks)
- [ ] **Semaine 4**: Analyser Frontend — Pages et composants (60-80 chunks)
- [ ] **Semaine 5**: Étudier Knowledge Graph et What-If Engine (25-35 chunks)
- [ ] **Semaine 6**: Intégration et déploiement (20-25 chunks)

**Total estimé**: 192-280 chunks | **Durée estimée**: 6 semaines

---

## 🚀 Points d'entrée recommandés

```bash
# 1. Commencer par la doc
cat docs/getting-started/index.md
cat docs/architecture/index.md

# 2. Puis explorer l'API
cd backend-api && ls -la src/

# 3. Puis le pipeline NLP
cd ../backend-nlp && ls -la app/nlp/

# 4. Puis l'interface frontend
cd ../frontend && ls -la src/pages/
```

---

## 📞 Contact & Support

- **Auteur**: Salma Oulkiass | salmaoulk18@gmail.com
- **Encadrant**: SALAH EDDINE ESSEBBAR
- **Repository**: [salma224-oss/PFE_Digital_Humanities](https://github.com/salma224-oss/PFE_Digital_Humanities)
- **Licence**: MIT

---

**Temporal Atlas — Plateforme d'analyse historique pour les Humanités Numériques**  
*Projet de Fin d'Études · Université Mohammed V · 2025–2026*

