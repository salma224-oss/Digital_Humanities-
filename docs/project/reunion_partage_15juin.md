# Réunion de Partage - CIIP Université Mohammed V
## Expériences · Défis · Apprentissages
**Date :** 15 Juin 2026 à 14H30  
**Stagiaire :** Salma Oulkiass  
**Sujet :** Temporal Atlas (Plateforme intelligente d'analyse historique géospatiale)

---

## 01. Contexte & Avancement
### Sujet & Problématique
* **Problématique** : Comment automatiser l'extraction d'informations historiques complexes (personnages, dates hétérogènes, anciens lieux, alliances) à partir de textes bruts et les restituer de manière interactive ?
* **Mission** : Traduire des textes bruts en une base de connaissances vivante, structurée et géolocalisée.

### Approche & Stack Technique
* **Frontend** : React 18, TypeScript, Zustand (gestion d'état instantanée), Mapbox GL (cartes), D3.js (frise).
* **Backend API** : Node.js, Express, Socket.IO (WebSockets pour le collaboratif), PostgreSQL.
* **Backend NLP** : Python, FastAPI, XLM-RoBERTa (NER), REBEL (relations), Neo4j (graphe).

### Avancement Estimé
* **90%** : Plateforme fonctionnelle, interface terminée. En cours de finalisation des tests et du rapport final.

---

## 02. Défis rencontrés
### Le principal obstacle
* **Fine-tuning & Normalisation** : Ajuster le modèle NLP multilingue (notamment l'arabe sous-représenté) et parser les dates complexes (siècles en toutes lettres, chiffres romains) au format ISO 8601.

### Ce que j'ai tenté pour le résoudre
1. **Équilibrage de données** : Suréchantillonnage et nettoyage manuel des corpus d'entraînement.
2. **Parser regex hybride** : Implémentation d'un module de normalisation temporelle dans le pipeline de pré-traitement.

### Ce qui reste en cours
* **Entités ORG (Organisations)** : Précision du modèle F1 à 0.72 (cible à 0.80). Amélioration continue en enrichissant le dataset d'entraînement.

---

## 03. Ce que j'ai appris
### Concept nouveau
* **Bases orientées Graphes & Propagation** : Modélisation des relations avec Neo4j et adaptation du modèle épidémiologique SIR pour simuler la diffusion d'idées ou conquêtes historiques.

### Outils découverts
* **Zustand** (gestion d'état React réactive et légère).

### L'erreur apprenante
* **SQL vs Graphe** : Avoir tenté de modéliser les réseaux relationnels avec du SQL classique au début. Les requêtes de parcours saturaient le processeur. Cela m'a fait comprendre la nécessité absolue d'une base orientée graphe (Neo4j).

---

## 04. Conseils & Question ouverte
### Ce que j'aurais aimé savoir avant
* Le nettoyage et la préparation du corpus de texte d'apprentissage représentent **80% de l'effort**. L'entraînement du modèle ne vient qu'à la fin.

### Recommandation
* Pour tout traitement d'IA lourd, **découplez vos architectures** (ex: FastAPI séparé de Node.js). Cela évite que les temps de calcul IA ne gèlent votre interface web.

### Question ouverte au groupe
* *« Pour ceux qui intègrent des modèles de Deep Learning ou de LLM dans leurs livrables, comment gérez-vous le déploiement cloud sur des serveurs gratuits ou à faibles ressources sans subir de plantage de mémoire ? »*
