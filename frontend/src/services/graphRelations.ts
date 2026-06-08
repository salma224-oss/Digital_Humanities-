/**
 * Construction des arêtes du graphe : relations NLP + co-occurrences dans le document
 */

import type { Entity, Relation } from '@/types'

function normName(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
}

function resolveEntityId(entities: Entity[], nameOrId: string): string | undefined {
  const byId = entities.find(e => e.id === nameOrId)
  if (byId) return byId.id
  const key = normName(nameOrId)
  return entities.find(
    e => normName(e.name) === key || (e.normalizedName && normName(e.normalizedName) === key),
  )?.id
}

/** Relations explicites (REBEL / heuristiques backend) */
export function normalizeExplicitRelations(entities: Entity[], relations: Relation[]): Relation[] {
  const out: Relation[] = []
  for (const r of relations) {
    const sourceId = r.sourceId || resolveEntityId(entities, r.sourceName)
    const targetId = r.targetId || resolveEntityId(entities, r.targetName)
    if (!sourceId || !targetId || sourceId === targetId) continue
    out.push({
      ...r,
      sourceId,
      targetId,
      sourceName: entities.find(e => e.id === sourceId)?.name || r.sourceName,
      targetName: entities.find(e => e.id === targetId)?.name || r.targetName,
    })
  }
  return out
}

/**
 * Co-occurrences : entités mentionnées dans la même phrase du document uploadé.
 * Limité à 3 liens par nœud pour éviter le graphe en boule de laine (hairball).
 */
export function buildCooccurrenceRelations(entities: Entity[], originalText: string): Relation[] {
  if (!originalText.trim() || entities.length < 2) return []

  const sentences = originalText
    .split(/(?<=[.!?…])\s+|\n+/)
    .map(s => s.trim())
    .filter(s => s.length > 8)

  const pairKey = (a: string, b: string) => [a, b].sort().join('|')
  const seen = new Set<string>()
  const result: Relation[] = []
  // Limite le nombre de co-occurrences par nœud pour éviter le hairball
  const nodeCoocCount = new Map<string, number>()

  for (const sentence of sentences) {
    const lower = sentence.toLowerCase()
    const inSentence = entities.filter(e => {
      const n = normName(e.name)
      return n.length >= 2 && lower.includes(n)
    })
    // Phrases avec trop d'entités = bruit générique, on ignore
    if (inSentence.length < 2 || inSentence.length > 7) continue

    for (let i = 0; i < inSentence.length; i++) {
      for (let j = i + 1; j < inSentence.length; j++) {
        const a = inSentence[i]
        const b = inSentence[j]

        // Paires DATE-DATE inutiles (co-occurrence temporelle sans sens sémantique)
        if (a.type === 'DATE' && b.type === 'DATE') continue

        // Limite à 3 co-occurrences par nœud
        const aCount = nodeCoocCount.get(a.id) ?? 0
        const bCount = nodeCoocCount.get(b.id) ?? 0
        if (aCount >= 3 || bCount >= 3) continue

        const key = pairKey(a.id, b.id)
        if (seen.has(key)) continue
        seen.add(key)
        nodeCoocCount.set(a.id, aCount + 1)
        nodeCoocCount.set(b.id, bCount + 1)

        result.push({
          id: `cooc-${key}`,
          sourceId: a.id,
          targetId: b.id,
          sourceName: a.name,
          targetName: b.name,
          type: 'co_occurrence',
          confidence: 0.35,
          source: 'cooccurrence',
        })
      }
    }
  }
  return result
}

export function mergeGraphRelations(
  explicit: Relation[],
  cooccurrence: Relation[],
  mode: 'all' | 'explicit' | 'cooccurrence',
): Relation[] {
  if (mode === 'explicit') return explicit
  if (mode === 'cooccurrence') return cooccurrence
  const keys = new Set<string>()
  const merged: Relation[] = []
  for (const r of [...explicit, ...cooccurrence]) {
    const sid = r.sourceId || r.sourceName
    const tid = r.targetId || r.targetName
    const key = pairKey(sid, tid)
    if (keys.has(key)) continue
    keys.add(key)
    merged.push(r)
  }
  return merged
}

function pairKey(a: string, b: string): string {
  return [a, b].sort().join('|')
}

export interface GraphClusterAssignment {
  entityId: string
  clusterId: string
  clusterLabel: string
}

export function assignClusters(
  clusters: Array<{ id: string; label: string; eventIds: string[] }>,
): Map<string, GraphClusterAssignment> {
  const map = new Map<string, GraphClusterAssignment>()
  clusters.forEach(c => {
    c.eventIds?.forEach(entityId => {
      map.set(entityId, { entityId, clusterId: c.id, clusterLabel: c.label })
    })
  })
  return map
}

export const CLUSTER_COLORS = [
  '#06b6d4', '#a855f7', '#f59e0b', '#10b981', '#f43f5e', '#8b5cf6', '#14b8a6',
]

export function clusterColor(clusterId: string, clusters: Array<{ id: string }>): string {
  const idx = clusters.findIndex(c => c.id === clusterId)
  return CLUSTER_COLORS[(idx >= 0 ? idx : 0) % CLUSTER_COLORS.length]
}
