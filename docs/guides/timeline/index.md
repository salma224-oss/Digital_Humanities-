# Frise Chronologique Narrative

La frise chronologique (Timeline) de **Temporal Atlas** est une visualisation interactive permettant de situer temporellement les événements extraits d'un texte historique, ordonnés de manière séquentielle et enrichis narrativement.

---

## Ce que ça fait

Ce module extrait les phrases complètes associées à des dates dans le texte source pour composer une chronique linéaire propre. Il filtre les fragments incohérents, supprime les étiquettes de bruit (comme les résidus NER) et regroupe les événements par année. Si l'API Mistral est configurée, les titres et descriptions sont automatiquement reformulés pour devenir immersifs et pédagogiques.

### Schéma du Pipeline de Traitement Temporel
```mermaid
flowchart TD
    subgraph Saisie brute
        TXT[Texte d'origine]
        ENT[Entités de type DATE extraites]
    end

    subgraph Service de Traitement (timeline_service.py)
        SPLIT[Découpage en phrases complètes]
        EXT_Y[Extraction & validation de l'année numérique]
        FIND[Recherche de la phrase contenant l'année et l'entité]
        QUAL[Validation de qualité : élimine fragments, minuscules, sans verbe]
        TITLE[Génération de titres courts via regex fallback]
    end

    subgraph Enrichissement LLM (Mistral API)
        LLM[Appel batch Mistral : Titre narratif 2-4 mots + Description immersive]
    end

    subgraph Rendu Visuel (TimelineView.tsx)
        D3[Visualisation interactive D3.js]
    end

    TXT & ENT --> SPLIT
    SPLIT --> EXT_Y --> FIND --> QUAL --> TITLE
    TITLE -->|Si clé API présente| LLM
    TITLE -->|Sinon (Fallback)| D3
    LLM --> D3
```

---

## Utilisation : Quand et comment ça fonctionne

### Quand l'utiliser ?
* **Étudier le fil conducteur d'un récit** : Pour suivre chronologiquement une série d'événements (ex: *les étapes de la peste noire de 1347 à 1353*).
* **Détecter les anomalies temporelles** : Identifier des dates incohérentes avec le contexte global du document.
* **Simplifier la lecture** : Transformer un texte dense et désordonné en une frise claire et concise.

### Comment ça fonctionne (Étapes)
1. **Accéder à l'onglet** : Sélectionner l'onglet **Frise** après avoir soumis votre texte historique.
2. **Visualiser les événements** : Les événements s'affichent sous forme de cercles sur un axe chronologique horizontal.
3. **Naviguer dans le temps** :
   * **Zoomer / Déplacer** : Utiliser la molette de la souris pour zoomer sur une période dense et glisser vers la gauche ou la droite pour faire défiler le temps.
   * **Filtrer par type** : Utiliser la légende interactive sous la frise pour masquer ou afficher certains types d'événements ou entités associés.
4. **Inspecter un événement** : Survoler ou cliquer sur un nœud de la frise pour afficher l'événement détaillé (Année, Titre narratif, Phrase explicative).

### Schéma d'Interaction de l'Utilisateur
```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant V as Frise (TimelineView)
    participant A as API Timeline (/api/v1/timeline)
    participant M as Mistral (LLM)

    U->>V: Ouvre l'onglet Frise
    V->>A: Requête POST avec entities + text
    Note over A: timeline_service: Découpage, validation et ordonnancement
    A->>M: Optionnel: Requête d'enrichissement narratif
    M-->>A: Retourne Titres & Descriptions reformulés
    A-->>V: Retourne la liste ordonnée des événements JSON
    V->>U: Rendu de l'axe D3.js interactif
    U->>V: Zoom/Défilement ou clic sur un événement
    V->>U: Affiche le détail et met en surbrillance l'entité source
```

---

## Spécifications Techniques

### Configuration requise
* **Mistral API** : Pour activer l'enrichissement narratif automatique des titres (2–4 mots) et des descriptions (2–3 phrases), assurez-vous d'avoir configuré `MISTRAL_API_KEY` dans le fichier `.env` du backend. Sinon, un fallback automatique par expressions régulières prendra le relais.

### Fichiers clés
* [TimelineView.tsx](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/frontend/src/components/Timeline/TimelineView.tsx) : Rendu D3.js interactif (zoom, pan, swimlanes, tooltips).
* [timeline_service.py](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/services/timeline_service.py) : Algorithme de découpage de phrases, validation et appels API LLM.
* [timeline.py (router)](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/routers/timeline.py) : Endpoint FastAPI acceptant des payloads allégés pour éviter les erreurs de validation.
