"""
Geocoding Service - Nominatim + PostgreSQL Cache
Phase 2: Converts locations to GPS coordinates

Uses OpenStreetMap's Nominatim API with PostgreSQL caching.
Rate limit: 1 request/second (Nominatim requirement)
"""

import asyncio
import httpx
from typing import Dict, Any, Optional, List
from dataclasses import dataclass
import logging
import hashlib

from app.models.schemas import Entity, EntityType

logger = logging.getLogger(__name__)

NOMINATIM_BASE_URL = "https://nominatim.openstreetmap.org/search"
NOMINATIM_RATE_LIMIT = 1.1  # seconds between requests


@dataclass
class GeocodingConfig:
    """Configuration for geocoding service."""
    base_url: str = NOMINATIM_BASE_URL
    rate_limit: float = NOMINATIM_RATE_LIMIT
    timeout: float = 10.0
    cache_ttl: int = 86400 * 30  # 30 days


class GeocodingService:
    """
    Geocoding service using Nominatim (OpenStreetMap).
    
    Features:
    - Automatic rate limiting (1 req/sec)
    - PostgreSQL cache for repeated queries
    - Batch geocoding support
    """

    def __init__(self, config: Optional[GeocodingConfig] = None):
        self.config = config or GeocodingConfig()
        self._last_request_time = 0.0
        self._cache: Dict[str, Dict[str, Any]] = {}
        self._db_pool = None
        self._initialized = False

    async def initialize(self, db_pool=None) -> None:
        """Initialize the geocoding service."""
        if self._initialized:
            return

        logger.info("Initializing Geocoding service...")
        
        self._db_pool = db_pool
        
        # Pre-populate cache from database if available
        if db_pool:
            await self._load_cache_from_db()

        self._initialized = True
        logger.info("Geocoding service initialized")

    async def _load_cache_from_db(self) -> None:
        """Load cached geocoding results from PostgreSQL."""
        if not self._db_pool:
            return

        try:
            async with self._db_pool.acquire() as conn:
                rows = await conn.fetch("""
                    SELECT normalized_name, latitude, longitude, country_code, confidence
                    FROM entities_cache
                    WHERE latitude IS NOT NULL
                    ORDER BY access_count DESC
                    LIMIT 1000
                """)
                
                for row in rows:
                    key = row['normalized_name'].lower()
                    self._cache[key] = {
                        'latitude': float(row['latitude']),
                        'longitude': float(row['longitude']),
                        'country_code': row['country_code'],
                        'confidence': float(row['confidence'])
                    }
                
                logger.info(f"Loaded {len(rows)} geocoding results from cache")
        except Exception as e:
            logger.warning(f"Failed to load cache from DB: {e}")

    async def geocode(self, location_name: str, use_cache: bool = True) -> Optional[Dict[str, Any]]:
        """
        Geocode a single location.
        
        Args:
            location_name: Name of the location
            use_cache: Whether to use cached results
            
        Returns:
            Dict with latitude, longitude, country_code, or None if not found
        """
        if not location_name or len(location_name.strip()) < 2:
            return None

        normalized = location_name.lower().strip()
        
        # Check cache
        if use_cache and normalized in self._cache:
            logger.debug(f"Cache hit: {location_name}")
            return self._cache[normalized]

        # Rate limiting
        await self._rate_limit()

        # Make request
        result = await self._request_nominatim(location_name)

        if result:
            # Update cache
            self._cache[normalized] = result
            
            # Save to database
            await self._save_to_db(normalized, location_name, result)

        return result

    async def geocode_entities(self, entities: List[Entity]) -> List[Entity]:
        """
        Geocode all LOC entities in a list.
        
        Args:
            entities: List of Entity objects
            
        Returns:
            Updated list of entities with latitude/longitude
        """
        for entity in entities:
            if entity.type == EntityType.LOC or entity.type == "LOC":
                result = await self.geocode(entity.name)
                if result:
                    entity.latitude = result.get('latitude')
                    entity.longitude = result.get('longitude')
                    entity.country_code = result.get('country_code')
                    logger.debug(f"Geocoded {entity.name} -> ({entity.latitude}, {entity.longitude})")

        return entities

    async def geocode_batch(self, locations: List[str]) -> Dict[str, Dict[str, Any]]:
        """
        Geocode multiple locations with rate limiting.
        
        Args:
            locations: List of location names
            
        Returns:
            Dict mapping location name to coordinates
        """
        results = {}
        
        for location in locations:
            result = await self.geocode(location)
            if result:
                results[location] = result
            
            # Small delay between requests
            await asyncio.sleep(0.1)
        
        return results

    async def _rate_limit(self) -> None:
        """Enforce rate limiting for Nominatim API."""
        import time
        
        elapsed = time.time() - self._last_request_time
        if elapsed < self.config.rate_limit:
            await asyncio.sleep(self.config.rate_limit - elapsed)
        
        self._last_request_time = time.time()

    async def _request_nominatim(self, location: str) -> Optional[Dict[str, Any]]:
        """Make a request to Nominatim API."""
        headers = {
            "User-Agent": "TheTemporalAtlas/1.0 (PFE Project; Educational Use)"
        }
        
        params = {
            "q": location,
            "format": "json",
            "limit": 1,
            "addressdetails": 1
        }
        
        try:
            async with httpx.AsyncClient(timeout=self.config.timeout) as client:
                response = await client.get(
                    self.config.base_url,
                    params=params,
                    headers=headers
                )
                
                if response.status_code == 200:
                    data = response.json()
                    if data:
                        first_result = data[0]
                        return {
                            "latitude": float(first_result["lat"]),
                            "longitude": float(first_result["lon"]),
                            "country_code": first_result.get("address", {}).get("country_code", "").upper(),
                            "display_name": first_result.get("display_name", ""),
                            "confidence": 0.85
                        }
                elif response.status_code == 429:
                    logger.warning("Nominatim rate limit exceeded")
                    # Wait and retry
                    await asyncio.sleep(5)
                    return await self._request_nominatim(location)
                else:
                    logger.warning(f"Nominatim returned {response.status_code} for {location}")
                    
        except httpx.TimeoutException:
            logger.warning(f"Timeout geocoding {location}")
        except Exception as e:
            logger.error(f"Error geocoding {location}: {e}")
        
        return None

    async def _save_to_db(
        self, 
        normalized: str, 
        original: str,
        result: Dict[str, Any]
    ) -> None:
        """Save geocoding result to PostgreSQL cache."""
        if not self._db_pool:
            return

        try:
            async with self._db_pool.acquire() as conn:
                await conn.execute("""
                    INSERT INTO entities_cache 
                    (entity_name, entity_type, normalized_name, latitude, longitude, 
                     country_code, confidence, source)
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                    ON CONFLICT (normalized_name, entity_type) 
                    DO UPDATE SET
                        latitude = EXCLUDED.latitude,
                        longitude = EXCLUDED.longitude,
                        country_code = EXCLUDED.country_code,
                        confidence = EXCLUDED.confidence,
                        accessed_at = CURRENT_TIMESTAMP,
                        access_count = entities_cache.access_count + 1
                """, original, "LOC", normalized, 
                    result.get("latitude"), result.get("longitude"),
                    result.get("country_code"), result.get("confidence", 0.8),
                    "nominatim")
        except Exception as e:
            logger.warning(f"Failed to save to cache: {e}")

    def clear_cache(self) -> None:
        """Clear the in-memory cache."""
        self._cache.clear()
        logger.info("Geocoding cache cleared")


# Singleton instance
_geocoding_service: Optional[GeocodingService] = None


def get_geocoding_service() -> GeocodingService:
    """Get the singleton geocoding service instance."""
    global _geocoding_service
    if _geocoding_service is None:
        _geocoding_service = GeocodingService()
    return _geocoding_service
