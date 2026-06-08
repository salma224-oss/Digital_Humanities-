/**
 * Graph Analysis — API client (Digital Humanities expert via Mistral)
 * POST /api/v1/graph-analysis
 */

import type { Entity, Relation } from '@/types'

const API = () => import.meta.env.VITE_API_URL || 'http://localhost:8000'

export interface CentralEntity {
  name: string
  role: string
  importance: string
}

export interface ThematicGroup {
  theme: string
  entities: string[]
  description: string
}

export interface ConflictEntry {
  type: string
  parties: string[]
  context: string
}

export interface GraphAnalysisResult {
  success: boolean
  narrative: string
  central_entities: CentralEntity[]
  thematic_groups: ThematicGroup[]
  conflicts: ConflictEntry[]
  coherence_issues: string[]
  anomalies: string[]
  summary: string
  error?: string
}

export async function analyzeKnowledgeGraph(
  entities: Entity[],
  relations: Relation[],
  originalText: string,
  communities?: Array<{ id: string; label: string; member_ids?: string[] }>,
): Promise<GraphAnalysisResult> {
  try {
    const resp = await fetch(`${API()}/api/v1/graph-analysis`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        original_text: originalText,
        entities: entities.map(e => ({
          name: e.name,
          type: e.type,
          context: e.context || '',
          confidence: e.confidence ?? 0.8,
        })),
        relations: relations.map(r => ({
          source_name: r.sourceName ?? '',
          target_name: r.targetName ?? '',
          type: r.type,
          confidence: r.confidence ?? 0.5,
        })),
        communities: communities ?? [],
      }),
    })
    if (!resp.ok) {
      return {
        success: false,
        error: `HTTP ${resp.status}`,
        narrative: '', central_entities: [], thematic_groups: [],
        conflicts: [], coherence_issues: [], anomalies: [], summary: '',
      }
    }
    return resp.json()
  } catch (err) {
    return {
      success: false,
      error: 'Impossible de contacter le serveur NLP.',
      narrative: '', central_entities: [], thematic_groups: [],
      conflicts: [], coherence_issues: [], anomalies: [], summary: '',
    }
  }
}
