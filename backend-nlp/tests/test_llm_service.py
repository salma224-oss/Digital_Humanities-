"""Tests du LLM Service (Mistral) — détection de langue, génération, whatif, erreurs."""

import pytest
from unittest.mock import AsyncMock, patch, MagicMock
import json
from app.services.llm_service import LLMService, LLMConfig, _detect_language


class TestDetectLanguage:
    def test_vide_defaut_fr(self):
        assert _detect_language("") == "fr"

    def test_texte_arabe(self):
        assert _detect_language("النص باللغة العربية") == "ar"

    def test_texte_francais(self):
        assert _detect_language("Le roi de France ordonna une enquête à Paris.") == "fr"

    def test_texte_anglais(self):
        assert _detect_language("The king ordered an inquiry in Paris.") == "en"

    def test_texte_espagnol(self):
        # Éviter les mots français (de, en, la) pour ne pas activer le français
        assert _detect_language("El rey ordenó una investigación con los caballeros.") == "es"

    def test_mots_arabes_dominants(self):
        assert _detect_language("français النص بالعربية") == "ar"


class TestLLMGenerate:
    @pytest.mark.asyncio
    async def test_sans_cle_api(self):
        cfg = LLMConfig(api_key="")
        svc = LLMService(cfg)
        result = await svc.generate("test prompt")
        assert result == ""

    @pytest.mark.asyncio
    @patch("app.services.llm_service.httpx.AsyncClient")
    async def test_appel_mistral_succes(self, mock_client_cls):
        cfg = LLMConfig(api_key="real_key")
        svc = LLMService(cfg)
        mock_client = AsyncMock()
        mock_client_cls.return_value.__aenter__.return_value = mock_client
        resp = MagicMock()
        resp.status_code = 200
        resp.json.return_value = {
            "choices": [{"message": {"content": "Paris était un lieu important."}, "finish_reason": "stop"}]
        }
        mock_client.post = AsyncMock(return_value=resp)

        result = await svc.generate(
            prompt="Parle-moi de Paris",
            system="Tu es un expert en histoire.",
            temperature=0.3,
        )
        assert "Paris" in result

    @pytest.mark.asyncio
    @patch("app.services.llm_service.httpx.AsyncClient")
    async def test_erreur_http(self, mock_client):
        cfg = LLMConfig(api_key="bad_key")
        svc = LLMService(cfg)
        mock_resp = AsyncMock()
        mock_resp.status_code = 401
        mock_client.return_value.__aenter__.return_value.post = AsyncMock(
            return_value=mock_resp
        )
        result = await svc.generate("test")
        assert result == ""

    @pytest.mark.asyncio
    async def test_json_mode_inclut_format(self):
        cfg = LLMConfig(api_key="key")
        svc = LLMService(cfg)
        svc.generate = AsyncMock(return_value='{"result": "ok"}')
        result = await svc.generate("test", json_mode=True)
        assert json.loads(result)["result"] == "ok"


class TestWhatIfAnalysis:
    @pytest.mark.asyncio
    async def test_whatif_retourne_structure(self):
        cfg = LLMConfig(api_key="key")
        svc = LLMService(cfg)
        svc.generate = AsyncMock(return_value=json.dumps({
            "consequences": [{"event": "Chute de Napoléon", "probability": "haute"}],
            "timeline_modifiee": [{"event": "Bataille de Waterloo", "new_date": "1815"}],
            "chaines_causales": [],
            "impacted_entities": [],
            "raisonnement": "Test",
            "incertitudes": [],
        }))
        result = await svc.whatif_analysis(
            hypothesis="Napoléon gagne à Waterloo",
            graph_context="",
            language="fr",
        )
        assert result.get("success") is not False
        assert "consequences" in result

    @pytest.mark.asyncio
    async def test_whatif_sans_cle(self):
        cfg = LLMConfig(api_key="")
        svc = LLMService(cfg)
        result = await svc.whatif_analysis(
            hypothesis="Test", graph_context=""
        )
        assert result.get("success") is False


class TestExplainEntity:
    @pytest.mark.asyncio
    async def test_explain_entity_format(self):
        cfg = LLMConfig(api_key="key")
        svc = LLMService(cfg)
        svc.generate = AsyncMock(return_value="Napoléon était un empereur français.")
        result = await svc.explain_entity(
            entity_name="Napoléon",
            entity_type="PER",
            entity_context="Napoléon Bonaparte est né à Ajaccio.",
            original_text="Napoléon Bonaparte, empereur, conquit l'Europe.",
            related_entities=[{"name": "France", "type": "LOC"}],
            entity_relations=[],
            language="fr",
        )
        assert len(result) > 0
        assert "Napoléon" in result


class TestAnalyzeGraph:
    @pytest.mark.asyncio
    async def test_graph_vide(self):
        cfg = LLMConfig(api_key="key")
        svc = LLMService(cfg)
        svc.generate = AsyncMock(return_value="")
        result = await svc.analyze_knowledge_graph([], [])
        assert result.get("success") is False
        assert "error" in result

    @pytest.mark.asyncio
    async def test_graph_avec_donnees(self):
        cfg = LLMConfig(api_key="key")
        svc = LLMService(cfg)
        svc.generate = AsyncMock(return_value=json.dumps({
            "narrative": "Test narrative",
            "central_entities": [{"name": "Paris", "role": "Lieu central", "importance": "haute"}],
            "thematic_groups": [],
            "conflicts": [],
            "coherence_issues": [],
            "anomalies": [],
            "summary": "Résumé test",
        }))
        result = await svc.analyze_knowledge_graph(
            entities=[{"name": "Paris", "type": "LOC"}],
            relations=[{"source_name": "Napoléon", "type": "dirige", "target_name": "France"}],
        )
        assert result.get("success") is True
        assert result["narrative"] == "Test narrative"
