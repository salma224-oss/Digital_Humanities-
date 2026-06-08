# Getting started

Temporal Atlas analyse un texte historique en quelques secondes et produit des visualisations interactives.

## Workflow utilisateur

```mermaid
flowchart LR
    A[Texte / PDF] --> B[Pipeline NLP]
    B --> C[Entités + Relations]
    C --> D[Carte]
    C --> E[Timeline]
    C --> F[Graphe]
    C --> G[What-If / Propagation]
```

## En 5 minutes

1. Démarrer la stack : `docker compose up -d`
2. Ouvrir http://localhost:5173 → **Connexion** → mode **Explorer**
3. Coller un texte ou choisir un **scénario démo** (Poitiers, Soliman, Napoléon)
4. Cliquer **Analyser** — attendre le timer de performance (~3–15 s selon CPU/GPU)
5. Explorer les onglets : Résultats → Carte → Knowledge Graph → What-If

## Modes d'accès

| Mode | Route | Auth |
|------|-------|------|
| Explorer | `/explorer` | Email + mot de passe |
| Classroom | `/classroom` | Magic-link email académique |

## Prochaines étapes

- [Installation complète](installation.md)
- [Première analyse pas à pas](first-analysis.md)
- [Guide complet des onglets](../guides/index.md)
- [Scénarios académiques](../demos/academic-scenarios/index.md)
