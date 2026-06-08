/**
 * Timeline Generation Pipeline — strict narrative output
 *
 * Input:  raw NER Entity[]
 * Output: TimelineEvent[] — each with year / event_title / event_description
 *
 * Stage 1  extractYear          validate & normalise year (rejects fused text, absurd values)
 * Stage 2  cleanContextText     remove truncation, corruption, whitespace artefacts
 * Stage 3  relevantSentence     find the ONE sentence that contains the event year
 * Stage 4  shortTitle           extract a 3–8 word title (first clause, no raw date)
 * Stage 5  buildDescription     return one complete, self-contained sentence
 * Stage 6  validate             discard events with no usable title or description
 * Stage 7  deduplicateEvents    merge same-year duplicates, keep best content
 */

import type { Entity } from '@/types'

// ── Public types ─────────────────────────────────────────────────────────────

export interface DatedEntity extends Entity {
  readonly year:         number   // signed: -49 = 49 BC, 1347 = 1347 AD
  readonly cleanContext: string
}

export interface TimelineEvent {
  readonly year:        string   // "49 av. J.-C." | "1347"
  readonly yearNum:     number   // for sorting
  readonly title:       string   // short (≤ 8 words)
  readonly description: string   // one complete sentence
  readonly entityType:  string
  readonly entities:    DatedEntity[]
}

// Narrative priority — EVT/PER produce better titles than raw DATE
const TYPE_PRIO: Record<string, number> = { EVT: 5, PER: 4, ORG: 3, LOC: 2, DATE: 1 }

// ── Stage 1 — Year extraction & validation ────────────────────────────────

function extractYear(entity: Entity): number | null {
  const src = entity.date
    || (entity.type === 'DATE' ? entity.name : '')
    || entity.context
    || ''

  // Reject years fused with letters: "1346Rope", "347Venise"
  const m = src.match(/(?<![A-Za-z])(\d{1,4})(?![A-Za-z])/)
  if (!m) return null

  const y = parseInt(m[1], 10)
  if (y === 0) return null

  const isBC = /avant\s+j[.-]?c|av\.?\s*j[.-]?c|\bbc\b|avant\s+jésus/i.test(src)
  const year = isBC ? -y : y

  if (!isBC && y > 2100) return null
  if (Math.abs(year) > 5000) return null

  return year
}

// ── Stage 2 — Context text cleaning ──────────────────────────────────────

function cleanContextText(raw: string | undefined | null): string {
  if (!raw || raw.trim().length < 5) return ''

  let text = raw.replace(/\s+/g, ' ').trim()

  // Fix fused date+word: "1346Venise" → "1346 Venise"
  text = text.replace(/(\d{3,4})([A-Z][a-z])/g, '$1 $2')

  // Remove simple repeated phrases: "la maladie la maladie" → "la maladie"
  text = text.replace(/\b(\w{5,}(?:\s+\w+){0,3})\s+\1\b/gi, '$1')

  // Normalise punctuation spacing
  text = text
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/([.,;:!?])(?=[^\s\d])/g, '$1 ')

  // Trim at last COMPLETE sentence (avoid truncated endings)
  // Abbreviations like "av.", "J.-C.", "etc." do NOT end a sentence
  const abbrev = /\b(av?|j\.?c|etc|m\.?r|dr|st|cf)\.\s*$/i
  let lastEnd = -1
  const re = /[.!?]/g
  let match: RegExpExecArray | null
  while ((match = re.exec(text)) !== null) {
    const around = text.slice(Math.max(0, match.index - 6), match.index + 1)
    if (!abbrev.test(around)) lastEnd = match.index
  }
  if (lastEnd > 20 && lastEnd < text.length - 2) {
    text = text.slice(0, lastEnd + 1)
  }

  return text.trim()
}

// ── Stage 3 — Find the relevant sentence for a given year ────────────────

function relevantSentence(context: string, year: number): string {
  if (!context) return ''
  const yearStr = String(Math.abs(year))

  // Split on sentence boundaries while preserving abbreviations
  const parts = context
    .replace(/([.!?])\s+(?=[A-ZÁÀÂÉÈÊËÎÏÔÙÛÜ])/g, '$1\n')
    .split('\n')
    .map(s => s.trim())
    .filter(s => s.length > 10)

  return (
    parts.find(s => s.includes(yearStr)) ??
    parts[0] ??
    context.slice(0, 200)
  ).trim()
}

// ── Stage 4 — Short narrative title (≤ 8 words, no raw date string) ──────

function shortTitle(entity: DatedEntity, description: string): string {
  // EVT / PER / ORG names are already meaningful titles
  if (['EVT', 'PER', 'ORG'].includes(entity.type)) {
    const n = entity.name
    return n.length > 58 ? n.slice(0, 55) + '…' : n
  }

  // For DATE / LOC — derive title from the relevant sentence
  const sentence = relevantSentence(description || entity.cleanContext, entity.year)
  if (!sentence) return entity.name

  // Remove the date mention from the sentence
  const escaped = entity.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const stripped = sentence
    .replace(new RegExp(`(^[Ee]n\\s+)?${escaped}[,;\\s]*`, 'gi'), '')
    .replace(/^[Ee]n\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim()

  if (stripped.length < 8) return entity.name

  // Take only the FIRST CLAUSE before a comma or semicolon → short title
  const clause = (stripped.split(/[,;]/)[0] ?? stripped).trim()

  // Remove dangling prepositions at the end
  const clean = clause
    .replace(/\s+(en|à|de|du|des|par|dans|vers|sur|et|ou|mais|dont|que)\s*$/i, '')
    .replace(/[.!?]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()

  if (clean.length < 8) return stripped.slice(0, 55)

  const cap = clean.charAt(0).toUpperCase() + clean.slice(1)
  return cap.length > 58 ? cap.slice(0, 55) + '…' : cap
}

// ── Stage 5 — Build one complete description sentence ────────────────────

function buildDescription(entity: DatedEntity, allContexts: string[]): string {
  // For DATE entities: use the specific sentence that mentions the year
  if (entity.type === 'DATE' && entity.cleanContext) {
    const sentence = relevantSentence(entity.cleanContext, entity.year)
    if (sentence.length > 25) return sentence
  }

  // Otherwise: use the longest available clean context (already trimmed to
  // a complete sentence by Stage 2)
  const best = allContexts
    .filter(c => c.length > 25)
    .sort((a, b) => b.length - a.length)[0]

  if (best) return best

  // Fallback: just use whatever we have
  return entity.cleanContext || entity.name
}

// ── Stage 6 — Event validation ────────────────────────────────────────────

function isValidEvent(title: string, description: string, yearLabel: string): boolean {
  if (!title || title.trim().length < 4)          return false  // no title
  if (!description || description.trim().length < 15) return false  // no description
  if (title === yearLabel)                         return false  // title == raw date
  // Reject if title is just a raw date string (contains only digits and separators)
  if (/^[\d\s.,/-]+$/.test(title))                return false
  return true
}

// ── Stage 7 — Deduplication & merge ──────────────────────────────────────

function deduplicateEvents(events: TimelineEvent[]): TimelineEvent[] {
  const byYear = new Map<number, TimelineEvent>()

  for (const ev of events) {
    const existing = byYear.get(ev.yearNum)
    if (!existing) {
      byYear.set(ev.yearNum, { ...ev, entities: [...ev.entities] })
      continue
    }
    const existPrio = TYPE_PRIO[existing.entityType] ?? 0
    const newPrio   = TYPE_PRIO[ev.entityType]   ?? 0
    byYear.set(ev.yearNum, {
      ...existing,
      title:       newPrio > existPrio ? ev.title      : existing.title,
      entityType:  newPrio > existPrio ? ev.entityType : existing.entityType,
      description: ev.description.length > existing.description.length
        ? ev.description
        : existing.description,
      entities: [...existing.entities, ...ev.entities],
    })
  }

  return [...byYear.values()].sort((a, b) => a.yearNum - b.yearNum)
}

// ── Public API ────────────────────────────────────────────────────────────

/**
 * Stages 1+2: validate dates, clean text.
 * Returns only entities with a confirmed numeric year and clean context.
 */
export function extractDatedEntities(entities: Entity[]): DatedEntity[] {
  return entities
    .map(e => {
      const year = extractYear(e)
      if (!year) return null
      return { ...e, year, cleanContext: cleanContextText(e.context) }
    })
    .filter((e): e is DatedEntity => e !== null)
    .sort((a, b) => a.year - b.year)
}

/**
 * Stages 3-7: build clean, validated, deduplicated TimelineEvent[].
 *
 * Each event contains ONLY:
 *   • year          — formatted label ("49 av. J.-C." | "1347")
 *   • title         — short narrative phrase (≤ 8 words, no raw date)
 *   • description   — one complete sentence from the source text
 */
export function buildTimelineEvents(dated: DatedEntity[]): TimelineEvent[] {
  if (dated.length === 0) return []

  const yearMap = new Map<number, DatedEntity[]>()
  dated.forEach(e => {
    const list = yearMap.get(e.year) ?? []
    list.push(e)
    yearMap.set(e.year, list)
  })

  const raw: TimelineEvent[] = []

  for (const [yearNum, ents] of yearMap.entries()) {
    const sorted = [...ents].sort((a, b) => (TYPE_PRIO[b.type] ?? 0) - (TYPE_PRIO[a.type] ?? 0))
    const primary    = sorted[0]
    const yearLabel  = yearNum < 0 ? `${Math.abs(yearNum)} av. J.-C.` : String(yearNum)
    const allContexts = sorted.map(e => e.cleanContext).filter(c => c.length > 10)

    const title = shortTitle(primary, allContexts[0] ?? '')
    const description = buildDescription(primary, allContexts)

    // Stage 6 — discard unusable events
    if (!isValidEvent(title, description, yearLabel)) continue

    raw.push({
      year:        yearLabel,
      yearNum,
      title,
      description,
      entityType:  primary.type,
      entities:    ents,
    })
  }

  // Stage 7 — deduplicate
  return deduplicateEvents(raw)
}

/** Format a year number for display */
export function formatYear(year: number): string {
  return year < 0 ? `${Math.abs(year)} av. J.-C.` : String(year)
}
