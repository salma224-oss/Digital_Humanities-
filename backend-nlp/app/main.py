"""
The Temporal Atlas - Main FastAPI Application
Phase 2: Core Pipeline NLP + ML
"""

import os
import sys
import logging
import loguru
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# Forward standard logging (used by services) to stdout so NER messages are visible
logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(name)s - %(message)s", stream=sys.stdout)

# Enable DEBUG for the timeline pipeline so every stage is visible in the logs
logging.getLogger("app.routers.timeline").setLevel(logging.DEBUG)
logging.getLogger("app.services.timeline_service").setLevel(logging.DEBUG)

from app.routers import health, whatif, propagation, analytics
from app.routers.process import router as process_router
from app.routers.extract import router as extract_router
from app.routers.historical_graph import router as historical_graph_router
from app.routers.graph_analysis import router as graph_analysis_router
from app.routers.timeline import router as timeline_router
from app.services.graph_service import get_graph_service
from app.services.geocoding_service import get_geocoding_service
from app.services.ner_service import get_ner_service

os.makedirs("logs", exist_ok=True)

default_origins = [
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:3000",
]
cors_origins = [
    origin.strip()
    for origin in os.getenv("FRONTEND_URLS", ",".join(default_origins)).split(",")
    if origin.strip()
]

LOG_FORMAT = "{time:YYYY-MM-DD HH:mm:ss} | {level} | {name}:{function}:{line} - {message}"

# Remove the default stderr sink so we control the format on both outputs
loguru.logger.remove()

# stdout sink — captured by `docker logs` and most log aggregators
loguru.logger.add(sys.stdout, level="INFO", format=LOG_FORMAT, colorize=False)

# Rotating file sink — persistent inside the container (mount /app/logs as a volume)
loguru.logger.add(
    "logs/temporal_atlas_{time}.log",
    rotation="500 MB",
    retention="10 days",
    level="INFO",
    format=LOG_FORMAT,
)

@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Lifecycle manager for startup/shutdown events."""
    # Startup
    loguru.logger.info("Starting The Temporal Atlas NLP API...")
    
    # Initialize services
    try:
        graph_service = get_graph_service()
        await graph_service.initialize()
    except Exception as e:
        loguru.logger.warning(f"Graph service initialization: {e}")
    
    try:
        geo_service = get_geocoding_service()
        await geo_service.initialize()
    except Exception as e:
        loguru.logger.warning(f"Geocoding service initialization: {e}")

    # Preload NER model eagerly — skipped in CI/unit tests (TESTING=1).
    if not os.getenv("TESTING"):
        try:
            import asyncio
            ner_service = get_ner_service()
            loguru.logger.info("Preloading NER model in background thread…")
            loop = asyncio.get_running_loop()
            await loop.run_in_executor(None, ner_service.initialize)
            loguru.logger.info("NER model preloaded — first request will be fast")
        except Exception as e:
            loguru.logger.warning(f"NER preload failed (will load on first request): {e}")

    loguru.logger.info("Services initialized")
    
    yield
    
    # Shutdown
    loguru.logger.info("Shutting down...")
    try:
        graph_service = get_graph_service()
        await graph_service.close()
    except:
        pass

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
    version="0.2.0-alpha",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan
)

# Configurer CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["*"],
    max_age=3600,
)

# Enregistrer les routers
app.include_router(health.router, tags=["Health"])
app.include_router(process_router, prefix="/api/v1", tags=["NLP Pipeline"])
app.include_router(extract_router, prefix="/api/v1", tags=["File Extraction"])
app.include_router(whatif.router, prefix="/api/v1", tags=["What If Engine"])
app.include_router(propagation.router, prefix="/api/v1", tags=["Propagation Engine"])
app.include_router(analytics.router, prefix="/api/v1", tags=["Analytics"])
app.include_router(historical_graph_router, prefix="/api/v1", tags=["Historical Knowledge Graph"])
app.include_router(graph_analysis_router, prefix="/api/v1", tags=["Graph Analysis (DH)"])
app.include_router(timeline_router, prefix="/api/v1", tags=["Timeline"])


@app.get("/", tags=["Root"])
async def root():
    """Page d'accueil de l'API"""
    return {
        "name": "The Temporal Atlas - NLP API",
        "version": "0.2.0-alpha",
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
        "version": "0.2.0-alpha"
    }
