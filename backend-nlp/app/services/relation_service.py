"""
Relation Extraction Service
Uses pattern-based contextual extraction for historical French/English texts.
REBEL is attempted if available but never blocks the pipeline.
"""

import re
import logging
from typing import List, Any, Optional, Tuple
from dataclasses import dataclass

from app.models.schemas import Relation

logger = logging.getLogger(__name__)


@dataclass
class RelationConfig:
    confidence_threshold: float = 0.5
    max_sentence_distance: int = 120   # chars between two entities to link them


# ── Pattern-based relation rules ────────────────────────────────────────────────
# Each rule: (regex_between_entities, relation_label, confidence_boost)
# The regex is tested on the text BETWEEN source and target entity spans.

_FR_PATTERNS: List[Tuple[re.Pattern, str, float]] = [
    # Direction / leadership
    (re.compile(r'\b(sous la direction|dirig[eéè]|commandé|gouvern[eéè]|men[eéè]|ordonn[eéè])\b', re.I), 'dirige', 0.80),
    # Appel / convocation
    (re.compile(r'\b(appel[lé]|convoqué|proclam[eéè]|déclench[eéè])\b', re.I), 'convoque', 0.78),
    # Appartenance / titre
    (re.compile(r'\b(duc|comte|prince|roi|sultan|pape|évêque|seigneur|empereur)\b', re.I), 'titre_de', 0.75),
    # Victoire / défaite militaire
    (re.compile(r'\b(remport[eéè]|bat(t)?u|défait|anéant[iéè]|s.empar[eéè])\b', re.I), 'combat', 0.80),
    # Fondation / création
    (re.compile(r'\b(fond[eéè]|crée?|établ[iéè]|instau[rée]|bâti)\b', re.I), 'fonde', 0.78),
    # Succession / héritage
    (re.compile(r'\b(succède|hérit[eéè]|remplace|suit)\b', re.I), 'succède_à', 0.78),
    # Appartenance à une entité
    (re.compile(r'\b(appartient|fait partie|membre de|affilié à|sous l.autorité)\b', re.I), 'fait_partie_de', 0.70),
    # Traité / alliance / accord
    (re.compile(r'\b(traité|alliance|accord|coalition|pacte|capitulation)\b', re.I), 'allié_de', 0.72),
    # Localisation géographique explicite — verbes de lieu uniquement (pas de prépositions seules)
    (re.compile(r'\b(situé|localisé|se trouve|réside|habite|établi|né à|mort à|originaire|capitale|ville de)\b', re.I), 'situé_à', 0.65),
    # Relation temporelle explicite (pas "en" seul)
    (re.compile(r'\b(durant le règne|pendant la (guerre|bataille|siège)|lors de la|contemporain|à l.époque)\b', re.I), 'contemporain_de', 0.55),
]

_EN_PATTERNS: List[Tuple[re.Pattern, str, float]] = [
    (re.compile(r'\b(led|commanded|governed|ruled|ordered)\b', re.I), 'leads', 0.80),
    (re.compile(r'\b(called|summoned|declared|launched)\b', re.I), 'calls', 0.78),
    (re.compile(r'\b(duke|count|prince|king|sultan|pope|emperor|bishop)\b', re.I), 'title_of', 0.75),
    (re.compile(r'\b(defeated|captured|conquered|seized|destroyed|routed)\b', re.I), 'fights', 0.80),
    (re.compile(r'\b(founded|established|created|built)\b', re.I), 'founds', 0.78),
    (re.compile(r'\b(succeeded|inherited|replaced)\b', re.I), 'succeeded_by', 0.78),
    (re.compile(r'\b(part of|member of|affiliated with|under the authority)\b', re.I), 'part_of', 0.70),
    (re.compile(r'\b(treaty|alliance|coalition|pact|agreement)\b', re.I), 'allied_with', 0.72),
    # Location: explicit location verbs only — not bare prepositions like "in", "at"
    (re.compile(r'\b(located in|situated in|based in|born in|died in|founded in|settled in|capital of)\b', re.I), 'located_at', 0.65),
    (re.compile(r'\b(during the (war|battle|siege|reign)|contemporary|at the time of)\b', re.I), 'contemporary_with', 0.55),
]


class RelationExtractionService:
    """
    Pattern-based relation extractor for historical texts.
    Optionally loads REBEL for higher-quality extraction but never blocks.
    """

    def __init__(self, config: Optional[RelationConfig] = None):
        self.config = config or RelationConfig()
        self._rebel_model = None
        self._rebel_tokenizer = None
        self._rebel_tried = False

    def _try_load_rebel(self) -> bool:
        """Attempt one-time lazy load of REBEL. Never raises."""
        if self._rebel_tried:
            return self._rebel_model is not None
        self._rebel_tried = True
        try:
            import torch
            from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
            import os
            # Only load from local cache — never download during a request
            cache_dir = os.path.join(os.path.dirname(__file__), '..', 'models', 'rebel_model')
            if not os.path.isdir(cache_dir):
                logger.info("REBEL model directory not found — using pattern extractor")
                return False
            self._rebel_tokenizer = AutoTokenizer.from_pretrained(cache_dir)
            self._rebel_model = AutoModelForSeq2SeqLM.from_pretrained(cache_dir)
            self._rebel_model.eval()
            logger.info("REBEL loaded from local cache")
            return True
        except Exception as e:
            logger.info(f"REBEL not available ({e}) — using pattern extractor")
            return False

    # ── Public API ───────────────────────────────────────────────────────────────

    async def extract_relations(
        self,
        text: str,
        entities: List[Any] = None,
        session_id: str = "default",
    ) -> List[Relation]:
        entities = entities or []
        if len(entities) < 2:
            return []

        relations: List[Relation] = []

        # Try REBEL first (only if local model exists)
        if self._try_load_rebel():
            try:
                relations = self._rebel_extract(text, session_id)
                logger.info(f"REBEL extracted {len(relations)} relations")
            except Exception as e:
                logger.warning(f"REBEL extraction failed: {e}")
                relations = []

        # Pattern extractor — always runs, fills gaps
        pattern_relations = self._pattern_extract(text, entities, session_id)
        logger.info(f"Pattern extractor found {len(pattern_relations)} relations")

        # Merge: pattern relations add only new (source, target) pairs
        existing_pairs = {(r.source_name.lower(), r.target_name.lower()) for r in relations}
        for rel in pattern_relations:
            pair = (rel.source_name.lower(), rel.target_name.lower())
            if pair not in existing_pairs:
                relations.append(rel)
                existing_pairs.add(pair)

        # Fallback: if still nothing, co-occurrence
        if not relations:
            relations = self._cooccurrence_extract(entities, session_id)
            logger.info(f"Co-occurrence fallback: {len(relations)} relations")

        logger.info(f"Total relations extracted: {len(relations)}")
        return relations

    # ── Pattern extraction ───────────────────────────────────────────────────────

    def _pattern_extract(
        self,
        text: str,
        entities: List[Any],
        session_id: str,
    ) -> List[Relation]:
        """
        For each pair of entities that appear within max_sentence_distance chars,
        look for a known relation pattern in the text between them.
        """
        # Detect language (simple heuristic)
        french_markers = {'le ', 'la ', 'les ', 'de ', 'du ', 'des ', ' et ', ' en '}
        is_french = sum(1 for m in french_markers if m in text.lower()) >= 3
        patterns = _FR_PATTERNS if is_french else _EN_PATTERNS

        # Sort entities by position
        sorted_ents = sorted(entities, key=lambda e: getattr(e, 'start_pos', 0))
        relations: List[Relation] = []
        seen: set = set()
        rel_idx = 0

        for i, src in enumerate(sorted_ents):
            src_start = getattr(src, 'start_pos', 0)
            src_end   = getattr(src, 'end_pos',   src_start)

            for tgt in sorted_ents[i + 1:]:
                tgt_start = getattr(tgt, 'start_pos', 0)
                if tgt_start - src_end > self.config.max_sentence_distance:
                    break   # entities too far apart — skip rest

                # Text between the two entities
                between = text[src_end:tgt_start]

                # Skip if a sentence boundary separates them (rough heuristic)
                if re.search(r'[.!?]\s', between):
                    continue

                pair = tuple(sorted((src.id, tgt.id)))
                if pair in seen:
                    continue

                # Test patterns
                matched_label = None
                matched_conf  = 0.55
                for pattern, label, conf in patterns:
                    if pattern.search(between):
                        matched_label = label
                        matched_conf  = conf
                        break

                if not matched_label:
                    continue   # no meaningful pattern found — skip generic pairs

                seen.add(pair)
                relations.append(Relation(
                    id=f"{session_id}_rel_{rel_idx}",
                    source_name=src.name,
                    target_name=tgt.name,
                    relation_type=matched_label,
                    confidence=matched_conf,
                    extraction_method="pattern",
                ))
                rel_idx += 1

        return relations

    # ── Co-occurrence fallback ───────────────────────────────────────────────────

    def _cooccurrence_extract(
        self,
        entities: List[Any],
        session_id: str,
    ) -> List[Relation]:
        """Last-resort: link consecutive entities in same sentence."""
        if len(entities) < 2:
            return []

        ordered = sorted(entities, key=lambda e: getattr(e, 'start_pos', 0))
        relations: List[Relation] = []
        seen: set = set()

        for i, src in enumerate(ordered[:-1]):
            tgt = ordered[i + 1]
            if src.id == tgt.id:
                continue
            pair = tuple(sorted((src.id, tgt.id)))
            if pair in seen:
                continue
            seen.add(pair)

            src_type = getattr(src, 'type', '')
            tgt_type = getattr(tgt, 'type', '')
            src_t = src_type.value if hasattr(src_type, 'value') else str(src_type)
            tgt_t = tgt_type.value if hasattr(tgt_type, 'value') else str(tgt_type)

            if 'PER' in {src_t, tgt_t} and 'ORG' in {src_t, tgt_t}:
                label = 'affilié_à'
            elif 'PER' in {src_t, tgt_t} and 'LOC' in {src_t, tgt_t}:
                label = 'lié_à'
            else:
                label = 'associé_à'

            relations.append(Relation(
                id=f"{session_id}_rel_{len(relations)}",
                source_name=src.name,
                target_name=tgt.name,
                relation_type=label,
                confidence=0.50,
                extraction_method="cooccurrence",
            ))

        return relations

    # ── REBEL extraction ─────────────────────────────────────────────────────────

    def _rebel_extract(self, text: str, session_id: str) -> List[Relation]:
        import torch
        inputs = self._rebel_tokenizer(
            text, return_tensors="pt", truncation=True, max_length=512
        )
        with torch.no_grad():
            outputs = self._rebel_model.generate(
                inputs.input_ids,
                attention_mask=inputs.attention_mask,
                max_length=256,
                num_beams=3,
                early_stopping=True,
            )
        decoded = self._rebel_tokenizer.batch_decode(outputs, skip_special_tokens=False)[0]
        return self._parse_rebel_output(decoded, session_id)

    def _parse_rebel_output(self, output: str, session_id: str) -> List[Relation]:
        relations = []
        pattern = r'<triplet>(.*?)<relation>(.*?)</relation>(.*?)</triplet>'
        for i, (subj, rel, obj) in enumerate(re.findall(pattern, output)):
            subj, rel, obj = subj.strip(), rel.strip(), obj.strip()
            if len(subj) < 2 or len(obj) < 2 or len(rel) < 2:
                continue
            relations.append(Relation(
                id=f"{session_id}_rebel_{i}",
                source_name=subj,
                target_name=obj,
                relation_type=rel,
                confidence=0.78,
                extraction_method="rebel",
            ))
        return relations


# ── Singleton ─────────────────────────────────────────────────────────────────

_relation_service: Optional[RelationExtractionService] = None


def get_relation_service() -> RelationExtractionService:
    global _relation_service
    if _relation_service is None:
        _relation_service = RelationExtractionService()
    return _relation_service
