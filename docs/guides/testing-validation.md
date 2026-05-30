# Testing & validation

## Automated tests

```bash
# Unit tests (CI)
cd backend-nlp
set TESTING=1
pytest

cd frontend
npm test
```

| Suite | Tool | Scope |
|-------|------|-------|
| Backend | pytest + httpx | Health, schemas, graph fallback |
| Frontend | Vitest | Demo scenarios structure |
| Integration | `pytest -m integration` | Full NLP pipeline (local, slow) |

## Performance benchmark

```bash
cd backend-nlp
python scripts/benchmark_pipeline.py --api http://localhost:8000 --runs 5
```

Produces `benchmark_results.json` with P50/P95 latencies.

## Playtests (enseignants)

Grille recommandée :

1. Scénario Poitiers — navigation / qualité NER (1–5)
2. Scénario Ottoman — What-If (1–5)
3. Scénario Napoléon — utilité TD + export (1–5)

Durée session : 45–60 min, 2 professeurs minimum (géographie + histoire).

## CI

GitHub Actions : `.github/workflows/ci.yml` — lint, test, docker build.
