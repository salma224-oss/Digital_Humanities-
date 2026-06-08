/**
 * Timeline API client — POST /api/v1/timeline
 *
 * Calls the backend service that finds COMPLETE sentences in the original text
 * (not the ±80 char NER context window) and returns clean structured events.
 *
 * DEBUG: all requests/responses are logged to the browser console so you can
 * confirm what text is actually sent to the backend and what comes back.
 */

import type { Entity } from '@/types'

const API = () => import.meta.env.VITE_API_URL || 'http://localhost:8000'

export interface TimelineEventAPI {
  year:         number   // signed integer: -49 = 49 BC, 1347 = 1347 AD
  year_label:   string   // "49 av. J.-C." | "1347"
  title:        string
  description:  string
  entity_type:  string
}

export interface TimelineAPIResponse {
  success: boolean
  events:  TimelineEventAPI[]
  total:   number
  error?:  string
}

export async function fetchTimeline(
  originalText: string,
  entities: Entity[],
): Promise<TimelineAPIResponse> {

  // ── DEBUG: log what we are about to send ─────────────────────────────────
  console.group('[Timeline API] Request')
  console.log('API URL:', `${API()}/api/v1/timeline`)
  console.log('Text length:', originalText?.length ?? 0)
  console.log('Text preview (first 300):', originalText?.slice(0, 300))
  console.log('Text preview (last 100):', originalText?.slice(-100))
  console.log('Entities count:', entities.length)
  console.log('Entities (first 5):', entities.slice(0, 5).map(e => ({
    id: e.id, name: e.name, type: e.type, date: e.date, context: e.context?.slice(0, 60),
  })))
  console.groupEnd()

  if (!originalText || originalText.trim().length < 10) {
    console.warn('[Timeline API] ⚠ originalText is empty or too short — skipping API call')
    return { success: false, events: [], total: 0, error: 'originalText vide' }
  }

  try {
    const payload = {
      text: originalText,
      entities: entities.map(e => ({
        id:         e.id,
        name:       e.name,
        type:       e.type,
        confidence: e.confidence ?? 0.8,
        startPos:   e.startPos ?? 0,
        endPos:     e.endPos   ?? 0,
        context:    e.context  ?? '',
        date:       e.date     ?? null,
      })),
    }

    const resp = await fetch(`${API()}/api/v1/timeline`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    // ── DEBUG: log HTTP status ────────────────────────────────────────────
    console.log('[Timeline API] Response status:', resp.status, resp.statusText)

    if (!resp.ok) {
      const detail = await resp.text().catch(() => `HTTP ${resp.status}`)
      console.error('[Timeline API] ✗ HTTP error:', detail)
      return { success: false, events: [], total: 0, error: detail }
    }

    const data = await resp.json() as TimelineAPIResponse
    // ── DEBUG: log what came back ─────────────────────────────────────────
    console.group('[Timeline API] Response')
    console.log('success:', data.success, '— total:', data.total)
    data.events.slice(0, 5).forEach((ev, i) =>
      console.log(`  [${i + 1}] year=${ev.year_label} title=${ev.title}`)
    )
    console.groupEnd()

    return data
  } catch (err) {
    console.error('[Timeline API] ✗ Network error:', err)
    return {
      success: false,
      events:  [],
      total:   0,
      error:   'Impossible de contacter le serveur NLP.',
    }
  }
}
