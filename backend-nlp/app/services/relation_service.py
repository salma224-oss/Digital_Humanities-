"""
Relation Extraction Service

Couches d'extraction dans l'ordre de priorité :
1. Mistral API  — extraction LLM structurée (JSON), la plus précise
2. REBEL        — modèle neuronal seq2seq local (si disponible)
3. Pattern-based — regex FR/EN avec filtre de type d'entité cible
4. Co-occurrence — dernier recours (entités consécutives)
"""

import re
import json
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
# Each rule: (regex_between_entities, relation_label, confidence_boost, allowed_target_types)
# allowed_target_types: set of entity type values the TARGET must match (None = any type)
# The regex is tested on the text BETWEEN source and target entity spans.

_FR_PATTERNS: List[Tuple[re.Pattern, str, float, object]] = [
    # Direction / leadership — cible : PER ou ORG
    (re.compile(r'\b(sous la direction|dirig[eéè]|commandé|gouvern[eéè]|men[eéè]|ordonn[eéè])\b', re.I), 'dirige', 0.80, {'PER','ORG'}),
    # Appel / convocation — cible : ORG ou EVT
    (re.compile(r'\b(appel[lé]|convoqué|proclam[eéè]|déclench[eéè])\b', re.I), 'convoque', 0.78, {'ORG','EVT'}),
    # Appartenance / titre — cible : LOC ou ORG uniquement (pas DATE, EVT)
    (re.compile(r'\b(duc|comte|prince|roi|sultan|pape|évêque|seigneur|empereur)\b', re.I), 'titre_de', 0.75, {'LOC','ORG'}),
    # Victoire / défaite militaire
    (re.compile(r'\b(remport[eéè]|bat(t)?u|défait|anéant[iéè]|s.empar[eéè])\b', re.I), 'combat', 0.80),
    # Fondation / création
    (re.compile(r'\b(fond[eéè]|crée?|établ[iéè]|instau[rée]|bâti)\b', re.I), 'fonde', 0.78, {'LOC','ORG'}),
    # Succession / héritage — cible : PER ou ORG
    (re.compile(r'\b(succède|hérit[eéè]|remplace|suit)\b', re.I), 'succède_à', 0.78, {'PER','ORG'}),
    # Appartenance à une entité — cible : ORG
    (re.compile(r'\b(appartient|fait partie|membre de|affilié à|sous l.autorité)\b', re.I), 'fait_partie_de', 0.70, {'ORG'}),
    # Traité / alliance / accord — cible : PER, ORG ou LOC
    (re.compile(r'\b(traité|alliance|accord|coalition|pacte|capitulation)\b', re.I), 'allié_de', 0.72, {'PER','ORG','LOC'}),
    # Localisation géographique — cible : LOC uniquement
    (re.compile(r'\b(situé|localisé|se trouve|réside|habite|établi|né à|mort à|originaire|capitale|ville de)\b', re.I), 'situé_à', 0.65, {'LOC'}),
    # Relation temporelle — cible : DATE ou EVT
    (re.compile(r'\b(durant le règne|pendant la (guerre|bataille|siège)|lors de la|contemporain|à l.époque)\b', re.I), 'contemporain_de', 0.55, {'DATE','EVT'}),
]

_EN_PATTERNS: List[Tuple[re.Pattern, str, float, object]] = [
    (re.compile(r'\b(led|commanded|governed|ruled|ordered)\b', re.I), 'leads', 0.80, {'PER','ORG'}),
    (re.compile(r'\b(called|summoned|declared|launched)\b', re.I), 'calls', 0.78, {'ORG','EVT'}),
    (re.compile(r'\b(duke|count|prince|king|sultan|pope|emperor|bishop)\b', re.I), 'title_of', 0.75, {'LOC','ORG'}),
    (re.compile(r'\b(defeated|captured|conquered|seized|destroyed|routed)\b', re.I), 'fights', 0.80, {'PER','ORG','LOC'}),
    (re.compile(r'\b(founded|established|created|built)\b', re.I), 'founds', 0.78, {'LOC','ORG'}),
    (re.compile(r'\b(succeeded|inherited|replaced)\b', re.I), 'succeeded_by', 0.78, {'PER','ORG'}),
    (re.compile(r'\b(part of|member of|affiliated with|under the authority)\b', re.I), 'part_of', 0.70, {'ORG'}),
    (re.compile(r'\b(treaty|alliance|coalition|pact|agreement)\b', re.I), 'allied_with', 0.72, {'PER','ORG','LOC'}),
    (re.compile(r'\b(located in|situated in|based in|born in|died in|founded in|settled in|capital of)\b', re.I), 'located_at', 0.65, {'LOC'}),
    (re.compile(r'\b(during the (war|battle|siege|reign)|contemporary|at the time of)\b', re.I), 'contemporary_with', 0.55, {'DATE','EVT'}),
]


import time
import hashlib

_CACHE_TTL = 3600  # 1 heure


class RelationExtractionService:
    """
    Extraction de relations en 4 couches ordonnées par coût/qualité :
    Patterns (70%) → REBEL local → Mistral API (25%) → Co-occurrence (5%)

    Un cache TTL 1h évite les appels Mistral redondants pour des textes similaires.
    """

    def __init__(self, config: Optional[RelationConfig] = None):
        self.config = config or RelationConfig()
        self._rebel_model = None
        self._rebel_tokenizer = None
        self._rebel_tried = False
        self._cache: dict = {}   # {hash → (timestamp, relations)}

    # ── Cache ─────────────────────────────────────────────────────────────────

    def _cache_key(self, text: str) -> str:
        return hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]

    def _get_cached(self, key: str):
        if key in self._cache:
            ts, data = self._cache[key]
            if time.time() - ts < _CACHE_TTL:
                return data
            del self._cache[key]
        return None

    def _set_cache(self, key: str, data: list) -> None:
        self._cache[key] = (time.time(), data)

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
        language: str = "fr",
    ) -> List[Relation]:
        """
        Pipeline d'extraction optimisé coût/latence/qualité :
        1. Cache TTL 1h       → 0ms,   gratuit   (si texte déjà traité)
        2. Patterns regex     → <5ms,  gratuit   → 70% des relations
        3. REBEL local        → ~50ms, gratuit   → compléments si modèle dispo
        4. Mistral API        → ~500ms,~0.001€   → paires non couvertes (25%)
        5. Co-occurrence      → <1ms,  gratuit   → dernier recours (5%)
        """
        entities = entities or []
        if len(entities) < 2:
            return []

        # ── Couche 0 : Cache TTL 1h ──────────────────────────────────────────
        cache_key = self._cache_key(text)
        cached = self._get_cached(cache_key)
        if cached is not None:
            logger.info(f"Cache hit — {len(cached)} relations")
            return cached

        # ── Couche 1 : Patterns regex (gratuit, ~70% couverture) ─────────────
        relations = self._pattern_extract(text, entities, session_id)
        covered   = {(r.source_name.lower(), r.target_name.lower()) for r in relations}
        logger.info(f"Patterns: {len(relations)} relations")

        # ── Couche 2 : REBEL local (gratuit si modèle présent) ───────────────
        if self._try_load_rebel():
            try:
                for rel in self._rebel_extract(text, session_id):
                    pair = (rel.source_name.lower(), rel.target_name.lower())
                    if pair not in covered:
                        relations.append(rel)
                        covered.add(pair)
                logger.info(f"After REBEL: {len(relations)} relations")
            except Exception as e:
                logger.warning(f"REBEL failed: {e}")

        # ── Couche 3 : Mistral pour les paires non couvertes (~25%) ──────────
        # Identifie les entités sans aucune relation détectée par les couches précédentes
        named_in_relations = {n for pair in covered for n in pair}
        uncovered_entities = [
            e for e in entities
            if e.name.lower() not in named_in_relations
        ]
        # Appeler Mistral si des entités sont isolées OU si peu de relations trouvées
        if uncovered_entities or len(relations) < max(1, len(entities) // 3):
            try:
                mistral_rels = await self._mistral_relation_extract(
                    text, entities, session_id, language
                )
                added = 0
                for rel in mistral_rels:
                    pair = (rel.source_name.lower(), rel.target_name.lower())
                    if pair not in covered:
                        relations.append(rel)
                        covered.add(pair)
                        added += 1
                logger.info(f"Mistral added {added} new relations")
            except Exception as e:
                logger.warning(f"Mistral relation extraction failed: {e}")

        # ── Couche 4 : Co-occurrence (dernier recours, ~5%) ──────────────────
        if not relations:
            relations = self._cooccurrence_extract(entities, session_id)
            logger.info(f"Co-occurrence fallback: {len(relations)} relations")

        # ── Mise en cache ─────────────────────────────────────────────────────
        self._set_cache(cache_key, relations)
        logger.info(f"Total relations: {len(relations)} (cached for 1h)")
        return relations

    # ── Mistral API extraction ────────────────────────────────────────────────

    async def _mistral_relation_extract(
        self,
        text: str,
        entities: List[Any],
        session_id: str,
        language: str = "fr",
    ) -> List[Relation]:
        """Extraction de relations via Mistral API (JSON structuré).
        Plus précis que les patterns regex : comprend le contexte sémantique.
        """
        from app.services.llm_service import get_llm_service, _LANG_INSTRUCTION
        llm = get_llm_service()
        if not llm.config.api_key:
            return []

        # Liste compacte des entités pour le prompt
        entity_lines = "\n".join(
            f"- {e.name} ({e.type.value if hasattr(e.type, 'value') else e.type})"
            for e in entities[:20]
        )

        valid_types = (
            "dirige, convoque, titre_de, combat, fonde, "
            "succède_à, fait_partie_de, allié_de, situé_à, contemporain_de"
        )

        lang_hint = {
            "fr": "Le texte est en français.",
            "en": "The text is in English. Understand it in English but use the French relation type codes listed below.",
            "ar": "النص باللغة العربية. افهمه بالعربية لكن استخدم أكواد العلاقات الفرنسية المدرجة أدناه.",
            "es": "El texto está en español. Comprénde lo en español pero usa los códigos de relación en francés listados abajo.",
        }.get(language, "")

        system = (
            "Tu es un expert en extraction de relations pour textes historiques. "
            "Tu extrais UNIQUEMENT les relations explicitement présentes dans le texte. "
            "Tu ne dois jamais inventer de relation absente du texte. "
            f"{lang_hint} "
            "Réponds en JSON uniquement."
        )

        prompt = (
            f"## Texte historique\n{text[:2000]}\n\n"
            f"## Entités détectées\n{entity_lines}\n\n"
            f"## Types de relations valides\n{valid_types}\n\n"
            "## Consigne\n"
            "Extrais les relations entre les entités listées, "
            "UNIQUEMENT si elles sont explicitement mentionnées dans le texte.\n"
            "Format de réponse :\n"
            '{"relations": ['
            '{"source": "nom_entité", "relation": "type", "target": "nom_entité", "confidence": 0.75}'
            "]}"
        )

        response = await llm.generate(
            prompt=prompt,
            system=system,
            temperature=0.1,   # très bas : extraction factuelle
            max_tokens=800,
            json_mode=True,
        )

        if not response:
            return []

        try:
            data = json.loads(response)
            raw_relations = data.get("relations", [])
        except (json.JSONDecodeError, AttributeError):
            logger.warning("Mistral relation JSON parse error")
            return []

        _valid_types = {
            "dirige", "convoque", "titre_de", "combat", "fonde",
            "succède_à", "fait_partie_de", "allié_de", "situé_à", "contemporain_de",
        }
        relations: List[Relation] = []
        for i, r in enumerate(raw_relations):
            src  = r.get("source", "").strip()
            tgt  = r.get("target", "").strip()
            rtyp = r.get("relation", "").strip()
            conf = float(r.get("confidence", 0.75))

            if not src or not tgt or not rtyp:
                continue
            if rtyp not in _valid_types:
                continue
            if len(src) < 2 or len(tgt) < 2:
                continue

            relations.append(Relation(
                id=f"{session_id}_mistral_{i}",
                source_name=src,
                target_name=tgt,
                relation_type=rtyp,
                confidence=min(max(conf, 0.50), 1.0),
                extraction_method="mistral",
            ))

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

                # Type des entités source et cible
                src_type = getattr(src, 'type', None)
                tgt_type = getattr(tgt, 'type', None)
                src_t = src_type.value if hasattr(src_type, 'value') else str(src_type)
                tgt_t = tgt_type.value if hasattr(tgt_type, 'value') else str(tgt_type)

                # Test patterns
                matched_label = None
                matched_conf  = 0.55
                for rule in patterns:
                    pattern, label, conf = rule[0], rule[1], rule[2]
                    allowed_targets = rule[3] if len(rule) > 3 else None
                    if not pattern.search(between):
                        continue
                    # Vérifier que le type de la cible est compatible avec la relation
                    if allowed_targets and tgt_t not in allowed_targets:
                        continue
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
