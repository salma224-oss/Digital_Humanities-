# First analysis

## Interface Explorer

L'écran principal (`/explorer`) est organisé en **onglets lazy-loaded** pour optimiser le chargement WebGL :

| Onglet | Composant | Rôle |
|--------|-----------|------|
| Résultats | `ResultsPanel` | Liste entités / relations, confiance |
| Carte | `MapView` | Mapbox + slider temporel |
| Knowledge Graph | `HistoricalGraphView` | Graphe historique typé |
| What If | `WhatIfPanel` | Hypothèse contrefactuelle |
| Propagation | `PropagationPanel` | Simulation SIR |
| Synthèse | `SummaryPanel` | Stats + résumé Mistral + export |

## Étapes

### 1. Charger un texte

- Coller du texte en français (recommandé pour la démo)
- Ou importer PDF / DOCX / PPTX
- Ou sélectionner un scénario : **Poitiers 732**, **Soliman**, **Napoléon**

### 2. Lancer l'analyse

Requête : `POST /api/v1/process`

```json
{
  "text": "...",
  "language": "fr",
  "options": {
    "extract_relations": true,
    "geocode": true
  }
}
```

Réponse : `entities`, `relations`, `graph`, `processingTime`.

### 3. Lire la carte

- Marqueurs colorés par type d'entité
- Curseur temporel : filtre les lieux selon la date
- Clic marqueur → **StoryPin** (narration LLM) si Mistral configuré

### 4. Explorer le graphe

- Zoom / pan ForceAtlas2
- Panneau **Graph Findings** : hubs, conflits, alliances

### 5. Tester What-If

Exemple d'hypothèse : *« Et si Charles Martel avait perdu à Poitiers en 732 ? »*

## Classroom (aperçu)

Le professeur crée une session, analyse un texte, puis **partage** l'analyse. Les étudiants connectés via magic-link reçoivent les mêmes visualisations.

→ [Classroom guide](../guides/classroom-mode/index.md)
