"""Tests du service de géocodage (cache, dictionnaire historique, API Mapbox/Nominatim)."""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from app.services.geocoding_service import GeocodingService, GeocodingConfig, _normalize_key


def _mock_mapbox_response(lat=48.85, lon=2.35, country="fr"):
    resp = MagicMock()
    resp.status_code = 200
    resp.json.return_value = {
        "features": [{
            "geometry": {"coordinates": [lon, lat]},
            "properties": {
                "context": {
                    "country": {"country_code": country, "country_code_alpha_3": country.upper()}
                },
                "full_address": f"Paris, {country}",
            },
        }]
    }
    return resp


def _mock_nominatim_response(lat="48.85", lon="2.35"):
    resp = MagicMock()
    resp.status_code = 200
    resp.json.return_value = [
        {"lat": lat, "lon": lon, "address": {}, "display_name": "Paris, France"}
    ]
    return resp
from unittest.mock import AsyncMock, MagicMock, patch


@pytest.fixture
def service():
    cfg = GeocodingConfig(
        mapbox_token="test_token",
        mistral_key="test_key",
        use_llm_enrichment=False,
    )
    svc = GeocodingService(cfg)
    svc._initialized = True
    return svc


@pytest.fixture
def service_sans_mapbox():
    cfg = GeocodingConfig(
        mapbox_token="",
        mistral_key="",
        use_llm_enrichment=False,
    )
    svc = GeocodingService(cfg)
    svc._initialized = True
    return svc


class TestNormalizeKey:
    def test_lowercase_strip(self):
        assert _normalize_key("  Paris ") == "paris"

    def test_spaces_collapsed(self):
        assert _normalize_key("Nouvelle   France") == "nouvelle france"


class TestResolveFromDict:
    def test_nom_historique_constantinople(self, service):
        assert "Istanbul" in service._resolve_from_dict("Constantinople")

    def test_nom_historique_lutece(self, service):
        assert "Paris" in service._resolve_from_dict("Lutèce")

    def test_nom_moderne_inchange(self, service):
        assert service._resolve_from_dict("Paris") == "Paris"

    def test_enrich_cache_remplit(self, service):
        assert "constantinople" not in service._enrich_cache
        service._resolve_from_dict("Constantinople")
        assert "constantinople" in service._enrich_cache
        assert "Istanbul" in service._enrich_cache["constantinople"]


class TestGeocode:
    @patch("app.services.geocoding_service.httpx.AsyncClient")
    async def test_cache_hit(self, mock_httpx, service):
        service._cache["paris"] = {"latitude": 48.85, "longitude": 2.35}
        result = await service.geocode("Paris", use_cache=True)
        assert result["latitude"] == 48.85
        mock_httpx.assert_not_called()

    @patch("app.services.geocoding_service.httpx.AsyncClient")
    async def test_mapbox_success(self, mock_client_cls, service):
        mock_client = AsyncMock()
        mock_client_cls.return_value.__aenter__.return_value = mock_client
        mock_client.get = AsyncMock(return_value=_mock_mapbox_response())

        result = await service.geocode("Paris")
        assert result is not None
        assert result["latitude"] == 48.85
        assert result["longitude"] == 2.35
        assert result["country_code"] == "FR"

    @patch("app.services.geocoding_service.httpx.AsyncClient")
    async def test_mapbox_et_nominatim_echouent(self, mock_client_cls, service):
        mock_client = AsyncMock()
        mock_client_cls.return_value.__aenter__.return_value = mock_client
        fail_resp = MagicMock()
        fail_resp.status_code = 500
        mock_client.get = AsyncMock(return_value=fail_resp)

        result = await service.geocode("PARIS_XYZ_99999")
        assert result is None

    async def test_nom_trop_court(self, service):
        assert await service.geocode("X") is None
        assert await service.geocode("") is None

    @patch("app.services.geocoding_service.httpx.AsyncClient")
    async def test_historique_resolu_via_dict(self, mock_client_cls, service):
        mock_client = AsyncMock()
        mock_client_cls.return_value.__aenter__.return_value = mock_client
        mock_client.get = AsyncMock(return_value=_mock_mapbox_response())

        # "Lutèce" devrait être résolu en "Paris, France" via le dict
        result = await service.geocode("Lutèce")
        assert result is not None
        assert result["resolved_name"] == "Paris, France"

    @patch("app.services.geocoding_service.httpx.AsyncClient")
    async def test_nominatim_fallback_sans_mapbox(self, mock_client_cls, service_sans_mapbox):
        mock_client = AsyncMock()
        mock_client_cls.return_value.__aenter__.return_value = mock_client
        mock_client.get = AsyncMock(return_value=_mock_nominatim_response())

        result = await service_sans_mapbox.geocode("Paris")
        assert result is not None
        assert result["latitude"] == 48.85
        assert result["longitude"] == 2.35


class TestGeocodeEntities:
    @pytest.mark.asyncio
    async def test_entites_loc_geocodees(self):
        cfg = GeocodingConfig(mapbox_token="", mistral_key="")
        svc = GeocodingService(cfg)
        svc._initialized = True
        from app.models.schemas import Entity, EntityType
        entities = [
            Entity(id="e1", name="Paris", type=EntityType.LOC,
                   startPos=0, endPos=5, confidence=0.9),
            Entity(id="e2", name="Napoléon", type=EntityType.PER,
                   startPos=0, endPos=8, confidence=0.9),
            Entity(id="e3", name="Lyon", type=EntityType.LOC,
                   startPos=0, endPos=4, confidence=0.9),
        ]
        svc.geocode = AsyncMock(side_effect=[
            {"latitude": 48.85, "longitude": 2.35, "country_code": "fr", "resolved_name": "Paris"},
            {"latitude": 45.76, "longitude": 4.83, "country_code": "fr", "resolved_name": "Lyon"},
        ])
        resultats = await svc.geocode_entities(entities)
        paris = next(e for e in resultats if e.name == "Paris")
        assert paris.latitude == 48.85
        lyon = next(e for e in resultats if e.name == "Lyon")
        assert lyon.latitude == 45.76
        napoleon = next(e for e in resultats if e.name == "Napoléon")
        assert napoleon.latitude is None

    @pytest.mark.asyncio
    async def test_pas_entites_loc(self):
        cfg = GeocodingConfig(mapbox_token="", mistral_key="")
        svc = GeocodingService(cfg)
        svc._initialized = True
        from app.models.schemas import Entity, EntityType
        entities = [
            Entity(id="e1", name="Napoléon", type=EntityType.PER,
                   startPos=0, endPos=8, confidence=0.9),
        ]
        resultats = await svc.geocode_entities(entities)
        assert len(resultats) == 1
        assert resultats[0].latitude is None


class TestMistralEnrichment:
    @pytest.mark.asyncio
    async def test_parse_reponse_valide(self):
        cfg = GeocodingConfig(mapbox_token="test", mistral_key="test", use_llm_enrichment=True)
        svc = GeocodingService(cfg)
        svc._initialized = True
        svc._request_mapbox = AsyncMock(return_value=None)
        svc._request_nominatim = AsyncMock(return_value=None)

        async def mock_mistral(name):
            return "Istanbul, Turkey"
        svc._ask_mistral_geocode = mock_mistral
        result = await svc.geocode("Constantinople")
        assert result is None  # Mapbox et Nominatim mockés retournent None

    @pytest.mark.asyncio
    @patch("app.services.geocoding_service.httpx.AsyncClient")
    async def test_ask_mistral_appelle_api(self, mock_client_cls):
        cfg = GeocodingConfig(mapbox_token="test", mistral_key="real_key")
        svc = GeocodingService(cfg)
        svc._initialized = True
        mock_client = AsyncMock()
        mock_client_cls.return_value.__aenter__.return_value = mock_client
        resp = MagicMock()
        resp.status_code = 200
        resp.json.return_value = {
            "choices": [{"message": {"content": "Istanbul, Turkey"}}]
        }
        mock_client.post = AsyncMock(return_value=resp)

        result = await svc._ask_mistral_geocode("Constantinople")
        assert result == "Istanbul, Turkey"
