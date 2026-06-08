# Carte & Visualisation Spatiale

<p align="center">
  <img src="images/02_map_timeline.svg" alt="Map and timeline" width="700">
</p>

La carte interactive de **Temporal Atlas** permet de spatialiser les entités de localisation (`LOC`) extraites du texte d'origine, en affichant l'évolution du récit à travers le temps et l'espace.

---

## Ce que ça fait

Ce module projette les lieux historiques identifiés sur un globe interactif 3D ou 2D (Mapbox GL JS) et anime les relations qui les lient à l'aide d'arcs dynamiques. Il intègre une frise temporelle interactive pour filtrer et animer l'apparition des entités selon leur chronologie historique.

### Schéma Conceptuel de la Carte Spatio-Temporelle
```mermaid
flowchart TD
    subgraph Données
        LOC[Entités de lieu LOC géocodées]
        REL[Relations géographiques situées]
        DATE[Entités temporelles DATE associées]
    end

    subgraph Rendu Carte Mapbox
        M_MK[Marqueurs colorés par entité]
        M_AR[Arcs animés entre lieux reliés]
        M_FB[WebGLFallback si GPU limité]
    end

    subgraph Contrôles Temporels
        SLIDER[Slider Temporel / Bouton Play]
        FILTER[Filtrage des lieux selon entity.date]
    end

    LOC --> M_MK
    REL --> M_AR
    DATE --> SLIDER
    SLIDER -->|Affiche progressivement| M_MK
    SLIDER -->|Met à jour| M_AR
```

---

## Utilisation : Quand et comment ça fonctionne

### Quand l'utiliser ?
* **Visualiser des itinéraires** : Pour cartographier les trajets d'expéditions, les campagnes militaires (ex: *campagnes napoléoniennes*), ou l'expansion d'empires.
* **Comprendre la géopolitique historique** : Observer les connexions entre pays, cités ou capitales alliées ou en conflit.
* **Analyser le récit chronologiquement** : Animer pas à pas le déroulement des événements dans l'espace.

### Comment ça fonctionne (Étapes)
1. **Accéder à l'onglet** : Après avoir cliqué sur **Analyser le texte**, basculer sur l'onglet **Carte**.
2. **Explorer le globe** : Utiliser la souris pour zoomer, faire pivoter le globe ou déplacer la vue sur les zones géographiques d'intérêt.
3. **Utiliser le curseur temporel** :
   * Cliquer sur **Play** pour lancer l'animation automatique des événements.
   * Déplacer le curseur pour afficher uniquement les entités datées correspondant à une période spécifique.
4. **Interagir avec les marqueurs** : Cliquer sur un marqueur géographique pour ouvrir sa fiche descriptive :
   * Consulter son nom, son type, et son niveau de confiance.
   * Voir la phrase d'origine (contexte) dans laquelle le lieu est cité.
   * Cliquer sur **Générer StoryPin** pour lancer une narration personnalisée.

### Schéma du Flux d'Interaction
```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant M as Interface Carte (MapView)
    participant T as Timeline/Slider
    participant S as Service StoryPin

    U->>M: Sélectionne l'onglet Carte
    M->>M: Rendu 3D Mapbox GL + Positionnement des marqueurs LOC
    U->>T: Déplace le curseur temporel (ex: 1789)
    T->>M: Filtre et n'affiche que les entités existant avant/à cette date
    U->>M: Clique sur le marqueur "Paris"
    M->>U: Affiche le popup descriptif + contexte
    U->>M: Clique sur "Générer StoryPin"
    M->>S: Requête StoryPin (Mistral AI)
    S-->>M: Retourne une narration historique immersive à la 1ère personne
    M->>U: Affiche l'overlay narratif StoryPin
```

---

## Spécifications Techniques

### Composants & Technologies
* **Moteur de Carte** : `frontend/src/components/Map/MapView.tsx` (utilisant Mapbox GL JS).
* **Géocodage** : Requêtes au fournisseur Nominatim (OpenStreetMap) gérées par `geocoding_service.py` pour traduire les noms de villes/régions historiques en coordonnées décimales (Latitude / Longitude).

### Fichiers clés
* [MapView.tsx](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/frontend/src/components/Map/MapView.tsx)
* [geocoding_service.py](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/services/geocoding_service.py)
