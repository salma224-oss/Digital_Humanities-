"""
NER Service - Named Entity Recognition
Phase 2: French NER — CamemBERT (default) or WikiNEural or GLiNER or local XLM-R

Backend selection via env var NER_BACKEND:
- "camembert" (default): Jean-Baptiste/camembert-ner-with-dates — CamemBERT fine-tuned on
  French WikiNER with PER, LOC, ORG, MISC, DATE support. Best French quality + native DATE.
- "wikineural_hf": Babelscape/wikineural-multilingual-ner — 9 languages, PER/LOC/ORG/MISC.
- "gliner": zero-shot GLiNER multilingual — flexible labels but lower recall.
- "custom": fine-tuned XLM-RoBERTa from app/models/ner_model (local path).
"""

import os
import sys
import asyncio
import threading
import unicodedata
import re
from pathlib import Path
import torch
from typing import List, Dict, Any, Optional, Tuple
from dataclasses import dataclass
import logging

from app.models.schemas import Entity, EntityType

logger = logging.getLogger(__name__)

# Backend selection: gliner (default) or custom (XLM-R fine-tuned)
NER_BACKEND = os.getenv("NER_BACKEND", "ontonotes").lower()

# Maps the bare entity type (after stripping B-/I- prefix) to EntityType.
# _extract_wikineural does label[2:] to get "PER", "LOC", "ORG", "DATE", "EVT" before lookup.
WIKINEURAL_LABELS = {
    "PER": EntityType.PER,
    "LOC": EntityType.LOC,
    "ORG": EntityType.ORG,
    "DATE": EntityType.DATE,
    "EVT": EntityType.EVT,
    "MISC": EntityType.ORG,  # Miscellaneous → treat as org
}

# GLiNER returns lowercase descriptive labels — map them to our EntityType enum.
# Multiple labels per type improve zero-shot recall for historical French text.
GLINER_LABELS = {
    # Persons — multiple angles so GLiNER finds kings, generals, revolutionaries, etc.
    "person": EntityType.PER,
    "historical figure": EntityType.PER,
    "king": EntityType.PER,
    "political leader": EntityType.PER,
    "military commander": EntityType.PER,
    # Locations — explicit country/city labels reduce ORG misclassification
    "location": EntityType.LOC,
    "country": EntityType.LOC,
    "city": EntityType.LOC,
    # Organizations / institutions
    "organization": EntityType.ORG,
    "institution": EntityType.ORG,
    # Events
    "historical event": EntityType.EVT,
    "epidemic": EntityType.EVT,
    # Dates
    "date": EntityType.DATE,
}

# Labels passed to GLiNER's predict_entities()
GLINER_PROMPT_LABELS = list(GLINER_LABELS.keys())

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
    backend: str = NER_BACKEND  # "ontonotes" | "wikineural_hf" | "gliner" | "custom"
    use_wikineural: bool = True  # used only for backend="custom" (local XLM-R path)
    use_spacy: bool = False
    confidence_threshold: float = 0.70  # pipeline scores — filter noise below 0.70
    max_chunk_length: int = 512

    # OntoNotes5 XLM-RoBERTa-large — 18 types incl. EVENT + DATE, multilingual FR/EN/AR
    ontonotes_model: str = "asahi417/tner-xlm-roberta-large-ontonotes5"

    # WikiNEural HuggingFace model (backend="wikineural_hf")
    wikineural_hf_model: str = "Babelscape/wikineural-multilingual-ner"

    # GLiNER settings
    gliner_model_name: str = "urchade/gliner_multi-v2.1"
    gliner_threshold: float = 0.20

    hierarchical_mode: bool = True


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
        self.ontonotes_pipeline = None   # backend="ontonotes"
        self.wiki_model = None           # backend="wikineural_hf" or "custom"
        self.wiki_tokenizer = None
        self.gliner_model = None         # backend="gliner"
        self.spacy_models: Dict[str, Any] = {}
        self._initialized = False
        self._init_lock = threading.Lock()  # prevents double-loading when two threads race

    def initialize(self) -> None:
        """Load and initialize NER models based on selected backend.

        Backends:
        - "ontonotes" (default): asahi417/tner-xlm-roberta-large-ontonotes5 — 18 entity types
          including EVENT and DATE, multilingual (FR/EN/AR via XLM-RoBERTa base).
        - "wikineural_hf": Babelscape/wikineural-multilingual-ner — 9 languages, PER/LOC/ORG/MISC.
        - "gliner": GLiNER zero-shot multilingual model.
        - "custom": Fine-tuned XLM-R from app/models/ner_model (local path).

        Rule-based extractors always run as supplements regardless of backend.
        Thread-safe: uses a lock so concurrent callers don't double-load the model.
        """
        # Fast path (no lock needed when already done)
        if self._initialized:
            return
        # Slow path — acquire lock so only one thread does the actual load
        with self._init_lock:
            if self._initialized:  # re-check inside lock
                return

        logger.info(f"Initializing NER service — backend: {self.config.backend}")

        if self.config.backend == "ontonotes":
            logger.info(f"→ Using OntoNotes5 model: {self.config.ontonotes_model}")
            self._load_ontonotes()
        elif self.config.backend == "wikineural_hf":
            logger.info(f"→ Using WikiNEural HF model: {self.config.wikineural_hf_model}")
            self._load_wikineural(self.config.wikineural_hf_model)
        elif self.config.backend == "gliner":
            logger.info("→ Using GLiNER zero-shot model.")
            self._load_gliner()
        else:
            # Legacy custom XLM-R backend (local path)
            logger.info("→ Using custom XLM-R from app/models/ner_model.")
            if self.config.use_wikineural:
                self._load_wikineural()

        if self.config.use_spacy:
            self._load_spacy_models()

        self._initialized = True
        logger.info("NER service initialized successfully")

    # OntoNotes5 label → our EntityType (18 types → 5)
    _ONTONOTES_MAP = {
        "person":           "PER",
        "organization":     "ORG",
        "group":            "ORG",   # NORP: nationalities, religions, political groups
        "law":              "ORG",
        "product":          "ORG",
        "location":         "LOC",
        "geopolitical area": "LOC",  # GPE: countries, cities, states
        "facility":         "LOC",   # airports, buildings, bridges
        "event":            "EVT",
        "date":             "DATE",
        "time":             "DATE",
        # cardinal_number, ordinal_number, money, percent, quantity,
        # language, work_of_art → ignored (not historical entities)
    }

    def _load_ontonotes(self) -> None:
        """Load the OntoNotes5 XLM-RoBERTa NER pipeline.

        Uses XLMRobertaTokenizer (slow) + aggregation_strategy="simple" to
        reconstruct multi-token entity spans automatically.
        """
        try:
            import os
            os.environ.setdefault("TF_ENABLE_ONEDNN_OPTS", "0")
            import torch
            # Use all available CPU cores for faster inference (default is often 4)
            n_cpus = os.cpu_count() or 4
            torch.set_num_threads(n_cpus)
            torch.set_num_interop_threads(max(1, n_cpus // 2))
            logger.info(f"PyTorch CPU threads: {n_cpus} intra / {max(1, n_cpus // 2)} inter")
            from transformers import (
                XLMRobertaTokenizer,
                AutoModelForTokenClassification,
                pipeline as hf_pipeline,
            )
            logger.info(f"Loading OntoNotes5 model: {self.config.ontonotes_model} ...")
            tok = XLMRobertaTokenizer.from_pretrained(self.config.ontonotes_model)
            model = AutoModelForTokenClassification.from_pretrained(self.config.ontonotes_model)
            model.eval()
            self.ontonotes_pipeline = hf_pipeline(
                "token-classification",
                model=model,
                tokenizer=tok,
                aggregation_strategy="simple",
            )
            logger.info("OntoNotes5 pipeline loaded successfully")
        except Exception as e:
            logger.error(f"Failed to load OntoNotes5 model: {e}")
            self.ontonotes_pipeline = None

    # Trailing French prepositions that the slow tokenizer appends to PER spans
    _PER_TRAILING_PREP = re.compile(
        r'\s+(?:de|d\'|du|des|la|le|les|l\'|en|et|ou|à|au|aux|von|van|of|the)$',
        re.IGNORECASE,
    )

    async def _extract_ontonotes(self, text: str) -> List[Entity]:
        """Extract entities with the OntoNotes5 pipeline.

        The slow XLMRobertaTokenizer returns start=None / end=None — we use
        pred["word"] for the name and locate it in the chunk via str.find()
        to reconstruct character positions.

        Adjacent same-type spans with a gap ≤ 2 chars are merged so that
        sub-word fragments ("Av"+"ignon" → "Avignon") and hyphen-split
        names ("Raimond de Saint"+"Gilles" → "Raimond de Saint-Gilles")
        are recovered correctly.  Fragment filters are applied AFTER merging.
        """
        if not self.ontonotes_pipeline:
            return []

        chunks = self._split_into_chunks(text, max_chars=1600)
        all_entities: List[Entity] = []

        loop = asyncio.get_running_loop()
        for chunk_text, char_offset in chunks:
            search_from = 0
            try:
                # CPU inference is blocking — run in thread pool so event loop stays free.
                predictions = await loop.run_in_executor(None, self.ontonotes_pipeline, chunk_text)
            except Exception as e:
                logger.warning(f"OntoNotes chunk failed: {e}")
                continue

            # Step 1: Map each prediction to a raw span with character positions.
            # Fragment filters are deferred until after the merge step so that
            # sub-word pieces ("Av"+"ignon") survive long enough to be combined.
            # Use a lowered collection threshold (0.40) for fragments — the full
            # confidence_threshold is re-applied after merging so the merged
            # "Avignon" (max score ~0.99) passes even if "ignon" alone scores 0.62.
            FRAG_THRESHOLD = 0.40
            raw_spans: List[Dict[str, Any]] = []
            for pred in predictions:
                onto_label = pred["entity_group"].lower()
                type_key = self._ONTONOTES_MAP.get(onto_label)
                if not type_key:
                    continue

                score = float(pred["score"])
                if score < FRAG_THRESHOLD:
                    continue

                name = pred["word"].replace("▁", " ").strip()

                raw_start = pred.get("start")
                raw_end   = pred.get("end")
                if raw_start is not None and raw_end is not None:
                    start_local = raw_start
                    end_local   = raw_end
                    name = chunk_text[raw_start:raw_end].strip() or name
                else:
                    idx = chunk_text.find(name, search_from)
                    if idx == -1:
                        idx = chunk_text.lower().find(name.lower(), search_from)
                    start_local = max(idx, 0)
                    end_local   = start_local + len(name)
                    search_from = end_local

                raw_spans.append({
                    "name":  name,
                    "type":  type_key,
                    "start": start_local,
                    "end":   end_local,
                    "score": score,
                })

            # Step 2: Merge adjacent same-type spans (gap ≤ 2 chars).
            # Handles sub-word splits ("Av"+"ignon" → "Avignon") and
            # hyphen-broken proper nouns ("Raimond de Saint"+"Gilles").
            raw_spans.sort(key=lambda s: s["start"])
            merged: List[Dict[str, Any]] = []
            for span in raw_spans:
                if merged and merged[-1]["type"] == span["type"]:
                    gap = span["start"] - merged[-1]["end"]
                    if gap <= 2:
                        merged[-1]["end"]   = span["end"]
                        merged[-1]["name"]  = chunk_text[merged[-1]["start"]:merged[-1]["end"]].strip()
                        merged[-1]["score"] = max(merged[-1]["score"], span["score"])
                        continue
                merged.append(span)

            # Step 3: Quality filters and entity creation.
            for span in merged:
                # Apply the real confidence threshold here (after merging).
                # The merged span's score is the MAX of all constituent fragments,
                # so "Av"(0.99)+"ignon"(0.62) → "Avignon" score=0.99 passes 0.70.
                if span["score"] < self.config.confidence_threshold:
                    continue

                name     = span["name"]
                type_key = span["type"]

                if type_key == "PER":
                    name = self._PER_TRAILING_PREP.sub("", name).strip()

                if len(name) < 3:
                    continue
                if name[0].islower() and len(name) <= 6 and " " not in name:
                    continue

                entity_type  = EntityType(type_key)
                start_global = span["start"] + char_offset
                end_global   = span["end"]   + char_offset

                all_entities.append(self._create_entity({
                    "name":       name,
                    "type":       entity_type,
                    "start":      start_global,
                    "end":        end_global,
                    "confidence": span["score"],
                }, text, "ontonotes"))

        return all_entities

    def _load_gliner(self) -> None:
        """Load the GLiNER zero-shot NER model."""
        try:
            from gliner import GLiNER
            logger.info(f"Loading GLiNER model: {self.config.gliner_model_name}...")
            self.gliner_model = GLiNER.from_pretrained(self.config.gliner_model_name)
            logger.info("GLiNER loaded successfully")
        except Exception as e:
            logger.error(f"Failed to load GLiNER: {e}. Falling back to spaCy.")
            self.gliner_model = None
            self.config.use_spacy = True
            self._load_spacy_models()

    def _load_wikineural(self, model_name: Optional[str] = None) -> None:
        """Load an XLM-RoBERTa token-classification NER model.

        Args:
            model_name: HuggingFace model ID or local path.
                        Defaults to app/models/ner_model (legacy custom backend).
        """
        try:
            from transformers import AutoModelForTokenClassification, AutoTokenizer, pipeline

            if model_name is None:
                model_path = Path(__file__).parent.parent / "models" / "ner_model"
                model_name = str(model_path)

            logger.info(f"Loading NER model: {model_name} ...")
            self.wiki_tokenizer = AutoTokenizer.from_pretrained(model_name)
            self.wiki_model = AutoModelForTokenClassification.from_pretrained(model_name)
            self.wiki_model.eval()
            logger.info("NER model loaded successfully")
        except Exception as e:
            logger.warning(f"Failed to load NER model ({model_name}): {e}. Falling back to rule-based.")
            self.config.use_wikineural = False

    def _load_spacy_models(self) -> None:
        """Load spaCy models for supported languages."""
        spacy_model_map = {
            "fr": "fr_core_news_lg",
            "en": "en_core_web_sm",  # Use smaller model instead of trf
        }

        for lang, model_name in spacy_model_map.items():
            try:
                import spacy
                logger.info(f"Loading spaCy model: {model_name}...")
                self.spacy_models[lang] = spacy.load(model_name)
                logger.info(f"spaCy {lang} loaded successfully")
            except Exception as e:
                logger.warning(f"Failed to load {model_name}: {e}. NER will use fallback methods only.")
                # Try to download/install the model
                try:
                    logger.info(f"Attempting to download {model_name}...")
                    import subprocess
                    result = subprocess.run([sys.executable, "-m", "spacy", "download", model_name],
                                          capture_output=True, text=True, timeout=60)
                    if result.returncode == 0:
                        logger.info(f"Downloaded {model_name}, retrying load...")
                        self.spacy_models[lang] = spacy.load(model_name)
                        logger.info(f"spaCy {lang} loaded successfully after download")
                    else:
                        logger.warning(f"Failed to download {model_name}: {result.stderr}")
                except Exception as download_error:
                    logger.warning(f"Failed to download {model_name}: {download_error}")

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
            # Run blocking model load in a thread so the event loop stays free.
            loop = asyncio.get_running_loop()
            await loop.run_in_executor(None, self.initialize)

        # Detect language if auto
        if language == "auto":
            language = self.detect_language(text)
        
        logger.info(f"Processing text ({len(text)} chars) in language: {language}")

        entities: List[Entity] = []

        if self.config.hierarchical_mode:
            # ===== HIERARCHICAL MODE: Primary → Secondary → Fallback =====
            logger.info(f"Using hierarchical NER mode (backend={self.config.backend})")

            # PRIMARY MODEL: depends on backend selection
            primary_entities: List[Entity] = []
            if self.config.backend == "ontonotes" and self.ontonotes_pipeline:
                try:
                    logger.info("🔸 Running OntoNotes5 XLM-RoBERTa NER")
                    primary_entities = await self._extract_ontonotes(text)
                    logger.info(f"✅ OntoNotes5 found {len(primary_entities)} entities")
                    entities.extend(primary_entities)
                except Exception as e:
                    logger.warning(f"❌ OntoNotes5 failed: {e}")
            elif self.config.backend in ("wikineural_hf", "custom") and self.wiki_model:
                label = "WikiNEural-HF" if self.config.backend == "wikineural_hf" else "custom XLM-R"
                try:
                    logger.info(f"🔸 Running {label} NER model")
                    primary_entities = await self._extract_wikineural(text)
                    logger.info(f"✅ {label} found {len(primary_entities)} entities")
                    entities.extend(primary_entities)
                except Exception as e:
                    logger.warning(f"❌ {label} NER model failed: {e}")
            elif self.config.backend == "gliner" and self.gliner_model:
                try:
                    logger.info("🔸 Running GLiNER zero-shot NER")
                    primary_entities = await self._extract_gliner(text)
                    logger.info(f"✅ GLiNER found {len(primary_entities)} entities")
                    entities.extend(primary_entities)
                except Exception as e:
                    logger.warning(f"❌ GLiNER failed: {e}")

            # SECONDARY MODEL: spaCy (only if primary found nothing)
            if not primary_entities and language in self.spacy_models:
                try:
                    logger.info("🔸 Primary model found no entities, using secondary spaCy model")
                    spacy_entities = await self._extract_spacy(text, language)
                    logger.info(f"✅ Secondary spaCy model found {len(spacy_entities)} entities")
                    entities.extend(spacy_entities)
                except Exception as e:
                    logger.warning(f"❌ Secondary spaCy model failed: {e}")

            # TERTIARY: Rule-based fallback (only when primary model found nothing)
            if not entities:
                logger.info("No entities from models, using rule-based fallback")
                entities = self._extract_rule_based(text, session_id)

        else:
            # ===== PARALLEL MODE: All models simultaneously =====
            logger.info("Using parallel NER mode")

            # Extract using all available models
            if self.config.use_wikineural and self.wiki_model:
                wiki_entities = await self._extract_wikineural(text)
                entities.extend(wiki_entities)

            if language in self.spacy_models:
                spacy_entities = await self._extract_spacy(text, language)
                entities.extend(spacy_entities)

            # Merge and deduplicate
            entities = self._merge_and_deduplicate(entities, text, session_id)

        # SUPPLEMENT: rule-based extractors always run alongside the primary model
        # — dates: model misses standalone years (DATE F1~0.50)
        # — events: model has no EVT training; keyword regex fills the gap
        # — persons: titled historical figures ("Le roi X", "le pape Y") sometimes missed by GLiNER
        entities.extend(self._extract_rule_based_dates(text, session_id))
        entities.extend(self._extract_rule_based_events(text, session_id))
        entities.extend(self._extract_rule_based_persons(text, session_id))

        # Post-process: clean, reclassify (ORG→EVT, LOC→ORG), deduplicate
        entities = self._post_process(entities)

        logger.info(f"🎯 Final result: {len(entities)} entities extracted")

        logger.info(f"Extracted {len(entities)} entities")
        return entities

    def _split_into_chunks(self, text: str, max_chars: int = 1800) -> List[Tuple[str, int]]:
        """
        Split text into sentence-boundary chunks ≤ max_chars, returning (chunk, char_offset) pairs.
        1800 chars ≈ 400 XLM-R tokens — safely under the 512 limit.
        """
        # Split on sentence-ending punctuation followed by whitespace
        sentence_ends = [m.end() for m in re.finditer(r'[.!?]\s+', text)]
        # Add start and end boundaries
        boundaries = [0] + sentence_ends + [len(text)]

        chunks: List[Tuple[str, int]] = []
        chunk_start = 0

        for i in range(1, len(boundaries)):
            candidate_end = boundaries[i]
            # If adding up to this sentence boundary would exceed max_chars, emit current chunk
            if candidate_end - chunk_start > max_chars and chunk_start < boundaries[i - 1]:
                chunk_text = text[chunk_start:boundaries[i - 1]].strip()
                if chunk_text:
                    chunks.append((chunk_text, chunk_start))
                chunk_start = boundaries[i - 1]

        # Final trailing chunk
        trailing = text[chunk_start:].strip()
        if trailing:
            chunks.append((trailing, chunk_start))

        # Fallback: text has no sentence boundaries → one big chunk (will be truncated by tokenizer)
        if not chunks:
            chunks = [(text[:max_chars], 0)]

        return chunks

    def _extract_entities_from_chunk(
        self, chunk: str, char_offset: int, full_text: str
    ) -> List[Entity]:
        """Run the XLM-RoBERTa model on a single text chunk and return entities with global positions.

        Entity names are extracted directly from the original chunk text using offset_mapping
        character positions — this avoids SentencePiece decode artifacts (▁, spurious spaces
        around hyphens, missing accents) that occur when decoding token ID sequences.
        """
        inputs = self.wiki_tokenizer(
            chunk,
            return_tensors="pt",
            truncation=True,
            max_length=512,
            return_offsets_mapping=True,
        )
        offset_mapping = inputs.pop("offset_mapping")[0]

        with torch.no_grad():
            outputs = self.wiki_model(**inputs)

        predictions = torch.argmax(outputs.logits, dim=2)[0]
        labels = self.wiki_model.config.id2label
        tokens = inputs.input_ids[0]

        special_ids = {
            self.wiki_tokenizer.cls_token_id,
            self.wiki_tokenizer.sep_token_id,
            self.wiki_tokenizer.pad_token_id,
        }

        entities: List[Entity] = []
        current_entity = None  # {"type", "start", "end"}

        def _flush(ent: dict) -> None:
            """Emit a completed entity using the original chunk text for the name."""
            name = chunk[ent["start"]:ent["end"]].strip()
            if not name:
                return
            ent["name"] = name
            ent["start"] += char_offset
            ent["end"] += char_offset
            entities.append(self._create_entity(ent, full_text, "wikineural"))

        for i, (token_id, pred_id) in enumerate(zip(tokens, predictions)):
            if token_id.item() in special_ids:
                continue

            label = labels[pred_id.item()]
            char_start = int(offset_mapping[i][0]) if i < len(offset_mapping) else 0
            char_end   = int(offset_mapping[i][1]) if i < len(offset_mapping) else 0

            if label.startswith("B-"):
                if current_entity:
                    _flush(current_entity)
                entity_type_str = label[2:]
                if entity_type_str in WIKINEURAL_LABELS:
                    current_entity = {
                        "type": WIKINEURAL_LABELS[entity_type_str],
                        "start": char_start,
                        "end": char_end,
                        "confidence": 0.85,
                    }
                else:
                    current_entity = None

            elif label.startswith("I-") and current_entity:
                if char_end > 0:
                    current_entity["end"] = char_end

            else:
                if current_entity:
                    _flush(current_entity)
                    current_entity = None

        if current_entity:
            _flush(current_entity)

        return entities

    async def _extract_wikineural(self, text: str) -> List[Entity]:
        """Extract entities using the custom NER model, chunking long texts."""
        if not self.wiki_model or not self.wiki_tokenizer:
            return []

        chunks = self._split_into_chunks(text)
        logger.info(f"Processing {len(chunks)} chunk(s) for text of {len(text)} chars")

        all_entities: List[Entity] = []
        for chunk_text, char_offset in chunks:
            chunk_entities = self._extract_entities_from_chunk(chunk_text, char_offset, text)
            all_entities.extend(chunk_entities)

        return all_entities

    async def _extract_gliner(self, text: str) -> List[Entity]:
        """Extract entities using the GLiNER zero-shot model.

        GLiNER has a ~384-token limit per pass — we split long texts at sentence boundaries
        and re-map predictions back to the full-text character offsets.
        """
        if not self.gliner_model:
            return []

        chunks = self._split_into_chunks(text, max_chars=1400)  # ~350 tokens — safe margin
        logger.info(f"GLiNER: processing {len(chunks)} chunk(s) for {len(text)} chars")

        all_entities: List[Entity] = []
        for chunk_text, char_offset in chunks:
            try:
                predictions = self.gliner_model.predict_entities(
                    chunk_text,
                    GLINER_PROMPT_LABELS,
                    threshold=self.config.gliner_threshold,
                )
            except Exception as e:
                logger.warning(f"GLiNER chunk failed: {e}")
                continue

            for pred in predictions:
                entity_type = GLINER_LABELS.get(pred["label"])
                if not entity_type:
                    continue
                # Strip common French article/title prefixes from PER spans (GLiNER tends to be greedy)
                name = self._strip_per_prefix(pred["text"]) if entity_type == EntityType.PER else pred["text"]
                if not name.strip():
                    continue
                start_global = pred["start"] + char_offset
                end_global = pred["end"] + char_offset
                all_entities.append(self._create_entity({
                    "name": name,
                    "type": entity_type,
                    "start": start_global,
                    "end": end_global,
                    "confidence": float(pred.get("score", 0.7)),
                }, text, "gliner"))

        return all_entities

    # Articles/titles GLiNER tends to swallow into PER spans — stripped for cleaner graph nodes
    _PER_PREFIX_RE = re.compile(
        r"^(?:le\s+|la\s+|les\s+|l[''']\s*)?"
        r"(?:sultan|calife|roi|reine|empereur|impératrice|prince|princesse|"
        r"duc|duchesse|comte|comtesse|pape|émir|seigneur|général|maréchal)\s+",
        re.IGNORECASE,
    )

    def _strip_per_prefix(self, name: str) -> str:
        """Remove leading articles/titles from a PER name (e.g., 'Le sultan Saladin' → 'Saladin')."""
        return self._PER_PREFIX_RE.sub("", name).strip()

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
        
        # Get context (80 chars each side so the timeline year-extraction regex has room to find dates)
        context_start = max(0, start_pos - 80)
        context_end = min(len(text), end_pos + 80)
        context = text[context_start:context_end]
        
        # Normalize name
        normalized = self._normalize(data["name"])
        
        # Try to extract date ISO
        date_iso = None
        if data["type"] == EntityType.DATE or data["type"] == "DATE":
            date_iso = self._parse_date(data["name"])

        # Strip SentencePiece space marker (▁) produced by XLM-RoBERTa decoder
        clean_name = data["name"].replace("▁", " ").strip()

        return Entity(
            id=f"ent_{hash(normalized)}_{start_pos}",
            name=clean_name,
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

    # Trailing tokens that signal a fragmented entity name from the tokenizer
    _TRAILING_GARBAGE = re.compile(
        r"""[\s,.''’‘\-]+$"""          # trailing punctuation / whitespace
        r"""|(?:\s+(?:d|de|du|des|l|le|la|les|d'|l'|un|une|au|aux|en|et|ou))$""",
        re.IGNORECASE
    )
    # Historical event keywords — matched against *normalized* (accent-stripped, lowercase) name.
    # Using unaccented patterns so "Revolution" and "Révolution" both match.
    _EVT_KEYWORDS = re.compile(
        r'^(?:la\s+|le\s+|les\s+|l\'|une?\s+)?'
        # Optional ordinal: "premiere", "deuxieme", "1re", "2e" …
        r'(?:premi[e]?res?\s+|deuxi[e]?mes?\s+|troisi[e]?mes?\s+|quatri[e]?mes?\s+|\d+e?\s+)?'
        r'(?:guerre|bataille|siege|croisade|reconquete|'
        r'peste|epidemie|pandemie|pandemie|revolution|terreur|'
        r'inquisition|traite|paix|concile|'
        r'schisme|reforme|reformes?|'
        r'massacre|pogrom|insurrection|'
        r'conquete|invasion|blocus|'
        r'prise\s+de|chute\s+de|sac\s+de)',  # "prise/chute/sac" only with a complement
        re.IGNORECASE
    )

    # Weak event keywords that are valid only when followed by a complement ("de X")
    # — bare "prise", "chute", "la Terreur" alone are kept via the pattern above
    _WEAK_EVT_ALONE = re.compile(
        r'^(?:la\s+|le\s+|l\')?(?:prise|chute|sac)$',
        re.IGNORECASE
    )

    # Institution / body names the model sometimes classifies as LOC → reclassify to ORG
    _INSTITUTION_RE = re.compile(
        r'(?:Universit[eé]|[Ff]acult[eé]|[Éé]cole|[Aa]cad[eé]mie|[Ii]nstitut|'
        r'[Pp]arlement|[Ss]énat|[Cc]onseil|[Cc]omit[eé]|[Ll]igue|[Cc]onfédération|'
        r'[Oo]rdre|[ÉéEe]glise|[Aa]bbaye|[Mm]onast[eè]re|[Cc]athédrale|[Bb]asilique|'
        r'[Pp]apauté|[Ss]ultan|[Cc]alifat|[Ee]mpire|[Rr]oyaume|[Rr]épublique)',
        re.IGNORECASE
    )
    # Ethnic/national/religious groups the model often mislabels as LOC
    _PEOPLE_SUFFIXES = re.compile(
        r'(?:seldjoukides?|ottomans?|mongols?|byzantins?|francs?|normands?|arabes?'
        r'|vikings?|croisés?|chrétiens?|musulmans?|juifs?|grecs?|latins?|sarrasins?'
        r'|turcs?|maures?|berbères?|slavs?|romains?|goths?|vandales?|huns?)',
        re.IGNORECASE
    )

    # Known countries/regions/cities that GLiNER sometimes mislabels as ORG
    _KNOWN_LOCATIONS = re.compile(
        r'^(?:France|Angleterre|Espagne|Portugal|Italie|Allemagne|Autriche|Prusse|'
        r'Pologne|Hongrie|Russie|Suède|Danemark|Norvège|Hollande|Pays-Bas|Belgique|'
        r'Suisse|Grèce|Turquie|Maroc|Algérie|Tunisie|Égypte|Syrie|Irak|Perse|Inde|Chine|'
        r'Angleterre|Écosse|Irlande|Galles|Bretagne|Normandie|Bourgogne|Flandre|Provence|'
        r'Lorraine|Alsace|Champagne|Aquitaine|Gascogne|Languedoc|Castille|Aragon|Catalogne|'
        r'Andalousie|Lombardie|Toscane|Sicile|Sardaigne|Naples|Venise|Gênes|Florence|Rome|'
        r'Constantinople|Jérusalem|Damas|Bagdad|Le Caire|Alexandrie|Carthage|'
        r'Valmy|Waterloo|Austerlitz|Wagram|Marengo|Crécy|Azincourt|Poitiers|Bouvines|'
        r'Verdun|Marne|Somme|Stalingrad|Normandie|'
        r'Europe|Asie|Afrique|Amérique|Moyen-Orient|Orient|Occident)$',
        re.IGNORECASE
    )

    # Titles / honorifics that GLiNER sometimes extracts as standalone ORG entities
    _TITLE_ONLY_RE = re.compile(
        r'^(?:roi|reine|[Ee]mpereur|[Ii]mpératrice|[Pp]ape|[Dd]uc|[Dd]uchesse|'
        r'[Pp]rince|[Pp]rincesse|[Cc]omte|[Cc]omtesse|[Ss]ultan|[Cc]alife|'
        r'[Gg]énéral|[Mm]aréchal|[Pp]résident|seigneur|[Cc]ardinal|'
        r'(?:roi|reine)\s+de\s+\S+)$',
        re.IGNORECASE
    )

    def _clean_entity_name(self, name: str) -> str:
        """Strip tokenizer artifacts and trailing punctuation from entity names."""
        name = name.replace('▁', ' ').strip()
        # Remove trailing garbage tokens iteratively
        for _ in range(3):
            cleaned = self._TRAILING_GARBAGE.sub('', name).strip()
            if cleaned == name:
                break
            name = cleaned
        return name

    def _post_process(self, entities: List[Entity]) -> List[Entity]:
        """Post-process entities: clean names, fix types, deduplicate, filter."""
        cleaned: List[Entity] = []
        seen: dict[tuple, Entity] = {}   # (normalized_name, type) → best entity

        for entity in entities:
            # Clean name artifacts from XLM-RoBERTa tokenizer
            entity.name = self._clean_entity_name(entity.name)

            # Skip low confidence
            if entity.confidence < self.config.confidence_threshold:
                continue

            # Skip very short or empty names
            if len(entity.name.strip()) < 2:
                continue

            # Skip obvious fragments (single lowercase token — article / preposition)
            if re.match(r'^[a-zàâéèêëîïôùûü]{1,3}$', entity.name.strip()):
                continue

            # Normalize entity.type to EntityType enum (model can return plain strings)
            if not hasattr(entity.type, 'value'):
                try:
                    entity.type = EntityType(str(entity.type))
                except ValueError:
                    continue  # unknown type — skip
            type_str = entity.type.value

            # Compute normalized name early — used for dedup key AND for EVT keyword matching
            norm_name = self._normalize(entity.name)

            # Fix: ethnic/national groups classified as LOC → ORG
            if type_str == 'LOC' and self._PEOPLE_SUFFIXES.search(entity.name):
                entity.type = EntityType.ORG
                type_str = 'ORG'

            # Fix: institution names misclassified as LOC → ORG
            if type_str == 'LOC' and self._INSTITUTION_RE.search(entity.name):
                entity.type = EntityType.ORG
                type_str = 'ORG'

            # Fix: well-known countries/cities misclassified as ORG → LOC
            if type_str == 'ORG' and self._KNOWN_LOCATIONS.match(entity.name):
                entity.type = EntityType.LOC
                type_str = 'LOC'

            # Fix: ORG/MISC entities matching historical event patterns → EVT
            # Match against normalized (accent-stripped, lowercase) name so
            # "Revolution" and "Révolution" both match the unaccented regex.
            if type_str in ('ORG', 'MISC') and self._EVT_KEYWORDS.search(norm_name):
                entity.type = EntityType.EVT
                type_str = 'EVT'

            # Drop: bare weak event keywords without a complement ("la prise", "le sac" alone)
            if type_str == 'EVT' and self._WEAK_EVT_ALONE.match(entity.name):
                continue

            # Drop: standalone titles extracted as ORG ("roi de France") — these are not entities
            if type_str == 'ORG' and self._TITLE_ONLY_RE.match(entity.name):
                continue

            # Store normalized name and build dedup key
            entity.normalized_name = norm_name
            key = (norm_name, type_str)

            if key in seen:
                # Keep the occurrence with the higher confidence
                if entity.confidence > seen[key].confidence:
                    seen[key] = entity
            else:
                seen[key] = entity
                cleaned.append(entity)

        # Resolve to best candidate per key (highest confidence wins)
        resolved = [seen[(e.normalized_name, e.type.value)]
                    for e in cleaned
                    if (e.normalized_name, e.type.value) in seen]

        # Sub-span deduplication: drop an entity whose name appears inside a longer entity
        # of the same type (e.g. "Croisade" ⊂ "Première Croisade", both EVT → keep the longer one)
        final: List[Entity] = []
        for ent in resolved:
            norm = ent.normalized_name
            absorbed = any(
                norm != other.normalized_name
                and ent.type == other.type
                and norm in other.normalized_name
                for other in resolved
            )
            if not absorbed:
                final.append(ent)

        return final

    def _extract_rule_based_dates(self, text: str, session_id: str) -> List[Entity]:
        """Extract date entities using regex — runs as a supplement to the primary NER model."""
        date_patterns = [
            r'\b(1[0-9]{3}|20[0-2][0-9])\b',
            r'\b((?:janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|december|january|february|march|april|june|july|august|september|october|november)\s+\d{4})\b',
            r'\b(\d{1,2}\s+(?:janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre)\s+\d{4})\b',
            r'\b(au\s+(?:i{1,4}|iv|vi{0,3}|ix|xi{0,3}|xiv|xv|xvi{0,2}|xviii|xix|xx|xxi)\s*(?:e|er|ème|eme|ᵉ)?(?:\s*siècle)?)\b',
        ]
        entities: List[Entity] = []
        seen: set = set()
        for pattern in date_patterns:
            for match in re.finditer(pattern, text, re.IGNORECASE):
                name = match.group(0).strip()
                if len(name) < 2:
                    continue
                normalized = self._normalize(name)
                if normalized in seen:
                    continue
                seen.add(normalized)
                entities.append(Entity(
                    id=f"{session_id}_date_{len(entities)}",
                    name=name,
                    type=EntityType.DATE,
                    confidence=0.75,
                    start_pos=match.start(),
                    end_pos=match.end(),
                    context=text[max(0, match.start() - 30):min(len(text), match.end() + 30)],
                    normalized_name=normalized,
                    date_iso=self._parse_date(name),
                ))
        return entities

    # Matches "Le roi Philippe VI de France", "L'émir Saladin", "le pape Urbain II", etc.
    # Intentionally case-sensitive for the name part so lowercase verbs ("ordonna") don't get captured.
    # Title prefix uses [Ll]/[Rr]/... to handle sentence-initial capitalisation without IGNORECASE.
    _TITLED_PERSON_RE = re.compile(
        r'(?:[Ll]e\s+|[Ll]a\s+|[Ll]\'|[Ll]es\s+)?'
        r'(?:[Rr]oi|[Rr]eine|[Ee]mpereur|[Ii]mpératrice|[Pp]ape|[Dd]uc|[Dd]uchesse|'
        r'[Pp]rince|[Pp]rincesse|[Cc]omte|[Cc]omtesse|[Ss]ultan|[Cc]alife|[ÉéEe]mir|'
        r'[Ss]eigneur|[Ss]ire|[Ss]aint|[Ss]ainte|[Gg]énéral|[Mm]aréchal|'
        r'[Gg]ouverneur|[Cc]ardinal|[Éé][Vv]êque|[Aa]rchevêque|[Aa]bbé)\s+'
        r'([A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ][a-zàâéèêëîïôùûüœç]+(?:-[A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ][a-zàâéèêëîïôùûüœç]+)*'  # Given name e.g. "Philippe"
        r'(?:\s+(?:I{1,4}|IV|VI{0,3}|IX|XI{0,3}|XIV|XV|XVI{0,2}|XVIII|XIX|XX)(?!\w))?'  # Roman numeral e.g. "VI"
        r'(?:\s+[A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ][a-zàâéèêëîïôùûüœç]+(?:-[A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ][a-zàâéèêëîïôùûüœç]+)*)*'  # Additional name words
        r'(?:\s+de\s+[A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ][a-zàâéèêëîïôùûüœç]+(?:-[A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ][a-zàâéèêëîïôùûüœç]+)*)*)',  # "de France" / "de Saint-Gilles"
    )

    # "Louis XVI, roi de France" — name-first appositive with title following
    _APPOSITIVE_PERSON_RE = re.compile(
        r'([A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ][a-zàâéèêëîïôùûüœç]+(?:-[A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ][a-zàâéèêëîïôùûüœç]+)*'
        r'(?:\s+[A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ][a-zàâéèêëîïôùûüœç]+(?:-[A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ][a-zàâéèêëîïôùûüœç]+)*)*'
        r'(?:\s+(?:I{1,4}|IV|VI{0,3}|IX|XI{0,3}|XIV|XV|XVI{0,2}|XVIII|XIX|XX)(?!\w))?)'
        r',?\s*(?:roi|reine|[Ee]mpereur|[Ii]mpératrice|[Pp]ape|[Dd]uc|[Gg]énéral|[Mm]aréchal|'
        r'[Pp]résident|[Ss]ultan|[Cc]alife|[Cc]omte|[Pp]rince|[Cc]ardinal|[Dd]auphin|[Cc]onsul)',
    )

    def _extract_rule_based_persons(self, text: str, session_id: str) -> List[Entity]:
        """Extract historical persons via regex — three complementary patterns as supplement to GLiNER."""
        entities: List[Entity] = []
        seen: set = set()

        def _add(name: str, start: int, end: int) -> None:
            name = name.strip()
            if len(name) < 3:
                return
            normalized = self._normalize(name)
            if normalized in seen:
                return
            seen.add(normalized)
            entities.append(Entity(
                id=f"{session_id}_per_{len(entities)}",
                name=name,
                type=EntityType.PER,
                confidence=0.72,
                start_pos=start,
                end_pos=end,
                context=text[max(0, start - 30):min(len(text), end + 30)],
                normalized_name=normalized,
                date_iso=None,
            ))

        # Pattern A: TITLE + NAME  ("Le roi Philippe VI de France")
        for m in self._TITLED_PERSON_RE.finditer(text):
            _add(m.group(1), m.start(1), m.end(1))

        # Pattern B: NAME, titre  ("Louis XVI, roi de France")
        for m in self._APPOSITIVE_PERSON_RE.finditer(text):
            _add(m.group(1), m.start(1), m.end(1))

        return entities

    def _extract_rule_based_events(self, text: str, session_id: str) -> List[Entity]:
        """Extract event entities using keyword patterns — supplement for models without EVT label."""
        # Each element: (pattern, re_flags).
        # Patterns with [A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ] character classes for proper-noun locations
        # must NOT use re.IGNORECASE — otherwise "i" in "in" matches [A-Z] and gets
        # swallowed into the span (e.g. "Battle of Austerlitz in" instead of "…Austerlitz").
        event_patterns: List[Tuple[str, int]] = [
            # FR/EN historical event keywords — IGNORECASE so both "Révolution"/"Revolution" match
            (r'\b((?:(?:premi[eè]re?|deuxi[eè]me?|troisi[eè]me?)\s+)?(?:la\s+|le\s+|les\s+|l\')?'
             r'(?:Guerre|Guerres?|Revolution|Révolution|Epidemie|Épidémie|Epidémie|Epid[eé]mie|'
             r'Peste|Famine|Pandemie|Pandémie|Crise|Terreur|'
             r'Bataille|Siege|Siège|Croisade|Reconquete|Reconquête|Inquisition|'
             r'Traite|Traité|Paix|Concile|Schisme|Reforme|Réforme|Prise|Chute|Sac|'
             r'Invasion|Conquete|Conquête|Massacre|Insurrection|Blocus)'
             r'(?:\s+(?:noire|civile|mondiale|blanche|froide|franc[aç]aise?|anglaise?|'
             r'de\s+\S+|cent\s+ans|des\s+\S+))*)\b',
             re.IGNORECASE),
            # "Bataille de Poitiers", "Battle of Austerlitz" — location must start uppercase.
            # NO re.IGNORECASE: keeps [A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ] truly uppercase-only so trailing
            # lowercase words like "in" are never captured.
            (r'\b((?:Bataille|Battle|Siège|Siege|Prise|Chute|Sac)\s+(?:de|of)\s+'
             r'[A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ][a-zàâéèêëîïôùûüœç\'-]+'
             r'(?:\s+[A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ][a-zàâéèêëîïôùûüœç\'-]+)*)\b',
             0),
            # "Traité de Westphalie", "Peace of Utrecht"
            (r'\b((?:Traite|Traité|Paix|Peace|Concile|Council)\s+(?:de|of)\s+'
             r'[A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ][a-zàâéèêëîïôùûüœç\'-]+)\b',
             0),
            # English compound event names
            (r'\b((?:the\s+)?(?:French|American|Russian|English|Spanish)\s+'
             r'(?:Revolution|Civil War|Inquisition|Crusade|Plague|Famine))\b',
             re.IGNORECASE),
            (r'\b((?:the\s+)?(?:Reign of Terror|Black Death|Hundred Years War|'
             r'Great Plague|Great Famine|Thirty Years War))\b',
             re.IGNORECASE),
        ]
        entities: List[Entity] = []
        seen: set = set()
        for pattern, flags in event_patterns:
            for match in re.finditer(pattern, text, flags):
                name = match.group(1).strip()
                start, end = match.start(1), match.end(1)
                if len(name) < 4:
                    continue
                normalized = self._normalize(name)
                if normalized in seen:
                    continue
                seen.add(normalized)
                entities.append(Entity(
                    id=f"{session_id}_evt_{len(entities)}",
                    name=name,
                    type=EntityType.EVT,
                    confidence=0.70,
                    start_pos=start,
                    end_pos=end,
                    context=text[max(0, start - 30):min(len(text), end + 30)],
                    normalized_name=normalized,
                    date_iso=None,
                ))
        return entities

    def _extract_rule_based(self, text: str, session_id: str) -> List[Entity]:
        """Fallback extractor used when heavyweight models are unavailable."""
        fallback_entities: List[Entity] = []
        seen: set[str] = set()

        patterns = [
            (r"\b(1[0-9]{3}|20[0-2][0-9])\b", EntityType.DATE),
            (r"\b(?:guerre|revolution|peste|bataille|trait[eé])\s+[A-Z][\w' -]+", EntityType.EVT),
            (r"\b(?:Universite|Faculte|Empire|Royaume|Republique)\s+[A-Z][\w' -]+", EntityType.ORG),
            # Villes et pays français courants
            (r"\b(Paris|Londres|Rome|Berlin|Vienne|Madrid|Lisbonne|Genève|Amsterdam|Bruxelles|Prague|Varsovie|Copenhague|Stockholm|Oslo|Helsinki|Dublin|Édimbourg|Dublin|Athènes|Istanbul|Le Caire|Jérusalem|Tunis|Alger|Casablanca|Tanger|Fès|Marrakech|Damas|Bagdad|Téhéran|Cairo|Alexandrie|Carthage|Sicile|Corse|Sardaigne|Crète|Chypre)\b", EntityType.LOC),
            # Pays européens
            (r"\b(France|Angleterre|Espagne|Portugal|Italie|Allemagne|Autriche|Pologne|Tchéquie|Hongrie|Roumanie|Bulgarie|Grèce|Serbie|Croatie|Slovénie|Bosnie|Monténégro|Kosovo|Macédoine|Albanie|Turquie|Chypre|Malte)\b", EntityType.LOC),
            # Noms de personnes (prénoms + noms courants)
            (r"\b(Philippe|Louis|Charles|Henri|François|Pierre|Jean|Jacques|Michel|André|Paul|Marc|Luc|Mathieu|Thomas|Nicolas|Alexandre|David|Daniel|Robert|Marie|Jeanne|Catherine|Marguerite|Élisabeth|Anne|Louise|Françoise|Claire|Sophie|Isabelle|Marie-Pierre|Pierre-Marie)\s+[A-Z][\w'-]+\b", EntityType.PER),
            (r"\b[A-Z][\w'-]+(?:\s+[A-Z][\w'-]+){0,3}", None),
        ]

        for pattern, forced_type in patterns:
            for match in re.finditer(pattern, text):
                name = match.group(0).strip()
                if len(name) < 2:
                    continue

                normalized = self._normalize(name)
                key = f"{normalized}:{forced_type or 'auto'}"
                if key in seen:
                    continue

                entity_type = forced_type or self._guess_entity_type(name, text, match.start())
                seen.add(key)
                fallback_entities.append(
                    Entity(
                        id=f"{session_id}_entity_{len(fallback_entities)}",
                        name=name,
                        type=entity_type,
                        confidence=0.6,
                        start_pos=match.start(),
                        end_pos=match.end(),
                        context=text[max(0, match.start() - 30):min(len(text), match.end() + 30)],
                        normalized_name=normalized,
                        date_iso=self._parse_date(name) if entity_type == EntityType.DATE else None,
                    )
                )

        return fallback_entities

    def _guess_entity_type(self, name: str, text: str, start_pos: int) -> EntityType:
        """Infer an entity type for the rule-based fallback."""
        lowered_name = name.lower()
        context_window_before = text[max(0, start_pos - 30):start_pos].lower()
        context_window_after = text[start_pos + len(name):min(len(text), start_pos + len(name) + 30)].lower()

        # Dates
        if re.search(r"\b(1[0-9]{3}|20[0-2][0-9])\b", name):
            return EntityType.DATE

        # Événements
        if any(keyword in lowered_name for keyword in ["guerre", "revolution", "peste", "bataille", "trait", "épidémie", "crise", "conflit"]):
            return EntityType.EVT

        # Organisations
        if any(keyword in lowered_name for keyword in ["universite", "faculte", "empire", "royaume", "republique", "eglise", "armée", "gouvernement", "conseil", "cour"]):
            return EntityType.ORG

        # Lieux - contextes géographiques
        location_indicators = [
            " à ", " au ", " aux ", " en ", " de ", " du ", " des ", " vers ", " près de ", " loin de ",
            " dans ", " sur ", " sous ", " derrière ", " devant ", " entre ", " autour de ",
            "ville", "pays", "région", "province", "département", "continent", "océan", "mer", "fleuve", "montagne"
        ]

        if any(indicator in context_window_before or indicator in context_window_after for indicator in location_indicators):
            return EntityType.LOC

        # Lieux - noms propres géographiques courants
        geo_names = [
            "paris", "londres", "rome", "berlin", "vienne", "madrid", "lisbonne", "genève", "amsterdam",
            "bruxelles", "prague", "varsovie", "copenhague", "stockholm", "oslo", "helsinki", "dublin",
            "édimbourg", "athènes", "istanbul", "caire", "tunis", "alger", "casablanca", "damas", "bagdad",
            "france", "angleterre", "espagne", "portugal", "italie", "allemagne", "autriche", "pologne"
        ]

        if lowered_name in geo_names:
            return EntityType.LOC

        # Par défaut, considérer comme personne
        return EntityType.PER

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
