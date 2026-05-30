/**
 * Historical Knowledge Graph — TypeScript types
 * Mirrors backend app/models/historical_schemas.py
 */

export interface HistoricalNode {
  id: string
  label: string
  /** 14 historical categories: Person, Empire, Kingdom, Battle, … */
  type: string
  /** Original NER tag: PER | LOC | ORG | EVT | DATE */
  ner_type: string
  color: string
  size: number
  degree: number
  influence_score: number   // 0-100
  centrality: number
  betweenness: number
  pagerank: number
  community_id: number | null
  period: string | null
  metadata: {
    confidence?: number
    context?: string
    date?: string
    latitude?: number | null
    longitude?: number | null
    [key: string]: unknown
  }
}

export interface HistoricalEdge {
  id: string
  source: string
  target: string
  source_label: string
  target_label: string
  /** Raw label from the extraction backend */
  relation_type: string
  /** Canonical type: allied_with | fought_against | ruled_by | … */
  normalized_type: string
  confidence: number
  strength: number
  color: string
  width: number
  period: string | null
}

export interface GraphFinding {
  type: 'hub' | 'broker' | 'alliance' | 'conflict' | 'cluster' | 'hierarchy' | string
  title: string
  description: string
  entities: string[]
  importance: number
}

export interface GraphCommunity {
  id: string
  label: string
  member_ids: string[]
  size: number
  color: string
}

export interface HistoricalGraph {
  session_id: string
  nodes: HistoricalNode[]
  edges: HistoricalEdge[]
  communities: GraphCommunity[]
  findings: GraphFinding[]
  stats: {
    node_count: number
    edge_count: number
    community_count: number
    density: number
    avg_degree: number
    type_distribution: Record<string, number>
    relation_distribution: Record<string, number>
  }
}

export interface HistoricalGraphResponse {
  success: boolean
  graph: HistoricalGraph | null
  error: string | null
  processing_time: number
}

// ── Colour / label reference maps (used by both GraphView and Findings) ──────

export const HIST_NODE_COLORS: Record<string, string> = {
  Person:       '#3b82f6',
  Dynasty:      '#8b5cf6',
  Empire:       '#dc2626',
  Kingdom:      '#f97316',
  Organization: '#a855f7',
  Religion:     '#14b8a6',
  Battle:       '#ef4444',
  Treaty:       '#22c55e',
  Event:        '#f59e0b',
  City:         '#06b6d4',
  Region:       '#10b981',
  Period:       '#eab308',
  Military:     '#b45309',
  TradeRoute:   '#84cc16',
}

export const HIST_NODE_LABELS: Record<string, string> = {
  Person: 'Personnage', Dynasty: 'Dynastie', Empire: 'Empire',
  Kingdom: 'Royaume', Organization: 'Organisation', Religion: 'Religion',
  Battle: 'Bataille', Treaty: 'Traité', Event: 'Événement',
  City: 'Ville', Region: 'Région', Period: 'Période',
  Military: 'Militaire', TradeRoute: 'Route commerciale',
}

export const HIST_EDGE_COLORS: Record<string, string> = {
  allied_with:    '#22c55e',
  ruled_by:       '#f97316',
  fought_against: '#ef4444',
  influenced:     '#a855f7',
  succeeded_by:   '#8b5cf6',
  member_of:      '#06b6d4',
  controlled:     '#dc2626',
  traded_with:    '#84cc16',
  located_in:     '#10b981',
  participated_in: '#f59e0b',
  connected_to:   '#64748b',
  descendant_of:  '#c084fc',
  founded:        '#fb923c',
}

export const HIST_EDGE_LABELS: Record<string, string> = {
  allied_with: 'Alliance', ruled_by: 'Gouverne', fought_against: 'Affronte',
  influenced: 'Influence', succeeded_by: 'Succède', member_of: 'Membre de',
  controlled: 'Contrôle', traded_with: 'Commerce avec', located_in: 'Situé à',
  participated_in: 'Participe à', connected_to: 'Lié à',
  descendant_of: 'Descendant de', founded: 'Fonde',
}

export const FINDING_ICONS: Record<string, string> = {
  hub:       '⭐',
  broker:    '🔗',
  alliance:  '🤝',
  conflict:  '⚔️',
  cluster:   '🏛️',
  hierarchy: '👑',
}
