"""
NER Service - Named Entity Recognition
Phase 2: Uses wikineural-multilingual-ner + spaCy

This service extracts named entities (PER, LOC, ORG, EVT, DATE) from text.
"""

import unicodedata
import torch
from typing import List, Dict, Any, Optional, Tuple
from dataclasses import dataclass
import logging

from app.models.schemas import Entity, EntityType

logger = logging.getLogger(__name__)

# Label mapping from wikineural to our EntityType
WIKINEURAL_LABELS = {
    "B-PER": EntityType.PER,
    "I-PER": EntityType.PER,
    "B-LOC": EntityType.LOC,
    "I-LOC": EntityType.LOC,
    "B-ORG": EntityType.ORG,
    "I-ORG": EntityType.ORG,
}

# spaCy to EntityType mapping
SPACY_LABELS = {
    "PERSON": EntityType.PER,
    "ORG": EntityType.ORG,
    "GPE": EntityType.LOC,
    "LOC": EntityType.LOC,
    "DATE": EntityType.DATE,
    "EVENT": EntityType.EVT,
    "WORK_OF_ART": EntityType.ORG,
    "LAW": EntityType.ORG,
}


@dataclass
class NERConfig:
    """Configuration for NER service."""
    use_wikineural: bool = True
    use_spacy: bool = True
    confidence_threshold: float = 0.5
    max_chunk_length: int = 512


class NERService:
    """
    Named Entity Recognition service.
    
    Uses a combination of:
    - wikineural-multilingual-ner (HuggingFace): multilingual NER
    - spaCy (fr_core_news_lg, en_core_web_trf): post-processing
    
    Supports languages: FR, EN, AR, ES, DE, IT, NL, PL, RU
    """

    def __init__(self, config: Optional[NERConfig] = None):
        self.config = config or NERConfig()
        self.wiki_model = None
        self.wiki_tokenizer = None
        self.spacy_models: Dict[str, Any] = {}
        self._initialized = False

    def initialize(self) -> None:
        """Load and initialize all NER models."""
        if self._initialized:
            return

        logger.info("Initializing NER service...")

        # Load wikineural-multilingual-ner
        if self.config.use_wikineural:
            self._load_wikineural()

        # Load spaCy models
        if self.config.use_spacy:
            self._load_spacy_models()

        self._initialized = True
        logger.info("NER service initialized successfully")

    def _load_wikineural(self) -> None:
        """Load wikineural-multilingual-ner from HuggingFace."""
        try:
            from transformers import AutoModelForTokenClassification, AutoTokenizer
            
            model_name = "Babelscape/wikineural-multilingual-ner"
            logger.info(f"Loading {model_name}...")
            
            self.wiki_tokenizer = AutoTokenizer.from_pretrained(model_name)
            self.wiki_model = AutoModelForTokenClassification.from_pretrained(model_name)
            
            # Set to evaluation mode
            self.wiki_model.eval()
            
            logger.info(f"wikineural loaded successfully")
        except Exception as e:
            logger.warning(f"Failed to load wikineural: {e}. NER will use spaCy only.")
            self.config.use_wikineural = False

    def _load_spacy_models(self) -> None:
        """Load spaCy models for supported languages."""
        spacy_model_map = {
            "fr": "fr_core_news_lg",
            "en": "en_core_web_trf",
        }
        
        for lang, model_name in spacy_model_map.items():
            try:
                import spacy
                logger.info(f"Loading spaCy model: {model_name}...")
                self.spacy_models[lang] = spacy.load(model_name)
                logger.info(f"spaCy {lang} loaded successfully")
            except Exception as e:
                logger.warning(f"Failed to load {model_name}: {e}")

    def detect_language(self, text: str) -> str:
        """Detect the primary language of the text."""
        french_indicators = {"la", "le", "les", "de", "du", "des", "et", "en", "est", "à", "par", "une", "un"}
        arabic_indicators = {"ال", "في", "من", "إلى", "على", "أن", "هذا", "ذلك"}
        
        text_lower = text.lower()
        words = set(text_lower.split())
        
        french_score = len(words & french_indicators)
        
        # Check for Arabic characters
        arabic_count = sum(1 for c in text if '\u0600' <= c <= '\u06FF')
        if arabic_count > len(text) * 0.1:
            return "ar"
        
        if french_score >= 2:
            return "fr"
        
        # Default to English if spaCy model is available
        if "en" in self.spacy_models:
            return "en"
        
        return "fr"

    async def extract_entities(
        self, 
        text: str, 
        language: str = "auto",
        session_id: str = "default"
    ) -> List[Entity]:
        """
        Extract named entities from text.
        
        Args:
            text: Input text
            language: Language code or "auto"
            session_id: Session ID for tracking
            
        Returns:
            List of Entity objects
        """
        if not self._initialized:
            self.initialize()

        # Detect language if auto
        if language == "auto":
            language = self.detect_language(text)
        
        logger.info(f"Processing text ({len(text)} chars) in language: {language}")

        entities: List[Entity] = []

        # Extract using wikineural
        if self.config.use_wikineural and self.wiki_model:
            wiki_entities = await self._extract_wikineural(text)
            entities.extend(wiki_entities)

        # Extract using spaCy
        if language in self.spacy_models:
            spacy_entities = await self._extract_spacy(text, language)
            entities.extend(spacy_entities)

        # Merge and deduplicate
        entities = self._merge_and_deduplicate(entities, text, session_id)

        # Post-process
        entities = self._post_process(entities)

        logger.info(f"Extracted {len(entities)} entities")
        return entities

    async def _extract_wikineural(self, text: str) -> List[Entity]:
        """Extract entities using wikineural-multilingual-ner."""
        if not self.wiki_model or not self.wiki_tokenizer:
            return []

        # Tokenize
        inputs = self.wiki_tokenizer(
            text,
            return_tensors="pt",
            truncation=True,
            max_length=512,
            return_offsets_mapping=True
        )
        
        offset_mapping = inputs.pop("offset_mapping")[0]
        
        # Predict
        with torch.no_grad():
            outputs = self.wiki_model(**inputs)
        
        predictions = torch.argmax(outputs.logits, dim=2)[0]
        
        # Decode predictions
        labels = self.wiki_model.config.id2label
        tokens = inputs.input_ids[0]
        
        entities = []
        current_entity = None
        current_start = 0
        
        for i, (token_id, pred_id) in enumerate(zip(tokens, predictions)):
            label = labels[pred_id.item()]
            
            if token_id.item() in [self.wiki_tokenizer.cls_token_id, 
                                   self.wiki_tokenizer.sep_token_id,
                                   self.wiki_tokenizer.pad_token_id]:
                continue
            
            if label.startswith("B-"):
                if current_entity:
                    entities.append(self._create_entity(current_entity, text, "wikineural"))
                
                entity_type_str = label[2:]
                if entity_type_str in WIKINEURAL_LABELS:
                    current_entity = {
                        "name": self.wiki_tokenizer.decode([token_id]),
                        "type": WIKINEURAL_LABELS[entity_type_str],
                        "start": offset_mapping[i].item() if i < len(offset_mapping) else 0,
                        "confidence": 0.85
                    }
                    
            elif label.startswith("I-") and current_entity:
                entity_type_str = label[2:]
                if entity_type_str in WIKINEURAL_LABELS:
                    current_entity["name"] += " " + self.wiki_tokenizer.decode([token_id])
                    # Don't update confidence for I- tokens
                    
            else:
                if current_entity:
                    entities.append(self._create_entity(current_entity, text, "wikineural"))
                    current_entity = None

        if current_entity:
            entities.append(self._create_entity(current_entity, text, "wikineural"))

        return entities

    async def _extract_spacy(self, text: str, language: str) -> List[Entity]:
        """Extract entities using spaCy."""
        if language not in self.spacy_models:
            return []

        nlp = self.spacy_models[language]
        doc = nlp(text)

        entities = []
        for ent in doc.ents:
            if ent.label_ in SPACY_LABELS:
                entity = self._create_entity({
                    "name": ent.text,
                    "type": SPACY_LABELS[ent.label_],
                    "start": ent.start_char,
                    "end": ent.end_char,
                    "confidence": 0.90
                }, text, "spacy")
                entities.append(entity)

        return entities

    def _create_entity(
        self, 
        data: Dict[str, Any], 
        text: str,
        source: str
    ) -> Entity:
        """Create an Entity object from extracted data."""
        start_pos = data.get("start", 0)
        end_pos = data.get("end", start_pos)
        
        # Get context
        context_start = max(0, start_pos - 30)
        context_end = min(len(text), end_pos + 30)
        context = text[context_start:context_end]
        
        # Normalize name
        normalized = self._normalize(data["name"])
        
        # Try to extract date ISO
        date_iso = None
        if data["type"] == EntityType.DATE or data["type"] == "DATE":
            date_iso = self._parse_date(data["name"])

        return Entity(
            id=f"ent_{hash(normalized)}_{start_pos}",
            name=data["name"].strip(),
            type=data["type"],
            confidence=data.get("confidence", 0.8),
            start_pos=start_pos,
            end_pos=end_pos,
            context=context,
            normalized_name=normalized,
            date_iso=date_iso
        )

    def _merge_and_deduplicate(
        self, 
        entities: List[Entity], 
        text: str,
        session_id: str
    ) -> List[Entity]:
        """Merge entities from different sources and deduplicate."""
        seen: Dict[str, Entity] = {}
        merged: List[Entity] = []
        
        # Sort by start position
        entities.sort(key=lambda e: e.start_pos)
        
        for entity in entities:
            # Create a key for deduplication
            key = f"{entity.normalized_name}_{entity.type}"
            
            if key in seen:
                # Keep the one with higher confidence
                if entity.confidence > seen[key].confidence:
                    seen[key] = entity
            else:
                seen[key] = entity
                merged.append(entity)
        
        # Reassign IDs with session prefix
        for i, entity in enumerate(merged):
            entity.id = f"{session_id}_entity_{i}"
        
        return merged

    def _post_process(self, entities: List[Entity]) -> List[Entity]:
        """Post-process entities: normalize, filter, validate."""
        processed = []
        
        for entity in entities:
            # Skip low confidence
            if entity.confidence < self.config.confidence_threshold:
                continue
            
            # Skip very short names
            if len(entity.name.strip()) < 2:
                continue
            
            # Normalize the name
            entity.normalized_name = self._normalize(entity.name)
            
            processed.append(entity)
        
        return processed

    def _normalize(self, text: str) -> str:
        """Normalize text for comparison."""
        if not text:
            return ""
        
        # Lowercase
        text = text.lower().strip()
        
        # Remove accents
        text = unicodedata.normalize('NFD', text)
        text = ''.join(c for c in text if unicodedata.category(c) != 'Mn')
        
        # Collapse whitespace
        text = ' '.join(text.split())
        
        return text

    def _parse_date(self, date_str: str) -> Optional[str]:
        """Parse a date string to ISO format."""
        import re
        
        # Match year
        year_match = re.search(r'\b(1[0-9]{3}|20[0-2][0-9])\b', date_str)
        if year_match:
            year = year_match.group(1)
            # Check for month
            months = {
                "janvier": "01", "février": "02", "fevrier": "02", "mars": "03",
                "avril": "04", "mai": "05", "juin": "06", "juillet": "07",
                "août": "08", "aout": "08", "septembre": "09", "octobre": "10",
                "novembre": "11", "décembre": "12",
                "january": "01", "february": "02", "march": "03", "april": "04",
                "june": "06", "july": "07", "august": "08", "september": "09",
                "october": "10", "november": "11", "december": "12"
            }
            
            for month_name, month_num in months.items():
                if month_name in date_str.lower():
                    return f"{year}-{month_num}-01"
            
            return f"{year}-01-01"
        
        return None


# Singleton instance
_ner_service: Optional[NERService] = None


def get_ner_service() -> NERService:
    """Get the singleton NER service instance."""
    global _ner_service
    if _ner_service is None:
        _ner_service = NERService()
        _ner_service.initialize()
    return _ner_service
