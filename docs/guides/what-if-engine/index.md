# Moteur What-If (Simulations Contrefactuelles)

<p align="center">
  <img src="images/04_whatif_panel.svg" alt="What-If panel" width="700">
</p>

Le moteur **What-If** (Et si...) de **Temporal Atlas** est un outil de simulation contrefactuelle permettant aux enseignants et étudiants de formuler des hypothèses historiques alternatives et d'analyser leurs conséquences probables à partir du contexte extrait du graphe.

---

## Ce que ça fait

Ce module s'appuie sur un modèle de langage (LLM - Mistral AI) alimenté par le contexte du graphe de connaissances de la session. Il simule des conséquences structurées (positives, négatives, incertaines) avec des niveaux de magnitude, trace des chaînes de causalité (cause $\rightarrow$ effet) avec des indices de fiabilité, modifie la chronologie d'origine en y insérant des événements contrefactuels probabilisés, et documente les zones d'incertitude historique.

### Schéma de Fonctionnement de l'Analyse Contrefactuelle
```mermaid
flowchart TD
    subgraph Saisie
        HYP[Hypothèse de l'utilisateur 'Et si...']
    end

    subgraph Rapprochement Contextuel
        KB[Graphe de la session : Entités & Relations]
        PROM[Construction du Prompt : Prompts Système + Prompts Utilisateur]
    end

    subgraph Service LLM (llm_service.py)
        MISTRAL[Requête Mistral JSON Mode]
    end

    subgraph Structuration des Résultats
        C_CONS[Conséquences classées par magnitude]
        C_TIME[Frise chronologique alternative]
        C_CAUS[Chaînes causales avec fiabilité]
        C_UNC[Zones d'incertitude et raisonnement]
    end

    HYP --> PROM
    KB --> PROM
    PROM --> MISTRAL
    MISTRAL --> C_CONS & C_TIME & C_CAUS & C_UNC
```

---

## Utilisation : Quand et comment ça fonctionne

### Quand l'utiliser ?
* **Exercices de réflexion historique** : Pour stimuler le débat critique en classe (ex: *« Et si la peste noire de 1347 ne s'était pas propagée en Europe ? »* ou *« Et si Napoléon avait gagné la bataille de Waterloo ? »*).
* **Vérifier la cohérence d'un récit** : Comprendre le rôle causal d'un acteur ou d'un événement clé en le retirant fictivement de l'équation.

### Comment ça fonctionne (Étapes)
1. **Accéder à l'onglet** : Sélectionner l'onglet **What If** dans l'application.
2. **Saisir une hypothèse** : Rédiger une phrase d'hypothèse contrefactuelle à tester dans le champ de saisie textuelle.
3. **Lancer la simulation** : Cliquer sur **Simuler l'impact**. Le système prépare le contexte du graphe et envoie la requête à l'API Mistral.
4. **Analyser les résultats** :
   * **Raisonnement global** : Lire le résumé analytique de la transition.
   * **Conséquences** : Inspecter la liste des impacts classés par couleur (Positifs/Vert, Négatifs/Rouge, Incertains/Jaune).
   * **Chronologie modifiée** : Consulter la frise d'événements alternatifs générés.
   * **Chaînes causales** : Visualiser les enchaînements logiques « Si X $\rightarrow$ alors Y » pour comprendre la mécanique de la transition.

### Schéma du Flux Utilisateur
```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant W as Panneau What-If (WhatIfPanel)
    participant B as Backend NLP (/api/v1/whatif)
    participant M as Mistral (API)

    U->>W: Saisit l'hypothèse (ex: Pas de Peste Noire)
    W->>B: Requête POST /whatif {hypothesis, sessionId}
    Note over B: Récupère les entités et relations de la session
    Note over B: Construit le prompt structuré avec le contexte historique
    B->>M: POST /chat/completions (JSON Mode)
    M-->>B: Retourne l'objet JSON structuré (consequences, timeline, causal_chains)
    B-->>W: Transmet la réponse JSON validée
    W->>U: Rendu graphique des cartes d'impacts, chaînes et chronologie alternative
```

---

## Spécifications Techniques

### Modèle & API
* **Moteur principal** : Mistral AI (`mistral-small-latest` par défaut).
* **Configuration requise** : Clé API `MISTRAL_API_KEY` dans le fichier `.env` du service `backend-nlp`.

### Structure de la Réponse JSON
Le système exige de l'API Mistral une structure stricte analysée par Pydantic :
* `consequences` : Liste d'objets avec `type`, `description` et `magnitude`.
* `timeline_modifiee` : Liste d'événements avec `date`, `evenement` et `probabilite`.
* `chaines_causales` : Liste de paires `cause`/`effet` avec un niveau de `fiabilite`.

### Fichiers clés
* [WhatIfPanel.tsx](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/frontend/src/components/WhatIf/WhatIfPanel.tsx) : Interface utilisateur de saisie et de rendu des simulations.
* [llm_service.py](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/services/llm_service.py) : Gestionnaire des requêtes et configurations de modèles.
* [whatif_prompts.py](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/prompts/whatif_prompts.py) : Base de prompts d'experts historiques et scénarios prédéfinis.
