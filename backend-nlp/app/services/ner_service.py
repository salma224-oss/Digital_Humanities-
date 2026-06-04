"""
NER Service — Temporal Atlas
Modèle unique : XLM-RoBERTa fine-tuné (app/models/ner_model)

Labels : PER · LOC · ORG · DATE · EVT  (11 labels BIO)
Langues : fr · en · ar · es · mul
F1 (dev set) : PER 0.91 · LOC 0.85 · ORG 0.72 · DATE 0.73 · EVT 0.72
"""

import os
import asyncio
import threading
import unicodedata
import re
from pathlib import Path
from typing import List, Dict, Any, Optional, Tuple
import torch
import logging

from app.models.schemas import Entity, EntityType

logger = logging.getLogger(__name__)

# ─── Chemins & seuils ────────────────────────────────────────────────────────
_MODEL_PATH        = Path(__file__).parent.parent / "models" / "ner_model"
_CONFIDENCE        = float(os.getenv("NER_CONFIDENCE", "0.70"))   # seuil global (fallback)
_MAX_CHUNK_CHARS   = 1600   # ≈ 400 tokens XLM-R — safe margin sous la limite 512

# Seuils par type : LOC plus permissif (noms géographiques courants à ~0.55-0.65 de proba)
_CONFIDENCE_BY_TYPE: Dict[str, float] = {
    "PER":  float(os.getenv("NER_CONF_PER",  "0.65")),
    "LOC":  float(os.getenv("NER_CONF_LOC",  "0.52")),
    "ORG":  float(os.getenv("NER_CONF_ORG",  "0.62")),
    "EVT":  float(os.getenv("NER_CONF_EVT",  "0.62")),
    "DATE": float(os.getenv("NER_CONF_DATE", "0.62")),
}

# Mapping label BIO → EntityType
_LABEL_MAP: Dict[str, EntityType] = {
    "PER":  EntityType.PER,
    "LOC":  EntityType.LOC,
    "ORG":  EntityType.ORG,
    "DATE": EntityType.DATE,
    "EVT":  EntityType.EVT,   # modèle v2 avec label EVT
}


# ─── Service ─────────────────────────────────────────────────────────────────
class NERService:
    """NER via le modèle XLM-RoBERTa fine-tuné en local (app/models/ner_model)."""

    def __init__(self) -> None:
        self.model      = None
        self.tokenizer  = None
        self._initialized = False
        self._init_lock   = threading.Lock()

    # ── Chargement ──────────────────────────────────────────────────────────

    def initialize(self) -> None:
        """Charge le modèle (thread-safe, idempotent)."""
        if self._initialized:
            return
        with self._init_lock:
            if self._initialized:
                return

            logger.info(f"Chargement NER depuis {_MODEL_PATH} ...")
            from transformers import AutoModelForTokenClassification, AutoTokenizer

            n_cpus = os.cpu_count() or 4
            torch.set_num_threads(n_cpus)
            torch.set_num_interop_threads(max(1, n_cpus // 2))

            self.tokenizer = AutoTokenizer.from_pretrained(str(_MODEL_PATH))
            self.model     = AutoModelForTokenClassification.from_pretrained(str(_MODEL_PATH))
            self.model.eval()
            logger.info("Modèle NER chargé.")
            self._initialized = True

    # ── Point d'entrée principal ─────────────────────────────────────────────

    async def extract_entities(
        self,
        text: str,
        language: str = "auto",
        session_id: str = "default",
    ) -> List[Entity]:
        """Extrait les entités nommées du texte avec le modèle local."""
        if not self._initialized:
            loop = asyncio.get_running_loop()
            await loop.run_in_executor(None, self.initialize)

        if language == "auto":
            language = self.detect_language(text)

        logger.info(f"NER : {len(text)} car., lang={language}")

        # Normaliser le texte avant l'inférence :
        # 1. Markdown  **1914** → 1914  (astérisques perturbent XLM-RoBERTa)
        # 2. Plages    (1789–1815) → 1789 1815  (le modèle voit 2 dates séparées)
        # 3. Parenth.  (732) → 732
        # 4. Siècles   XVIe siècle → 16e siècle  (format vu à l'entraînement)
        clean_text = self._preprocess(text)

        entities = await self._run_model(clean_text)
        entities = self._post_process(entities)

        for i, ent in enumerate(entities):
            ent.id = f"{session_id}_entity_{i}"

        logger.info(f"NER : {len(entities)} entités extraites")
        return entities

    # ── Préprocessing ────────────────────────────────────────────────────────

    _MD_PATTERN = re.compile(r'\*{1,3}([^*]+)\*{1,3}|_{1,3}([^_]+)_{1,3}')

    # Chiffres romains → arabes pour les siècles (I→1 … XXI→21)
    _ROMAN = {
        "I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7,
        "VIII": 8, "IX": 9, "X": 10, "XI": 11, "XII": 12, "XIII": 13,
        "XIV": 14, "XV": 15, "XVI": 16, "XVII": 17, "XVIII": 18,
        "XIX": 19, "XX": 20, "XXI": 21,
    }
    _CENTURY_RE = re.compile(
        r'\b(I{1,3}|IV|VI{0,3}|IX|XI{0,3}|XIV|XV|XVI{0,2}|XVIII|XIX|XX|XXI)'
        r'(e|er|ème|eme|ᵉ)?\s*si[eè]cle\b',
        re.IGNORECASE,
    )

    # Amélioration 2.2 — Siècles en toutes lettres (fr + en)
    # IMPORTANT : les patterns composés (dix-*) AVANT les simples pour éviter
    # que \bneuvi[eè]me matche dans "dix-neuvième" (le tiret crée une frontière \b)
    _TEXT_CENTURIES: List[Tuple[re.Pattern, str]] = [
        # ── Composés d'abord ──────────────────────────────────────────────────
        (re.compile(r'\bdix-?septi[eè]me\s+si[eè]cle\b',    re.I), '17e siècle'),
        (re.compile(r'\bdix-?huiti[eè]me\s+si[eè]cle\b',    re.I), '18e siècle'),
        (re.compile(r'\bdix-?neuvi[eè]me\s+si[eè]cle\b',    re.I), '19e siècle'),
        (re.compile(r'\bvingt-?et-?uni[eè]me\s+si[eè]cle\b',re.I), '21e siècle'),
        # ── Simples ensuite ───────────────────────────────────────────────────
        (re.compile(r'\bpremi[eè]re?\s+si[eè]cle\b',         re.I), '1er siècle'),
        (re.compile(r'\bdeuxi[eè]me\s+si[eè]cle\b',          re.I), '2e siècle'),
        (re.compile(r'\btroisi[eè]me\s+si[eè]cle\b',         re.I), '3e siècle'),
        (re.compile(r'\bquatri[eè]me\s+si[eè]cle\b',         re.I), '4e siècle'),
        (re.compile(r'\bcinqui[eè]me\s+si[eè]cle\b',         re.I), '5e siècle'),
        (re.compile(r'\bsixi[eè]me\s+si[eè]cle\b',           re.I), '6e siècle'),
        (re.compile(r'\bsepti[eè]me\s+si[eè]cle\b',          re.I), '7e siècle'),
        (re.compile(r'\bhuiti[eè]me\s+si[eè]cle\b',          re.I), '8e siècle'),
        (re.compile(r'\bneuvi[eè]me\s+si[eè]cle\b',          re.I), '9e siècle'),
        (re.compile(r'\bdixi[eè]me\s+si[eè]cle\b',           re.I), '10e siècle'),
        (re.compile(r'\bonzi[eè]me\s+si[eè]cle\b',           re.I), '11e siècle'),
        (re.compile(r'\bdouzi[eè]me\s+si[eè]cle\b',          re.I), '12e siècle'),
        (re.compile(r'\btreizi[eè]me\s+si[eè]cle\b',         re.I), '13e siècle'),
        (re.compile(r'\bquatorzi[eè]me\s+si[eè]cle\b',       re.I), '14e siècle'),
        (re.compile(r'\bquinzi[eè]me\s+si[eè]cle\b',         re.I), '15e siècle'),
        (re.compile(r'\bseizi[eè]me\s+si[eè]cle\b',          re.I), '16e siècle'),
        (re.compile(r'\bvingti[eè]me\s+si[eè]cle\b',         re.I), '20e siècle'),
        # ── Anglais ───────────────────────────────────────────────────────────
        (re.compile(r'\bseventeenth\s+century\b', re.I), '17th century'),
        (re.compile(r'\beighteenth\s+century\b',  re.I), '18th century'),
        (re.compile(r'\bnineteenth\s+century\b',  re.I), '19th century'),
        (re.compile(r'\btwentieth\s+century\b',   re.I), '20th century'),
        (re.compile(r'\bfirst\s+century\b',       re.I), '1st century'),
        (re.compile(r'\bsecond\s+century\b',      re.I), '2nd century'),
        (re.compile(r'\bthird\s+century\b',       re.I), '3rd century'),
        (re.compile(r'\bfourteenth\s+century\b',  re.I), '14th century'),
        (re.compile(r'\bfifteenth\s+century\b',   re.I), '15th century'),
        (re.compile(r'\bsixteenth\s+century\b',   re.I), '16th century'),
    ]

    # Amélioration 2.4 — Orthographe historique → moderne
    _OLD_SPELLING: List[Tuple[re.Pattern, str]] = [
        (re.compile(r'\broys?\b',           re.I), 'roi'),
        (re.compile(r'\bsainct\b',          re.I), 'saint'),
        (re.compile(r'\besvêque\b',         re.I), 'évêque'),
        (re.compile(r'\bcompaignie\b',      re.I), 'compagnie'),
        (re.compile(r'\bchrestien\b',       re.I), 'chrétien'),
        (re.compile(r'\bhomme de guerre\b', re.I), 'militaire'),
        (re.compile(r'\bmahomet\b',         re.I), 'Muhammad'),
        # Erreurs OCR courantes (digit-letter)
        (re.compile(r'\bl(\d{3,4})\b'),     r'1\1'),   # "l789" → "1789"
        (re.compile(r'\b(\d{3,4})l\b'),     r'\g<1>1'),# "178l" → "1781"
    ]

    def _preprocess(self, text: str) -> str:
        """Pipeline complet de normalisation avant l'inférence NER :
        1. Artefacts OCR / UGC
        2. Markdown
        3. Formats de dates (parenthèses, plages, siècles romains)
        4. Siècles en toutes lettres (fr + en)
        5. Dates en toutes lettres via dateparser
        6. Orthographe historique → moderne
        7. Normalisation de la casse
        """
        text = self._fix_ocr(text)
        text = self._MD_PATTERN.sub(lambda m: m.group(1) or m.group(2), text)
        text = self._fix_date_formats(text)
        text = self._fix_text_centuries(text)
        text = self._fix_text_dates(text)
        text = self._fix_old_spelling(text)
        text = self._fix_casing(text)
        return text

    # ── Amélioration 2.1 — Artefacts OCR / UGC ──────────────────────────────

    # Ligatures typographiques → ASCII
    _LIGATURES = str.maketrans({
        'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬀ': 'ff', 'ﬃ': 'ffi', 'ﬄ': 'ffl',
        'ﬅ': 'ft', 'ﬆ': 'st', 'œ': 'oe', 'Œ': 'OE',
        'æ': 'ae', 'Æ': 'AE',
        '’': "'", '‘': "'", '“': '"', '”': '"',
        '—': '—', '–': '–',
    })

    def _fix_ocr(self, text: str) -> str:
        """Corrige les artefacts OCR et UGC les plus fréquents."""
        # Ligatures et caractères non-standards
        text = text.translate(self._LIGATURES)
        # Coupures de mots avec tiret en fin de ligne : "Révo-\nlution" → "Révolution"
        text = re.sub(r'(\w)-\s*\n\s*(\w)', r'\1\2', text)
        # Lettres espacées (OCR mauvaise segmentation) : "N a p o l é o n" → "Napoléon"
        # (?<!\w) : ne s'applique qu'en début de mot — évite "Mehmed II ferma" → "Mehmed IIferma"
        text = re.sub(r'(?<!\w)([A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ])\s(?=[a-zàâéèêëîïôùûüœç])', r'\1', text)
        # Espaces multiples → espace simple
        text = re.sub(r' {2,}', ' ', text)
        # Ponctuation collée aux mots (OCR) : "France.Louis" → "France. Louis"
        text = re.sub(r'([.!?])([A-ZÀÂÉÈÊËÎÏÔÙÛÜŒÇ])', r'\1 \2', text)
        return text.strip()

    # ── Formats de dates (ancienne logique, refactorisée) ────────────────────

    def _fix_date_formats(self, text: str) -> str:
        # (1789–1815) → 1789 1815
        text = re.sub(r'\((\d{3,4})\s*[–—\-]\s*(\d{3,4})\)',
                      lambda m: f"{m.group(1)} {m.group(2)}", text)
        # (732) → 732
        text = re.sub(r'\((\d{3,4})\)', r'\1', text)
        # 1914–1918 → 1914 1918
        text = re.sub(r'(\d{3,4})\s*[–—]\s*(\d{3,4})',
                      lambda m: f"{m.group(1)} {m.group(2)}", text)
        # Siècles romains : XVIe → 16e
        def _to_arabic(m: re.Match) -> str:
            n = self._ROMAN.get(m.group(1).upper(), 0)
            return f"{n}{m.group(2) or 'e'} siècle" if n else m.group(0)
        return self._CENTURY_RE.sub(_to_arabic, text)

    # ── Amélioration 2.2 — Siècles en toutes lettres ────────────────────────

    def _fix_text_centuries(self, text: str) -> str:
        for pattern, replacement in self._TEXT_CENTURIES:
            text = pattern.sub(replacement, text)
        return text

    # ── Amélioration 2.2 — Dates en toutes lettres via dateparser ───────────

    _MONTH_FR = {
        1: 'janvier', 2: 'février', 3: 'mars', 4: 'avril',
        5: 'mai', 6: 'juin', 7: 'juillet', 8: 'août',
        9: 'septembre', 10: 'octobre', 11: 'novembre', 12: 'décembre',
    }

    def _fix_text_dates(self, text: str) -> str:
        """Convertit les dates en toutes lettres en format numérique.
        Exemples :
        - 'mil sept cent soixante-neuf' → '1769'
        - 'le quinze juillet mil huit cent' → '15 juillet 1800'
        Utilise dateparser si disponible, sinon patterns regex.
        """
        try:
            from dateparser.search import search_dates
            results = search_dates(
                text,
                languages=['fr', 'en'],
                settings={
                    'PREFER_DAY_OF_MONTH': 'first',
                    'RETURN_TIME_AS_PERIOD': True,
                    'RETURN_AS_TIMEZONE_AWARE': False,
                    'PREFER_LOCALE_DATE_ORDER': False,
                },
            )
            if results:
                for date_str, date_obj in reversed(results):
                    # Ignorer les matchs trop courts (risque de faux positifs)
                    if len(date_str) < 8 or not date_obj:
                        continue
                    # Ignorer les dates déjà en format numérique
                    if re.search(r'\d', date_str):
                        continue
                    year = date_obj.year
                    if not (500 <= year <= 2050):
                        continue
                    # Format de remplacement
                    if date_obj.month != 1 or date_obj.day != 1:
                        normalized = (
                            f"{date_obj.day} {self._MONTH_FR[date_obj.month]} {year}"
                        )
                    else:
                        normalized = str(year)
                    text = text.replace(date_str, normalized, 1)
        except Exception:
            pass  # dateparser non disponible ou erreur → continuer sans lui
        return text

    # ── Amélioration 2.4 — Orthographe historique ───────────────────────────

    def _fix_old_spelling(self, text: str) -> str:
        for pattern, replacement in self._OLD_SPELLING:
            text = pattern.sub(replacement, text)
        return text

    # ── Amélioration 2.4 — Normalisation de la casse ────────────────────────

    def _fix_casing(self, text: str) -> str:
        """Recapitalise les textes clairement en minuscules (OCR, UGC).
        Applique uniquement si le texte semble entièrement en minuscules.
        """
        words = text.split()
        if not words:
            return text

        # Calculer le ratio majuscules / mots alphabétiques
        alpha_words = [w for w in words if w[0].isalpha()]
        if not alpha_words:
            return text

        upper_ratio = sum(1 for w in alpha_words if w[0].isupper()) / len(alpha_words)

        # Si moins de 10% de mots commencent par une majuscule → recapitaliser
        if upper_ratio < 0.10:
            # Capitaliser le début de chaque phrase
            text = re.sub(
                r'(^|(?<=[.!?])\s+)([a-zàâéèêëîïôùûüœç])',
                lambda m: m.group(1) + m.group(2).upper(),
                text,
            )

        return text

    # ── Fallback regex pour les dates manquées ───────────────────────────────

    _MONTHS_PAT = (
        r'janvier|f[eé]vrier|mars|avril|mai|juin|juillet|ao[uû]t|'
        r'septembre|octobre|novembre|d[eé]cembre'
    )
    # Liste de (pattern, group_index) :
    #   group_index=0 → utiliser m.group(0) comme nom d'entité
    #   group_index>0 → utiliser m.group(N) (retire le mot-clé du nom)
    _DATE_FALLBACK_RES: List[Tuple[re.Pattern, int]] = []  # initialisé après la classe

    def _date_fallback(self, text: str, existing: List[Entity]) -> List[Entity]:
        """Capture les dates que le modèle a manquées (formats numériques français)."""
        if not self._DATE_FALLBACK_RES:
            return []

        covered: set = {
            (e.start_pos, e.end_pos)
            for e in existing
            if getattr(e, "type", None) in (EntityType.DATE, "DATE")
        }

        def _overlaps(s: int, e: int) -> bool:
            return any(cs <= s < ce or cs < e <= ce or (s <= cs and e >= ce)
                       for cs, ce in covered)

        new_ents: List[Entity] = []
        for pattern, grp in self._DATE_FALLBACK_RES:
            for m in pattern.finditer(text):
                if grp:
                    start = m.start(grp)
                    end   = m.end(grp)
                    name  = m.group(grp)
                else:
                    start = m.start()
                    end   = m.end()
                    name  = m.group(0).strip()
                yr_m = re.search(r'\d{3,4}', name)
                if not yr_m or not (500 <= int(yr_m.group(0)) <= 2050):
                    continue
                if _overlaps(start, end):
                    continue
                norm = self._normalize(name)
                new_ents.append(Entity(
                    id=f"ent_date_fb_{start}",
                    name=name,
                    type=EntityType.DATE,
                    confidence=0.90,
                    start_pos=start,
                    end_pos=end,
                    context=text[max(0, start - 80): min(len(text), end + 80)],
                    normalized_name=norm,
                    date_iso=self._parse_date(name),
                ))
                covered.add((start, end))
        return new_ents

    # ── Inférence ────────────────────────────────────────────────────────────

    async def _run_model(self, text: str) -> List[Entity]:
        """Lance le modèle sur tous les chunks du texte (async / thread pool).
        Les chunks sont traités en parallèle via asyncio.gather pour réduire la latence.
        """
        if not self.model or not self.tokenizer:
            return []

        chunks = self._split_into_chunks(text)
        loop   = asyncio.get_running_loop()

        tasks = [
            loop.run_in_executor(None, self._infer_chunk, chunk_text, char_offset, text)
            for chunk_text, char_offset in chunks
        ]
        results = await asyncio.gather(*tasks)

        entities: List[Entity] = []
        for chunk_ents in results:
            entities.extend(chunk_ents)

        entities.extend(self._date_fallback(text, entities))
        return entities

    def _infer_chunk(
        self,
        chunk: str,
        char_offset: int,
        full_text: str,
    ) -> List[Entity]:
        """Inférence XLM-RoBERTa sur un chunk — retourne les entités avec positions globales."""
        inputs = self.tokenizer(
            chunk,
            return_tensors="pt",
            truncation=True,
            max_length=512,
            return_offsets_mapping=True,
        )
        offset_mapping = inputs.pop("offset_mapping")[0]

        with torch.no_grad():
            outputs = self.model(**inputs)

        probs       = torch.softmax(outputs.logits, dim=2)[0]
        predictions = torch.argmax(outputs.logits, dim=2)[0]
        id2label    = self.model.config.id2label

        special_ids = {
            self.tokenizer.cls_token_id,
            self.tokenizer.sep_token_id,
            self.tokenizer.pad_token_id,
        }

        entities: List[Entity] = []
        current: Optional[Dict[str, Any]] = None

        # Caractères qui délimitent une frontière de mot
        _STOP = frozenset(' \t\n.,;:!?()[]{}"’‘“”')

        def _flush(ent: dict) -> None:
            start, end = ent["start"], ent["end"]

            # Étendre vers l'arrière : corrige "bain II" → "Urbain II",
            # "érusalem" → "Jérusalem" (sous-token B- manqué en début de mot)
            while start > 0 and chunk[start - 1] not in _STOP and chunk[start - 1] != "'":
                start -= 1

            # Étendre vers l'avant : corrige "Ég" → "Égypte",
            # "10" → "1095" (I- non prédit sur les derniers sous-tokens)
            while end < len(chunk) and chunk[end] not in _STOP:
                end += 1

            name = chunk[start:end].strip()
            if not name:
                return
            ent["name"]  = name
            ent["start"] = start + char_offset
            ent["end"]   += char_offset
            entities.append(self._build_entity(ent, full_text))

        for i, (token_id, pred_id) in enumerate(
            zip(inputs["input_ids"][0], predictions)
        ):
            if token_id.item() in special_ids:
                continue

            label      = id2label[pred_id.item()]
            char_start = int(offset_mapping[i][0]) if i < len(offset_mapping) else 0
            char_end   = int(offset_mapping[i][1]) if i < len(offset_mapping) else 0

            if label.startswith("B-"):
                if current:
                    _flush(current)
                etype = label[2:]
                if etype in _LABEL_MAP:
                    current = {
                        "type":       _LABEL_MAP[etype],
                        "start":      char_start,
                        "end":        char_end,
                        "confidence": float(probs[i, pred_id.item()]),
                    }
                else:
                    current = None

            elif label.startswith("I-") and current:
                if char_end > 0:
                    current["end"] = char_end

            else:
                if current:
                    _flush(current)
                    current = None

        if current:
            _flush(current)

        return entities

    # ── Post-traitement ──────────────────────────────────────────────────────

    # Artefacts du tokeniseur XLM-RoBERTa à nettoyer en fin de span
    _TRAILING_GARBAGE = re.compile(
        r"""[\s,.''''\-]+$"""
        r"""|(?:\s+(?:d|de|du|des|l|le|la|les|d'|l'|un|une|au|aux|en|et|ou))$""",
        re.IGNORECASE,
    )

    # Mots-clés d'événements historiques → reclassifier ORG en EVT
    _EVT_KEYWORDS = re.compile(
        r'^(?:la\s+|le\s+|les\s+|l\'|une?\s+)?'
        r'(?:premi[e]?res?\s+|deuxi[e]?mes?\s+|troisi[e]?mes?\s+|\d+e?\s+)?'
        r'(?:guerre|bataille|siege|croisade|reconquete|'
        r'peste|epidemie|pandemie|revolution|terreur|'
        r'inquisition|traite|paix|concile|'
        r'schisme|reforme|reformes?|'
        r'massacre|pogrom|insurrection|'
        r'conquete|invasion|blocus|'
        r'prise\s+de|chute\s+de|sac\s+de)',
        re.IGNORECASE,
    )
    _WEAK_EVT_ALONE = re.compile(
        r'^(?:la\s+|le\s+|l\')?(?:prise|chute|sac)$', re.IGNORECASE
    )

    # Institutions souvent classées LOC → ORG
    _INSTITUTION_RE = re.compile(
        r'(?:Universit[eé]|[Ff]acult[eé]|[Éé]cole|[Aa]cad[eé]mie|[Ii]nstitut|'
        r'[Pp]arlement|[Ss]énat|[Cc]onseil|[Cc]omit[eé]|[Ll]igue|[Cc]onfédération|'
        r'[Oo]rdre|[ÉéEe]glise|[Aa]bbaye|[Mm]onast[eè]re|[Cc]athédrale|[Bb]asilique|'
        r'[Pp]apauté|[Ss]ultan|[Cc]alifat|[Ee]mpire|[Rr]oyaume|[Rr]épublique)',
        re.IGNORECASE,
    )

    # Groupes ethniques/nationaux souvent classés LOC → ORG
    _PEOPLE_SUFFIXES = re.compile(
        r'(?:seldjoukides?|ottomans?|mongols?|byzantins?|francs?|normands?|arabes?'
        r'|vikings?|croisés?|chrétiens?|musulmans?|juifs?|grecs?|latins?|sarrasins?'
        r'|turcs?|maures?|berbères?|slavs?|romains?|goths?|vandales?|huns?)',
        re.IGNORECASE,
    )

    # Pays/villes connus parfois classés ORG → LOC
    _KNOWN_LOCATIONS = re.compile(
        r'^(?:France|Angleterre|Espagne|Portugal|Italie|Allemagne|Autriche|Prusse|'
        r'Pologne|Hongrie|Russie|Suède|Danemark|Norvège|Hollande|Pays-Bas|Belgique|'
        r'Suisse|Grèce|Turquie|Maroc|Algérie|Tunisie|Égypte|Syrie|Irak|Perse|Inde|Chine|'
        r'Écosse|Irlande|Galles|Bretagne|Normandie|Bourgogne|Flandre|Provence|'
        r'Lorraine|Alsace|Champagne|Aquitaine|Gascogne|Languedoc|Castille|Aragon|'
        r'Catalogne|Andalousie|Lombardie|Toscane|Sicile|Sardaigne|Naples|Venise|'
        r'Gênes|Florence|Rome|Constantinople|Jérusalem|Damas|Bagdad|Le Caire|'
        r'Alexandrie|Carthage|Valmy|Waterloo|Austerlitz|Wagram|Marengo|'
        r'Crécy|Azincourt|Poitiers|Bouvines|Verdun|Marne|Somme|'
        r'Europe|Asie|Afrique|Amérique|Moyen-Orient|Orient|Occident)$',
        re.IGNORECASE,
    )

    # Titres seuls extraits comme ORG → supprimer
    _TITLE_ONLY_RE = re.compile(
        r'^(?:roi|reine|[Ee]mpereur|[Ii]mpératrice|[Pp]ape|[Dd]uc|[Dd]uchesse|'
        r'[Pp]rince|[Pp]rincesse|[Cc]omte|[Cc]omtesse|[Ss]ultan|[Cc]alife|'
        r'[Gg]énéral|[Mm]aréchal|[Pp]résident|seigneur|[Cc]ardinal|'
        r'(?:roi|reine)\s+de\s+\S+)$',
        re.IGNORECASE,
    )

    # Prépositions finales sur les spans PER
    _PER_TRAILING_PREP = re.compile(
        r'\s+(?:de|d\'|du|des|la|le|les|l\'|en|et|ou|à|au|aux|von|van|of|the)$',
        re.IGNORECASE,
    )

    def _clean_name(self, name: str) -> str:
        name = name.replace("▁", " ").strip()
        for _ in range(3):
            cleaned = self._TRAILING_GARBAGE.sub("", name).strip()
            if cleaned == name:
                break
            name = cleaned
        return name

    def _post_process(self, entities: List[Entity]) -> List[Entity]:
        """Nettoie, reclassifie et déduplique les entités du modèle."""
        seen:    Dict[Tuple, Entity] = {}
        cleaned: List[Entity]        = []

        for ent in entities:
            ent.name = self._clean_name(ent.name)

            etype_val = ent.type.value if hasattr(ent.type, "value") else str(ent.type)
            threshold = _CONFIDENCE_BY_TYPE.get(etype_val, _CONFIDENCE)
            if ent.confidence < threshold:
                continue
            if len(ent.name.strip()) < 2:
                continue
            if re.match(r'^[a-zàâéèêëîïôùûü]{1,3}$', ent.name.strip()):
                continue

            # Normaliser type si nécessaire
            if not hasattr(ent.type, "value"):
                try:
                    ent.type = EntityType(str(ent.type))
                except ValueError:
                    continue
            t = ent.type.value

            norm = self._normalize(ent.name)

            # Reclassifications
            if t == "PER":
                ent.name = self._PER_TRAILING_PREP.sub("", ent.name).strip()
                norm     = self._normalize(ent.name)

            if t == "LOC" and self._PEOPLE_SUFFIXES.search(ent.name):
                ent.type, t = EntityType.ORG, "ORG"

            if t == "LOC" and self._INSTITUTION_RE.search(ent.name):
                ent.type, t = EntityType.ORG, "ORG"

            if t == "ORG" and self._KNOWN_LOCATIONS.match(ent.name):
                ent.type, t = EntityType.LOC, "LOC"

            if t in ("ORG", "MISC") and self._EVT_KEYWORDS.search(norm):
                ent.type, t = EntityType.EVT, "EVT"

            if t == "EVT" and self._WEAK_EVT_ALONE.match(ent.name):
                continue

            if t == "ORG" and self._TITLE_ONLY_RE.match(ent.name):
                continue

            ent.normalized_name = norm
            key = (norm, t)

            if key in seen:
                if ent.confidence > seen[key].confidence:
                    seen[key] = ent
            else:
                seen[key] = ent
                cleaned.append(ent)

        resolved = [
            seen[(e.normalized_name, e.type.value)]
            for e in cleaned
            if (e.normalized_name, e.type.value) in seen
        ]

        # Supprimer les sous-spans absorbés par un span plus long du même type
        # Index par type pour éviter O(n²) : on ne compare que les entités du même type
        by_type: Dict[str, List[str]] = {}
        for ent in resolved:
            by_type.setdefault(ent.type.value, []).append(ent.normalized_name)

        final: List[Entity] = []
        for ent in resolved:
            same_type_names = by_type.get(ent.type.value, [])
            absorbed = any(
                ent.normalized_name != other_name
                and ent.normalized_name in other_name
                for other_name in same_type_names
            )
            if not absorbed:
                final.append(ent)

        return final

    # ── Utilitaires ──────────────────────────────────────────────────────────

    def _split_into_chunks(self, text: str) -> List[Tuple[str, int]]:
        """Découpe le texte aux frontières de phrases (≤ _MAX_CHUNK_CHARS)."""
        sentence_ends = [m.end() for m in re.finditer(r"[.!?]\s+", text)]
        boundaries    = [0] + sentence_ends + [len(text)]
        chunks: List[Tuple[str, int]] = []
        chunk_start = 0

        for i in range(1, len(boundaries)):
            candidate_end = boundaries[i]
            if (
                candidate_end - chunk_start > _MAX_CHUNK_CHARS
                and chunk_start < boundaries[i - 1]
            ):
                chunk_text = text[chunk_start : boundaries[i - 1]].strip()
                if chunk_text:
                    chunks.append((chunk_text, chunk_start))
                chunk_start = boundaries[i - 1]

        trailing = text[chunk_start:].strip()
        if trailing:
            chunks.append((trailing, chunk_start))

        if not chunks:
            chunks = [(text[:_MAX_CHUNK_CHARS], 0)]

        return chunks

    def _build_entity(self, data: Dict[str, Any], text: str) -> Entity:
        start = data.get("start", 0)
        end   = data.get("end", start)

        context = text[max(0, start - 80) : min(len(text), end + 80)]
        norm    = self._normalize(data["name"])

        return Entity(
            id=f"ent_{hash(norm)}_{start}",
            name=data["name"].replace("▁", " ").strip(),
            type=data["type"],
            confidence=data.get("confidence", 0.8),
            start_pos=start,
            end_pos=end,
            context=context,
            normalized_name=norm,
            date_iso=self._parse_date(data["name"])
            if data["type"] in (EntityType.DATE, "DATE")
            else None,
        )

    def detect_language(self, text: str) -> str:
        french_words  = {"la", "le", "les", "de", "du", "des", "et", "en", "est", "à", "par", "une", "un"}
        arabic_count  = sum(1 for c in text if "؀" <= c <= "ۿ")
        if arabic_count > len(text) * 0.1:
            return "ar"
        if len(set(text.lower().split()) & french_words) >= 2:
            return "fr"
        return "en"

    def _normalize(self, text: str) -> str:
        if not text:
            return ""
        text = unicodedata.normalize("NFD", text.lower().strip())
        text = "".join(c for c in text if unicodedata.category(c) != "Mn")
        return " ".join(text.split())

    def _parse_date(self, date_str: str) -> Optional[str]:
        year_match = re.search(r"\b(1[0-9]{3}|20[0-2][0-9])\b", date_str)
        if not year_match:
            return None
        year   = year_match.group(1)
        months = {
            "janvier": "01", "février": "02", "fevrier": "02", "mars": "03",
            "avril": "04", "mai": "05", "juin": "06", "juillet": "07",
            "août": "08", "aout": "08", "septembre": "09", "octobre": "10",
            "novembre": "11", "décembre": "12", "december": "12",
            "january": "01", "february": "02", "march": "03", "april": "04",
            "june": "06", "july": "07", "august": "08", "september": "09",
            "october": "10", "november": "11",
        }
        for name, num in months.items():
            if name in date_str.lower():
                return f"{year}-{num}-01"
        return f"{year}-01-01"


# Initialisation des patterns fallback DATE (après la définition de la classe
# pour pouvoir référencer _MONTHS_PAT via f-string).
# Tuples (pattern, group_index) : group>0 retire le mot-clé du nom d'entité.
_MP = NERService._MONTHS_PAT
NERService._DATE_FALLBACK_RES = [
    # Date complète : "le 15 août 1769", "2 décembre 1804"  → group=0 (tout le match)
    (re.compile(rf'\b(?:le\s+)?(\d{{1,2}})\s+({_MP})\s+(\d{{3,4}})\b', re.IGNORECASE), 0),
    # Mois + année : "en août 1798", "mars 1814"           → group=0
    (re.compile(rf'\b({_MP})\s+(\d{{3,4}})\b', re.IGNORECASE), 0),
    # Année seule avec mot-clé : "en 1796", "vers 1800"    → group=1 (que l'année)
    (re.compile(
        r'(?:^|\b)(?:en|vers|de|depuis|apr[eè]s|avant|d[eè]s|jusqu\'en|jusqu\'à|'
        r'à\s+partir\s+de|au\s+cours\s+de)\s+(\d{3,4})\b',
        re.IGNORECASE,
    ), 1),
]

# ─── Singleton ───────────────────────────────────────────────────────────────
_ner_service: Optional[NERService] = None


def get_ner_service() -> NERService:
    global _ner_service
    if _ner_service is None:
        _ner_service = NERService()
        _ner_service.initialize()
    return _ner_service
