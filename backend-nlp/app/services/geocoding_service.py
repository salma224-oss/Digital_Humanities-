"""
Placeholder Geocoding Service - Phase 2
"""
from typing import Dict, Any, Optional


async def geocode_location(location_name: str, cache: bool = True) -> Optional[Dict[str, Any]]:
    """
    Géocode un lieu en coordonnées GPS via Nominatim.
    """
    return None


async def batch_geocode(locations: List[str]) -> Dict[str, Dict[str, Any]]:
    """
    Géocode plusieurs lieux avec cache.
    """
    return {}
