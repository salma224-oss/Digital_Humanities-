# app/routers/__init__.py
"""Routers package for FastAPI routes"""

from app.routers import health, process, whatif, propagation, analytics

__all__ = ["health", "process", "whatif", "propagation", "analytics"]
