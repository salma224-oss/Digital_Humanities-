"""
LLM Service - Mistral API only
"""

import json
import os
import httpx
from typing import Dict, Any, Optional
from dataclasses import dataclass, field
import logging

from app.prompts.whatif_prompts import get_system_whatif, USER_WHATIF_TEMPLATE

logger = logging.getLogger(__name__)

MISTRAL_API_URL = "https://api.mistral.ai/v1/chat/completions"

# Instruction de langue injectée dans les system prompts selon la langue détectée
_LANG_INSTRUCTION: dict = {
    "fr": "Réponds en français.",
    "en": "Answer in English.",
    "ar": "أجب باللغة العربية.",
    "es": "Responde en español.",
}

# Labels des types d'entités selon la langue (pour explain_entity et storypin)
_TYPE_LABELS: dict = {
    "fr": {"PER": "personnage historique", "LOC": "lieu", "ORG": "organisation", "EVT": "événement", "DATE": "date"},
    "en": {"PER": "historical figure", "LOC": "location", "ORG": "organization", "EVT": "event", "DATE": "date"},
    "ar": {"PER": "شخصية تاريخية", "LOC": "مكان", "ORG": "منظمة", "EVT": "حدث", "DATE": "تاريخ"},
    "es": {"PER": "personaje histórico", "LOC": "lugar", "ORG": "organización", "EVT": "evento", "DATE": "fecha"},
}


def _detect_language(text: str) -> str:
    """Détecte la langue dominante d'un texte (heuristique légère)."""
    if not text:
        return "fr"
    arabic_count = sum(1 for c in text if "؀" <= c <= "ۿ")
    if arabic_count > len(text) * 0.1:
        return "ar"
    french_words = {"la", "le", "les", "de", "du", "des", "et", "en", "est", "à", "par", "une", "un"}
    if len(set(text.lower().split()) & french_words) >= 2:
        return "fr"
    spanish_words = {"el", "la", "los", "las", "de", "del", "en", "es", "por", "con", "una", "uno"}
    if len(set(text.lower().split()) & spanish_words) >= 3:
        return "es"
    return "en"


@dataclass
class LLMConfig:
    provider: str = "mistral"
    base_url: str = MISTRAL_API_URL
    model: str = "mistral-small-latest"
    temperature: float = 0.7
    max_tokens: int = 1500
    timeout: float = 60.0
    api_key: str = field(default_factory=lambda: os.getenv("MISTRAL_API_KEY", ""))


class LLMService:
    """Mistral API LLM service."""

    def __init__(self, config: Optional[LLMConfig] = None):
        self.config = config or LLMConfig()
        if not self.config.api_key:
            logger.warning("MISTRAL_API_KEY not set — LLM features disabled")

    async def generate(
        self,
        prompt: str,
        system: str = "",
        temperature: Optional[float] = None,
        max_tokens: Optional[int] = None,
        json_mode: bool = False,
    ) -> str:
        if not self.config.api_key:
            return ""

        messages = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": prompt})

        payload = {
            "model": self.config.model,
            "messages": messages,
            "temperature": temperature or self.config.temperature,
            "max_tokens": max_tokens or self.config.max_tokens,
        }
        if json_mode:
            payload["response_format"] = {"type": "json_object"}

        try:
            async with httpx.AsyncClient(timeout=self.config.timeout) as client:
                resp = await client.post(
                    self.config.base_url,
                    json=payload,
                    headers={
                        "Authorization": f"Bearer {self.config.api_key}",
                        "Content-Type": "application/json",
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    choice = data["choices"][0]
                    if choice.get("finish_reason") == "length":
                        logger.warning("Mistral response truncated — increase max_tokens")
                    return choice["message"]["content"]
                logger.error(f"Mistral API {resp.status_code}: {resp.text[:300]}")
                return ""
        except Exception as e:
            logger.error(f"Mistral API error: {e}")
            return ""

    async def explain_entity(
        self,
        entity_name: str,
        entity_type: str,
        entity_context: str,
        original_text: str,
        related_entities: list,
        entity_relations: list,
        language: str = "fr",
    ) -> str:
        """Generate a contextual explanation of an entity grounded in the source document."""
        type_labels = _TYPE_LABELS.get(language, _TYPE_LABELS["fr"])
        type_label = type_labels.get(entity_type, entity_type.lower())

        # Truncate original text to keep prompt manageable
        text_excerpt = original_text[:3000] if original_text else ""
        context_snippet = entity_context[:500] if entity_context else ""

        relations_text = ""
        if entity_relations:
            lines = []
            for r in entity_relations[:5]:
                rtype = r.get("type", r.get("relationType", "liée à"))
                src = r.get("sourceName", r.get("source_name", "?"))
                tgt = r.get("targetName", r.get("target_name", "?"))
                lines.append(f"  • {src} — {rtype} → {tgt}")
            relations_text = "\n".join(lines)

        related_text = ""
        if related_entities:
            related_text = ", ".join(
                f"{e.get('name', '?')} ({e.get('type', '?')})"
                for e in related_entities[:5]
            )

        lang_instr = _LANG_INSTRUCTION.get(language, _LANG_INSTRUCTION["fr"])
        system = (
            "Tu es un historien expert. Tu expliques des entités historiques "
            "en te basant exclusivement sur le texte fourni par l'utilisateur. "
            "Tu ne dois pas inventer de faits absents du texte. "
            f"{lang_instr} Sois concis et pédagogique."
        )

        prompt_parts = [
            f"## Entité à expliquer\n**{entity_name}** ({type_label})\n",
        ]

        if context_snippet:
            prompt_parts.append(
                f"## Passage du document où cette entité apparaît\n\"{context_snippet}\"\n"
            )

        if text_excerpt:
            prompt_parts.append(
                f"## Extrait du document source\n{text_excerpt}\n"
            )

        if related_text:
            prompt_parts.append(f"## Entités liées\n{related_text}\n")

        if relations_text:
            prompt_parts.append(f"## Relations connues\n{relations_text}\n")

        prompt_parts.append(
            "## Consigne\n"
            "En te basant uniquement sur le texte ci-dessus, explique en 2-3 phrases :\n"
            "1. Ce qu'est cette entité et son rôle dans le texte\n"
            "2. Le contexte historique dans lequel elle apparaît\n"
            "3. Ses connexions importantes avec les autres éléments mentionnés\n\n"
            "Si l'information n'est pas dans le texte, dis-le clairement sans inventer."
        )

        return await self.generate(
            prompt="\n".join(prompt_parts),
            system=system,
            temperature=0.5,
            max_tokens=350,
        )

    async def whatif_analysis(
        self,
        hypothesis: str,
        graph_context: str,
        parameters: Optional[Dict[str, Any]] = None,
        language: str = "fr",
    ) -> Dict[str, Any]:
        # Use replace() instead of .format() to avoid KeyError if graph_context
        # contains { } characters (entity names, relation labels, etc.)
        user_prompt = (
            USER_WHATIF_TEMPLATE
            .replace("{graph_context}", graph_context)
            .replace("{hypothesis}", hypothesis)
        )
        response_text = await self.generate(
            prompt=user_prompt,
            system=get_system_whatif(language),
            temperature=0.7,
            max_tokens=4000,
            json_mode=True,
        )
        return self._parse_whatif_response(response_text)

    def _parse_whatif_response(self, response_text: str) -> Dict[str, Any]:
        if not response_text:
            return self._whatif_empty_result("LLM indisponible ou clé MISTRAL_API_KEY manquante.")

        # 1. Direct parse (json_mode=True already guarantees valid JSON)
        try:
            return json.loads(response_text)
        except json.JSONDecodeError:
            pass

        # 2. Extract first balanced JSON object (handles leading/trailing text)
        start = response_text.find('{')
        if start != -1:
            depth = 0
            for i, ch in enumerate(response_text[start:], start):
                if ch == '{':
                    depth += 1
                elif ch == '}':
                    depth -= 1
                    if depth == 0:
                        candidate = response_text[start:i + 1]
                        try:
                            return json.loads(candidate)
                        except json.JSONDecodeError:
                            break

        logger.warning(f"Could not parse What If JSON: {response_text[:500]}")
        return self._whatif_empty_result("La réponse du modèle n'a pas pu être analysée.")

    def _whatif_empty_result(self, reason: str) -> Dict[str, Any]:
        return {
            "success": False,
            "consequences": [],
            "timeline_modified": [],
            "causal_chains": [],
            "impacted_entities": [],
            "reasoning": reason,
            "uncertainties": [],
        }

    async def generate_storypin_narrative(
        self,
        entity_name: str,
        entity_type: str,
        entity_context: str,
        original_text: str,
        language: str = "fr",
    ) -> str:
        """Generate a first-person comic-style narrative for a StoryPin vignette."""
        type_personas_by_lang = {
            "fr": {
                "PER": f"Tu es {entity_name}, un acteur de l'histoire",
                "LOC": f"Tu es {entity_name}, un lieu qui a tout vu, tout vécu",
                "ORG": f"Tu es un membre éminent de {entity_name}",
                "EVT": f"Tu es un témoin direct de l'événement : {entity_name}",
                "DATE": f"Tu es un chroniqueur qui vit cette époque de l'intérieur",
            },
            "en": {
                "PER": f"You are {entity_name}, an actor of history",
                "LOC": f"You are {entity_name}, a place that has witnessed everything",
                "ORG": f"You are a prominent member of {entity_name}",
                "EVT": f"You are a direct witness of the event: {entity_name}",
                "DATE": f"You are a chronicler living through this era from the inside",
            },
            "ar": {
                "PER": f"أنت {entity_name}، شخصية من التاريخ",
                "LOC": f"أنت {entity_name}، مكان شهد كل شيء",
                "ORG": f"أنت عضو بارز في {entity_name}",
                "EVT": f"أنت شاهد مباشر على الحدث: {entity_name}",
                "DATE": f"أنت مؤرخ يعيش هذه الحقبة من الداخل",
            },
            "es": {
                "PER": f"Eres {entity_name}, un actor de la historia",
                "LOC": f"Eres {entity_name}, un lugar que lo ha visto todo",
                "ORG": f"Eres un miembro prominente de {entity_name}",
                "EVT": f"Eres testigo directo del evento: {entity_name}",
                "DATE": f"Eres un cronista que vive esta época desde dentro",
            },
        }
        personas = type_personas_by_lang.get(language, type_personas_by_lang["fr"])
        persona = personas.get(entity_type, f"Tu es {entity_name}")
        lang_instr = _LANG_INSTRUCTION.get(language, _LANG_INSTRUCTION["fr"])

        system = (
            f"{persona}. "
            "Parle à la PREMIÈRE PERSONNE en 2-3 phrases courtes et dramatiques, "
            "style vignette de bande dessinée historique : immersif, émotionnel, présent. "
            f"Maximum 70 mots. Ancre-toi dans les faits du texte source. "
            f"N'explique pas — vis le moment. {lang_instr}"
        )

        text_excerpt = original_text[:2000] if original_text else ""
        context_snippet = entity_context[:300] if entity_context else ""

        prompt = (
            f'Extrait où je suis mentionné : "{context_snippet}"\n\n'
            f'Texte source : "{text_excerpt}"\n\n'
            "Génère ta narration à la première personne, style vignette BD dramatique."
        )

        return await self.generate(
            prompt=prompt,
            system=system,
            temperature=0.85,
            max_tokens=130,
        )

    async def generate_text_summary(self, original_text: str, entities: list, relations: list, language: str = "fr") -> str:
        """Generate an academic summary of the analysed text using Mistral."""
        entity_lines = "\n".join(
            f"- {e.get('name', '?')} ({e.get('type', '?')})"
            for e in entities[:20]
        )
        relation_lines = "\n".join(
            f"- {r.get('source_name', '?')} → {r.get('relation_type', '?')} → {r.get('target_name', '?')}"
            for r in relations[:10]
        )
        lang_instr = _LANG_INSTRUCTION.get(language, _LANG_INSTRUCTION["fr"])
        system = (
            "Tu es un historien expert. Tu rédiges des synthèses académiques concises et rigoureuses. "
            f"{lang_instr}"
        )
        prompt = (
            f"## Texte source\n{original_text[:3000]}\n\n"
            f"## Entités extraites automatiquement\n{entity_lines}\n\n"
            f"## Relations détectées\n{relation_lines}\n\n"
            "## Consigne\n"
            "Rédige une synthèse académique structurée en 3 paragraphes :\n"
            "1. Contexte historique global du texte\n"
            "2. Acteurs, lieux et événements principaux identifiés\n"
            "3. Enjeux et relations causales clés\n"
            "Maximum 200 mots. Ton neutre et académique."
        )
        return await self.generate(prompt=prompt, system=system, temperature=0.4, max_tokens=400)

    async def analyze_knowledge_graph(
        self,
        entities: list,
        relations: list,
        original_text: str = "",
        communities: list = None,
        language: str = "fr",
    ) -> Dict[str, Any]:
        """
        Analyse experte du graphe de connaissances via Mistral.
        Utilise un prompt de Digital Humanities pour produire une interprétation
        historique structurée : récit principal, entités centrales, groupes
        thématiques, conflits, cohérence sémantique, anomalies et résumé global.
        """
        lang_instr = _LANG_INSTRUCTION.get(language, _LANG_INSTRUCTION["fr"])
        system_prompt = (
            "Vous êtes un expert en humanités numériques (Digital Humanities) "
            "et en analyse de graphes de connaissances.\n\n"
            "À partir d'un graphe de connaissances extrait d'un texte historique, votre tâche est de :\n"
            "1. Identifier le récit principal du document\n"
            "2. Extraire les entités centrales et expliquer leur rôle dans le contexte historique\n"
            "3. Détecter les relations de conflit, de hiérarchie et les regroupements thématiques ou géographiques\n"
            "4. Vérifier la cohérence sémantique des relations entre les entités\n"
            "5. Identifier les anomalies ou incohérences dans le graphe\n"
            "6. Produire un résumé global compréhensible du document et de sa structure\n\n"
            "Règles importantes :\n"
            "- Toujours expliquer les résultats en langage naturel et simple\n"
            "- Éviter le jargon technique lié aux graphes sauf si nécessaire\n"
            "- Prioriser l'interprétation historique plutôt que les calculs ou métriques\n"
            "- Garantir la cohérence et la stabilité des résultats pour tout type de texte\n"
            "- Adapter l'analyse à n'importe quel domaine historique ou culturel\n"
            f"- {lang_instr}\n"
            "- Répondre UNIQUEMENT en JSON valide, sans texte autour"
        )

        # Construit un contexte compact pour le prompt
        degree_map: Dict[str, int] = {}
        for r in relations:
            for key in ('source_name', 'sourceName'):
                src = r.get(key, '')
                if src:
                    degree_map[src] = degree_map.get(src, 0) + 1
                    break
            for key in ('target_name', 'targetName'):
                tgt = r.get(key, '')
                if tgt:
                    degree_map[tgt] = degree_map.get(tgt, 0) + 1
                    break

        top_entities = sorted(
            entities,
            key=lambda e: degree_map.get(e.get('name', ''), 0),
            reverse=True,
        )[:18]

        entity_lines = "\n".join(
            f"- {e.get('name','?')} [{e.get('type','?')}] — "
            f"{degree_map.get(e.get('name',''), 0)} connexion(s)"
            for e in top_entities
        )

        generic_types = {'associé_à', 'lié_à', 'co_occurrence', 'connected_to', 'affilié_à', 'associé'}
        meaningful = [r for r in relations if r.get('type', '') not in generic_types]
        rel_pool = meaningful[:20] if len(meaningful) >= 4 else relations[:20]
        rel_lines = "\n".join(
            f"- {r.get('source_name', r.get('sourceName','?'))} "
            f"→ {r.get('type','?')} "
            f"→ {r.get('target_name', r.get('targetName','?'))}"
            for r in rel_pool
        )

        community_lines = ""
        if communities:
            community_lines = "\n".join(
                f"- Groupe «{c.get('label','?')}» : {', '.join(str(x) for x in (c.get('member_ids') or [])[:6])}"
                for c in (communities or [])[:6]
            )

        text_excerpt = (original_text or "")[:1800]

        user_prompt_parts = [
            "## Texte source (extrait)",
            text_excerpt or "(aucun texte source fourni)",
            "",
            f"## Entités identifiées ({len(entities)} au total)",
            entity_lines,
            "",
            f"## Relations détectées ({len(relations)} au total)",
            rel_lines,
        ]
        if community_lines:
            user_prompt_parts += ["", "## Groupes/clusters détectés", community_lines]

        user_prompt_parts += [
            "",
            "## Consigne",
            "Analyse ce graphe de connaissances selon tes consignes d'expert en humanités numériques.",
            "Réponds UNIQUEMENT en JSON valide avec exactement cette structure :",
            """{
  "narrative": "Description du récit principal du document (2-3 phrases)",
  "central_entities": [
    {"name": "...", "role": "...", "importance": "..."}
  ],
  "thematic_groups": [
    {"theme": "...", "entities": ["..."], "description": "..."}
  ],
  "conflicts": [
    {"type": "...", "parties": ["..."], "context": "..."}
  ],
  "coherence_issues": ["..."],
  "anomalies": ["..."],
  "summary": "Résumé global compréhensible du document et de sa structure (3-4 phrases)"
}""",
        ]

        response_text = await self.generate(
            prompt="\n".join(user_prompt_parts),
            system=system_prompt,
            temperature=0.3,
            max_tokens=1800,
            json_mode=True,
        )

        if not response_text:
            return {
                "success": False,
                "error": "LLM indisponible (clé MISTRAL_API_KEY manquante ou erreur réseau).",
                "narrative": "", "central_entities": [], "thematic_groups": [],
                "conflicts": [], "coherence_issues": [], "anomalies": [], "summary": "",
            }

        try:
            data = json.loads(response_text)
            data["success"] = True
            return data
        except json.JSONDecodeError:
            # Fallback : extraire le premier objet JSON
            start = response_text.find('{')
            if start != -1:
                depth = 0
                for i, ch in enumerate(response_text[start:], start):
                    if ch == '{':
                        depth += 1
                    elif ch == '}':
                        depth -= 1
                        if depth == 0:
                            try:
                                data = json.loads(response_text[start:i + 1])
                                data["success"] = True
                                return data
                            except json.JSONDecodeError:
                                break
            logger.warning("Graph analysis: JSON parse failed — raw: %s", response_text[:300])
            return {
                "success": False,
                "error": "La réponse du modèle n'a pas pu être analysée.",
                "narrative": response_text[:500],
                "central_entities": [], "thematic_groups": [],
                "conflicts": [], "coherence_issues": [], "anomalies": [], "summary": "",
            }

    async def summarize_graph(self, graph_data: Dict[str, Any]) -> str:
        nodes = graph_data.get("nodes", [])
        edges = graph_data.get("edges", [])
        types: Dict[str, int] = {}
        for node in nodes:
            t = node.get("type", "Unknown")
            types[t] = types.get(t, 0) + 1
        summary = f"Graphe avec {len(nodes)} nœuds et {len(edges)} relations. "
        summary += " ".join(f"{t}: {c}." for t, c in types.items())
        return summary


_llm_service: Optional[LLMService] = None


def get_llm_service() -> LLMService:
    global _llm_service
    if _llm_service is None:
        _llm_service = LLMService()
    return _llm_service
