# StoryPin

Popup narrative déclenché au **clic sur un marqueur** de la carte.

## Implémentation actuelle

| CDC initial | Réalisé |
|-------------|---------|
| Narration LLM 2–3 phrases | **Oui** — Mistral |
| Illustration BD DALL·E / SD | **Non** |
| Export image BD | Export **SVG** texte côté client |

## API

`POST /api/v1/analytics/{session_id}/storypin`

Body : `{ "entity": {...}, "original_text": "..." }`

Fallback rule-based si Mistral indisponible (`_storypin_fallback` dans `analytics.py`).

## UI

`MapView.tsx` — overlay StoryPin après clic sur « Générer StoryPin » dans le popup marqueur.

## Évolution possible

- Mode CSS « comics » sans API image
- Batch génération au chargement du texte
- Intégration modèle image si budget API disponible
