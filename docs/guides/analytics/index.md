# ML Analytics & Statistiques

Les **ML Analytics** (analyses statistiques intelligentes) de **Temporal Atlas** permettent d'extraire des modèles sous-jacents, d'identifier les pivots de réseau et de détecter les anomalies chronologiques à l'aide d'algorithmes de Machine Learning appliqués sur le graphe de la session.

---

## Ce que ça fait

Ce module calcule les indicateurs clés et exécute en arrière-plan quatre types d'analyses avancées :
1. **PageRank & Centralité de degré** (NetworkX) : Classe les personnages et lieux selon leur influence structurelle.
2. **DBSCAN Spatio-temporel** (scikit-learn) : Regroupe les événements se déroulant dans une même fenêtre temporelle et géographique proche.
3. **Isolation Forest** (scikit-learn) : Identifie les entités atypiques (dates hors époque, lieux incohérents).
4. **Cross-civilization Patterns** (sentence-transformers) : Compare les similarités vectorielles entre périodes historiques pour détecter des récurrences de dynamiques (ex: *périodes de conflits ou de commerce similaires*).

### Schéma du Flux d'Analyses ML
```mermaid
flowchart TD
    subgraph Données Brutes
        ENT[Entités de la Session]
        REL[Relations de la Session]
    end

    subgraph Service d'Analyses (clustering_service.py)
        PR[PageRank / Betweenness]
        DB[DBSCAN Spatio-temporel]
        IF[Isolation Forest (Anomalies)]
        SIM[Similarités Cosinus (Embeddings)]
    end

    subgraph Rendu Panel (AnalyticsPanel / UnderstandingPanel)
        C1[Carte Pivots du Récit]
        C2[Carte Regroupements Temporels]
        C3[Carte Éléments Atypiques]
        C4[Carte Récurrences Historiques]
    end

    ENT & REL --> PR & DB & IF & SIM
    PR --> C1
    DB --> C2
    IF --> C3
    SIM --> C4
```

---

## Utilisation : Quand et comment ça fonctionne

### Quand l'utiliser ?
* **Déceler les acteurs cachés** : Découvrir des intermédiaires clés dans un conflit qui n'apparaissent pas nécessairement comme des personnages principaux dans les premières phrases du texte.
* **Repérer les erreurs documentaires (Anomalies)** : Identifier des erreurs typographiques ou de saisie dans le document source (ex: *une entité datée de 1944 dans un texte sur le Moyen Âge*).
* **Comparer des civilisations** : Analyser si la dynamique s'exprime de la même manière dans deux époques différentes (ex: *périodes d'alliance commerciale*).

### Comment ça fonctionne (Étapes)
1. **Lancement automatique** : À chaque analyse de texte réussie, le frontend déclenche silencieusement une requête d'analyse statistique en tâche de fond.
2. **Accéder à l'onglet** : Basculer vers l'onglet **ML Analytics** (ou **Analyses**).
3. **Interpréter les indicateurs** :
   * **Pivots du Récit** : Examinez le Top 5 des entités les plus connectées classées par ordre d'importance (PageRank normalisé).
   * **Éléments Atypiques** : Examinez la liste des anomalies détectées avec la raison textuelle associée.
   * **Regroupements** : Visualisez les blocs spatio-temporels calculés par DBSCAN.
   * **Récurrences** : Observez les rapprochements thématiques détectés entre périodes distinctes si la similarité dépasse le seuil de 0,65.

### Schéma d'Interaction de l'Utilisateur
```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant A as Interface Analytics (AnalyticsPanel)
    participant B as Backend NLP (/api/v1/analytics/{session_id})
    participant C as Clustering/ML Service

    U->{B}: POST /process terminé
    B->>C: Lance analytics_service en tâche de fond
    Note over C: DBSCAN + Isolation Forest + PageRank + Cosine Similarity
    C-->>B: Retourne l'objet AnalyticsData
    U->>A: Sélectionne l'onglet ML Analytics
    A->>B: Requête GET /api/v1/analytics/{session_id}
    B-->>A: Retourne les scores et clusters
    A->>U: Rendu graphique des 4 cartes d'analyses ML
```

---

## Spécifications Techniques

### Spécification des Modèles & Seuils
* **Isolation Forest** : Utilisé pour détecter les anomalies chronologiques. Le modèle évalue l'écart des dates par rapport à la distribution médiane du texte.
* **Patterns Trans-civilisations** : Utilise les vecteurs de phrases (`sentence-transformers`) pour coder les descriptions de périodes. Si la similarité cosinus entre deux vecteurs $\ge 0.65$, un pattern est signalé.

### Fichiers clés
* [clustering_service.py](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/services/clustering_service.py) : Moteur d'analyses scikit-learn et NetworkX.
* [analytics.py (router)](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/routers/analytics.py) : Points de contact API.
* [documentInsights.ts](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/frontend/src/services/documentInsights.ts) : Calcul d'insights descriptifs en français pour le panneau.
