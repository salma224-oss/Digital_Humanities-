"""
Relation Extraction Service - REBEL
Phase 2: Uses Babelscape/rebel-large

This service extracts triplets (subject, relation, object) from text.
"""

import re
import torch
from typing import List, Dict, Any, Optional, Tuple
from dataclasses import dataclass
import logging

from app.models.schemas import Relation

logger = logging.getLogger(__name__)


@dataclass
class RelationConfig:
    """Configuration for relation extraction."""
    model_name: str = "Babelscape/rebel-large"
    max_length: int = 512
    num_beams: int = 3
    confidence_threshold: float = 0.5


class RelationExtractionService:
    """
    Relation extraction service using REBEL.
    
    REBEL (Relation Extraction By Joint Learning) extracts triplets in the format:
    <triplet>subject<relation>object</triplet>
    
    Supports 171 relation types from the Wikidata taxonomy.
    """

    def __init__(self, config: Optional[RelationConfig] = None):
        self.config = config or RelationConfig()
        self.model = None
        self.tokenizer = None
        self._initialized = False

    def initialize(self) -> None:
        """Load and initialize the REBEL model."""
        if self._initialized:
            return

        logger.info("Initializing Relation Extraction service...")

        try:
            from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
            
            logger.info(f"Loading {self.config.model_name}...")
            self.tokenizer = AutoTokenizer.from_pretrained(self.config.model_name)
            self.model = AutoModelForSeq2SeqLM.from_pretrained(self.config.model_name)
            self.model.eval()
            
            logger.info("REBEL loaded successfully")
        except Exception as e:
            logger.error(f"Failed to load REBEL: {e}")
            raise

        self._initialized = True
        logger.info("Relation Extraction service initialized")

    async def extract_relations(
        self, 
        text: str,
        entities: List[Any] = None,
        session_id: str = "default"
    ) -> List[Relation]:
        """
        Extract relations from text using REBEL.
        
        Args:
            text: Input text
            entities: Optional list of entities to filter relations
            session_id: Session ID for tracking
            
        Returns:
            List of Relation objects
        """
        if not self._initialized:
            self.initialize()

        logger.info(f"Extracting relations from text ({len(text)} chars)")

        # Tokenize
        inputs = self.tokenizer(
            text,
            return_tensors="pt",
            padding=True,
            truncation=True,
            max_length=self.config.max_length
        )

        # Generate
        with torch.no_grad():
            outputs = self.model.generate(
                inputs.input_ids,
                attention_mask=inputs.attention_mask,
                max_length=256,
                num_beams=self.config.num_beams,
                early_stopping=True
            )

        # Decode
        decoded = self.tokenizer.batch_decode(outputs, skip_special_tokens=False)[0]

        # Parse triplets
        relations = self._parse_rebel_output(decoded, session_id)

        # Filter by entities if provided
        if entities:
            relations = self._filter_by_entities(relations, entities)

        logger.info(f"Extracted {len(relations)} relations")
        return relations

    def _parse_rebel_output(self, output: str, session_id: str) -> List[Relation]:
        """
        Parse REBEL output format to extract triplets.
        
        Format: <triplet>subject<relation>object</triplet>...
        """
        relations = []
        
        # Extract all triplets
        triplet_pattern = r'<triplet>([^<]+)<relation>([^<]+)</relation>([^<]+)</triplet>'
        matches = re.findall(triplet_pattern, output)
        
        for i, (subject, relation, obj) in enumerate(matches):
            subject = subject.strip()
            relation = relation.strip()
            obj = obj.strip()
            
            # Skip empty or very short elements
            if len(subject) < 2 or len(obj) < 2 or len(relation) < 2:
                continue
            
            relation = Relation(
                id=f"{session_id}_rel_{i}",
                source_name=subject,
                target_name=obj,
                relation_type=relation,
                confidence=0.75,  # REBEL doesn't provide confidence scores
                extraction_method="rebel"
            )
            relations.append(relation)

        # Also try to infer relations from entity co-occurrences
        # (This is a fallback when REBEL doesn't extract anything)
        if not relations:
            logger.debug("No relations from REBEL, using entity co-occurrence")
            relations = self._infer_cooccurrence_relations(session_id, output, entities_count=0)

        return relations

    def _filter_by_entities(
        self, 
        relations: List[Relation], 
        entities: List[Any]
    ) -> List[Relation]:
        """Filter relations to only include those with known entities."""
        entity_names = {e.normalized_name.lower() if hasattr(e, 'normalized_name') else e.name.lower() 
                       for e in entities}
        
        filtered = []
        for rel in relations:
            source_ok = rel.source_name.lower() in entity_names
            target_ok = rel.target_name.lower() in entity_names
            
            # Keep if at least one entity matches
            if source_ok or target_ok:
                filtered.append(rel)
            # Or keep if the relation type is meaningful
            elif self._is_meaningful_relation(rel.relation_type):
                filtered.append(rel)
        
        return filtered

    def _is_meaningful_relation(self, relation_type: str) -> bool:
        """Check if a relation type is meaningful (not generic)."""
        generic_relations = {"mentions", "related_to", "associated_with", "linked_to"}
        return relation_type.lower() not in generic_relations

    def _infer_cooccurrence_relations(
        self, 
        session_id: str, 
        text: str,
        entities_count: int
    ) -> List[Relation]:
        """
        Infer simple co-occurrence relations as fallback.
        
        When REBEL doesn't extract relations, we can create simple
        "contemporary_with" or "related_to" relations between entities.
        """
        # This is a simple fallback - in production, we'd use the entities list
        return []

    def get_relation_types(self) -> List[str]:
        """Get the list of supported relation types from REBEL."""
        # REBEL uses Wikidata relation types
        # Common ones include:
        return [
            "P17",  # country
            "P27",  # country of citizenship
            "P35",  # head of state
            "P37",  # official language
            "P47",  # shares border with
            "P103", # native language
            "P131", # located in administrative territorial entity
            "P137", # operator
            "P150", # contains administrative territorial entity
            "P159", # headquarters location
            "P276", # location
            "P361", # part of
            "P407", # language of work or name
            "P495", # country of origin
            "P569", # date of birth
            "P570", # date of death
            "P607", # conflict
            "P119", # place of birth
            "P20",  # place of death
            "P530", # diplomatic relation
            "P1412", # languages spoken
            "P106", # occupation
            "P178", # developer
            "P175", # performer
            "P241", # military branch
            "P1050", # month of the year
        ]


# Singleton instance
_relation_service: Optional[RelationExtractionService] = None


def get_relation_service() -> RelationExtractionService:
    """Get the singleton relation extraction service instance."""
    global _relation_service
    if _relation_service is None:
        _relation_service = RelationExtractionService()
        _relation_service.initialize()
    return _relation_service
