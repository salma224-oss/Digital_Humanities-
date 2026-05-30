# Propagation engine

Modélise la **diffusion** d'un phénomène (épidémie, idée, influence) sur le réseau d'entités extrait du texte.

## Implémentation

| Élément | Fichier |
|---------|---------|
| Algorithme SIR | `propagation_service.py` |
| API | `POST /api/v1/propagate` |
| UI | `PropagationPanel.tsx` |

## Modèle SIR sur graphe

Paramètres configurables :

- `beta` — taux de transmission
- `gamma` — taux de récupération
- `iterations` — pas de simulation
- `source_entity_id` — entité source

```mermaid
stateDiagram-v2
    [*] --> Susceptible
    Susceptible --> Infected: beta
    Infected --> Recovered: gamma
    Recovered --> [*]
```

## Données d'entrée

Le frontend peut envoyer `entitiesPayload` directement (recommandé après redémarrage serveur), sinon le service lit le graphe Neo4j / mémoire par `sessionId`.

## Visualisation

Animation côté carte / panneau dédié — contrôles play/pause/vitesse pour usage en amphithéâtre.

## Cas d'usage pédagogique

- Propagation d'une **épidémie** (Peste Noire)
- Diffusion d'une **révolution** ou d'une **nouvelle**
- **Influence** d'un personnage central (PageRank élevé)
