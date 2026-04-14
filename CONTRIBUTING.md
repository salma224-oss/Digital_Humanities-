# ===========================================
# CONTRIBUTING.md
# ===========================================

# Contributing to The Temporal Atlas

Thank you for your interest in contributing to The Temporal Atlas!

## Development Setup

### Prerequisites
- Docker & Docker Compose
- Node.js 20+
- Python 3.11+
- 8GB RAM minimum

### Quick Start

```bash
# Clone the repository
git clone https://github.com/yourusername/temporal-atlas.git
cd temporal-atlas

# Copy environment file
cp .env.example .env
# Edit .env with your credentials

# Launch all services
docker-compose up -d

# OR run locally without Docker:
# Backend NLP
cd backend-nlp
pip install -r requirements.txt
python -m spacy download fr_core_news_lg
python -m spacy download en_core_web_trf
uvicorn app.main:app --reload

# Backend API
cd backend-api
npm install
npm run dev

# Frontend
cd frontend
npm install
npm run dev
```

## Branch Naming Convention

- `feature/description` - New features
- `fix/description` - Bug fixes
- `docs/description` - Documentation
- `refactor/description` - Code refactoring
- `test/description` - Tests

## Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add What If Engine
fix: resolve NER entity duplication
docs: update API documentation
refactor: simplify geocoding cache
test: add NER pipeline tests
```

## Pull Request Process

1. Create a new branch from `develop`
2. Make your changes
3. Add tests for new functionality
4. Ensure all tests pass
5. Update documentation if needed
6. Submit a PR with a clear description

## Code Style

- **Python**: Black + isort + Ruff
- **JavaScript/TypeScript**: ESLint + Prettier
- **CSS**: Tailwind CSS conventions

## Testing

```bash
# Backend NLP tests
cd backend-nlp
pytest -v

# Frontend tests
cd frontend
npm test

# E2E tests (future)
npm run test:e2e
```

## Questions?

Open an issue or contact the maintainers.
