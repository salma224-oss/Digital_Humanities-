/**
 * HistoricalGraphView
 * Knowledge Graph interactif inspiré de Palantir / Neo4j Bloom
 * - vis-network avec physics ForceAtlas2
 * - 14 types d'entités historiques
 * - 13 types de relations canoniques
 * - Filtrage par type et relation
 * - Panneau de détail au clic
 * - Panneau d'analyse (findings, communities, stats)
 */

import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import { Network } from 'vis-network'
import { DataSet } from 'vis-data'
import type { Entity, Relation } from '@/types'
import type { HistoricalGraph, HistoricalNode, GraphCommunity } from '@/types/historical'
import {
  HIST_NODE_COLORS, HIST_NODE_LABELS, HIST_EDGE_LABELS,
  HIST_EDGE_COLORS,
} from '@/types/historical'
import { buildHistoricalGraph } from '@/services/historicalGraphApi'
import GraphFindings from './GraphFindings'

interface Props {
  entities: Entity[]
  relations: Relation[]
  sessionId: string
  originalText?: string
}

const ALL_NODE_TYPES = Object.keys(HIST_NODE_LABELS)
const ALL_REL_TYPES  = Object.keys(HIST_EDGE_LABELS)

export default function HistoricalGraphView({
  entities, relations, sessionId, originalText = '',
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const networkRef   = useRef<Network | null>(null)
  const nodesDs      = useRef<DataSet<any> | null>(null)
  const edgesDs      = useRef<DataSet<any> | null>(null)

  const [graph,          setGraph]          = useState<HistoricalGraph | null>(null)
  const [loading,        setLoading]        = useState(false)
  const [error,          setError]          = useState<string | null>(null)
  const [selectedNode,   setSelectedNode]   = useState<HistoricalNode | null>(null)
  const [activeTypes,    setActiveTypes]    = useState<Set<string>>(new Set(ALL_NODE_TYPES))
  const [activeRels,     setActiveRels]     = useState<Set<string>>(new Set(ALL_REL_TYPES))
  const [physicsOn,      setPhysicsOn]      = useState(true)
  const [showCommunity,  setShowCommunity]  = useState(true)
  const [tab,            setTab]            = useState<'findings' | 'stats' | 'community'>('findings')
  const [searchQuery,    setSearchQuery]    = useState('')
  const [highlightedIds, setHighlightedIds] = useState<Set<string>>(new Set())

  // ── Build graph on mount / when data changes ──────────────────────────────
  useEffect(() => {
    if (entities.length === 0) return
    setLoading(true)
    setError(null)
    buildHistoricalGraph(sessionId, entities, relations, originalText)
      .then(resp => {
        if (resp.success && resp.graph) {
          setGraph(resp.graph)
        } else {
          setError(resp.error || 'Erreur inconnue')
        }
      })
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, entities.length, relations.length])

  // ── Build vis-network nodes/edges arrays ──────────────────────────────────
  const visNodes = useMemo(() => {
    if (!graph) return []
    return graph.nodes
      .filter(n => activeTypes.has(n.type))
      .map(n => {
        const inSearch = searchQuery.length >= 2
          ? n.label.toLowerCase().includes(searchQuery.toLowerCase())
          : true
        const isHighlighted = highlightedIds.size > 0 ? highlightedIds.has(n.id) : true
        const dim = !inSearch || !isHighlighted

        const baseColor = showCommunity && n.community_id != null
          ? (graph.communities[n.community_id]?.color ?? n.color)
          : n.color

        return {
          id:    n.id,
          label: n.label.length > 18 ? n.label.slice(0, 16) + '…' : n.label,
          title: buildTooltip(n),
          size:  dim ? Math.max(8, n.size * 0.5) : n.size,
          color: {
            background: dim ? '#1e293b' : baseColor,
            border:     dim ? '#334155' : baseColor,
            highlight:  { background: '#fff', border: baseColor },
            hover:      { background: baseColor + 'cc', border: baseColor },
          },
          font: {
            color:       dim ? '#475569' : '#f8fafc',
            size:        dim ? 9 : Math.max(10, Math.min(14, n.size * 0.35)),
            strokeWidth: 2,
            strokeColor: '#0f172a',
            bold:        n.influence_score > 40 ? 'bold' : '',
          },
          borderWidth:         n.influence_score > 60 ? 3 : 2,
          borderWidthSelected: 4,
          shadow: n.influence_score > 50
            ? { enabled: true, color: baseColor + '80', size: 10, x: 0, y: 0 }
            : false,
          shape: shapeForType(n.type),
        }
      })
  }, [graph, activeTypes, searchQuery, highlightedIds, showCommunity])

  const visEdges = useMemo(() => {
    if (!graph) return []
    const visibleNodeIds = new Set(visNodes.map(n => n.id))
    return graph.edges
      .filter(e =>
        activeRels.has(e.normalized_type) &&
        visibleNodeIds.has(e.source) &&
        visibleNodeIds.has(e.target)
      )
      .map(e => ({
        id:    e.id,
        from:  e.source,
        to:    e.target,
        label: HIST_EDGE_LABELS[e.normalized_type] || e.normalized_type,
        title: `${e.source_label} → ${HIST_EDGE_LABELS[e.normalized_type] || e.relation_type} → ${e.target_label}\nConfiance : ${Math.round(e.confidence * 100)}%`,
        color: {
          color:     e.color,
          highlight: '#fff',
          hover:     e.color,
          opacity:   highlightedIds.size > 0 &&
                     !highlightedIds.has(e.source) &&
                     !highlightedIds.has(e.target) ? 0.15 : 0.7,
        },
        width:         e.width,
        font:          { size: 9, color: '#94a3b8', strokeWidth: 2, strokeColor: '#0f172a', align: 'middle' },
        smooth:        { type: 'dynamic' },
        arrows:        { to: { enabled: e.normalized_type !== 'connected_to', scaleFactor: 0.6 } },
        dashes:        e.normalized_type === 'connected_to',
        selectionWidth: 3,
      }))
  }, [graph, activeRels, visNodes, highlightedIds])

  // ── Initialise / update vis-network ───────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current || visNodes.length === 0) return

    if (!networkRef.current) {
      nodesDs.current = new DataSet(visNodes)
      edgesDs.current = new DataSet(visEdges)

      networkRef.current = new Network(
        containerRef.current,
        { nodes: nodesDs.current, edges: edgesDs.current },
        networkOptions(physicsOn),
      )

      networkRef.current.on('click', params => {
        if (params.nodes.length > 0) {
          const nid = params.nodes[0] as string
          const node = graph?.nodes.find(n => n.id === nid) ?? null
          setSelectedNode(node)
          // Highlight connected nodes
          if (node && graph) {
            const connected = new Set<string>([nid])
            graph.edges.forEach(e => {
              if (e.source === nid) connected.add(e.target)
              if (e.target === nid) connected.add(e.source)
            })
            setHighlightedIds(connected)
          }
        } else {
          setSelectedNode(null)
          setHighlightedIds(new Set())
        }
      })

      networkRef.current.on('doubleClick', params => {
        if (params.nodes.length > 0) {
          networkRef.current?.focus(params.nodes[0], {
            scale: 1.5,
            animation: { duration: 600, easingFunction: 'easeInOutQuad' },
          })
        }
      })
    } else {
      nodesDs.current?.clear()
      nodesDs.current?.add(visNodes)
      edgesDs.current?.clear()
      edgesDs.current?.add(visEdges)
    }
  }, [visNodes, visEdges, graph, physicsOn])

  // Physics toggle
  useEffect(() => {
    networkRef.current?.setOptions({ physics: { enabled: physicsOn } })
  }, [physicsOn])

  // Cleanup
  useEffect(() => () => { networkRef.current?.destroy(); networkRef.current = null }, [])

  // ── Controls ──────────────────────────────────────────────────────────────
  const toggleType = useCallback((t: string) =>
    setActiveTypes(prev => { const s = new Set(prev); s.has(t) ? s.delete(t) : s.add(t); return s }), [])
  const toggleRel  = useCallback((r: string) =>
    setActiveRels(prev => { const s = new Set(prev); s.has(r) ? s.delete(r) : s.add(r); return s }), [])

  const fitGraph   = useCallback(() => networkRef.current?.fit({ animation: { duration: 500, easingFunction: 'easeInOutQuad' } }), [])
  const resetSim   = useCallback(() => {
    networkRef.current?.setOptions({ physics: { enabled: true } })
    networkRef.current?.stabilize(100)
    if (!physicsOn) setTimeout(() => networkRef.current?.setOptions({ physics: { enabled: false } }), 1500)
  }, [physicsOn])

  // ── Early returns ─────────────────────────────────────────────────────────
  if (entities.length === 0) {
    return <EmptyState />
  }

  if (loading) {
    return <LoadingState />
  }

  if (error) {
    return <ErrorState message={error} />
  }

  if (!graph) return null

  const presentTypes = [...new Set(graph.nodes.map(n => n.type))].sort()
  const presentRels  = [...new Set(graph.edges.map(e => e.normalized_type))].sort()

  return (
    <div className="flex flex-col gap-3 h-full">

      {/* ── Header bar ──────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2 px-1">
        {/* Search */}
        <div className="relative">
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500"
            fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Rechercher une entité…"
            className="pl-7 pr-3 py-1.5 rounded-lg bg-slate-800 border border-white/10 text-xs
              text-slate-300 placeholder-slate-600 focus:border-cyan-500/40 focus:outline-none w-44"
          />
        </div>

        {/* Physics toggle */}
        <button
          onClick={() => setPhysicsOn(v => !v)}
          className={`px-2.5 py-1.5 rounded-lg text-xs border font-medium transition ${
            physicsOn
              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
              : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
          }`}
        >
          {physicsOn ? 'Physique ON' : 'Physique OFF'}
        </button>

        {/* Community colors */}
        <button
          onClick={() => setShowCommunity(v => !v)}
          className={`px-2.5 py-1.5 rounded-lg text-xs border font-medium transition ${
            showCommunity
              ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
              : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
          }`}
        >
          Clusters {showCommunity ? 'ON' : 'OFF'}
        </button>

        <button onClick={fitGraph} className="px-2.5 py-1.5 rounded-lg text-xs border border-white/10 text-slate-400 hover:text-white hover:bg-white/5 transition">
          Recentrer
        </button>
        <button onClick={resetSim} className="px-2.5 py-1.5 rounded-lg text-xs border border-white/10 text-slate-400 hover:text-white hover:bg-white/5 transition">
          Réorganiser
        </button>

        <span className="ml-auto text-[10px] text-slate-600 tabular-nums">
          {graph.stats.node_count} nœuds · {graph.stats.edge_count} liens
          · {graph.stats.community_count} clusters
          · densité {(graph.stats.density * 100).toFixed(1)}%
        </span>
      </div>

      {/* ── Type filters ──────────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-1.5 px-1">
        {presentTypes.map(type => (
          <button
            key={type}
            onClick={() => toggleType(type)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-all"
            style={{
              borderColor: HIST_NODE_COLORS[type] || '#6b7280',
              background:  activeTypes.has(type) ? (HIST_NODE_COLORS[type] || '#6b7280') + '25' : 'transparent',
              color:       activeTypes.has(type) ? (HIST_NODE_COLORS[type] || '#6b7280') : '#64748b',
            }}
          >
            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0"
              style={{ background: activeTypes.has(type) ? (HIST_NODE_COLORS[type] || '#6b7280') : '#475569' }} />
            {HIST_NODE_LABELS[type] || type}
            <span className="opacity-60">
              {graph.stats.type_distribution[type] || 0}
            </span>
          </button>
        ))}
        <span className="text-slate-700 mx-1 self-center">|</span>
        {presentRels.map(rel => (
          <button
            key={rel}
            onClick={() => toggleRel(rel)}
            className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] border transition"
            style={{
              borderColor: HIST_EDGE_COLORS[rel] || '#64748b',
              background:  activeRels.has(rel) ? (HIST_EDGE_COLORS[rel] || '#64748b') + '20' : 'transparent',
              color:       activeRels.has(rel) ? (HIST_EDGE_COLORS[rel] || '#64748b') : '#64748b',
            }}
          >
            {HIST_EDGE_LABELS[rel] || rel}
          </button>
        ))}
      </div>

      {/* ── Main layout: graph + sidebar ──────────────────────────────────── */}
      <div className="flex gap-3 flex-1 min-h-0" style={{ minHeight: 460 }}>

        {/* Graph canvas */}
        <div className="relative flex-1 min-h-0 rounded-xl overflow-hidden border border-white/8 bg-slate-950">
          <div ref={containerRef} className="w-full h-full" />

          {/* Legend overlay */}
          <div className="absolute bottom-3 left-3 bg-slate-900/90 backdrop-blur-sm rounded-lg p-2.5 text-[10px] space-y-1 max-w-[130px]">
            {presentTypes.slice(0, 8).map(t => (
              <div key={t} className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ background: HIST_NODE_COLORS[t] || '#6b7280' }} />
                <span className="text-slate-400">{HIST_NODE_LABELS[t] || t}</span>
              </div>
            ))}
            <div className="pt-1 border-t border-slate-700 space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-green-400" />
                <span className="text-slate-500">Alliance</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-red-400" />
                <span className="text-slate-500">Conflit</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t border-dashed border-slate-500" />
                <span className="text-slate-500">Connexion</span>
              </div>
            </div>
          </div>

          {/* Hint */}
          <div className="absolute top-3 left-3 text-[10px] text-slate-600 bg-slate-950/70 px-2 py-1 rounded pointer-events-none">
            Clic : détail · Double-clic : zoom · Molette : zoom · Glisser : déplacer
          </div>
        </div>

        {/* Sidebar */}
        <aside className="w-64 flex-shrink-0 flex flex-col gap-2">

          {/* Selected node card */}
          {selectedNode && (
            <NodeDetailCard node={selectedNode} graph={graph} onClose={() => {
              setSelectedNode(null)
              setHighlightedIds(new Set())
            }} />
          )}

          {/* Analysis tabs */}
          <div className="flex-1 rounded-xl border border-white/10 bg-slate-900/80 flex flex-col overflow-hidden">
            <div className="flex border-b border-white/8">
              {(['findings', 'stats', 'community'] as const).map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`flex-1 py-2 text-[10px] font-semibold uppercase tracking-wide transition ${
                    tab === t
                      ? 'text-cyan-300 border-b-2 border-cyan-400'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {t === 'findings' ? 'Analyses' : t === 'stats' ? 'Stats' : 'Clusters'}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {tab === 'findings' && (
                <GraphFindings findings={graph.findings} />
              )}
              {tab === 'stats' && (
                <StatsPanel graph={graph} />
              )}
              {tab === 'community' && (
                <CommunityPanel
                  communities={graph.communities}
                  onHighlight={ids => setHighlightedIds(new Set(ids))}
                  onClear={() => setHighlightedIds(new Set())}
                />
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

// ── Node detail card ──────────────────────────────────────────────────────────

function NodeDetailCard({ node, graph, onClose }: {
  node: HistoricalNode
  graph: HistoricalGraph
  onClose: () => void
}) {
  const color = HIST_NODE_COLORS[node.type] || '#6b7280'
  const connectedEdges = graph.edges.filter(
    e => e.source === node.id || e.target === node.id,
  )

  return (
    <div className="rounded-xl border bg-slate-900/95 p-3 relative flex-shrink-0"
      style={{ borderColor: color + '50' }}>
      <button onClick={onClose}
        className="absolute top-2 right-2 text-slate-600 hover:text-slate-300 transition">
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>

      <div className="flex items-start gap-2 mb-2">
        <span className="w-3 h-3 rounded-full mt-0.5 flex-shrink-0" style={{ background: color }} />
        <div>
          <p className="text-sm font-bold text-white leading-tight">{node.label}</p>
          <p className="text-[10px] mt-0.5" style={{ color }}>{HIST_NODE_LABELS[node.type] || node.type}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 mb-2">
        {[
          { label: 'Influence', value: `${node.influence_score.toFixed(1)}/100`, color: '#f59e0b' },
          { label: 'Connexions', value: node.degree, color: '#06b6d4' },
          { label: 'PageRank',   value: `${(node.pagerank * 100).toFixed(1)}%`, color: '#a855f7' },
          { label: 'Intermédiarité', value: `${(node.betweenness * 100).toFixed(1)}%`, color: '#10b981' },
        ].map(m => (
          <div key={m.label} className="bg-slate-800/60 rounded-lg px-2 py-1.5 text-center">
            <p className="text-[11px] font-bold" style={{ color: m.color }}>{m.value}</p>
            <p className="text-[9px] text-slate-500 mt-0.5 leading-tight">{m.label}</p>
          </div>
        ))}
      </div>

      {node.metadata.context && (
        <p className="text-[10px] text-slate-400 italic leading-relaxed mb-2 line-clamp-3 border-l-2 pl-2"
          style={{ borderColor: color + '60' }}>
          «{node.metadata.context.slice(0, 140)}»
        </p>
      )}

      {connectedEdges.length > 0 && (
        <div>
          <p className="text-[9px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
            Relations ({connectedEdges.length})
          </p>
          <div className="space-y-0.5 max-h-24 overflow-y-auto">
            {connectedEdges.slice(0, 6).map(e => {
              const other = e.source === node.id ? e.target_label : e.source_label
              const relColor = HIST_EDGE_COLORS[e.normalized_type] || '#64748b'
              return (
                <div key={e.id} className="flex items-center gap-1.5 text-[10px]">
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: relColor }} />
                  <span className="text-slate-400 flex-shrink-0" style={{ color: relColor }}>
                    {HIST_EDGE_LABELS[e.normalized_type] || e.normalized_type}
                  </span>
                  <span className="text-slate-300 truncate">{other}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Stats panel ───────────────────────────────────────────────────────────────

function StatsPanel({ graph }: { graph: HistoricalGraph }) {
  const topInfluencers = [...graph.nodes]
    .sort((a, b) => b.influence_score - a.influence_score)
    .slice(0, 5)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        {[
          { label: 'Nœuds', value: graph.stats.node_count, color: '#6366f1' },
          { label: 'Liens', value: graph.stats.edge_count, color: '#22c55e' },
          { label: 'Clusters', value: graph.stats.community_count, color: '#06b6d4' },
          { label: 'Densité', value: `${(graph.stats.density * 100).toFixed(1)}%`, color: '#f59e0b' },
        ].map(s => (
          <div key={s.label} className="bg-slate-800/50 rounded-lg p-2.5 text-center">
            <p className="text-lg font-bold" style={{ color: s.color }}>{s.value}</p>
            <p className="text-[10px] text-slate-500 mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      <div>
        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
          Top acteurs par influence
        </p>
        <ol className="space-y-1.5">
          {topInfluencers.map((n, i) => (
            <li key={n.id} className="flex items-center gap-2">
              <span className="text-[10px] font-bold text-amber-400 w-4">#{i + 1}</span>
              <span className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ background: HIST_NODE_COLORS[n.type] || '#6b7280' }} />
              <span className="text-[11px] text-slate-200 flex-1 truncate">{n.label}</span>
              <span className="text-[10px] text-slate-500">{n.influence_score.toFixed(0)}</span>
            </li>
          ))}
        </ol>
      </div>

      <div>
        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
          Types de relations
        </p>
        <div className="space-y-1">
          {Object.entries(graph.stats.relation_distribution)
            .sort(([, a], [, b]) => b - a)
            .map(([rel, count]) => (
              <div key={rel} className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ background: HIST_EDGE_COLORS[rel] || '#64748b' }} />
                <span className="text-[10px] text-slate-400 flex-1 truncate">
                  {HIST_EDGE_LABELS[rel] || rel}
                </span>
                <span className="text-[10px] text-slate-500">{count}</span>
              </div>
            ))}
        </div>
      </div>
    </div>
  )
}

// ── Community panel ───────────────────────────────────────────────────────────

function CommunityPanel({ communities, onHighlight, onClear }: {
  communities: GraphCommunity[]
  onHighlight: (ids: string[]) => void
  onClear: () => void
}) {
  if (communities.length === 0) {
    return (
      <p className="text-xs text-slate-500 text-center py-6">
        Pas assez de nœuds pour détecter des clusters.
      </p>
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center mb-2">
        <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
          {communities.length} sphères géopolitiques
        </p>
        <button onClick={onClear} className="text-[10px] text-slate-600 hover:text-slate-300 transition">
          Tout afficher
        </button>
      </div>
      {communities.map(c => (
        <button
          key={c.id}
          onClick={() => onHighlight(c.member_ids)}
          className="w-full text-left rounded-lg border px-3 py-2 hover:bg-white/5 transition"
          style={{ borderColor: c.color + '40' }}
        >
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: c.color }} />
            <span className="text-[11px] text-slate-200 font-medium flex-1 truncate">{c.label}</span>
            <span className="text-[10px] text-slate-500">{c.size} ent.</span>
          </div>
        </button>
      ))}
    </div>
  )
}

// ── Utility: vis-network options ──────────────────────────────────────────────

function networkOptions(physicsOn: boolean) {
  return {
    physics: {
      enabled: physicsOn,
      solver: 'forceAtlas2Based' as const,
      forceAtlas2Based: {
        gravitationalConstant: -60,
        centralGravity: 0.005,
        springLength: 200,
        springConstant: 0.05,
        damping: 0.4,
        avoidOverlap: 0.6,
      },
      stabilization: { iterations: 200, fit: true },
    },
    nodes: {
      shape: 'dot',
      font: { face: 'Inter, system-ui, sans-serif' },
      borderWidth: 2,
      chosen: true,
    },
    edges: {
      smooth: { enabled: true, type: 'dynamic' as const, roundness: 0.2 },
      font: { face: 'Inter, system-ui, sans-serif', align: 'middle' as const },
      selectionWidth: 3,
    },
    interaction: {
      hover: true,
      tooltipDelay: 150,
      hideEdgesOnDrag: true,
      multiselect: true,
      navigationButtons: false,
      keyboard: { enabled: true, speed: { x: 10, y: 10, zoom: 0.02 } },
    },
    layout: { improvedLayout: true },
    configure: { enabled: false },
  }
}

function shapeForType(type: string): string {
  const shapes: Record<string, string> = {
    Person: 'dot', Battle: 'diamond', Treaty: 'star',
    Empire: 'square', Kingdom: 'square', Dynasty: 'ellipse',
    Religion: 'triangle', City: 'dot', Region: 'ellipse',
    Military: 'diamond', TradeRoute: 'triangleDown',
    Event: 'dot', Period: 'dot', Organization: 'ellipse',
  }
  return shapes[type] ?? 'dot'
}

function buildTooltip(n: HistoricalNode): string {
  const lines = [
    `<strong style="color:${HIST_NODE_COLORS[n.type] || '#fff'}">${n.label}</strong>`,
    `<span style="color:#94a3b8">${HIST_NODE_LABELS[n.type] || n.type}</span>`,
    `Influence : <strong>${n.influence_score.toFixed(1)}/100</strong>`,
    `Connexions : ${n.degree}`,
    n.metadata.context
      ? `<em style="color:#64748b;font-size:11px">«${n.metadata.context.slice(0, 80)}…»</em>`
      : '',
  ]
  return `<div style="max-width:220px;font-size:12px;line-height:1.6;padding:6px 10px;background:#1e293b;border:1px solid #334155;border-radius:8px;color:#e2e8f0">${lines.filter(Boolean).join('<br/>')}</div>`
}

// ── Placeholder screens ───────────────────────────────────────────────────────

function EmptyState() {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-3 text-center py-16">
      <svg className="w-14 h-14 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
          d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
      <p className="font-semibold text-slate-400">Aucune entité</p>
      <p className="text-sm text-slate-600">Analysez un texte pour construire le Knowledge Graph historique.</p>
    </div>
  )
}

function LoadingState() {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-4 py-16">
      <div className="relative w-16 h-16">
        <div className="absolute inset-0 rounded-full border-2 border-cyan-500/20 animate-ping" />
        <div className="absolute inset-2 rounded-full border-2 border-cyan-500/40 animate-ping" style={{ animationDelay: '0.15s' }} />
        <svg className="absolute inset-3 animate-spin w-10 h-10 text-cyan-400" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </div>
      <div className="text-center">
        <p className="font-semibold text-slate-300">Construction du Knowledge Graph…</p>
        <p className="text-sm text-slate-600 mt-1">NetworkX · Centralité · Détection de communautés</p>
      </div>
    </div>
  )
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-3 py-16 text-center">
      <svg className="w-10 h-10 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
      </svg>
      <p className="font-semibold text-red-400">Erreur de construction du graphe</p>
      <p className="text-xs text-slate-500 max-w-xs">{message}</p>
    </div>
  )
}
