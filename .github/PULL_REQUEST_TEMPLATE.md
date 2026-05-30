## Summary

<!-- Décrire en 2–4 phrases : quoi, pourquoi -->

-

## Type of change

- [ ] Feature (nouvelle fonctionnalité)
- [ ] Fix (correction de bug)
- [ ] Docs (documentation uniquement)
- [ ] Refactor (sans changement de comportement)
- [ ] Test (pytest / vitest)
- [ ] Chore (nettoyage, CI, dépendances)

## Module(s) concerné(s)

- [ ] Frontend (`frontend/`)
- [ ] Backend NLP (`backend-nlp/`)
- [ ] Backend API (`backend-api/`)
- [ ] Database (`database/`)
- [ ] Docker / CI (`.github/`, `docker-compose.yml`)
- [ ] Documentation (`docs/`, `README.md`)

## Screenshots / démo

<!-- Captures UI pour changements visuels ; lien Loom si pertinent -->

| Avant | Après |
|-------|-------|
|       |       |

## Tests effectués

- [ ] `cd backend-nlp && set TESTING=1 && pytest` (Windows) / `TESTING=1 pytest` (Linux)
- [ ] `cd frontend && npm test`
- [ ] `cd frontend && npm run lint && npm run typecheck`
- [ ] Test manuel Explorer : analyse d'un scénario démo
- [ ] Test manuel Classroom (si auth / sessions touchés)
- [ ] Docker : `docker compose up -d --build` OK

## Configuration

- [ ] `.env.example` mis à jour si nouvelles variables
- [ ] Aucun secret (`.env`, clés API) dans le commit

## CDC / documentation

- [ ] `docs/project/development-phases.md` mis à jour si périmètre change
- [ ] Guide module concerné mis à jour dans `docs/guides/`

## Checklist revue (encadrant)

- [ ] Comportement aligné avec le README (scope in/out)
- [ ] Pas de régression sur le pipeline `/api/v1/process`
- [ ] UX utilisable sans formation technique (si UI)
