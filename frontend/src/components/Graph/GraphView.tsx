/**
 * GraphView — Graphe de connaissances interactif
 * - Cartographie des relations (NLP + co-occurrences document)
 * - Analyse : PageRank, centralité, clusters, anomalies
 * - Simulation physique D3 : zoom, glisser-déposer
 */

import { useEffect, useRef, useState, useMemo, useCallback } from 'react'
import * as d3 from 'd3'
import type { Entity, Relation } from '@/types'
import { buildDocumentUnderstanding } from '@/services/documentInsights'
import UnderstandingPanel from '@/components/Insight/UnderstandingPanel'
import {
  normalizeExplicitRelations,
  buildCooccurrenceRelations,
  mergeGraphRelations,
  assignClusters,
  clusterColor,
} from '@/services/graphRelations'

const TYPE_COLORS: Record<string, string> = {
  PER: '#3b82f6',
  LOC: '#22c55e',
  ORG: '#a855f7',
  EVT: '#ef4444',
  DATE: '#eab308',
}
const TYPE_LABELS: Record<string, string> = {
  PER: 'Personnes', LOC: 'Lieux', ORG: 'Organisations', EVT: 'Événements', DATE: 'Dates',
}
const ALL_TYPES = ['PER', 'LOC', 'ORG', 'EVT', 'DATE']

type LinkMode = 'all' | 'explicit' | 'cooccurrence'

interface PageRankMap { [nodeId: string]: { score: number; rank: number } }
interface AnomalyMap { [entityId: string]: string }

interface GraphCluster {
  id: string
  label: string
  eventIds: string[]
}

interface GraphViewProps {
  entities: Entity[]
  relations: Relation[]
  originalText?: string
  pagerankMap?: PageRankMap
  anomalyMap?: AnomalyMap
  clusters?: GraphCluster[]
  onNodeClick?: (entity: Entity) => void
}

interface GNode extends d3.SimulationNodeDatum {
  id: string
  name: string
  type: string
  entity: Entity
  radius: number
  rank: number
  prScore: number
  clusterId?: string
  degree: number
}

interface GLink extends d3.SimulationLinkDatum<GNode> {
  id: string
  type: string
  confidence: number
  linkSource: 'explicit' | 'cooccurrence'
}

export default function GraphView({
  entities,
  relations,
  originalText = '',
  pagerankMap = {},
  anomalyMap = {},
  clusters = [],
  onNodeClick,
}: GraphViewProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const simRef = useRef<d3.Simulation<GNode, GLink> | null>(null)
  const [activeTypes, setActiveTypes] = useState<Set<string>>(new Set(ALL_TYPES))
  const [linkMode, setLinkMode] = useState<LinkMode>('all')
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  // Container dimensions tracked via ResizeObserver so the simulation
  // starts only after the DOM has settled (avoids clientWidth = 0 at mount).
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 })

  const understanding = useMemo(
    () => buildDocumentUnderstanding(entities, relations, originalText),
    [entities, relations, originalText],
  )

  const explicitRelations = useMemo(
    () => normalizeExplicitRelations(entities, relations),
    [entities, relations],
  )

  const cooccurrenceRelations = useMemo(
    () => buildCooccurrenceRelations(entities, originalText),
    [entities, originalText],
  )

  const graphRelations = useMemo(
    () => mergeGraphRelations(explicitRelations, cooccurrenceRelations, linkMode),
    [explicitRelations, cooccurrenceRelations, linkMode],
  )

  const clusterAssignments = useMemo(() => assignClusters(clusters), [clusters])

  const filteredEntities = useMemo(
    () => entities.filter(e => activeTypes.has(e.type)),
    [entities, activeTypes],
  )

  const filteredEntityIds = useMemo(
    () => new Set(filteredEntities.map(e => e.id)),
    [filteredEntities],
  )

  const filteredRelations = useMemo(
    () =>
      graphRelations.filter(r => {
        const src = r.sourceId
        const tgt = r.targetId
        return src && tgt && filteredEntityIds.has(src) && filteredEntityIds.has(tgt)
      }),
    [graphRelations, filteredEntityIds],
  )

  const topHubs = useMemo(() => {
    return [...filteredEntities]
      .map(e => {
        const degree = filteredRelations.filter(
          r => r.sourceId === e.id || r.targetId === e.id,
        ).length
        const pr = pagerankMap[e.id]
        return { entity: e, degree, rank: pr?.rank ?? 999, score: pr?.score ?? 0 }
      })
      .sort((a, b) => {
        if (a.rank !== b.rank) return a.rank - b.rank
        return b.degree - a.degree
      })
      .slice(0, 5)
  }, [filteredEntities, filteredRelations, pagerankMap])

  const toggleType = (type: string) =>
    setActiveTypes(prev => {
      const next = new Set(prev)
      next.has(type) ? next.delete(type) : next.add(type)
      return next
    })

  const restartSimulation = useCallback(() => {
    if (simRef.current) {
      simRef.current.alpha(1).restart()
    }
  }, [])

  // Watch container size — simulation rebuilds only when dimensions are ready.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect
      if (width > 50 && height > 50) {
        setContainerSize({ w: Math.floor(width), h: Math.floor(height) })
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Main simulation — rebuilt when data or container size changes.
  // selectedNodeId is intentionally NOT in deps; visual-only update is handled below.
  useEffect(() => {
    if (!svgRef.current || !containerRef.current) return
    if (containerSize.w < 50 || containerSize.h < 50) return

    simRef.current?.stop()

    const W = containerSize.w
    const H = containerSize.h

    const maxPR = Math.max(1e-6, ...Object.values(pagerankMap).map(v => v.score))
    const rScale = d3.scaleSqrt().domain([0, maxPR]).range([12, 34])

    const degreeMap = new Map<string, number>()
    filteredRelations.forEach(r => {
      if (r.sourceId) degreeMap.set(r.sourceId, (degreeMap.get(r.sourceId) || 0) + 1)
      if (r.targetId) degreeMap.set(r.targetId, (degreeMap.get(r.targetId) || 0) + 1)
    })

    // Give each node an initial position spread in a circle so that the
    // force simulation can separate them from the start (avoids all nodes
    // piling on origin when container dimensions were not yet available).
    const spread = Math.min(W, H) * 0.28
    const nodes: GNode[] = filteredEntities.map((e, i) => {
      const pr = pagerankMap[e.id]
      const ca = clusterAssignments.get(e.id)
      const angle = (i / Math.max(filteredEntities.length, 1)) * 2 * Math.PI
      return {
        id: e.id,
        name: e.name,
        type: e.type,
        entity: e,
        radius: rScale(pr?.score ?? 0) + Math.min(degreeMap.get(e.id) || 0, 6) * 0.8,
        rank: pr?.rank ?? 999,
        prScore: pr?.score ?? 0,
        clusterId: ca?.clusterId,
        degree: degreeMap.get(e.id) || 0,
        x: W / 2 + spread * Math.cos(angle) + (Math.random() - 0.5) * 40,
        y: H / 2 + spread * Math.sin(angle) + (Math.random() - 0.5) * 40,
      }
    })

    const nodeMap = new Map(nodes.map(n => [n.id, n]))

    const links: GLink[] = filteredRelations
      .map(r => ({
        id: r.id,
        type: r.type.replace(/_/g, ' '),
        confidence: r.confidence,
        linkSource: (r.source === 'cooccurrence' || r.type === 'co_occurrence'
          ? 'cooccurrence'
          : 'explicit') as 'explicit' | 'cooccurrence',
        source: r.sourceId!,
        target: r.targetId!,
      }))
      .filter(l => nodeMap.has(l.source as string) && nodeMap.has(l.target as string))

    const svg = d3.select(svgRef.current)
    svg.selectAll('*').remove()
    svg.attr('width', W).attr('height', H).style('background', '#0f172a').style('border-radius', '10px')

    const defs = svg.append('defs')
    defs.append('filter').attr('id', 'glow')
      .append('feGaussianBlur').attr('stdDeviation', '4').attr('result', 'blur')
    const feMerge = defs.select('filter#glow').append('feMerge')
    feMerge.append('feMergeNode').attr('in', 'blur')
    feMerge.append('feMergeNode').attr('in', 'SourceGraphic')

    defs.append('marker')
      .attr('id', 'arrow').attr('viewBox', '0 -4 8 8')
      .attr('refX', 8).attr('refY', 0)
      .attr('markerWidth', 6).attr('markerHeight', 6)
      .attr('orient', 'auto')
      .append('path').attr('d', 'M0,-4L8,0L0,4').attr('fill', '#475569')

    const g = svg.append('g')

    svg.call(
      d3.zoom<SVGSVGElement, unknown>()
        .scaleExtent([0.12, 5])
        .on('zoom', ev => g.attr('transform', ev.transform)),
    )

    const linkG = g.append('g')
    const linkSel = linkG.selectAll<SVGLineElement, GLink>('line')
      .data(links)
      .enter()
      .append('line')
      .attr('stroke', d => (d.linkSource === 'cooccurrence' ? '#334155' : '#38bdf8'))
      .attr('stroke-width', d => (d.linkSource === 'cooccurrence' ? 1 : 1.5) + d.confidence * 1.2)
      .attr('stroke-opacity', d => (d.linkSource === 'cooccurrence' ? 0.45 : 0.75))
      .attr('stroke-dasharray', d => (d.linkSource === 'cooccurrence' ? '4,3' : 'none'))
      .attr('marker-end', d => (d.linkSource === 'explicit' ? 'url(#arrow)' : null))

    const linkLabelSel = linkG.selectAll<SVGTextElement, GLink>('text')
      .data(links.filter(l => l.linkSource === 'explicit'))
      .enter()
      .append('text')
      .attr('font-size', 8)
      .attr('fill', '#64748b')
      .attr('text-anchor', 'middle')
      .text(d => (d.type.length > 12 ? d.type.slice(0, 12) + '…' : d.type))

    const container = containerRef.current!
    const tooltip = d3
      .select(container)
      .selectAll<HTMLDivElement, unknown>('.graph-tooltip')
      .data([null])
      .join('div')
      .attr('class', 'graph-tooltip')
      .style('position', 'absolute')
      .style('pointer-events', 'none')
      .style('display', 'none')
      .style('background', '#1e293b')
      .style('border', '1px solid #334155')
      .style('border-radius', '8px')
      .style('padding', '8px 12px')
      .style('font-size', '12px')
      .style('color', '#e2e8f0')
      .style('z-index', '50')
      .style('max-width', '240px')
      .style('box-shadow', '0 4px 20px rgba(0,0,0,.5)')

    const nodeG = g.append('g')
    const nodeSel = nodeG
      .selectAll<SVGGElement, GNode>('g')
      .data(nodes)
      .enter()
      .append('g')
      .attr('cursor', 'grab')
      .call(
        d3
          .drag<SVGGElement, GNode>()
          .on('start', (ev, d) => {
            if (!ev.active) sim.alphaTarget(0.35).restart()
            d.fx = d.x
            d.fy = d.y
          })
          .on('drag', (ev, d) => {
            d.fx = ev.x
            d.fy = ev.y
          })
          .on('end', (ev, d) => {
            if (!ev.active) sim.alphaTarget(0)
            d.fx = null
            d.fy = null
          }),
      )

    nodeSel
      .filter(d => d.rank <= 8)
      .append('circle')
      .attr('r', d => d.radius + 7)
      .attr('fill', 'none')
      .attr('stroke', d => TYPE_COLORS[d.type])
      .attr('stroke-width', 1.5)
      .attr('opacity', 0.3)
      .attr('filter', 'url(#glow)')

    // Class 'node-circle-main' lets the selection-update effect target just this circle.
    nodeSel
      .append('circle')
      .attr('class', 'node-circle-main')
      .attr('r', d => d.radius)
      .attr('fill', d => {
        if (d.clusterId && clusters.length > 0) {
          return clusterColor(d.clusterId, clusters) + 'cc'
        }
        return TYPE_COLORS[d.type] || '#6b7280'
      })
      .attr('stroke', d => TYPE_COLORS[d.type] || '#6b7280')
      .attr('stroke-width', 2)

    nodeSel
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')
      .attr('fill', '#fff')
      .attr('font-weight', 'bold')
      .attr('font-size', d => Math.max(9, d.radius * 0.55))
      .text(d => d.name.charAt(0).toUpperCase())

    nodeSel
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', d => d.radius + 13)
      .attr('font-size', 10)
      .attr('fill', '#94a3b8')
      .text(d => (d.name.length > 16 ? d.name.slice(0, 16) + '…' : d.name))

    nodeSel
      .filter(d => d.rank <= 5)
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', d => -d.radius - 5)
      .attr('font-size', 9)
      .attr('fill', '#fbbf24')
      .attr('font-weight', '700')
      .text(d => `#${d.rank}`)

    nodeSel
      .filter(d => !!anomalyMap[d.id])
      .append('circle')
      .attr('r', 5)
      .attr('cx', d => d.radius - 2)
      .attr('cy', d => -d.radius + 2)
      .attr('fill', '#ef4444')
      .attr('stroke', '#0f172a')
      .attr('stroke-width', 1.5)

    nodeSel
      .on('mouseover', (ev: MouseEvent, d: GNode) => {
        const rect = container.getBoundingClientRect()
        const ca = clusterAssignments.get(d.id)
        const prPct = (d.prScore * 100).toFixed(1)
        const anomaly = anomalyMap[d.id]
        const relCount = d.degree
        tooltip
          .style('display', 'block')
          .style('left', `${ev.clientX - rect.left + 14}px`)
          .style('top', `${ev.clientY - rect.top - 14}px`)
          .html(`
            <div style="font-weight:700;color:${TYPE_COLORS[d.type]};margin-bottom:4px">${d.name}</div>
            <div style="color:#94a3b8;font-size:10px">${TYPE_LABELS[d.type]} · ${relCount} connexion${relCount !== 1 ? 's' : ''}</div>
            ${d.rank <= 999 ? `<div style="color:#fbbf24;font-size:10px;margin-top:3px">Nœud central — rang #${d.rank} (${prPct}%)</div>` : ''}
            ${ca ? `<div style="color:#67e8f9;font-size:10px;margin-top:3px">Cluster : ${ca.clusterLabel}</div>` : ''}
            ${anomaly ? `<div style="color:#ef4444;font-size:10px;margin-top:3px">[!] ${anomaly}</div>` : ''}
            ${d.entity.context ? `<div style="color:#64748b;font-size:10px;margin-top:4px;font-style:italic;line-height:1.4">« ${d.entity.context.slice(0, 90)}… »</div>` : ''}
          `)
      })
      .on('mousemove', (ev: MouseEvent) => {
        const rect = container.getBoundingClientRect()
        tooltip
          .style('left', `${ev.clientX - rect.left + 14}px`)
          .style('top', `${ev.clientY - rect.top - 14}px`)
      })
      .on('mouseout', () => tooltip.style('display', 'none'))
      .on('click', (_: MouseEvent, d: GNode) => {
        setSelectedNodeId(d.id)
        onNodeClick?.(d.entity)
      })
      .on('dblclick', (_: MouseEvent, d: GNode) => {
        d.fx = d.x
        d.fy = d.y
        sim.alpha(0.3).restart()
      })

    const sim = d3
      .forceSimulation<GNode>(nodes)
      .force(
        'link',
        d3
          .forceLink<GNode, GLink>(links)
          .id(d => d.id)
          .distance(d => {
            const s = d.source as GNode
            const t = d.target as GNode
            return 70 + s.radius + t.radius + (d.linkSource === 'cooccurrence' ? 30 : 0)
          })
          .strength(d => (d.linkSource === 'cooccurrence' ? 0.35 : 0.65)),
      )
      .force('charge', d3.forceManyBody<GNode>().strength(d => -(d.radius * 22 + d.degree * 8)))
      .force('center', d3.forceCenter(W / 2, H / 2).strength(0.08))
      .force('collide', d3.forceCollide<GNode>().radius(d => d.radius + 12).strength(0.9))

    // Tick handler updates SVG directly — no React state mutation so no re-renders.
    sim.on('tick', () => {
      linkSel
        .attr('x1', d => (d.source as GNode).x!)
        .attr('y1', d => (d.source as GNode).y!)
        .attr('x2', d => (d.target as GNode).x!)
        .attr('y2', d => (d.target as GNode).y!)
      linkLabelSel
        .attr('x', d => ((d.source as GNode).x! + (d.target as GNode).x!) / 2)
        .attr('y', d => ((d.source as GNode).y! + (d.target as GNode).y!) / 2)
      nodeSel.attr('transform', d => `translate(${d.x},${d.y})`)
    })

    simRef.current = sim

    return () => {
      sim.stop()
      tooltip.remove()
    }
  }, [
    filteredEntities,
    filteredRelations,
    pagerankMap,
    anomalyMap,
    clusterAssignments,
    clusters,
    onNodeClick,
    containerSize,
    // selectedNodeId intentionally excluded — handled by the effect below
  ])

  // Visual-only update for selection: just stroke the chosen circle without rebuilding the sim.
  useEffect(() => {
    if (!svgRef.current) return
    d3.select(svgRef.current)
      .selectAll<SVGCircleElement, GNode>('.node-circle-main')
      .attr('stroke', d => (d.id === selectedNodeId ? '#fff' : (TYPE_COLORS[d.type] || '#6b7280')))
      .attr('stroke-width', d => (d.id === selectedNodeId ? 3 : 2))
  }, [selectedNodeId])

  if (entities.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center bg-slate-900 rounded-xl text-slate-500 gap-3">
        <svg className="w-14 h-14 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
        <p className="font-semibold">Aucune entité</p>
        <p className="text-sm text-slate-600">Analysez un texte pour afficher le graphe relationnel</p>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col gap-3">
      <UnderstandingPanel understanding={understanding} focus="network" variant="light" compact />

      {/* Capabilities */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 px-1">
        {[
          {
            title: 'Cartographie des relations',
            text: 'Connexions extraites par IA (REBEL) + co-occurrences dans les phrases de votre document.',
          },
          {
            title: 'Analyse de graphe',
            text: 'Nœuds centraux (PageRank), clusters ML et anomalies pour lire la structure du récit.',
          },
          {
            title: 'Visualisation interactive',
            text: 'Layout physique : glissez les nœuds, molette pour zoomer, double-clic pour épingler.',
          },
        ].map(item => (
          <div
            key={item.title}
            className="rounded-lg border border-white/10 bg-slate-800/50 px-3 py-2"
          >
            <p className="text-[10px] font-bold uppercase tracking-wide text-purple-300">{item.title}</p>
            <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{item.text}</p>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2 px-1">
        <span className="text-xs text-slate-500 font-medium">Types :</span>
        {ALL_TYPES.map(type => (
          <button
            key={type}
            type="button"
            onClick={() => toggleType(type)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-all"
            style={{
              borderColor: TYPE_COLORS[type],
              backgroundColor: activeTypes.has(type) ? TYPE_COLORS[type] + '25' : 'transparent',
              color: activeTypes.has(type) ? TYPE_COLORS[type] : '#64748b',
            }}
          >
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: activeTypes.has(type) ? TYPE_COLORS[type] : '#475569' }}
            />
            {TYPE_LABELS[type]}
          </button>
        ))}

        <span className="text-xs text-slate-600 mx-1">|</span>
        <span className="text-xs text-slate-500">Liens :</span>
        {(
          [
            { id: 'all' as const, label: 'Tous' },
            { id: 'explicit' as const, label: 'IA' },
            { id: 'cooccurrence' as const, label: 'Co-occurrences' },
          ] as const
        ).map(opt => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setLinkMode(opt.id)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
              linkMode === opt.id
                ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                : 'border-white/10 text-slate-500 hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        ))}

        <button
          type="button"
          onClick={restartSimulation}
          className="ml-auto px-2.5 py-1 rounded-lg text-xs border border-white/10 text-slate-400 hover:text-white hover:bg-white/5"
        >
          Réorganiser
        </button>
      </div>

      <div className="flex gap-3 flex-1 min-h-0" style={{ minHeight: 420 }}>
        {/* Graph canvas */}
        <div ref={containerRef} className="relative flex-1 min-h-0 rounded-xl overflow-hidden">
          <svg ref={svgRef} className="w-full h-full" />
          <div className="absolute bottom-3 left-3 bg-slate-900/85 backdrop-blur-sm rounded-lg p-2.5 text-xs max-w-[140px]">
            {ALL_TYPES.filter(t => activeTypes.has(t)).map(t => (
              <div key={t} className="flex items-center gap-1.5 mb-1 last:mb-0">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: TYPE_COLORS[t] }} />
                <span className="text-slate-400">{TYPE_LABELS[t]}</span>
              </div>
            ))}
            <div className="mt-2 pt-2 border-t border-slate-700 space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-sky-400" />
                <span className="text-slate-500">Relation IA</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t border-dashed border-slate-500" />
                <span className="text-slate-500">Co-occurrence</span>
              </div>
            </div>
          </div>
          <div className="absolute top-3 right-3 text-[10px] text-slate-500 bg-slate-900/70 px-2 py-1 rounded">
            {filteredEntities.length} nœuds · {filteredRelations.length} liens
          </div>
        </div>

        {/* Analysis panel */}
        <aside className="w-56 flex-shrink-0 rounded-xl border border-white/10 bg-slate-900/80 p-3 overflow-y-auto">
          <p className="text-[10px] font-bold uppercase tracking-wider text-purple-300 mb-2">
            Nœuds centraux
          </p>
          {topHubs.length === 0 ? (
            <p className="text-xs text-slate-500">Aucun hub détecté</p>
          ) : (
            <ul className="space-y-2 mb-4">
              {topHubs.map((h, i) => (
                <li key={h.entity.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedNodeId(h.entity.id)
                      onNodeClick?.(h.entity)
                    }}
                    className={`w-full text-left rounded-lg px-2 py-1.5 text-xs transition ${
                      selectedNodeId === h.entity.id
                        ? 'bg-purple-500/20 border border-purple-400/40'
                        : 'hover:bg-white/5 border border-transparent'
                    }`}
                  >
                    <span className="text-amber-400 font-bold mr-1">#{h.rank <= 999 ? h.rank : i + 1}</span>
                    <span className="text-slate-200">{h.entity.name}</span>
                    <span className="block text-[10px] text-slate-500 mt-0.5">
                      {h.degree} lien{h.degree !== 1 ? 's' : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {clusters.length > 0 && (
            <>
              <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 mb-2">
                Clusters ({clusters.length})
              </p>
              <ul className="space-y-1.5">
                {clusters.slice(0, 6).map(c => (
                  <li
                    key={c.id}
                    className="text-[11px] text-slate-400 border-l-2 pl-2"
                    style={{ borderColor: clusterColor(c.id, clusters) }}
                  >
                    <span className="text-slate-300 font-medium">{c.label}</span>
                    <span className="block text-[10px] text-slate-500">
                      {c.eventIds?.length ?? 0} entité(s)
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {understanding.relationStories.length > 0 && (
            <div className="mt-4 pt-3 border-t border-white/10">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                Liens clés
              </p>
              {understanding.relationStories.slice(0, 3).map((s, i) => (
                <p key={i} className="text-[10px] text-slate-500 leading-relaxed mb-2">
                  {s.text.slice(0, 120)}…
                </p>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
