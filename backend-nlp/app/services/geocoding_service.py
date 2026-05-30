"""
Geocoding Service — Mapbox Geocoding API v6 + LLM historical disambiguation
Phase 2: Converts location entities to GPS coordinates

Pipeline for each location name (optimised for speed):
  1. In-memory cache check (instant)
  2. Static dictionary: known historical → modern name (offline, instant)
  3. Mapbox Geocoding API v6 — primary (fast, 600 req/min)
  4. Mistral LLM — only if Mapbox returned nothing (rare slow path)
  5. Nominatim fallback — last resort (rate-limited 1 req/s)

geocode_entities() resolves all LOC entities in parallel via asyncio.gather.
"""

import os
import asyncio
import httpx
from typing import Dict, Any, Optional, List
from dataclasses import dataclass, field
import logging

from app.models.schemas import Entity, EntityType

logger = logging.getLogger(__name__)

MAPBOX_GEOCODING_URL = "https://api.mapbox.com/search/geocode/v6/forward"
NOMINATIM_BASE_URL   = "https://nominatim.openstreetmap.org/search"
MISTRAL_API_URL      = "https://api.mistral.ai/v1/chat/completions"

# ── Static historical → modern name dictionary ───────────────────────────────
# Avoids LLM calls for the most common historical toponyms.
# Keys are lowercase (no accents stripped — we normalize before lookup).
_HISTORICAL_NAMES: Dict[str, str] = {
    # Ancient cities
    "constantinople":      "Istanbul, Turkey",
    "byzance":             "Istanbul, Turkey",
    "byzantium":           "Istanbul, Turkey",
    "lutèce":              "Paris, France",
    "lutece":              "Paris, France",
    "lutecia":             "Paris, France",
    "carthage":            "Tunis, Tunisia",
    "babylone":            "Hillah, Iraq",
    "babylon":             "Hillah, Iraq",
    "ninive":              "Mosul, Iraq",
    "nineveh":             "Mosul, Iraq",
    "persépolis":          "Shiraz, Iran",
    "persepolis":          "Shiraz, Iran",
    "thèbes":              "Luxor, Egypt",
    "thebes":              "Luxor, Egypt",
    "alexandrie":          "Alexandria, Egypt",
    "antioche":            "Antakya, Turkey",
    "antioch":             "Antakya, Turkey",
    "nicée":               "Iznik, Turkey",
    "nicaea":              "Iznik, Turkey",
    "ephèse":              "Selçuk, Turkey",
    "ephesus":             "Selçuk, Turkey",
    "pompéi":              "Pompeii, Italy",
    "pompei":              "Pompeii, Italy",
    "troie":               "Hisarlik, Turkey",
    "troy":                "Hisarlik, Turkey",
    "carthagène":          "Cartagena, Spain",
    # Medieval kingdoms / regions
    "gaule":               "France",
    "gaul":                "France",
    "francie":             "France",
    "germanie":            "Germany",
    "bourgogne":           "Dijon, France",
    "aquilée":             "Aquileia, Italy",
    "nouvelle-france":     "Quebec, Canada",
    "nouvelle france":     "Quebec, Canada",
    "indes occidentales":  "Caribbean",
    "cathay":              "Beijing, China",
    "cipango":             "Tokyo, Japan",
    "perse":               "Tehran, Iran",
    "mésopotamie":         "Baghdad, Iraq",
    "mesopotamie":         "Baghdad, Iraq",
    "mesopotamia":         "Baghdad, Iraq",
    "asie mineure":        "Ankara, Turkey",
    "asia minor":          "Ankara, Turkey",
    "hispanie":            "Madrid, Spain",
    "hispania":            "Madrid, Spain",
    "lusitanie":           "Lisbon, Portugal",
    "lusitania":           "Lisbon, Portugal",
    "galatia":             "Ankara, Turkey",
    "cappadoce":           "Kayseri, Turkey",
    "cappadocia":          "Kayseri, Turkey",
    "phrygie":             "Afyonkarahisar, Turkey",
    "cilicie":             "Adana, Turkey",
    "syrie":               "Damascus, Syria",
    "pontus":              "Trabzon, Turkey",
    "pont":                "Trabzon, Turkey",
    # Historical French regions / cities
    "aix-la-chapelle":     "Aachen, Germany",
    "ratisbonne":          "Regensburg, Germany",
    "spire":               "Speyer, Germany",
    "mayence":             "Mainz, Germany",
    "trèves":              "Trier, Germany",
    "cologne":             "Cologne, Germany",
    "bâle":                "Basel, Switzerland",
    "bale":                "Basel, Switzerland",
    "genève":              "Geneva, Switzerland",
    "lisbonne":            "Lisbon, Portugal",
    "varsovie":            "Warsaw, Poland",
    "vienne":              "Vienna, Austria",
    "prague":              "Prague, Czech Republic",
    "budapest":            "Budapest, Hungary",
    "bucarest":            "Bucharest, Romania",
    "athènes":             "Athens, Greece",
    "athenes":             "Athens, Greece",
    "thessalonique":       "Thessaloniki, Greece",
    "jérusalem":           "Jerusalem, Israel",
    "jerusalem":           "Jerusalem, Israel",
    "damas":               "Damascus, Syria",
    "bagdad":              "Baghdad, Iraq",
    "le caire":            "Cairo, Egypt",
    "moscou":              "Moscow, Russia",
    "saint-pétersbourg":   "Saint Petersburg, Russia",
    "saint-petersbourg":   "Saint Petersburg, Russia",
    "pékin":               "Beijing, China",
    "pekin":               "Beijing, China",
    "canton":              "Guangzhou, China",
    "nankin":              "Nanjing, China",
    "edo":                 "Tokyo, Japan",
    "calicut":             "Kozhikode, India",
    "goa":                 "Goa, India",
    "pondichéry":          "Puducherry, India",
    "pondichery":          "Puducherry, India",
}


def _normalize_key(name: str) -> str:
    """Lowercase + strip for dictionary lookup."""
    import unicodedata
    text = name.lower().strip()
    return ' '.join(text.split())


@dataclass
class GeocodingConfig:
    mapbox_token: str = field(default_factory=lambda: os.getenv("MAPBOX_ACCESS_TOKEN", ""))
    mistral_key:  str = field(default_factory=lambda: os.getenv("MISTRAL_API_KEY", ""))
    timeout: float = 10.0
    use_llm_enrichment: bool = True


class GeocodingService:
    """
    Geocoding service using Mapbox API v6 as primary, Nominatim as fallback.

    Historical name disambiguation:
      - Static dictionary for common toponyms (instant, offline)
      - Mistral LLM for rare or ambiguous names (async, cached)
    """

    def __init__(self, config: Optional[GeocodingConfig] = None):
        self.config = config or GeocodingConfig()
        self._cache: Dict[str, Dict[str, Any]] = {}
        self._enrich_cache: Dict[str, str] = {}  # original → resolved name
        self._db_pool = None
        self._initialized = False
        self._last_nominatim_time = 0.0

    async def initialize(self, db_pool=None) -> None:
        if self._initialized:
            return
        logger.info("Initializing Geocoding service (Mapbox v6 + LLM enrichment)…")
        self._db_pool = db_pool
        if db_pool:
            await self._load_cache_from_db()
        self._initialized = True
        token_ok = "✓" if self.config.mapbox_token else "✗ (Nominatim fallback)"
        llm_ok   = "✓" if self.config.mistral_key  else "✗ (dict only)"
        logger.info(f"Geocoding ready — Mapbox: {token_ok} | LLM enrichment: {llm_ok}")

    # ── Historical name enrichment ──────────────────────────────────────────

    def _resolve_from_dict(self, name: str) -> str:
        """Check static historical dictionary only (instant, offline, no LLM)."""
        key = _normalize_key(name)
        if key in self._enrich_cache:
            return self._enrich_cache[key]
        resolved = _HISTORICAL_NAMES.get(key, name)
        if resolved != name:
            logger.debug(f"Historical dict: '{name}' → '{resolved}'")
        self._enrich_cache[key] = resolved
        return resolved

    async def _ask_mistral_geocode(self, name: str) -> Optional[str]:
        """Ask Mistral to resolve a historical place name to its modern equivalent."""
        prompt = (
            f"Historical or ambiguous place name: '{name}'\n"
            "Provide the modern geographic equivalent suitable for geocoding. "
            "Answer with ONLY the modern city/place name and country in English, "
            "for example: 'Istanbul, Turkey' or 'Alexandria, Egypt'. "
            "If it is already a well-known modern place, return it unchanged. "
            "One line, no explanation."
        )
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    MISTRAL_API_URL,
                    headers={
                        "Authorization": f"Bearer {self.config.mistral_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "mistral-small-latest",
                        "messages": [{"role": "user", "content": prompt}],
                        "max_tokens": 40,
                        "temperature": 0.0,
                    },
                )
                if resp.status_code == 200:
                    content = resp.json()["choices"][0]["message"]["content"].strip()
                    # Accept only short answers (reject long explanations)
                    if len(content) < 80 and "," in content or len(content) < 40:
                        return content
        except Exception as e:
            logger.debug(f"Mistral enrichment failed for '{name}': {e}")
        return None

    # ── Geocoding ───────────────────────────────────────────────────────────

    async def geocode(self, location_name: str, use_cache: bool = True) -> Optional[Dict[str, Any]]:
        """Geocode a location.

        Order (optimised for speed):
          1. In-memory cache (instant)
          2. Static historical dict → Mapbox v6 (fast, no LLM cost)
          3. If Mapbox fails → Mistral LLM enrichment → Mapbox again (rare slow path)
          4. Nominatim fallback (rate-limited, last resort)
        """
        if not location_name or len(location_name.strip()) < 2:
            return None

        cache_key = _normalize_key(location_name)
        if use_cache and cache_key in self._cache:
            return self._cache[cache_key]

        # Step 1: static dict only (instant, no network)
        resolved = self._resolve_from_dict(location_name)

        # Step 2: Mapbox v6 — primary (fast)
        result = None
        if self.config.mapbox_token:
            result = await self._request_mapbox(resolved)
            if result:
                result["resolved_name"] = resolved

        # Step 3: LLM enrichment only when Mapbox returned nothing (rare)
        if result is None and self.config.use_llm_enrichment and self.config.mistral_key:
            llm_resolved = await self._ask_mistral_geocode(location_name)
            if llm_resolved and llm_resolved.lower() != location_name.lower():
                logger.info(f"LLM enrichment: '{location_name}' → '{llm_resolved}'")
                self._enrich_cache[cache_key] = llm_resolved
                if self.config.mapbox_token:
                    result = await self._request_mapbox(llm_resolved)
                    if result:
                        result["resolved_name"] = llm_resolved

        # Step 4: Nominatim fallback
        if result is None:
            result = await self._request_nominatim(resolved)
            if result is None and resolved != location_name:
                result = await self._request_nominatim(location_name)

        if result:
            self._cache[cache_key] = result
            await self._save_to_db(cache_key, location_name, result)

        return result

    async def geocode_entities(self, entities: List[Entity]) -> List[Entity]:
        """Geocode all LOC entities in parallel."""
        loc_entities = [e for e in entities if e.type == EntityType.LOC or e.type == "LOC"]
        if not loc_entities:
            return entities

        results = await asyncio.gather(
            *[self.geocode(e.name) for e in loc_entities],
            return_exceptions=True,
        )

        for entity, result in zip(loc_entities, results):
            if isinstance(result, dict):
                entity.latitude     = result.get("latitude")
                entity.longitude    = result.get("longitude")
                entity.country_code = result.get("country_code")
                resolved = result.get("resolved_name", entity.name)
                if resolved != entity.name:
                    logger.info(f"Geocoded '{entity.name}' (→ '{resolved}'): "
                                f"({entity.latitude:.4f}, {entity.longitude:.4f})")
                else:
                    logger.debug(f"Geocoded '{entity.name}': ({entity.latitude}, {entity.longitude})")
            elif isinstance(result, Exception):
                logger.warning(f"Geocoding failed for '{entity.name}': {result}")

        return entities

    async def geocode_batch(self, locations: List[str]) -> Dict[str, Dict[str, Any]]:
        """Geocode multiple locations in parallel."""
        raw = await asyncio.gather(
            *[self.geocode(loc) for loc in locations],
            return_exceptions=True,
        )
        return {loc: r for loc, r in zip(locations, raw) if isinstance(r, dict)}

    # ── API requests ────────────────────────────────────────────────────────

    async def _request_mapbox(self, location: str) -> Optional[Dict[str, Any]]:
        """Call Mapbox Geocoding API v6."""
        try:
            async with httpx.AsyncClient(timeout=self.config.timeout) as client:
                resp = await client.get(
                    MAPBOX_GEOCODING_URL,
                    params={
                        "q":            location,
                        "access_token": self.config.mapbox_token,
                        "limit":        1,
                        "language":     "fr,en",
                        "types":        "country,region,place,district,locality",
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    features = data.get("features", [])
                    if features:
                        feat = features[0]
                        coords = feat.get("geometry", {}).get("coordinates", [])
                        if len(coords) >= 2:
                            ctx = feat.get("properties", {}).get("context", {})
                            country_code = (
                                ctx.get("country", {}).get("country_code", "")
                                or feat.get("properties", {}).get("context", {})
                                .get("country", {}).get("country_code_alpha_3", "")
                            )
                            return {
                                "latitude":     coords[1],
                                "longitude":    coords[0],
                                "country_code": country_code.upper() if country_code else "",
                                "display_name": feat.get("properties", {}).get("full_address", location),
                                "confidence":   0.90,
                                "source":       "mapbox_v6",
                            }
                elif resp.status_code == 401:
                    logger.warning("Mapbox token invalid — falling back to Nominatim")
                    self.config.mapbox_token = ""  # disable for this session
        except Exception as e:
            logger.warning(f"Mapbox geocoding failed for '{location}': {e}")
        return None

    async def _request_nominatim(self, location: str) -> Optional[Dict[str, Any]]:
        """Call Nominatim (OpenStreetMap) — rate-limited to 1 req/sec."""
        import time
        elapsed = time.time() - self._last_nominatim_time
        if elapsed < 1.1:
            await asyncio.sleep(1.1 - elapsed)
        self._last_nominatim_time = time.time()

        try:
            async with httpx.AsyncClient(timeout=self.config.timeout) as client:
                resp = await client.get(
                    NOMINATIM_BASE_URL,
                    params={"q": location, "format": "json", "limit": 1, "addressdetails": 1},
                    headers={"User-Agent": "TheTemporalAtlas/1.0 (PFE; Educational)"},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    if data:
                        r = data[0]
                        return {
                            "latitude":     float(r["lat"]),
                            "longitude":    float(r["lon"]),
                            "country_code": r.get("address", {}).get("country_code", "").upper(),
                            "display_name": r.get("display_name", ""),
                            "confidence":   0.75,
                            "source":       "nominatim",
                        }
        except Exception as e:
            logger.warning(f"Nominatim geocoding failed for '{location}': {e}")
        return None

    # ── Cache helpers ───────────────────────────────────────────────────────

    async def _load_cache_from_db(self) -> None:
        if not self._db_pool:
            return
        try:
            async with self._db_pool.acquire() as conn:
                rows = await conn.fetch(
                    "SELECT normalized_name, latitude, longitude, country_code, confidence "
                    "FROM entities_cache WHERE latitude IS NOT NULL "
                    "ORDER BY access_count DESC LIMIT 1000"
                )
                for row in rows:
                    self._cache[row["normalized_name"].lower()] = {
                        "latitude":     float(row["latitude"]),
                        "longitude":    float(row["longitude"]),
                        "country_code": row["country_code"],
                        "confidence":   float(row["confidence"]),
                    }
                logger.info(f"Loaded {len(rows)} geocoding results from DB cache")
        except Exception as e:
            logger.warning(f"Failed to load geocoding cache from DB: {e}")

    async def _save_to_db(self, normalized: str, original: str, result: Dict[str, Any]) -> None:
        if not self._db_pool:
            return
        try:
            async with self._db_pool.acquire() as conn:
                await conn.execute(
                    """INSERT INTO entities_cache
                       (entity_name, entity_type, normalized_name, latitude, longitude,
                        country_code, confidence, source)
                       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                       ON CONFLICT (normalized_name, entity_type) DO UPDATE SET
                         latitude     = EXCLUDED.latitude,
                         longitude    = EXCLUDED.longitude,
                         country_code = EXCLUDED.country_code,
                         confidence   = EXCLUDED.confidence,
                         accessed_at  = CURRENT_TIMESTAMP,
                         access_count = entities_cache.access_count + 1""",
                    original, "LOC", normalized,
                    result.get("latitude"), result.get("longitude"),
                    result.get("country_code"), result.get("confidence", 0.85),
                    result.get("source", "mapbox_v6"),
                )
        except Exception as e:
            logger.debug(f"Failed to save geocoding to DB: {e}")

    def clear_cache(self) -> None:
        self._cache.clear()
        self._enrich_cache.clear()
        logger.info("Geocoding cache cleared")


# Singleton instance
_geocoding_service: Optional[GeocodingService] = None


def get_geocoding_service() -> GeocodingService:
    """Get the singleton geocoding service instance."""
    global _geocoding_service
    if _geocoding_service is None:
        _geocoding_service = GeocodingService()
    return _geocoding_service
