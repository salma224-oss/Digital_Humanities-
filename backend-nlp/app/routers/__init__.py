# app/routers/__init__.py
"""Routers package for FastAPI routes"""

from app.routers import health, whatif, propagation, analytics

# Import process router
from app.routers.process import router as process_router

# Re-export for convenience
__all__ = ["health", "process_router", "whatif", "propagation", "analytics"]
