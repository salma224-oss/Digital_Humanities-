# Contributing

Merci de votre intérêt pour Temporal Atlas (projet PFE — CIIP / UM5R).

## Setup développeur

1. Fork / clone le dépôt
2. Suivre [Installation](docs/getting-started/installation.md)
3. Ne jamais committer `.env` ni clés API

## Tests

```bash
cd backend-nlp && set TESTING=1 && pytest
cd frontend && npm test
```

## Style

- Python : `ruff` (CI)
- TypeScript : `eslint` + `tsc --noEmit`

## Pull requests

- Une fonctionnalité par PR
- Mettre à jour la doc dans `docs/` si le comportement change
- Mentionner les écarts par rapport au CDC dans `docs/project/development-phases.md` si pertinent
