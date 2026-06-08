/**
 * HistoricalGraphView — Knowledge Graph épuré
 *
 * Améliorations vs version précédente :
 *  1. Seuls les nœuds ayant au moins une relation sont affichés
 *  2. Explication Mistral : narrative + acteurs clés + résumé (onglet "Analyse IA")
 *  3. Supprimé : légende overlay, hint text, toggle community colors, filtre relations
 *  4. Sidebar restructurée : Analyse IA · Stats · Clusters
 */

import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import { Network } from 'vis-network'
import { DataSet } from 'vis-data'
import type { Entity, Relation } from '@/types'
import type { HistoricalGraph, HistoricalNode, GraphCommunity } from '@/types/historical'
import {
  HIST_NODE_COLORS, HIST_NODE_LABELS, HIST_EDGE_LABELS, HIST_EDGE_COLORS,
} from '@/types/historical'
import { buildHistoricalGraph } from '@/services/historicalGraphApi'
import { analyzeKnowledgeGraph, type GraphAnalysisResult } from '@/services/graphAnalysisApi'

interface Props {
  entities:     Entity[]
  relations:    Relation[]
  sessionId:    string
  originalText?: string
}

export default function HistoricalGraphView({ entities, relations, sessionId, originalText = '' }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const networkRef   = useRef<Network | null>(null)
  const nodesDs      = useRef<DataSet<any> | null>(null)
  const edgesDs      = useRef<DataSet<any> | null>(null)

  const [graph,          setGraph]          = useState<HistoricalGraph | null>(null)
  const [loading,        setLoading]        = useState(false)
  const [error,          setError]          = useState<string | null>(null)
  const [selectedNode,   setSelectedNode]   = useState<HistoricalNode | null>(null)
  const [activeTypes,    setActiveTypes]    = useState<Set<string>>(new Set())
  const [physicsOn,      setPhysicsOn]      = useState(true)
  const [tab,            setTab]            = useState<'llm' | 'stats' | 'community'>('llm')
  const [searchQuery,    setSearchQuery]    = useState('')
  const [highlightedIds, setHighlightedIds] = useState<Set<string>>(new Set())

  // ── Analyse Mistral ───────────────────────────────────────────────────────
  const [llmAnalysis, setLlmAnalysis] = useState<GraphAnalysisResult | null>(null)
  const [llmLoading,  setLlmLoading]  = useState(false)

  // ── Build graph on mount / data change ───────────────────────────────────
  useEffect(() => {
    if (entities.length === 0) return
    setLoading(true)
    setError(null)
    setGraph(null)
    setLlmAnalysis(null)
    networkRef.current?.destroy()
    networkRef.current = null

    buildHistoricalGraph(sessionId, entities, relations, originalText)
      .then(resp => {
        if (resp.success && resp.graph) {
          const g = resp.graph
          setGraph(g)

          // Initialise type filter to all connected types
          const connectedIds = new Set(g.edges.flatMap(e => [e.source, e.target]))
          const types = new Set(g.nodes.filter(n => connectedIds.has(n.id)).map(n => n.type))
          setActiveTypes(types)

          // Trigger Mistral analysis in parallel
          setLlmLoading(true)
          const communities = g.communities?.map(c => ({
            id: c.id, label: c.label, member_ids: c.member_ids,
          })) ?? []
          analyzeKnowledgeGraph(entities, relations, originalText, communities)
            .then(res => setLlmAnalysis(res))
            .catch(() => setLlmAnalysis(null))
            .finally(() => setLlmLoading(false))
        } else {
          setError(resp.error || 'Erreur inconnue')
        }
      })
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, entities.length, relations.length])

  // ── Nodes: only those with at least one relation ──────────────────────────
  const connectedNodeIds = useMemo(() => {
    if (!graph) return new Set<string>()
    return new Set(graph.edges.flatMap(e => [e.source, e.target]))
  }, [graph])

  const visNodes = useMemo(() => {
    if (!graph) return []
    return graph.nodes
      .filter(n => connectedNodeIds.has(n.id) && activeTypes.has(n.type))
      .map(n => {
        const inSearch = searchQuery.length >= 2
          ? n.label.toLowerCase().includes(searchQuery.toLowerCase()) : true
        const isHighlighted = highlightedIds.size > 0 ? highlightedIds.has(n.id) : true
        const dim = !inSearch || !isHighlighted
        const baseColor = n.color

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
  }, [graph, connectedNodeIds, activeTypes, searchQuery, highlightedIds])

  const visEdges = useMemo(() => {
    if (!graph) return []
    const visibleIds = new Set(visNodes.map(n => n.id))
    return graph.edges
      .filter(e => visibleIds.has(e.source) && visibleIds.has(e.target))
      .map(e => ({
        id:    e.id,
        from:  e.source,
        to:    e.target,
        label: HIST_EDGE_LABELS[e.normalized_type] || e.normalized_type,
        title: `${e.source_label} → ${HIST_EDGE_LABELS[e.normalized_type] || e.relation_type} → ${e.target_label}`,
        color: {
          color:     e.color,
          highlight: '#fff',
          hover:     e.color,
          opacity:   highlightedIds.size > 0 &&
                     !highlightedIds.has(e.source) &&
                     !highlightedIds.has(e.target) ? 0.12 : 0.7,
        },
        width:          e.width,
        font:           { size: 9, color: '#94a3b8', strokeWidth: 2, strokeColor: '#0f172a', align: 'middle' },
        smooth:         { type: 'dynamic' },
        arrows:         { to: { enabled: e.normalized_type !== 'connected_to', scaleFactor: 0.6 } },
        dashes:         e.normalized_type === 'connected_to',
        selectionWidth: 3,
      }))
  }, [graph, visNodes, highlightedIds])

  // ── Init / update vis-network ─────────────────────────────────────────────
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
      nodesDs.current?.clear(); nodesDs.current?.add(visNodes)
      edgesDs.current?.clear(); edgesDs.current?.add(visEdges)
    }
  }, [visNodes, visEdges, graph, physicsOn])

  useEffect(() => { networkRef.current?.setOptions({ physics: { enabled: physicsOn } }) }, [physicsOn])
  useEffect(() => () => { networkRef.current?.destroy(); networkRef.current = null }, [])

  const toggleType  = useCallback((t: string) =>
    setActiveTypes(prev => { const s = new Set(prev); s.has(t) ? s.delete(t) : s.add(t); return s }), [])
  const fitGraph    = useCallback(() =>
    networkRef.current?.fit({ animation: { duration: 500, easingFunction: 'easeInOutQuad' } }), [])
  const resetSim    = useCallback(() => {
    networkRef.current?.setOptions({ physics: { enabled: true } })
    networkRef.current?.stabilize(100)
    if (!physicsOn) setTimeout(() => networkRef.current?.setOptions({ physics: { enabled: false } }), 1500)
  }, [physicsOn])

  // ── Early returns ─────────────────────────────────────────────────────────
  if (entities.length === 0) return <EmptyState />
  if (loading)               return <LoadingState />
  if (error)                 return <ErrorState message={error} />
  if (!graph)                return null

  const presentTypes = [...new Set(
    graph.nodes.filter(n => connectedNodeIds.has(n.id)).map(n => n.type)
  )].sort()

  const isolatedCount = graph.nodes.length - connectedNodeIds.size

  return (
    <div className="flex flex-col gap-2 h-full">

      {/* ── Barre de contrôles ──────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2 px-1">
        {/* Recherche */}
        <div className="relative">
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500"
            fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
            placeholder="Rechercher une entité…"
            className="pl-7 pr-3 py-1.5 rounded-lg bg-slate-800 border border-white/10 text-xs
              text-slate-300 placeholder-slate-600 focus:border-cyan-500/40 focus:outline-none w-44"
          />
        </div>

        <button onClick={() => setPhysicsOn(v => !v)}
          className={`px-2.5 py-1.5 rounded-lg text-xs border font-medium transition ${
            physicsOn
              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
              : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
          }`}>
          {physicsOn ? 'Physique ON' : 'Physique OFF'}
        </button>

        <button onClick={fitGraph}
          className="px-2.5 py-1.5 rounded-lg text-xs border border-white/10 text-slate-400 hover:text-white hover:bg-white/5 transition">
          Recentrer
        </button>
        <button onClick={resetSim}
          className="px-2.5 py-1.5 rounded-lg text-xs border border-white/10 text-slate-400 hover:text-white hover:bg-white/5 transition">
          Réorganiser
        </button>

        <span className="ml-auto text-[10px] text-slate-600 tabular-nums">
          {visNodes.length} nœuds · {visEdges.length} liens
          {isolatedCount > 0 && (
            <span className="ml-1 text-slate-700">({isolatedCount} isolés masqués)</span>
          )}
        </span>
      </div>

      {/* ── Filtres par type d'entité ────────────────────────────────────── */}
      <div className="flex flex-wrap gap-1.5 px-1">
        {presentTypes.map(type => (
          <button key={type} onClick={() => toggleType(type)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-all"
            style={{
              borderColor: HIST_NODE_COLORS[type] || '#6b7280',
              background:  activeTypes.has(type) ? (HIST_NODE_COLORS[type] || '#6b7280') + '25' : 'transparent',
              color:       activeTypes.has(type) ? (HIST_NODE_COLORS[type] || '#6b7280') : '#64748b',
            }}>
            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0"
              style={{ background: activeTypes.has(type) ? (HIST_NODE_COLORS[type] || '#6b7280') : '#475569' }} />
            {HIST_NODE_LABELS[type] || type}
            <span className="opacity-60 ml-0.5">
              {graph.nodes.filter(n => n.type === type && connectedNodeIds.has(n.id)).length}
            </span>
          </button>
        ))}
      </div>

      {/* ── Layout principal : graphe + sidebar ─────────────────────────── */}
      <div className="flex gap-3 flex-1 min-h-0" style={{ minHeight: 420 }}>

        {/* Canvas du graphe */}
        <div className="relative flex-1 min-h-0 rounded-xl overflow-hidden border border-white/8 bg-slate-950">
          <div ref={containerRef} className="w-full h-full" />
        </div>

        {/* Sidebar */}
        <aside className="w-64 flex-shrink-0 flex flex-col gap-2">

          {/* Carte nœud sélectionné */}
          {selectedNode && (
            <NodeDetailCard node={selectedNode} graph={graph}
              onClose={() => { setSelectedNode(null); setHighlightedIds(new Set()) }}
            />
          )}

          {/* Onglets d'analyse */}
          <div className="flex-1 rounded-xl border border-white/10 bg-slate-900/80 flex flex-col overflow-hidden">
            <div className="flex border-b border-white/8">
              {([
                { id: 'llm',       label: 'Analyse IA' },
                { id: 'stats',     label: 'Stats' },
                { id: 'community', label: 'Clusters' },
              ] as const).map(t => (
                <button key={t.id} onClick={() => setTab(t.id)}
                  className={`flex-1 py-2 text-[10px] font-semibold uppercase tracking-wide transition ${
                    tab === t.id
                      ? 'text-cyan-300 border-b-2 border-cyan-400'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}>
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {tab === 'llm' && (
                <LLMPanel analysis={llmAnalysis} loading={llmLoading} />
              )}
              {tab === 'stats' && (
                <StatsPanel graph={graph} connectedCount={connectedNodeIds.size} />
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

// ── Panneau Analyse IA (Mistral) ──────────────────────────────────────────────

function LLMPanel({ analysis, loading }: { analysis: GraphAnalysisResult | null; loading: boolean }) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-8">
        <div className="w-6 h-6 rounded-full border-2 border-cyan-700 border-t-cyan-300 animate-spin" />
        <p className="text-[11px] text-slate-500">Analyse Mistral en cours…</p>
      </div>
    )
  }

  if (!analysis || !analysis.success) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
        <svg className="w-8 h-8 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
        </svg>
        <p className="text-[11px] text-slate-500">
          {analysis?.error ?? 'Clé MISTRAL_API_KEY non configurée'}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4 text-[12px]">

      {/* Récit principal */}
      {analysis.narrative && (
        <section>
          <p className="text-[9px] font-bold uppercase tracking-wider text-cyan-600 mb-1.5">
            Récit du graphe
          </p>
          <p className="text-slate-300 leading-relaxed">{analysis.narrative}</p>
        </section>
      )}

      {/* Acteurs centraux */}
      {analysis.central_entities?.length > 0 && (
        <section>
          <p className="text-[9px] font-bold uppercase tracking-wider text-amber-600 mb-1.5">
            Acteurs clés
          </p>
          <div className="space-y-2">
            {analysis.central_entities.slice(0, 4).map((e, i) => (
              <div key={i} className="rounded-lg bg-slate-800/60 px-2.5 py-2">
                <p className="font-semibold text-white text-[11px] leading-tight">{e.name}</p>
                <p className="text-slate-400 text-[10px] mt-0.5 leading-snug">{e.role}</p>
                {e.importance && (
                  <p className="text-amber-500/70 text-[10px] mt-0.5 italic">{e.importance}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Conflits détectés */}
      {analysis.conflicts?.length > 0 && (
        <section>
          <p className="text-[9px] font-bold uppercase tracking-wider text-red-600 mb-1.5">
            Conflits & tensions
          </p>
          <div className="space-y-1.5">
            {analysis.conflicts.slice(0, 3).map((c, i) => (
              <div key={i} className="rounded-lg bg-red-950/30 border border-red-900/30 px-2.5 py-2">
                <p className="text-red-300 font-medium text-[10px]">{c.type}</p>
                {c.parties?.length > 0 && (
                  <p className="text-slate-400 text-[10px] mt-0.5">
                    {c.parties.join(' · ')}
                  </p>
                )}
                {c.context && (
                  <p className="text-slate-500 text-[10px] mt-0.5 italic leading-snug">{c.context}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Résumé global */}
      {analysis.summary && (
        <section>
          <p className="text-[9px] font-bold uppercase tracking-wider text-purple-500 mb-1.5">
            Synthèse
          </p>
          <p className="text-slate-400 leading-relaxed text-[11px]">{analysis.summary}</p>
        </section>
      )}

    </div>
  )
}

// ── Carte nœud sélectionné ────────────────────────────────────────────────────

function NodeDetailCard({ node, graph, onClose }: {
  node: HistoricalNode; graph: HistoricalGraph; onClose: () => void
}) {
  const color = HIST_NODE_COLORS[node.type] || '#6b7280'
  const edges = graph.edges.filter(e => e.source === node.id || e.target === node.id)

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

      <div className="flex items-center gap-2 mb-2 px-1">
        <span className="text-[11px] text-slate-400">
          Cité dans
          <span className="font-bold text-white mx-1">{node.degree}</span>
          relation{node.degree > 1 ? 's' : ''} du texte
        </span>
      </div>

      {node.metadata.context && (
        <p className="text-[10px] text-slate-400 italic leading-relaxed mb-2 line-clamp-3 border-l-2 pl-2"
          style={{ borderColor: color + '60' }}>
          «{node.metadata.context.slice(0, 140)}»
        </p>
      )}

      {edges.length > 0 && (
        <div>
          <p className="text-[9px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
            Relations ({edges.length})
          </p>
          <div className="space-y-0.5 max-h-28 overflow-y-auto">
            {edges.slice(0, 8).map(e => {
              const other    = e.source === node.id ? e.target_label : e.source_label
              const relColor = HIST_EDGE_COLORS[e.normalized_type] || '#64748b'
              return (
                <div key={e.id} className="flex items-center gap-1.5 text-[10px]">
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: relColor }} />
                  <span className="flex-shrink-0" style={{ color: relColor }}>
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

// ── Stats panel — lecture du contenu (pas de métriques ML) ───────────────────

function StatsPanel({ graph }: { graph: HistoricalGraph; connectedCount?: number }) {
  // Qui apparaît le plus souvent en relation ? Classé par nombre de connexions.
  const mostConnected = [...graph.nodes]
    .filter(n => n.degree > 0)
    .sort((a, b) => b.degree - a.degree)
    .slice(0, 6)

  // Répartition des types d'entités (seulement les nœuds en relation)
  const typeCounts: Record<string, number> = {}
  graph.nodes.forEach(n => {
    if (n.degree > 0) typeCounts[n.type] = (typeCounts[n.type] ?? 0) + 1
  })

  // Relations les plus fréquentes
  const sortedRelations = Object.entries(graph.stats.relation_distribution)
    .sort(([, a], [, b]) => b - a)

  return (
    <div className="space-y-5 text-[12px]">

      {/* Ce texte parle de… */}
      <section>
        <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mb-2">
          Ce texte parle de…
        </p>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(typeCounts)
            .sort(([, a], [, b]) => b - a)
            .map(([type, count]) => (
              <span key={type}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-medium border"
                style={{
                  borderColor: (HIST_NODE_COLORS[type] || '#6b7280') + '50',
                  color:       HIST_NODE_COLORS[type] || '#94a3b8',
                  background:  (HIST_NODE_COLORS[type] || '#6b7280') + '15',
                }}>
                <span className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                  style={{ background: HIST_NODE_COLORS[type] || '#6b7280' }} />
                {count} {count === 1
                  ? (HIST_NODE_LABELS[type] || type).replace(/s$/, '')
                  : HIST_NODE_LABELS[type] || type}
              </span>
            ))}
        </div>
      </section>

      {/* Les personnages / entités les plus cités */}
      <section>
        <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mb-2">
          Les plus cités dans le texte
        </p>
        <div className="space-y-1.5">
          {mostConnected.map(n => (
            <div key={n.id} className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ background: HIST_NODE_COLORS[n.type] || '#6b7280' }} />
              <span className="text-slate-200 flex-1 truncate font-medium">{n.label}</span>
              <span className="text-[10px] text-slate-500 flex-shrink-0">
                {n.degree} lien{n.degree > 1 ? 's' : ''}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Types de liens dans le texte */}
      {sortedRelations.length > 0 && (
        <section>
          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            Liens présents dans le texte
          </p>
          <div className="space-y-2">
            {sortedRelations.map(([rel, count]) => {
              const max = sortedRelations[0][1]
              return (
                <div key={rel}>
                  <div className="flex justify-between mb-0.5">
                    <span className="text-[10px] text-slate-300">
                      {HIST_EDGE_LABELS[rel] || rel}
                    </span>
                    <span className="text-[10px] text-slate-500">{count}×</span>
                  </div>
                  <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full"
                      style={{
                        width: `${(count / max) * 100}%`,
                        background: HIST_EDGE_COLORS[rel] || '#64748b',
                      }} />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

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
          {communities.length} sphères
        </p>
        <button onClick={onClear} className="text-[10px] text-slate-600 hover:text-slate-300 transition">
          Tout afficher
        </button>
      </div>
      {communities.map(c => (
        <button key={c.id} onClick={() => onHighlight(c.member_ids)}
          className="w-full text-left rounded-lg border px-3 py-2 hover:bg-white/5 transition"
          style={{ borderColor: c.color + '40' }}>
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

// ── Utilitaires ───────────────────────────────────────────────────────────────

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

// ── Écrans de substitution ────────────────────────────────────────────────────

function EmptyState() {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-3 text-center py-16">
      <svg className="w-14 h-14 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
          d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
      <p className="font-semibold text-slate-400">Aucune entité</p>
      <p className="text-sm text-slate-600">Analysez un texte pour construire le Knowledge Graph.</p>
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
