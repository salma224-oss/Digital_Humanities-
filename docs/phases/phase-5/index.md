# Phase 5 — Tests et finalisation (Mois 6)

<p align="center">
  <img src="images/phase5_validation.svg" alt="Phase 5 validation" width="700">
</p>

## Objectifs

- **Playtests** avec professeurs d'histoire et de géographie
- **Optimisation** performances (WebGL, Neo4j, prompts)
- **Documentation** complète (ce dépôt)
- **Rapport PFE**, **soutenance**, **vidéo démo**

## Tests automatisés

```bash
cd backend-nlp && set TESTING=1 && pytest
cd frontend && npm test
```

[Guide tests →](../../guides/testing-validation.md)

## Benchmark

```bash
cd backend-nlp
python scripts/benchmark_pipeline.py --api http://localhost:8000 --runs 5
```

## Playtests académiques

| Scénario | Fichier |
|----------|---------|
| Poitiers 732 | `historicalScenarios.ts` |
| Soliman | id. |
| Napoléon | id. — **vidéo démo** |

[Guide scénarios démo →](../../demos/academic-scenarios/index.md)

## Vidéo démo (storyboard)

1. Intro Temporal Atlas (30 s)
2. Scénario Napoléon — analyse (2 min)
3. Carte + timeline (2 min)
4. Graphe + findings (2 min)
5. What-If (2 min)
6. Classroom + limites (1 min)

## Livrables finaux

- [ ] Version déployée Docker
- [ ] Rapport PFE
- [ ] Vidéo 8–12 min
- [ ] Captures PNG réelles dans `docs/assets/` (remplacer les SVG de prévisualisation si besoin)
