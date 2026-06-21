# Résultats & Pipeline NLP

![Résultats & Pipeline NLP](images/01_ner_results.svg)

Le pipeline NLP (Natural Language Processing) constitue le moteur sémantique de **Temporal Atlas**. Il convertit un texte brut historique en entités structurées (personnes, lieux, dates, organisations, événements) et extrait leurs relations pour construire un graphe de connaissances.

---

## Ce que ça fait

Ce module analyse le texte soumis pour identifier les acteurs, les localisations, les dates clés et les actions. Il structure ces informations brutes sous forme de triplets sémantiques et prépare les données pour la cartographie et l'analyse de réseaux.

### Schéma d'Architecture du Pipeline
```mermaid
flowchart TD
    subgraph Entrée
        TXT[Texte brut ou PDF]
    end

    subgraph Prétraitement
        OCR[Nettoyage OCR & Corrections Regex]
        ROM[Normalisation des chiffres romains]
    end

    subgraph Pipeline["FastAPI - api/v1/process"]
        NER[Extraction d'Entités Named Entity Recognition]
        REG[Fallback Regex pour Dates FR]
        REL[Extraction de Relations REBEL]
        GEO[Géocodage Nominatim + Cache]
    end

    subgraph Base de Connaissances
        NEO[(Persistance Neo4j / Mémoire)]
    end

    subgraph Sorties
        JSON[Structure JSON Unifiée]
    end

    TXT --> OCR --> ROM --> NER
    NER --> REG
    REG --> REL
    REL --> GEO
    GEO --> NEO
    NEO --> JSON
```

---

## Utilisation : Quand et comment ça fonctionne

### Quand l'utiliser ?
* **Au début de chaque session d'étude** : Dès qu'un nouveau document historique (chapitre de livre, article de recherche, notes de cours ou sources d'archives) doit être exploré.
* **Pour automatiser l'analyse de corpus** : Évite la fastidieuse extraction manuelle des personnages et de la chronologie.

### Comment ça fonctionne (Étapes)
1. **Sélectionner la source** : Choisir entre la saisie directe de **Texte** ou l'import de fichier **PDF** (avec extraction côté client via `pdfjs-dist` ou serveur pour DOCX/PPTX) dans le panneau de gauche.
2. **Qualifier le document** : Préciser le type de document (Cours, Article, Chapitre, Résumé) pour optimiser les résumés générés.
3. **Configurer la langue** : Choisir la langue (Français, Anglais ou Auto-détection).
4. **Lancer l'analyse** : Cliquer sur **Analyser le texte**. Le système affiche un indicateur de chargement pendant le traitement.
5. **Consulter et éditer l'onglet Résultats** : 
   * La vue affiche les entités triées par type avec un lien direct vers leur passage source.
   * **Édition manuelle** : L'utilisateur peut ajouter, modifier ou supprimer manuellement des entités et relations directement depuis l'interface (avec un badge orange "Manuel").

### Schéma du Flux Utilisateur
```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant F as Frontend (React / Zustand)
    participant B as Backend NLP (FastAPI)
    participant G as Nominatim (Géocodage)

    U->>F: Soumet le texte + choix langue/type
    F->>B: POST /api/v1/process {text, options}
    Note over B: Étape 1 : Nettoyage OCR (ex: correction Mehmed II)
    Note over B: Étape 2 : Inférence NER (XLM-RoBERTa + Fallback Regex Dates)
    Note over B: Étape 3 : Filtrage par seuils (LOC=0.52, PER/ORG/EVT=0.62)
    Note over B: Étape 4 : Extraction de relations (REBEL)
    B->>G: Étape 5 : Requête coordonnées pour entités LOC
    G-->>B: Retourne Latitude / Longitude
    Note over B: Étape 6 : Construction du graphe
    B-->>F: Réponse JSON (entities, relations, processingTime)
    F->>U: Affiche l'onglet "Résultats"
    U->>F: Corrige/Ajoute manuellement une entité/relation
    F->>F: Met à jour le store Zustand (addEntity, updateRelation, etc.) + badge Manuel
    F->>U: Actualise instantanément toutes les vues (Carte, Graphe, etc.)
```

---

## Spécifications Techniques

### Endpoints
* `POST /api/v1/process` : Point d'entrée principal du pipeline NLP.
* `POST /api/v1/extract` : Extraction de texte côté serveur pour formats complexes (DOCX, PPTX).

### Algorithmes & Améliorations NLP Récentes
Le pipeline a été optimisé avec des règles expertes pour corriger les limites classiques des modèles de Deep Learning :
* **Nettoyage OCR avancé** : Correction automatique des erreurs de transcription fréquentes (par exemple, fusion/correction automatique de noms comme *Mehmed II* ou *Mehmet II*).
* **Seuils de confiance adaptatifs** : Pour maximiser le rappel sans introduire de bruit, des seuils de confiance différents sont appliqués :
  * `LOC` (Lieux) : Seuil abaissé à **0.52** pour capturer des petites villes historiques.
  * `PER` / `ORG` / `EVT` : Seuil maintenu à **0.62** pour filtrer les faux positifs.
* **Moteur de Fallback de dates** : Un analyseur par expressions régulières (Regex) complète le modèle NER pour garantir la capture de toutes les formes de dates en français (*ex: 15 août 1769, IVe siècle*).

### Composants & Technologies
| Étape | Service | Technologie |
| :--- | :--- | :--- |
| **Prétraitement** | `ner_service.py` | Nettoyage OCR par Regex, normalisation des chiffres romains |
| **NER** | `ner_service.py` | XLM-RoBERTa (fine-tuné) + Fallback Regex Dates FR |
| **Relations** | `relation_service.py` | Modèle REBEL (seq2seq) + Patterns sémantiques |
| **Géocodage** | `geocoding_service.py` | Nominatim (OpenStreetMap) avec cache SQLite local |
| **Graphe** | `graph_service.py` | Neo4j (production) ou Fallback en mémoire |
| **Store Frontend** | `store/index.ts` | Zustand (méthodes `addEntity`, `removeEntity`, `updateEntity`, `addRelation`, `removeRelation`, `updateRelation`) |

### Types d'Entités Classées
* `PER` : Personnage historique (ex: *Napoléon Bonaparte*)
* `LOC` : Lieu géographique (ex: *Austerlitz*)
* `ORG` : Organisation, institution ou empire (ex: *Empire Ottoman*)
* `EVT` : Événement marquant (ex: *Bataille de Poitiers*)
* `DATE` : Date ou période temporelle (ex: *15 août 1769*)

### Fichiers clés
* [ner_service.py](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/services/ner_service.py)
* [relation_service.py](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/services/relation_service.py)
* [process.py (router)](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/backend-nlp/app/routers/process.py)
* [store/index.ts](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/frontend/src/store/index.ts)
* [ResultsPanel.tsx](file:///c:/Users/hp/Desktop/PFE/temporal-atlas/frontend/src/components/ResultsPanel.tsx)

