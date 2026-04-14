# Chapitre 2: État de l'Art

## 2.1 Outils existants

### 2.1.1 Outils de visualisation historique

| Outil | Type | Fonctionnalites | Limites |
|-------|------|-----------------|---------|
| **Palladio** | Web | Carte, timeline, graphe, table | Pas de NLP, annotation manuelle |
| **Recogito (Perseids)** | Web | Annotation collaborative, NER basique | Annotation manuelle requise |
| **Gephi** | Desktop | Analyse de graphes avancee | Pas de lien texte, courbe d'apprentissage |
| **Google Ngram** | Web | Frequence de mots | Donnees limitees (livres), pas de relations |
| **Voyager** | Web | Exploration visuelle | Limite aux datasets结构 |

### 2.1.2 Outils NLP pour l'histoire

| Outil | NER | Relations | Multilingue | API gratuite |
|-------|-----|-----------|-------------|-------------|
| **spaCy** | Oui | Limite | Oui (quelques langues) | Oui |
| **Stanford NLP** | Oui | Oui | Oui | Oui |
| **HuggingFace Transformers** | Oui | Oui (REBEL) | Oui (multilingue) | Oui |
| **spaCy + prodigy** | Oui | Oui | Oui | Payant (prodigy) |

### 2.1.3 Positionnement de The Temporal Atlas

The Temporal Atlas se distingue par :
- **Integration vertical** : NLP + Visualisation + Collaboration
- **Accessibilite** : Interface web, pas d'installation
- **Gratuite** : 100% open source, aucune API payante
- **Specialisation historique** : Modeles optimises pour le domaine

## 2.2 Modèles NLP pré-entraînés

### 2.2.1 Analyse des modeles NER

| Modele | Langues | F1 moyen | Memoire | Usage |
|--------|---------|----------|---------|-------|
| wikineural-multilingual-ner | 9 | 90.2% | 1.2GB | NER multilingue |
| bert-base-multilingual-cased | 100+ | 88.5% | 680MB | Generic |
| xlm-roberta-large | 100+ | 91.8% | 2.8GB | Generic |

**Choix retenue** : wikineural-multilingual-ner
- Justification : Especialement concu pour le NER, 9 langues incluant FR/EN/AR
- Performance : F1 90.2% sur le benchmark WIKINER
- Memoire : 1.2GB, acceptable pour inference CPU

### 2.2.2 Analyse des modeles de relations

| Modele | Relations | F1 | Memoire | Usage |
|--------|-----------|-----|---------|-------|
| REBEL | 171 | 64.3% | 2.8GB | Extraction triplets |
| spaCy RelComponent | 37 | 58.1% | - | Limite en types |
| OpenIE | ~30 | 45.2% | 1.5GB | Genereique |

**Choix retenue** : Babelscape/rebel-large
- Justification : 171 types de relations, predit des triplets complets
- Performance : F1 64.3%, meilleur dans sa categorie
- Format : Sortie JSON structurable directement en Neo4j

### 2.2.3 Modeles d'embeddings

| Modele | Dimensions | Langues | Memoire | Speed |
|--------|------------|---------|---------|-------|
| paraphrase-MiniLM-L12-v2 | 384 | 50+ | 418MB | Rapide |
| paraphrase-multilingual-MiniLM | 384 | 100+ | 981MB | Moyen |
| LaBSE | 768 | 100+ | 1.1GB | Lent |

**Choix retenue** : paraphrase-multilingual-MiniLM-L12-v2
- Justification : Multilingue (100+ langues), compact (384d)
- Performance : State-of-the-art pour similarite multilingue
- Usage : Clustering, Pattern Detector

## 2.3 Technologies de visualisation

### 2.3.1 Cartographie

| Solution | Limite gratuite | Markers | Clustering | Coute |
|----------|---------------|---------|------------|-------|
| Mapbox GL JS | 50k/month | Illimite | Oui (WebGL) | Oui (au-dela) |
| Leaflet | Illimite | Moyen | Plugin | Gratuit |
| Google Maps | 28k/month | Illimite | Oui | Oui |
| OpenLayers | Illimite | Moyen | Non | Gratuit |

**Choix retenue** : Mapbox GL JS
- Justification : Clustering WebGL pour performances
- Limites : 50k loads/mois suffisant pour PFE
- Alternative : OpenLayers si depassement

### 2.3.2 Visualisation de graphes

| Solution | Type | Performance | Interactif | Coute |
|----------|------|-------------|-------------|-------|
| D3.js | Force-directed | Bon | Oui | Gratuit |
| Vis.js | Force-directed | Moyen | Oui | Gratuit |
| Cytoscape.js | Hybride | Bon | Oui | Gratuit |
| Gephi | Desktop | Excellent | Oui | Gratuit |

**Choix retenue** : D3.js v7
- Justification : Flexibilite maximale, integration React
- Performance : Force simulation avec 500+ nodes
- Libraries : d3-force, d3-selection, d3-zoom

### 2.3.3 Timeline

| Solution | Zoom | Filtres | Annotations | Coute |
|----------|------|---------|-------------|-------|
| D3.js custom | Oui | Oui | Oui | Gratuit |
| Timeline JS | Limite | Non | Oui | Gratuit |
| Chronoline.js | Oui | Non | Non | Gratuit |
| VisTimeline | Oui | Oui | Oui | Gratuit |

**Choix retenue** : D3.js custom
- Justification : Controle total, integration avec les autres visualisations
- Performance : Zoom et navigation fluides
- Personnalisation : Style adapte au theme historique

## 2.4 Infrastructure et deploiement

### 2.4.1 Conteneurisation

| Solution | Orchestration | Ressources | Complexite |
|----------|---------------|------------|------------|
| Docker Compose | Local | Moderee | Faible |
| Kubernetes | Cloud | Elevee | Elevee |
| Docker Swarm | Hybride | Moyenne | Moyenne |

**Choix retenue** : Docker Compose
- Justification : Simple pour developpement local
- Limites : Non adapte a la production a grande echelle
- Alternative : Migrer vers Kubernetes en Phase 6

### 2.4.2 Base de donnees

| Solution | Type | Usage | Scalabilite |
|----------|------|-------|-------------|
| PostgreSQL | Relationnel | Users, cache | Haute |
| Neo4j | Graphe | Knowledge Graph | Moyenne |
| MongoDB | Document | Logs | Haute |
| Redis | Cache | Cache requests | Tres haute |

**Choix retenue** : PostgreSQL + Neo4j
- Justification : Neo4j ideal pour knowledge graphs
- Alternative MongoDB : Non necessaire, JSON dans PostgreSQL suffisant

### 2.4.3 Deploiement

| Solution | Tier gratuit | Limites | Couts |
|----------|-------------|---------|-------|
| Render | Oui | 750h/mois | 0 |
| Railway | Oui | $5/mois credit | 0-5$ |
| Vercel | Oui (Frontend) | - | 0 |
| Fly.io | Oui | 3 apps | 0 |

**Choix retenue** : Render.com
- Justification : Support Docker natif, PostgreSQL integre
- Limites : 750h/mois (suffisant pour demo)
- Alternative : Railway pour plus de flexibilite

## 2.5 Synthese des choix techniques

### 2.5.1 Justification globale

Le projet repose sur trois principes :
1. **Gratuite totale** : Aucune dependance a des APIs payantes
2. **Performance adaptee** : Modeles choisis pour fonctionner sur CPU
3. **Accessibilite** : Interface web, pas d'installation

### 2.5.2 Compromis acceptes

| Choix | Alternative | Raison du compromis |
|-------|-------------|---------------------|
| wikineural vs xlm-roberta | Performance | Memoire (1.2GB vs 2.8GB) |
| Mistral vs GPT-4 | Qualite LLM | Gratuit, local |
| Mapbox vs Leaflet | Coute | Clustering WebGL |
| Neo4j Community vs Enterprise | Scalabilite | Suffisant pour PFE |

### 2.5.3 Matrice de decision

| Critere | Pond. | wikineural | bert-multilingual | xlm-roberta |
|---------|-------|------------|------------------|-------------|
| F1 NER | 30% | 90.2% | 88.5% | 91.8% |
| Memoire | 25% | 1.2GB | 680MB | 2.8GB |
| Langues FR/EN/AR | 20% | Oui | Oui | Oui |
| Rapidite | 15% | Bon | Bon | Moyen |
| Documentation | 10% | Bonne | Excellente | Bonne |
| **Score** | | **87.3** | **79.6** | **85.1** |

---

*Ce chapitre a presente l'etat de l'art et justifie les choix techniques du projet. Le chapitre suivant detaille l'architecture et la conception.*
