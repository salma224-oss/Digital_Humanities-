# Geospatial mapping

<p align="center">
  <img src="images/02_map_timeline.svg" alt="Map and timeline" width="700">
</p>

Visualisation spatiale et temporelle des lieux extraits du texte.

## Composants

| Composant | Fichier | Technologie |
|-----------|---------|-------------|
| Carte | `frontend/src/components/Map/MapView.tsx` | Mapbox GL JS |
| Timeline | `frontend/src/components/Timeline/TimelineView.tsx` | D3.js |

## Carte interactive

```mermaid
flowchart LR
    E[Entités LOC géocodées] --> M[Mapbox markers]
    E --> A[Arcs entre lieux liés]
    T[Slider temporel] --> M
```

**Fonctionnalités implémentées :**

- Marqueurs par type d'entité (couleurs)
- Arcs animés entre entités reliées
- **Slider temporel** + play/pause : affiche progressivement les lieux selon `entity.date`
- Popup entité + bouton **StoryPin**
- Repli **WebGLFallback** si GPU indisponible

**Non implémenté (CDC initial) :** heatmap 3D type démo IntellyWeave ; projection globe avancée selon matériel.

## Géocodage

- Service : `geocoding_service.py`
- Provider : **Nominatim** (OpenStreetMap)
- Respecter la politique d'usage OSM (cache activé)

## Timeline

- Entités datées extraites ou inférées depuis le contexte
- Filtres par type (PER, LOC, EVT, …)
- Mise en évidence des **anomalies** si analytics chargés

## Configuration

```env
# frontend/.env
VITE_MAPBOX_ACCESS_TOKEN=pk....
```

## Interface utilisateur

Dans **Explorer**, l'onglet **Carte** affiche carte + frise sous la carte (split vertical).

Capture d'écran suggérée : `docs/assets/map-timeline.png`
