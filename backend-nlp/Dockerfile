# Temporal Atlas - Backend NLP Dockerfile
FROM python:3.11-slim

WORKDIR /app

# Dépendances système pour torch et spacy
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    git \
    curl \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Copier requirements et installer dépendances Python
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Télécharger les modèles spaCy (fait au build pour快点 démarrage)
RUN python -m spacy download fr_core_news_lg && \
    python -m spacy download en_core_web_trf

# Télécharger les modèles HuggingFace (fait au build)
# Ces modèles seront aussi téléchargés au premier démarrage si absents
ENV HF_HOME=/root/.cache/huggingface
ENV TRANSFORMERS_CACHE=/root/.cache/huggingface

# Copier le code de l'application
COPY . .

# Exposer le port FastAPI
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

# Démarrer Uvicorn
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]
