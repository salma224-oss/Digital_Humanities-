"""
The Temporal Atlas - Main FastAPI Application
Phase 1: Structure de base et health check
"""

import loguru
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import health, process, whatif, propagation, analytics

# Configuration du logger
loguru.logger.add(
    "logs/temporal_atlas_{time}.log",
    rotation="500 MB",
    retention="10 days",
    level="INFO",
    format="{time:YYYY-MM-DD HH:mm:ss} | {level} | {name}:{function}:{line} - {message}"
)

# Créer l'application FastAPI
app = FastAPI(
    title="The Temporal Atlas - NLP API",
    description="""
    ## The Temporal Atlas

    Plateforme web intelligente de transformation de textes historiques en 
    visualisations géospatiales et knowledge graphs.

    ### Fonctionnalités

    - **NER Multilingue** : Extraction d'entités (PER, LOC, ORG) en FR, EN, AR, etc.
    - **Relation Extraction** : Triplets (sujet, relation, objet) via REBEL
    - **Géocodage** : Conversion lieux → coordonnées GPS
    - **Knowledge Graph** : Persistance Neo4j
    - **ML Analytics** : Clustering, PageRank, détection d'anomalies
    - **What If Engine** : Simulations contrefactuelles via Mistral
    """,
    version="0.1.0-alpha",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json"
)

# Configurer CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",  # Frontend dev
        "http://localhost:3000",  # Backend API
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Enregistrer les routers
app.include_router(health.router, tags=["Health"])
app.include_router(process.router, prefix="/api/v1", tags=["NLP Pipeline"])
app.include_router(whatif.router, prefix="/api/v1", tags=["What If Engine"])
app.include_router(propagation.router, prefix="/api/v1", tags=["Propagation Engine"])
app.include_router(analytics.router, prefix="/api/v1", tags=["Analytics"])


@app.get("/", tags=["Root"])
async def root():
    """Page d'accueil de l'API"""
    return {
        "name": "The Temporal Atlas - NLP API",
        "version": "0.1.0-alpha",
        "status": "running",
        "docs": "/docs",
        "health": "/health"
    }


@app.get("/health", tags=["Health"])
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "service": "temporal-atlas-nlp",
        "version": "0.1.0-alpha"
    }
