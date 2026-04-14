"""
LLM Service - Mistral via Ollama
Phase 3: What If Engine and StoryPin narration

Uses Ollama API for local LLM inference (Mistral-7B-Instruct).
"""

import json
import httpx
from typing import Dict, Any, Optional, List
from dataclasses import dataclass
import logging
import re

from app.prompts.whatif_prompts import SYSTEM_WHATIF, USER_WHATIF_TEMPLATE

logger = logging.getLogger(__name__)

OLLAMA_BASE_URL = "http://localhost:11434"
DEFAULT_MODEL = "mistral"


@dataclass
class LLMConfig:
    """Configuration for LLM service."""
    base_url: str = OLLAMA_BASE_URL
    model: str = DEFAULT_MODEL
    temperature: float = 0.7
    max_tokens: int = 1500
    timeout: float = 60.0


class LLMService:
    """
    LLM service using Ollama API.
    
    Supports:
    - Mistral-7B-Instruct
    - What If Engine (counterfactual reasoning)
    - StoryPin narration
    """

    def __init__(self, config: Optional[LLMConfig] = None):
        self.config = config or LLMConfig()
        self._initialized = False

    def initialize(self) -> None:
        """Initialize the LLM service."""
        self._initialized = True
        logger.info(f"LLM service initialized with model: {self.config.model}")

    async def generate(
        self,
        prompt: str,
        system: str = "",
        temperature: Optional[float] = None,
        max_tokens: Optional[int] = None
    ) -> str:
        """
        Generate text using the LLM.
        
        Args:
            prompt: User prompt
            system: System prompt
            temperature: Sampling temperature
            max_tokens: Maximum tokens to generate
            
        Returns:
            Generated text
        """
        if not self._initialized:
            self.initialize()

        temperature = temperature or self.config.temperature
        max_tokens = max_tokens or self.config.max_tokens

        payload = {
            "model": self.config.model,
            "prompt": prompt,
            "system": system,
            "stream": False,
            "options": {
                "temperature": temperature,
                "num_predict": max_tokens,
            }
        }

        try:
            async with httpx.AsyncClient(timeout=self.config.timeout) as client:
                response = await client.post(
                    f"{self.config.base_url}/api/generate",
                    json=payload
                )
                
                if response.status_code == 200:
                    data = response.json()
                    return data.get("response", "")
                else:
                    logger.error(f"Ollama error: {response.status_code} - {response.text}")
                    return self._generate_fallback(prompt, system)
                    
        except httpx.ConnectError:
            logger.warning("Ollama not available, using fallback")
            return self._generate_fallback(prompt, system)
        except Exception as e:
            logger.error(f"LLM error: {e}")
            return self._generate_fallback(prompt, system)

    def _generate_fallback(self, prompt: str, system: str) -> str:
        """Generate a fallback response when LLM is unavailable."""
        return json.dumps({
            "consequences": [
                {
                    "type": "uncertain",
                    "description": "Simulation non disponible (LLM non configuré)",
                    "magnitude": "unknown",
                    "estimation_quantitative": "N/A"
                }
            ],
            "timeline_modifiee": [],
            "chaines_causales": [],
            "raisonnement": "Le service LLM n'est pas disponible. Configurez Ollama pour activer les simulations.",
            "incertitudes": ["LLM non disponible"]
        })

    async def whatif_analysis(
        self,
        hypothesis: str,
        graph_context: str,
        parameters: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """
        What If Engine - Counterfactual analysis.
        
        Args:
            hypothesis: User's "what if" hypothesis
            graph_context: JSON representation of the knowledge graph
            parameters: Optional simulation parameters
            
        Returns:
            JSON with consequences, modified timeline, and reasoning
        """
        # Format prompt
        user_prompt = USER_WHATIF_TEMPLATE.format(
            graph_context=graph_context,
            hypothesis=hypothesis
        )

        # Generate response
        response_text = await self.generate(
            prompt=user_prompt,
            system=SYSTEM_WHATIF,
            temperature=0.7,
            max_tokens=1500
        )

        # Parse JSON response
        return self._parse_whatif_response(response_text)

    def _parse_whatif_response(self, response_text: str) -> Dict[str, Any]:
        """Parse LLM response into structured JSON."""
        # Try to extract JSON from response
        json_match = re.search(r'\{[\s\S]*\}', response_text)
        
        if json_match:
            try:
                return json.loads(json_match.group())
            except json.JSONDecodeError:
                pass

        # Try to parse the whole text as JSON
        try:
            return json.loads(response_text)
        except json.JSONDecodeError:
            pass

        # Return error structure
        return {
            "success": False,
            "error": "Failed to parse LLM response",
            "raw_response": response_text[:500],
            "consequences": [],
            "timeline_modifiee": [],
            "chaines_causales": [],
            "raisonnement": "La reponse n'a pas pu etre analysee.",
            "incertitudes": ["Parse error"]
        }

    async def storypin_narration(
        self,
        character: str,
        character_type: str,
        context: str
    ) -> str:
        """
        Generate StoryPin narration.
        
        Args:
            character: Character name
            character_type: Type (PER, LOC, etc.)
            context: Historical context
            
        Returns:
            Narrative text from the character's perspective
        """
        system = """Tu es un narrateur de romans historiques specialiste.
Tu ecris a la premiere personne, de maniere immersive et emouvante.
Longueur: 2-3 paragraphes."""

        prompt = f"""Personnage: {character}
Type: {character_type}
Contexte historique:
{context}

Ecris une narration immersive a la premiere personne du point de vue de ce personnage."""

        return await self.generate(
            prompt=prompt,
            system=system,
            temperature=0.8,
            max_tokens=500
        )

    async def summarize_graph(self, graph_data: Dict[str, Any]) -> str:
        """Summarize a knowledge graph."""
        nodes = graph_data.get("nodes", [])
        edges = graph_data.get("edges", [])

        summary = f"Graphe avec {len(nodes)} noeuds et {len(edges)} relations. "
        
        types = {}
        for node in nodes:
            t = node.get("type", "Unknown")
            types[t] = types.get(t, 0) + 1

        for t, count in types.items():
            summary += f"{t}: {count}. "

        return summary


# Singleton
_llm_service: Optional[LLMService] = None


def get_llm_service() -> LLMService:
    """Get the singleton LLM service instance."""
    global _llm_service
    if _llm_service is None:
        _llm_service = LLMService()
        _llm_service.initialize()
    return _llm_service
