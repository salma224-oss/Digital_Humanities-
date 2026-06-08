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
  CLUSTER_COLORS,
} from '@/services/graphRelations'
import {
  analyzeKnowledgeGraph,
  type GraphAnalysisResult,
} from '@/services/graphAnalysisApi'

/** Couleur sémantique d'une arête selon la nature de la relation */
function edgeSemanticColor(relType: string): string {
  const t = (relType || '').toLowerCase()
  if (/combat|attaque|défait|guerre|ravage|siège|conflit/.test(t)) return '#ef4444'  // rouge   conflit
  if (/dirige|règne|ordonne|commande|gouverne|titre/.test(t))       return '#a855f7'  // violet  hiérarchie
  if (/fonde|déclenche|cause|provoque|succède|hérite/.test(t))      return '#6366f1'  // indigo  causalité
  if (/allié|traité|épouse|alliance|signe|pacte/.test(t))           return '#14b8a6'  // teal    alliance
  if (/situé|localisé|capitale|né_à|mort_à|origine/.test(t))        return '#22c55e'  // vert    spatial
  return '#38bdf8'  // bleu ciel  — autre relation explicite
}

/** Explication humaine d'une relation pour l'info-bulle */
function explainRelation(relType: string, sourceName: string, targetName: string): string {
  const t = (relType || '').toLowerCase()
  if (/combat|attaque|défait/.test(t))  return `Conflit armé ou confrontation entre ${sourceName} et ${targetName}`
  if (/dirige|règne|ordonne/.test(t))   return `${sourceName} exerce une autorité sur ${targetName}`
  if (/fonde|crée|établit/.test(t))     return `${sourceName} est à l'origine de ${targetName}`
  if (/succède|hérite/.test(t))         return `${sourceName} prend la suite de ${targetName}`
  if (/allié|traité|alliance/.test(t))  return `Alliance ou accord entre ${sourceName} et ${targetName}`
  if (/situé|localisé|né_à/.test(t))    return `${sourceName} est localisé à ${targetName}`
  if (/participe/.test(t))              return `${sourceName} participe à ${targetName}`
  if (/co_occurrence|cooccurrence/.test(t)) return `${sourceName} et ${targetName} co-apparaissent dans le texte (lien faible)`
  return `${sourceName} — ${relType.replace(/_/g, ' ')} → ${targetName}`
}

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
  // Par défaut : liens explicites seulement (co-occurrences masquées → réduction du bruit)
  const [linkMode, setLinkMode] = useState<LinkMode>('explicit')
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  // Container dimensions tracked via ResizeObserver so the simulation
  // starts only after the DOM has settled (avoids clientWidth = 0 at mount).
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 })
  // LLM graph analysis state
  const [graphAnalysis, setGraphAnalysis] = useState<GraphAnalysisResult | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysisOpen, setAnalysisOpen] = useState(false)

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

  const handleAnalyze = useCallback(async () => {
    if (isAnalyzing || entities.length === 0) return
    setIsAnalyzing(true)
    setAnalysisOpen(true)
    const communityList = clusters.map(c => ({
      id: c.id,
      label: c.label,
      member_ids: c.eventIds,
    }))
    const result = await analyzeKnowledgeGraph(
      entities,
      relations,
      originalText,
      communityList,
    )
    setGraphAnalysis(result)
    setIsAnalyzing(false)
  }, [entities, relations, originalText, clusters, isAnalyzing])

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

    // Pré-calcule les centres de cluster pour l'initialisation + force de séparation
    const clusterCenters = new Map<string, { x: number; y: number }>()
    if (clusters.length > 1) {
      clusters.forEach((c, i) => {
        const angle = (i / clusters.length) * 2 * Math.PI - Math.PI / 2
        const r = Math.min(W, H) * 0.30
        clusterCenters.set(c.id, {
          x: W / 2 + r * Math.cos(angle),
          y: H / 2 + r * Math.sin(angle),
        })
      })
    }

    // Positions initiales : nœuds regroupés près de leur centre de cluster,
    // sinon disposés en cercle — évite le pile-up au centre au démarrage.
    const spread = Math.min(W, H) * 0.28
    const nodes: GNode[] = filteredEntities.map((e, i) => {
      const pr = pagerankMap[e.id]
      const ca = clusterAssignments.get(e.id)
      const clusterId = ca?.clusterId
      const cc = clusterId ? clusterCenters.get(clusterId) : undefined
      const angle = cc
        ? Math.random() * 2 * Math.PI
        : (i / Math.max(filteredEntities.length, 1)) * 2 * Math.PI
      const r = cc ? Math.random() * 55 + 20 : spread
      return {
        id: e.id,
        name: e.name,
        type: e.type,
        entity: e,
        radius: rScale(pr?.score ?? 0) + Math.min(degreeMap.get(e.id) || 0, 6) * 0.8,
        rank: pr?.rank ?? 999,
        prScore: pr?.score ?? 0,
        clusterId,
        degree: degreeMap.get(e.id) || 0,
        x: (cc?.x ?? W / 2) + r * Math.cos(angle) + (Math.random() - 0.5) * 20,
        y: (cc?.y ?? H / 2) + r * Math.sin(angle) + (Math.random() - 0.5) * 20,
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
      .attr('stroke', d =>
        d.linkSource === 'cooccurrence' ? '#334155' : edgeSemanticColor(d.type)
      )
      .attr('stroke-width', d => (d.linkSource === 'cooccurrence' ? 1 : 1.8) + d.confidence * 1.0)
      .attr('stroke-opacity', d => (d.linkSource === 'cooccurrence' ? 0.35 : 0.80))
      .attr('stroke-dasharray', d => (d.linkSource === 'cooccurrence' ? '4,3' : 'none'))
      .attr('marker-end', d => (d.linkSource === 'explicit' ? 'url(#arrow)' : null))
      .on('mouseover', (ev: MouseEvent, d: GLink) => {
        const container = containerRef.current!
        const rect = container.getBoundingClientRect()
        const src = typeof d.source === 'object' ? (d.source as GNode).name : String(d.source)
        const tgt = typeof d.target === 'object' ? (d.target as GNode).name : String(d.target)
        const color = d.linkSource === 'cooccurrence' ? '#64748b' : edgeSemanticColor(d.type)
        d3.select(containerRef.current!)
          .selectAll<HTMLDivElement, unknown>('.graph-tooltip')
          .style('display', 'block')
          .style('left', `${ev.clientX - rect.left + 14}px`)
          .style('top', `${ev.clientY - rect.top - 14}px`)
          .html(`
            <div style="font-weight:700;color:${color};margin-bottom:4px">
              ${d.type.replace(/_/g, ' ')}
            </div>
            <div style="color:#94a3b8;font-size:10px;margin-bottom:3px">
              ${explainRelation(d.type, src, tgt)}
            </div>
            <div style="color:#475569;font-size:10px">
              Confiance : ${Math.round(d.confidence * 100)} %
              ${d.linkSource === 'cooccurrence' ? ' · co-occurrence (lien faible)' : ''}
            </div>
          `)
      })
      .on('mousemove', (ev: MouseEvent) => {
        const rect = containerRef.current!.getBoundingClientRect()
        d3.select(containerRef.current!)
          .selectAll<HTMLDivElement, unknown>('.graph-tooltip')
          .style('left', `${ev.clientX - rect.left + 14}px`)
          .style('top', `${ev.clientY - rect.top - 14}px`)
      })
      .on('mouseout', () => {
        d3.select(containerRef.current!)
          .selectAll<HTMLDivElement, unknown>('.graph-tooltip')
          .style('display', 'none')
      })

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
      .attr('class', 'node-group')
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

    // Étiquettes flottantes de cluster — se repositionnent au centroïde à chaque tick
    const clusterLabelSel = g
      .append('g')
      .attr('class', 'cluster-labels')
      .attr('pointer-events', 'none')
      .selectAll<SVGTextElement, (typeof clusters)[0]>('text')
      .data(clusters.filter(c => (c.eventIds?.length ?? 0) > 0))
      .enter()
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('font-size', 11)
      .attr('font-weight', '700')
      .attr('letter-spacing', '0.04em')
      .attr('fill', (_, i) => CLUSTER_COLORS[i % CLUSTER_COLORS.length] + 'cc')
      .text(d => d.label)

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
            return 90 + s.radius + t.radius + (d.linkSource === 'cooccurrence' ? 50 : 0)
          })
          .strength(d => (d.linkSource === 'cooccurrence' ? 0.15 : 0.55)),
      )
      // Répulsion renforcée : les nœuds se repoussent davantage → graphe lisible
      .force('charge', d3.forceManyBody<GNode>().strength(d => -(d.radius * 55 + d.degree * 22)))
      // Force centrale faible : laisse les clusters se déployer
      .force('center', d3.forceCenter(W / 2, H / 2).strength(0.04))
      .force('collide', d3.forceCollide<GNode>().radius(d => d.radius + 18).strength(0.9))

    // Force de séparation de clusters : attire chaque nœud vers le centroïde de son cluster
    if (clusterCenters.size > 0) {
      sim.force('cluster', (alpha: number) => {
        nodes.forEach(node => {
          if (!node.clusterId) return
          const cc = clusterCenters.get(node.clusterId)
          if (!cc) return
          node.vx = (node.vx ?? 0) + (cc.x - (node.x ?? 0)) * alpha * 0.10
          node.vy = (node.vy ?? 0) + (cc.y - (node.y ?? 0)) * alpha * 0.10
        })
      })
    }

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

      // Repositionne chaque étiquette de cluster au-dessus du centroïde de ses membres
      clusterLabelSel.attr('x', d => {
        const members = nodes.filter(n => n.clusterId === d.id)
        if (!members.length) return -9999
        return members.reduce((s, n) => s + (n.x ?? 0), 0) / members.length
      }).attr('y', d => {
        const members = nodes.filter(n => n.clusterId === d.id)
        if (!members.length) return -9999
        return Math.min(...members.map(n => (n.y ?? 0) - n.radius)) - 14
      })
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

  // Focus mode : sélection d'un nœud → mise en évidence du voisinage immédiat.
  // Mise à jour visuelle uniquement — pas de reconstruction de la simulation.
  useEffect(() => {
    if (!svgRef.current) return
    const svg = d3.select(svgRef.current)

    // Toujours mettre à jour le stroke du nœud sélectionné
    svg.selectAll<SVGCircleElement, GNode>('.node-circle-main')
      .attr('stroke', d => (d.id === selectedNodeId ? '#fff' : (TYPE_COLORS[d.type] || '#6b7280')))
      .attr('stroke-width', d => (d.id === selectedNodeId ? 3 : 2))

    if (!selectedNodeId) {
      // Réinitialise l'opacité de tout le graphe
      svg.selectAll<SVGGElement, GNode>('.node-group').attr('opacity', 1)
      svg.selectAll<SVGLineElement, GLink>('line')
        .attr('stroke-opacity', d => d.linkSource === 'cooccurrence' ? 0.45 : 0.75)
      return
    }

    // Trouve tous les nœuds directement connectés au nœud sélectionné
    const connectedIds = new Set<string>([selectedNodeId])
    svg.selectAll<SVGLineElement, GLink>('line').each(d => {
      const src = typeof d.source === 'object' ? (d.source as GNode).id : String(d.source)
      const tgt = typeof d.target === 'object' ? (d.target as GNode).id : String(d.target)
      if (src === selectedNodeId) connectedIds.add(tgt)
      if (tgt === selectedNodeId) connectedIds.add(src)
    })

    // Estompe les nœuds non connectés
    svg.selectAll<SVGGElement, GNode>('.node-group')
      .attr('opacity', d => connectedIds.has(d.id) ? 1 : 0.10)

    // Estompe les liens non impliqués, met en valeur les liens du nœud sélectionné
    svg.selectAll<SVGLineElement, GLink>('line')
      .attr('stroke-opacity', d => {
        const src = typeof d.source === 'object' ? (d.source as GNode).id : String(d.source)
        const tgt = typeof d.target === 'object' ? (d.target as GNode).id : String(d.target)
        if (src === selectedNodeId || tgt === selectedNodeId)
          return d.linkSource === 'cooccurrence' ? 0.6 : 0.95
        return 0.04
      })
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

        <button
          type="button"
          onClick={handleAnalyze}
          disabled={isAnalyzing || entities.length === 0}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold border transition
            ${isAnalyzing
              ? 'border-purple-500/40 text-purple-300 bg-purple-500/10 cursor-wait'
              : 'border-purple-500/40 text-purple-300 hover:bg-purple-500/15 hover:text-purple-200'
            } disabled:opacity-40 disabled:cursor-not-allowed`}
        >
          {isAnalyzing ? (
            <>
              <svg className="w-3 h-3 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.4 0 0 5.4 0 12h4z" />
              </svg>
              Analyse…
            </>
          ) : (
            <>
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
              </svg>
              Analyser avec l'IA
            </>
          )}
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
              <p className="text-[9px] text-slate-600 font-semibold uppercase tracking-wide mb-1">Types de liens</p>
              {[
                { color:'#ef4444', label:'Conflit / Guerre' },
                { color:'#a855f7', label:'Hiérarchie' },
                { color:'#6366f1', label:'Causalité' },
                { color:'#14b8a6', label:'Alliance' },
                { color:'#22c55e', label:'Spatial' },
                { color:'#38bdf8', label:'Autre' },
              ].map(({ color, label }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <span className="w-4 h-0.5 rounded" style={{ background: color }} />
                  <span className="text-slate-500 text-[10px]">{label}</span>
                </div>
              ))}
              <div className="flex items-center gap-1.5 mt-1 pt-1 border-t border-slate-800">
                <span className="w-4 h-0.5 border-t border-dashed border-slate-600" />
                <span className="text-slate-600 text-[10px]">Co-occurrence (bruit)</span>
              </div>
            </div>
          </div>
          <div className="absolute top-3 right-3 text-[10px] text-slate-500 bg-slate-900/70 px-2 py-1 rounded">
            {filteredEntities.length} nœuds · {filteredRelations.length} liens
          </div>
        </div>

        {/* Analysis panel */}
        <aside className="w-56 flex-shrink-0 rounded-xl border border-white/10 bg-slate-900/80 p-3 overflow-y-auto">

          {/* ── Analyse IA (Digital Humanities) ── */}
          {(isAnalyzing || graphAnalysis) && (
            <div className="mb-4">
              <button
                type="button"
                onClick={() => setAnalysisOpen(v => !v)}
                className="w-full flex items-center justify-between text-[10px] font-bold uppercase
                  tracking-wider text-purple-300 mb-1.5 hover:text-purple-200 transition"
              >
                <span>Analyse IA</span>
                <span className="text-slate-500">{analysisOpen ? '▲' : '▼'}</span>
              </button>

              {analysisOpen && (
                <div className="space-y-2.5">
                  {isAnalyzing && (
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 py-2">
                      <svg className="w-3 h-3 animate-spin flex-shrink-0" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.4 0 0 5.4 0 12h4z" />
                      </svg>
                      Analyse en cours…
                    </div>
                  )}

                  {graphAnalysis && !isAnalyzing && (
                    <>
                      {!graphAnalysis.success && graphAnalysis.error && (
                        <p className="text-[10px] text-red-400 italic">{graphAnalysis.error}</p>
                      )}

                      {graphAnalysis.summary && (
                        <div className="bg-purple-500/8 border border-purple-500/20 rounded-lg p-2">
                          <p className="text-[10px] font-bold text-purple-300 mb-1">Résumé</p>
                          <p className="text-[10px] text-slate-300 leading-relaxed">{graphAnalysis.summary}</p>
                        </div>
                      )}

                      {graphAnalysis.narrative && graphAnalysis.narrative !== graphAnalysis.summary && (
                        <div>
                          <p className="text-[10px] font-bold text-cyan-300 mb-1">Récit principal</p>
                          <p className="text-[10px] text-slate-400 leading-relaxed">{graphAnalysis.narrative}</p>
                        </div>
                      )}

                      {graphAnalysis.central_entities.length > 0 && (
                        <div>
                          <p className="text-[10px] font-bold text-amber-300 mb-1">Figures centrales</p>
                          <ul className="space-y-1.5">
                            {graphAnalysis.central_entities.slice(0, 4).map((ce, i) => (
                              <li key={i} className="text-[10px] border-l-2 border-amber-500/40 pl-2">
                                <span className="text-slate-200 font-semibold">{ce.name}</span>
                                <span className="block text-slate-500 leading-snug mt-0.5">{ce.role}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {graphAnalysis.thematic_groups.length > 0 && (
                        <div>
                          <p className="text-[10px] font-bold text-emerald-300 mb-1">Groupes thématiques</p>
                          <ul className="space-y-1.5">
                            {graphAnalysis.thematic_groups.slice(0, 3).map((tg, i) => (
                              <li key={i} className="text-[10px] border-l-2 border-emerald-500/40 pl-2">
                                <span className="text-slate-200 font-semibold">{tg.theme}</span>
                                <span className="block text-slate-500 leading-snug mt-0.5 line-clamp-2">{tg.description}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {graphAnalysis.conflicts.length > 0 && (
                        <div>
                          <p className="text-[10px] font-bold text-red-300 mb-1">Conflits détectés</p>
                          <ul className="space-y-1">
                            {graphAnalysis.conflicts.slice(0, 3).map((c, i) => (
                              <li key={i} className="text-[10px] text-slate-400 border-l-2 border-red-500/40 pl-2">
                                <span className="text-red-300 font-semibold">{c.type}</span>
                                {c.parties.length > 0 && (
                                  <span className="text-slate-500"> · {c.parties.join(' vs ')}</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {(graphAnalysis.anomalies.length > 0 || graphAnalysis.coherence_issues.length > 0) && (
                        <div>
                          <p className="text-[10px] font-bold text-orange-300 mb-1">Anomalies / incohérences</p>
                          <ul className="space-y-1">
                            {[...graphAnalysis.anomalies, ...graphAnalysis.coherence_issues].slice(0, 3).map((a, i) => (
                              <li key={i} className="text-[10px] text-orange-400 before:content-['!'] before:mr-1.5 before:font-bold">
                                {a}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
              <div className="border-t border-white/8 mt-3 mb-3" />
            </div>
          )}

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
