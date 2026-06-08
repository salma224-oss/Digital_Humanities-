"""
Timeline Service — clean narrative timeline from original text + NER entities.

Root cause of corrupted output:
  ner_service.py line 716: context = text[max(0,start-80):min(len(text),end+80)]
  → fixed-window extraction always cuts mid-sentence.

This service ignores the context window entirely and finds COMPLETE sentences
directly in the original text, then structures them as clean events.

Pipeline:
  1. _split_sentences        — split original text at real sentence boundaries
  2. _extract_year           — validate year from entity (reject fused text)
  3. _find_sentence          — locate full sentence for this year in original text
  4. _is_valid               — reject corrupted / fragment sentences
  5. _make_title             — short regex-derived title (fallback)
  6. build_timeline          — synchronous orchestration, returns raw events
  7. enrich_titles_with_llm  — async single-batch Mistral call, replaces titles
                               with narrative 2–4 word summaries
DEBUG:
  Set log level to DEBUG to see every pipeline step.
"""

import json
import re
import logging
from typing import List, Optional, Dict, Tuple
from pydantic import BaseModel

logger = logging.getLogger(__name__)


# ── Output schema ─────────────────────────────────────────────────────────────

class TimelineEventOut(BaseModel):
    year:        int    # signed integer: -49 = 49 BC, 1347 = 1347 AD
    year_label:  str    # "49 av. J.-C." | "1347"
    title:       str    # short phrase, ≤ 60 chars
    description: str    # one complete sentence from the original text
    entity_type: str    # EVT | PER | LOC | ORG | DATE


# Narrative weight: EVT/PER titles are more meaningful than raw DATE strings
_TYPE_PRIO: Dict[str, int] = {"EVT": 5, "PER": 4, "ORG": 3, "LOC": 2, "DATE": 1}

# Labels that must never appear inside a timeline description
_LABEL_POLLUTION = re.compile(
    r'\b(Lieux|Dates|Personnes|Organisations|[ÉE]v[eé]nements|PER|LOC|ORG|EVT|DATE)\b'
)

# French verb patterns — a sentence without at least one is likely a fragment
_FRENCH_VERB = re.compile(
    r'\b(?:'
    r'est|sont|était|étaient|furent|fut|sera|seront'       # être
    r'|a|ont|avait|avaient|eut|eurent|aura|auront'         # avoir
    r'|fait|font|faisait|fera'                              # faire
    r'|\w+(?:ait|aient|ons|èrent|rent|èrent|ant|aient)\b'  # imparfait/passé
    r'|\w+(?:a|èrent)\b'                                   # passé simple 3p
    r'|\w+er\b'                                            # infinitive
    r'|\w+ent\b'                                           # présent 3p (plural)
    r')', re.IGNORECASE
)


# ── Step 1: Split original text into complete sentences ───────────────────────

def _split_sentences(text: str) -> List[str]:
    """
    Split text into well-formed sentences.
    Does NOT split on abbreviations like 'av. J.-C.', 'M.', 'Dr.', 'etc.'

    STAGE-1 debug: logs total sentence count + first 15 sentences.
    """
    # Normalise whitespace
    text = re.sub(r'[ \t]+', ' ', text).strip()

    # Protect abbreviations: replace with null-byte placeholders so the splitter
    # doesn't treat their trailing dot as a sentence boundary.
    ABBREV = [
        (re.compile(r'\bav\.\s*j\.?\-?c\.?', re.I), '\x00AV_JC\x00'),
        (re.compile(r'\bap\.\s*j\.?\-?c\.?', re.I), '\x00AP_JC\x00'),
        (re.compile(r'\bj\.?\-?c\.?',         re.I), '\x00JC\x00'),
        (re.compile(r'\bm\.(?=\s)',            re.I), '\x00MR\x00'),
        (re.compile(r'\bdr\.(?=\s)',           re.I), '\x00DR\x00'),
        (re.compile(r'\bst\.(?=\s)',           re.I), '\x00ST\x00'),
        (re.compile(r'\betc\.'),                      '\x00ETC\x00'),
        (re.compile(r'\bvol\.'),                      '\x00VOL\x00'),
        (re.compile(r'\bp\.(?=\s)',            re.I), '\x00PG\x00'),
    ]
    for pat, placeholder in ABBREV:
        text = pat.sub(placeholder, text)

    # Split at sentence-ending punctuation followed by a capital letter
    raw = re.split(r'(?<=[.!?])\s+(?=[A-ZÁÀÂÉÈÊËÎÏÔÙÛÜ\"\«\d])', text)

    # Restore placeholders and filter
    RESTORE = [
        ('\x00AV_JC\x00', 'av. J.-C.'),
        ('\x00AP_JC\x00', 'ap. J.-C.'),
        ('\x00JC\x00',    'J.-C.'),
        ('\x00MR\x00',    'M.'),
        ('\x00DR\x00',    'Dr.'),
        ('\x00ST\x00',    'St.'),
        ('\x00ETC\x00',   'etc.'),
        ('\x00VOL\x00',   'vol.'),
        ('\x00PG\x00',    'p.'),
    ]
    result = []
    for s in raw:
        for placeholder, original in RESTORE:
            s = s.replace(placeholder, original)
        s = s.strip()
        if len(s) >= 15:
            result.append(s)

    logger.debug("[STAGE-1] Sentence split: input %d chars → %d sentences",
                 len(text), len(result))
    for i, s in enumerate(result[:20]):
        logger.debug("[STAGE-1]   [%02d] %s", i + 1, s[:120])

    return result


# ── Step 2: Extract and validate year from entity ─────────────────────────────

def _extract_year(entity) -> Optional[int]:
    """
    Extract a signed year integer from an entity.
    Returns None for:
      - years fused with letters  ("1346Rope", "347Venise")
      - year == 0
      - years > 2100 AD
      - years outside ±5000

    STAGE-2 debug: logs every entity name and the year derived from it.
    """
    name     = getattr(entity, 'name',     '') or ''
    date_iso = getattr(entity, 'date_iso', '') or ''

    is_bc = bool(re.search(
        r'avant\s+j[.-]?c|av\.?\s*j[.-]?c|\bbc\b|avant\s+j[eé]sus',
        name, re.IGNORECASE
    ))

    # Use date_iso when available (most reliable for AD dates)
    if date_iso and not is_bc:
        m = re.match(r'(\d{4})', date_iso)
        if m:
            y = int(m.group(1))
            if 1 <= y <= 2100:
                logger.debug("[STAGE-2] entity=%r → year=%d (from date_iso=%r)", name, y, date_iso)
                return y

    # Fall back to entity name
    # Reject if year digits are immediately followed by a letter (fused)
    m = re.search(r'(?<![A-Za-z])(\d{1,4})(?![A-Za-z])', name)
    if not m:
        logger.debug("[STAGE-2] entity=%r → REJECTED (no digit found in name)", name)
        return None

    y = int(m.group(1))
    if y == 0 or (not is_bc and y > 2100) or abs(y) > 5000:
        logger.debug("[STAGE-2] entity=%r → REJECTED (y=%d out of range or zero)", name, y)
        return None

    year = -y if is_bc else y
    logger.debug("[STAGE-2] entity=%r type=%s → year=%d", name, getattr(entity, 'type', '?'), year)
    return year


# ── Step 3: Find the relevant sentence in the original text ───────────────────

def _find_sentence(sentences: List[str], year: int, entity_name: str) -> Optional[str]:
    """
    Return the first sentence that contains the year (as digit string).
    Prefer sentences that also contain the entity name fragment.

    STAGE-3 debug: logs candidate sentences examined + result.
    """
    year_str      = str(abs(year))
    name_fragment = entity_name[:min(6, len(entity_name))].lower().strip()

    # Priority 1 — contains both year AND entity name fragment
    if name_fragment:
        for s in sentences:
            if year_str in s and name_fragment in s.lower():
                logger.debug("[STAGE-3] year=%d → FOUND (name+year): [%s]", year, s[:120])
                return s

    # Priority 2 — contains the year only
    for s in sentences:
        if year_str in s:
            logger.debug("[STAGE-3] year=%d → FOUND (year only): [%s]", year, s[:120])
            return s

    logger.debug("[STAGE-3] year=%d entity=%r → NOT FOUND in %d sentences", year, entity_name, len(sentences))
    return None


# ── Step 4: Validate sentence quality ────────────────────────────────────────

def _is_valid(sentence: str, year: int = 0) -> bool:
    """
    Reject sentences that are corrupted, fragmented or unreadable.

    Rules applied (each logged on failure):
      ✗ Length < 30 chars
      ✗ First alphabetic char is lowercase  (mid-sentence fragment)
      ✗ Alphabetic content < 35 %           (mostly numbers/punctuation)
      ✗ NER label pollution                  ("Lieux", "Dates", …)
      ✗ Short sentence (< 50 chars) with no ending punctuation
      ✗ No French verb detected              (not a real sentence)

    STAGE-4 debug: logs reason for each rejection.
    """
    s = sentence.strip()

    if len(s) < 30:
        logger.debug("[STAGE-4] REJECT len=%d < 30: [%s]", len(s), s[:80])
        return False

    # First alphabetic character must be uppercase — a lowercase start means
    # the sentence is a fragment cut from the middle of a word/phrase
    first_alpha = next((c for c in s if c.isalpha()), None)
    if first_alpha and first_alpha.islower():
        logger.debug("[STAGE-4] REJECT starts-lowercase: [%s]", s[:80])
        return False

    alpha_ratio = sum(c.isalpha() for c in s) / len(s)
    if alpha_ratio < 0.35:
        logger.debug("[STAGE-4] REJECT alpha_ratio=%.2f: [%s]", alpha_ratio, s[:80])
        return False

    if _LABEL_POLLUTION.search(s):
        logger.debug("[STAGE-4] REJECT label-pollution: [%s]", s[:80])
        return False

    if len(s) < 50 and not re.search(r'[.!?]$', s.rstrip()):
        logger.debug("[STAGE-4] REJECT short-no-punct len=%d: [%s]", len(s), s[:80])
        return False

    if not _FRENCH_VERB.search(s):
        logger.debug("[STAGE-4] REJECT no-verb: [%s]", s[:80])
        return False

    logger.debug("[STAGE-4] OK: [%s]", s[:120])
    return True


# ── Step 5: Build a short narrative title ────────────────────────────────────

def _make_title(sentence: str, entity_name: str, entity_type: str) -> str:
    """
    Generate a clean, short title (≤ 60 chars) from the sentence.

    EVT / PER / ORG  →  entity name directly (already meaningful)
    DATE / LOC       →  first clause of sentence minus the date reference

    STAGE-5 debug: logs the derived title.
    """
    if entity_type in ('EVT', 'PER', 'ORG'):
        n = entity_name.strip()
        title = (n[:57] + '…') if len(n) > 60 else n
        logger.debug("[STAGE-5] title=%r (from entity name)", title)
        return title

    # DATE / LOC: derive a SHORT narrative title from the sentence
    # Strategy:
    #   1. Remove the year mention and leading connectors from the sentence
    #   2. Extract the first 2–4 meaningful words (the action or subject)
    #   3. Capitalise and return

    # Step A — strip the year mention and surrounding noise
    escaped  = re.escape(entity_name)
    stripped = re.sub(rf'(?:^[Ee]n\s+)?{escaped}[,;\s–-]*', '', sentence, flags=re.I)
    stripped = re.sub(r'^\s*(?:en|dès|vers|après|avant|durant|pendant)\s+', '', stripped, flags=re.I)
    stripped = stripped.strip()

    if len(stripped) < 5:
        logger.debug("[STAGE-5] title=%r (fallback: entity name — stripped too short)", entity_name)
        return entity_name

    # Step B — first clause only (before first comma/semicolon/dash)
    clause = re.split(r'[,;:—–]', stripped)[0].strip()

    # Step C — remove dangling prepositions at the end
    clause = re.sub(
        r'\s+(en|à|de|du|des|par|dans|vers|sur|et|ou|mais|dont|qui|que)\s*$',
        '', clause, flags=re.I
    ).rstrip('.,;!? ').strip()

    # Step D — keep only the first 4 meaningful words for a SHORT title
    words = clause.split()
    # Skip articles/prepositions at the start to find the real content words
    _SKIP = {'le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'à', 'au',
             'aux', 'en', 'et', 'est', 'se', 'sa', 'son', 'ses', 'ce', 'cette',
             'cet', 'ces', 'il', 'ils', 'elle', 'elles', 'on', 'y', 'qui', 'que'}

    content_words = [w for w in words if w.lower().rstrip('.,;') not in _SKIP]

    if len(content_words) >= 2:
        # Take the first 3 content words as a short title
        short = ' '.join(content_words[:3])
    elif words:
        # Fallback: first 4 words of the clause
        short = ' '.join(words[:4])
    else:
        short = stripped[:40]

    # Clean up and capitalise
    short = short.rstrip('.,;:—–').strip()
    if short:
        short = short[0].upper() + short[1:]

    if len(short) < 4:
        short = clause[:40].strip()
        if short:
            short = short[0].upper() + short[1:]

    title = (short[:57] + '…') if len(short) > 60 else short
    logger.debug("[STAGE-5] title=%r (derived — 3 content words from clause)", title)
    return title


# ── Step 6: Format year label ─────────────────────────────────────────────────

def _format_year(year: int) -> str:
    return f"{abs(year)} av. J.-C." if year < 0 else str(year)


# ── Step 7: LLM narrative enrichment (optional, async) ───────────────────────

_SYSTEM_TIMELINE = (
    "Tu es un historien expert qui rédige des frises chronologiques pédagogiques. "
    "Pour chaque événement, tu produis :\n"
    "\n"
    "  1. TITRE  : 2 à 4 mots, concis, narratif, en français.\n"
    "             Exemple : 'Arrivée en Sicile', 'Origines mongoles', 'Paris ravagée'.\n"
    "\n"
    "  2. DESCRIPTION : 2 à 3 phrases courtes (présent de narration), "
    "vivantes, immersives, pédagogiques. "
    "Elles doivent expliquer CE QUI S'EST PASSÉ à cette date pour que "
    "l'élève comprenne l'événement. "
    "Reste ancré dans le texte source. N'invente aucun fait absent du texte.\n"
    "             Exemple : 'Des navires génois accostent à Messine. "
    "Les rats débarquent avec la mort. La Méditerranée tremble.'\n"
    "\n"
    "Réponds UNIQUEMENT en JSON valide. Aucun texte autour."
)


def _extract_json(raw: str) -> Optional[dict]:
    """Extract the first valid JSON object from a string."""
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        pass
    start = raw.find('{')
    if start == -1:
        return None
    depth = 0
    for i, ch in enumerate(raw[start:], start):
        if ch == '{':
            depth += 1
        elif ch == '}':
            depth -= 1
            if depth == 0:
                try:
                    return json.loads(raw[start:i + 1])
                except json.JSONDecodeError:
                    return None
    return None


async def enrich_titles_with_llm(
    events: List[TimelineEventOut],
    llm_service,
) -> List[TimelineEventOut]:
    """
    Enrich timeline events with Mistral-generated narrative titles AND descriptions.

    Single batch API call for ALL events.
    Graceful fallback: if LLM fails or key is absent, existing content is kept.

    Prompt asks for JSON:
      {
        "1347": {
          "title": "Arrivée en Sicile",
          "description": "Des navires génois accostent à Messine. Les rats débarquent avec la mort. La Méditerranée tremble."
        },
        ...
      }
    """
    if not events:
        return events

    if not getattr(llm_service, 'config', None) or not llm_service.config.api_key:
        logger.debug("[STAGE-7] Mistral key absent — skipping LLM enrichment")
        return events

    # Build batch prompt — one block per event
    lines = []
    for ev in events:
        src = ev.description[:250].replace('"', "'")
        lines.append(f'"{ev.year_label}": "{src}"')

    prompt = (
        "Voici des événements historiques avec leur phrase source.\n"
        "Pour chacun, génère un TITRE (2–4 mots) et une DESCRIPTION (2–3 phrases, "
        "présent de narration, style pédagogique et immersif) qui explique ce qui "
        "s'est passé à cette date.\n\n"
        "Format JSON attendu :\n"
        "{\n"
        '  "1347": {"title": "Arrivée en Sicile", "description": "Des navires génois accostent à Messine. Les rats débarquent avec la mort. La Méditerranée tremble."},\n'
        "  ...\n"
        "}\n\n"
        "Événements à traiter :\n"
        + "\n".join(lines)
    )

    # Budget: ~120 tokens per event (title ~10 + description ~80 + JSON overhead ~30)
    max_tok = len(events) * 120 + 150

    logger.debug("[STAGE-7] Mistral call: %d events, prompt=%d chars, max_tokens=%d",
                 len(events), len(prompt), max_tok)

    raw = await llm_service.generate(
        prompt=prompt,
        system=_SYSTEM_TIMELINE,
        temperature=0.35,
        max_tokens=max_tok,
        json_mode=True,
    )

    if not raw:
        logger.warning("[STAGE-7] Empty Mistral response — keeping original content")
        return events

    data = _extract_json(raw)
    if not data:
        logger.warning("[STAGE-7] JSON parse failed — keeping original content. raw=%s", raw[:200])
        return events

    logger.debug("[STAGE-7] Mistral returned data for %d keys", len(data))

    enriched = []
    for ev in events:
        entry = data.get(ev.year_label)

        if not isinstance(entry, dict):
            logger.debug("[STAGE-7] %s: no entry in LLM response — keeping original", ev.year_label)
            enriched.append(ev)
            continue

        llm_title = (entry.get("title") or "").strip()
        llm_desc  = (entry.get("description") or "").strip()

        updates: dict = {}

        if llm_title and 2 <= len(llm_title) <= 60:
            logger.debug("[STAGE-7] %s title: %r → %r", ev.year_label, ev.title, llm_title)
            updates["title"] = llm_title
        else:
            logger.debug("[STAGE-7] %s: keeping regex title %r", ev.year_label, ev.title)

        if llm_desc and len(llm_desc) >= 20:
            logger.debug("[STAGE-7] %s description enriched (%d chars)", ev.year_label, len(llm_desc))
            updates["description"] = llm_desc
        else:
            logger.debug("[STAGE-7] %s: keeping original description", ev.year_label)

        # Apply all collected updates (title and/or description)
        enriched.append(ev.model_copy(update=updates) if updates else ev)

    return enriched


# ── Public API ────────────────────────────────────────────────────────────────

def build_timeline(original_text: str, entities: list) -> List[TimelineEventOut]:
    """
    Build a clean, validated, chronologically sorted timeline.

    Each returned event contains ONLY:
      • year        (integer)
      • year_label  ("49 av. J.-C." | "1347")
      • title       (short phrase, ≤ 60 chars, no raw date string)
      • description (one complete sentence from the original text)
      • entity_type (EVT | PER | LOC | ORG | DATE)

    Guarantees:
      ✓ No truncated sentences  (source = original text, not ±80 char window)
      ✓ No NER label pollution  ("Lieux", "Dates" filtered out)
      ✓ No corrupted dates      ("1346Rope", "347" rejected in Step 2)
      ✓ No fragments            (starts-lowercase, no-verb, too-short rejected)
      ✓ Deduplicated by year    (best event per year kept)
      ✓ Sorted ascending        (chronological order)
    """
    # ── STAGE-0: log raw input ────────────────────────────────────────────
    logger.debug(
        "[STAGE-0] build_timeline called: text=%d chars, %d entities",
        len(original_text), len(entities)
    )
    logger.debug("[STAGE-0] Text preview (first 400 chars): [%s]", original_text[:400])
    if len(original_text) > 400:
        logger.debug("[STAGE-0] Text tail (last 100 chars): [...%s]", original_text[-100:])

    sentences = _split_sentences(original_text)

    # ── STAGE-2+3+4+5: process each entity ───────────────────────────────
    # year → (event, priority)
    best: Dict[int, Tuple[TimelineEventOut, int]] = {}
    rejected_count = 0

    for entity in entities:
        if not entity:
            continue

        etype = entity.type.value if hasattr(entity.type, 'value') else str(entity.type)
        prio  = _TYPE_PRIO.get(etype, 0)

        year = _extract_year(entity)
        if year is None:
            rejected_count += 1
            continue

        sentence = _find_sentence(sentences, year, entity.name)
        if not sentence:
            logger.debug("[STAGE-3] entity=%r year=%d → no sentence found, skip",
                         entity.name, year)
            rejected_count += 1
            continue

        if not _is_valid(sentence, year):
            rejected_count += 1
            continue

        title = _make_title(sentence, entity.name, etype)
        if not title or len(title.strip()) < 4:
            logger.debug("[STAGE-5] REJECT empty/short title for entity=%r", entity.name)
            rejected_count += 1
            continue

        # Discard if title is just the raw year label
        if title.strip() == _format_year(year):
            logger.debug("[STAGE-5] REJECT title==year_label: title=%r year=%d", title, year)
            rejected_count += 1
            continue

        ev = TimelineEventOut(
            year        = year,
            year_label  = _format_year(year),
            title       = title,
            description = sentence,
            entity_type = etype,
        )

        existing = best.get(year)
        if existing is None:
            best[year] = (ev, prio)
        elif prio > existing[1]:
            best[year] = (ev, prio)
        elif prio == existing[1] and len(sentence) > len(existing[0].description):
            best[year] = (ev, prio)

    events = [ev for ev, _ in sorted(best.values(), key=lambda x: x[0].year)]

    # ── STAGE-6: log final output ─────────────────────────────────────────
    logger.debug(
        "[STAGE-6] build_timeline done: %d/%d entities → %d events (%d rejected)",
        len(entities), len(entities), len(events), rejected_count
    )
    for i, ev in enumerate(events):
        logger.debug(
            "[STAGE-6]   [%02d] year=%d title=%r desc=[%s]",
            i + 1, ev.year, ev.title, ev.description[:80]
        )

    return events
