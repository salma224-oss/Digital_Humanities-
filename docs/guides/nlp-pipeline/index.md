# Résultats & Pipeline NLP

<p align="center">
  <img src="images/01_ner_results.svg" alt="NER results" width="700">
</p>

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
        OCR[Nettoyage OCR]
        ROM[Normalisation des chiffres romains]
    end

    subgraph Pipeline FastAPI [/api/v1/process]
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
1. **Sélectionner la source** : Choisir entre la saisie directe de **Texte** ou l'import de fichier **PDF** dans le panneau latéral gauche.
2. **Qualifier le document** : Préciser le type de document (Cours, Article, Chapitre, Résumé) pour optimiser les insights générés.
3. **Configurer la langue** : Choisir la langue (Français, Anglais ou Auto-détection).
4. **Lancer l'analyse** : Cliquer sur **Analyser le texte**. Le système affiche un indicateur de chargement pendant le traitement sémantique.
5. **Consulter l'onglet Résultats** : Une fois l'analyse terminée, la vue structurée affiche la liste des entités triées par type avec un lien direct vers leur contexte dans le texte d'origine.

### Schéma du Flux Utilisateur
```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant F as Frontend (React)
    participant B as Backend NLP (FastAPI)
    participant G as Nominatim (Géocodage)

    U->>F: Soumet le texte + choix langue/type
    F->>B: POST /api/v1/process {text, options}
    Note over B: Étape 1 : Inférence NER (XLM-RoBERTa)
    Note over B: Étape 2 : Extraction de relations (REBEL)
    B->>G: Étape 3 : Requête coordonnées pour entités LOC
    G-->>B: Retourne Latitude / Longitude
    Note over B: Étape 4 : Construction du graphe
    B-->>F: Réponse JSON (entities, relations, processingTime)
    F->>U: Affiche l'onglet "Résultats" + active les autres visualisations
```

---

## Spécifications Techniques

### Endpoints
* `POST /api/v1/process` : Point d'entrée principal du pipeline.
* `POST /api/v1/extract` : Extraction côté serveur pour formats complexes (DOCX, PPTX, PDF).

### Composants & Technologies
| Étape | Service | Technologie |
| :--- | :--- | :--- |
| **NER** | `ner_service.py` | XLM-RoBERTa (fine-tuné sur HIPE-2022 / OntoNotes / MultiNERD) |
| **Relations** | `relation_service.py` | Modèle REBEL (seq2seq) + Patterns regex FR/EN |
| **Géocodage** | `geocoding_service.py` | Nominatim (OpenStreetMap) avec cache SQLite local |
| **Graphe** | `graph_service.py` | Neo4j (production) ou Fallback en mémoire |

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
