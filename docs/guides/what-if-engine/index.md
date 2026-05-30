# What-If engine

<p align="center">
  <img src="images/04_whatif_panel.svg" alt="What-If panel" width="700">
</p>

Simulation **contrefactuelle** : l'utilisateur formule une hypothèse alternative ; le système produit conséquences structurées à partir du contexte du knowledge graph.

## Implémentation réelle

| Élément | Détail |
|---------|--------|
| LLM | **Mistral API** (`mistral-small-latest`) |
| Service | `backend-nlp/app/services/llm_service.py` |
| Prompts | `backend-nlp/app/prompts/whatif_prompts.py` |
| Route | `POST /api/v1/whatif` |
| UI | `frontend/src/components/WhatIf/WhatIfPanel.tsx` |

> **Note :** le CDC mentionnait GPT-4 / Claude / Ollama. Le dépôt utilise **exclusivement Mistral** pour la production (`llm_service.py`). Ollama est listé dans `requirements.txt` mais n'est pas le chemin principal.

## Format de réponse JSON

```json
{
  "consequences": [{ "type": "positive|negative|uncertain", "description": "...", "magnitude": "major|moderate|minor" }],
  "timeline_modifiee": [{ "date": "...", "evenement": "...", "probabilite": 0.0 }],
  "chaines_causales": [{ "cause": "...", "effet": "...", "fiabilite": "high|medium|low" }],
  "raisonnement": "...",
  "incertitudes": ["..."]
}
```

## Flux

```mermaid
sequenceDiagram
    participant U as Utilisateur
    participant W as WhatIfPanel
    participant L as Mistral API
    participant G as GraphService

    U->>W: Hypothèse
    W->>G: Contexte graphe session
    W->>L: SYSTEM + USER prompts
    L-->>W: JSON conséquences
    W-->>U: Affichage structuré
```

## Limites actuelles

- Pas de **double carte** réel / contrefactuel synchronisée
- Validation historique = responsabilité pédagogique + prompt engineering
- Nécessite `MISTRAL_API_KEY`

## Exemples de test

Voir `PROMPT_TEST_1` … `PROMPT_TEST_3` dans `whatif_prompts.py` (Peste Noire, etc.).
