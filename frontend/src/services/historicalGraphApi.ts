/**
 * Historical Knowledge Graph — API client
 */

import type { Entity, Relation } from '@/types'
import type { HistoricalGraphResponse } from '@/types/historical'

const API = () => import.meta.env.VITE_API_URL || 'http://localhost:8000'

export async function buildHistoricalGraph(
  sessionId: string,
  entities: Entity[],
  relations: Relation[],
  originalText: string,
): Promise<HistoricalGraphResponse> {
  const resp = await fetch(`${API()}/api/v1/historical-graph/build`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      session_id: sessionId,
      original_text: originalText,
      entities: entities.map(e => ({
        id: e.id,
        name: e.name,
        type: e.type,
        context: e.context || '',
        confidence: e.confidence ?? 0.8,
        date: e.date ?? null,
        latitude: e.latitude ?? null,
        longitude: e.longitude ?? null,
      })),
      relations: relations.map(r => ({
        id: r.id,
        sourceId: r.sourceId ?? null,
        sourceName: r.sourceName ?? '',
        targetId: r.targetId ?? null,
        targetName: r.targetName ?? '',
        type: r.type,
        confidence: r.confidence ?? 0.5,
      })),
    }),
  })
  if (!resp.ok) {
    return { success: false, graph: null, error: `HTTP ${resp.status}`, processing_time: 0 }
  }
  return resp.json()
}
