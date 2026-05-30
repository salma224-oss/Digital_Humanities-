"""Pytest configuration — fast unit tests without NER preload."""

import os

# Must be set before app.main is imported
os.environ.setdefault("TESTING", "1")
os.environ.setdefault("NEO4J_URI", "bolt://127.0.0.1:19999")  # unreachable → fallback mode
