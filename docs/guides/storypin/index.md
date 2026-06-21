# StoryPin (Narration Spatiale)

![StoryPin](images/07_storypin.svg)

La fonctionnalité **StoryPin** de **Temporal Atlas** permet de générer des micro-narrations immersives à la première personne à partir de n'importe quel lieu géographique présent sur la carte.

---

## Ce que ça fait

Ce module prend en entrée une entité de lieu (`LOC`) sélectionnée et le contexte historique du texte source, puis interroge le LLM (Mistral AI) pour générer un récit court (2-3 phrases) écrit du point de vue d'un témoin de l'époque. Il permet également d'exporter cette narration sous forme de carte postale graphique vectorielle (SVG) téléchargeable.

### Schéma du Flux Narrative StoryPin
```mermaid
flowchart TD
    subgraph Sélection
        LOC[Entité LOC sélectionnée sur la carte]
        TXT[Contexte textuel original associé]
    end

    subgraph Moteur Narratif
        MISTRAL[Requête Mistral /storypin]
        FALLBACK[Règle de Fallback si API déconnectée]
    end

    subgraph Sorties Interface
        POP[Overlay narratif immersif]
        SVG[Bouton d'export en fichier carte SVG]
    end

    LOC & TXT --> MISTRAL
    MISTRAL -->|Succès| POP
    MISTRAL -->|Échec| FALLBACK
    FALLBACK --> POP
    POP --> SVG
```

---

## Utilisation : Quand et comment ça fonctionne

### Quand l'utiliser ?
* **Immersions historiques** : Donner vie aux lieux froids d'une carte en faisant parler un soldat fictif (ex: *à Austerlitz en 1805*) ou un marchand (ex: *à Venise pendant la Renaissance*).
* **Création d'exercices de rédaction** : Inspirer les étudiants en leur montrant un exemple de récit rédigé à partir de faits historiques bruts.

### Comment ça fonctionne (Étapes)
1. **Sélectionner un lieu** : Dans l'onglet **Carte**, repérer un marqueur géographique et cliquer dessus pour ouvrir le popup descriptif.
2. **Déclencher la narration** : Dans le popup, cliquer sur le bouton **Générer StoryPin**. Le backend prépare le prompt sémantique pour Mistral.
3. **Lire le récit** : Un panneau de lecture interactif au design soigné (overlay) s'ouvre sur la carte contenant le récit immersif.
4. **Télécharger la carte postale** : Cliquer sur le bouton d'export dans l'overlay pour télécharger localement le fichier vectoriel **SVG** contenant le texte et le design de la fiche.

### Schéma d'Interaction de l'Utilisateur
```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant M as Carte (MapView)
    participant A as API (/api/v1/analytics/storypin)
    participant L as Mistral (LLM)

    U->>M: Clique sur le marqueur "Rome"
    M->>U: Affiche le popup classique
    U->>M: Clique sur "Générer StoryPin"
    M->>A: Requête POST /storypin {entity, original_text}
    Note over A: Construit le prompt : "Raconte à la première personne..."
    A->>L: Demande de génération textuelle
    L-->>A: Retourne le récit (ex: "Je me tiens devant le Colisée...")
    A-->>M: Renvoie la micro-narration
    M->>U: Affiche la carte narrative interactive
    U->>M: Clique sur "Télécharger l'image"
    M->>U: Télécharge le fichier SVG dessiné côté client
```

---

## Spécifications Techniques

### Algorithme de Fallback
Si la clé d'API Mistral n'est pas renseignée ou si l'API est injoignable, le système utilise la règle de secours suivante (`_storypin_fallback` dans `analytics.py`) :
* Construit une phrase type : *"Ici s'est déroulé un événement historique impliquant [Entités liées] à la date du [Date] dans le contexte de [Contexte]."*

### Fichiers clés
* [MapView.tsx](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/frontend/src/components/Map/MapView.tsx) : Déclencheur et affichage de l'overlay narratif.
* [analytics.py (router)](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/routers/analytics.py) : Contient l'endpoint `/storypin` et l'algorithme de secours.
* [llm_service.py](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/services/llm_service.py) : Gère le prompt système dédié à StoryPin.
