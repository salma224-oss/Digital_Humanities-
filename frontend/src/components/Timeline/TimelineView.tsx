/**
 * TimelineView — D3.js interactive timeline
 * - Swim lanes per entity type
 * - Zoom + pan on time axis
 * - Filter by entity type
 * - Anomaly badges
 */

import { useEffect, useRef, useState, useMemo } from 'react'
import * as d3 from 'd3'
import type { Entity, Relation } from '@/types'
import { buildDocumentUnderstanding } from '@/services/documentInsights'
import UnderstandingPanel from '@/components/Insight/UnderstandingPanel'

const TYPE_COLORS: Record<string, string> = {
  PER: '#3b82f6',
  LOC: '#22c55e',
  ORG: '#a855f7',
  EVT: '#ef4444',
  DATE: '#eab308',
}

const TYPE_LABELS: Record<string, string> = {
  PER: 'Personnes',
  LOC: 'Lieux',
  ORG: 'Organisations',
  EVT: 'Événements',
  DATE: 'Dates',
}

const ALL_TYPES = ['PER', 'LOC', 'ORG', 'EVT', 'DATE']

interface TimelineViewProps {
  entities: Entity[]
  relations?: Relation[]
  originalText?: string
  anomalyIds?: Set<string>
  onEventClick?: (entity: Entity) => void
}

interface DatedEntity extends Entity {
  year: number
}

export default function TimelineView({
  entities, relations = [], originalText = '', anomalyIds, onEventClick,
}: TimelineViewProps) {
  const understanding = useMemo(
    () => buildDocumentUnderstanding(entities, relations, originalText),
    [entities, relations, originalText],
  )
  const svgRef = useRef<SVGSVGElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [activeTypes, setActiveTypes] = useState<Set<string>>(new Set(ALL_TYPES))

  const datedEntities = useMemo<DatedEntity[]>(() => {
    return entities
      .filter(e => e.date || (e.context && /\d{3,4}/.test(e.context)))
      .map(e => {
        const raw = e.date || e.context?.match(/\d{3,4}/)?.[0] || '1000'
        return { ...e, year: parseInt(raw.substring(0, 4), 10) }
      })
      .filter(e => e.year > 0 && e.year < 2200)
      .sort((a, b) => a.year - b.year)
  }, [entities])

  const visibleEntities = useMemo(
    () => datedEntities.filter(e => activeTypes.has(e.type)),
    [datedEntities, activeTypes]
  )

  const toggleType = (type: string) =>
    setActiveTypes(prev => {
      const next = new Set(prev)
      next.has(type) ? next.delete(type) : next.add(type)
      return next
    })

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || visibleEntities.length === 0) return

    const container = containerRef.current
    const W = container.clientWidth
    const LANE_H = 60
    const MARGIN = { top: 20, right: 24, bottom: 44, left: 90 }
    const activeTypesList = ALL_TYPES.filter(t => activeTypes.has(t))
    const H = LANE_H * activeTypesList.length + MARGIN.top + MARGIN.bottom

    const svg = d3.select(svgRef.current)
    svg.selectAll('*').remove()
    svg.attr('width', W).attr('height', H).attr('style', 'background:#0f172a;border-radius:10px;')

    const innerW = W - MARGIN.left - MARGIN.right
    const innerH = H - MARGIN.top - MARGIN.bottom

    const yearExtent = d3.extent(visibleEntities, d => d.year) as [number, number]
    const xBase = d3.scaleLinear()
      .domain([yearExtent[0] - 20, yearExtent[1] + 20])
      .range([0, innerW])

    // Clip path so nodes don't overflow during zoom
    svg.append('defs').append('clipPath').attr('id', 'timeline-clip')
      .append('rect').attr('width', innerW).attr('height', innerH)

    const root = svg.append('g').attr('transform', `translate(${MARGIN.left},${MARGIN.top})`)

    // Lane backgrounds
    activeTypesList.forEach((type, i) => {
      const y = i * LANE_H
      root.append('rect')
        .attr('x', 0).attr('y', y)
        .attr('width', innerW).attr('height', LANE_H)
        .attr('fill', i % 2 === 0 ? '#1e293b' : '#162032')
        .attr('rx', 0)

      root.append('text')
        .attr('x', -8).attr('y', y + LANE_H / 2 + 4)
        .attr('text-anchor', 'end')
        .attr('font-size', 11).attr('font-weight', '600')
        .attr('fill', TYPE_COLORS[type])
        .text(TYPE_LABELS[type])
    })

    // Axis group (updated on zoom)
    const axisG = root.append('g')
      .attr('transform', `translate(0,${innerH})`)
      .attr('class', 'x-axis')

    const renderAxis = (xScale: d3.ScaleLinear<number, number>) => {
      const axis = d3.axisBottom(xScale)
        .ticks(Math.max(4, Math.floor(innerW / 90)))
        .tickFormat(d => String(d))
      axisG.call(axis)
      axisG.selectAll('text').attr('fill', '#94a3b8').attr('font-size', 11)
      axisG.selectAll('line, path').attr('stroke', '#334155')
    }
    renderAxis(xBase)

    // Vertical grid
    const gridG = root.append('g').attr('clip-path', 'url(#timeline-clip)')
    const renderGrid = (xScale: d3.ScaleLinear<number, number>) => {
      gridG.selectAll('line.grid').remove()
      gridG.selectAll('line.grid')
        .data(xScale.ticks(Math.max(4, Math.floor(innerW / 90))))
        .enter().append('line').attr('class', 'grid')
        .attr('x1', d => xScale(d)).attr('x2', d => xScale(d))
        .attr('y1', 0).attr('y2', innerH)
        .attr('stroke', '#1e3a5f').attr('stroke-dasharray', '3,3')
    }
    renderGrid(xBase)

    // Nodes group (clipped)
    const nodesG = root.append('g').attr('clip-path', 'url(#timeline-clip)')

    // Tooltip div (reuse across renders)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let tooltip: d3.Selection<HTMLDivElement, unknown, any, any> = d3.select<HTMLDivElement, unknown>('#tl-tooltip')
    if (tooltip.empty()) {
      tooltip = d3.select(container).append<HTMLDivElement>('div')
        .attr('id', 'tl-tooltip')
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
        .style('max-width', '220px')
        .style('box-shadow', '0 4px 20px rgba(0,0,0,.5)')
    }

    const renderNodes = (xScale: d3.ScaleLinear<number, number>) => {
      nodesG.selectAll('*').remove()

      visibleEntities.forEach(d => {
        const laneIdx = activeTypesList.indexOf(d.type)
        if (laneIdx < 0) return
        const cx = xScale(d.year)
        const cy = laneIdx * LANE_H + LANE_H / 2
        const color = TYPE_COLORS[d.type] || '#6b7280'
        const isAnomaly = anomalyIds?.has(d.id)
        const r = isAnomaly ? 9 : 7

        const g = nodesG.append('g')
          .attr('transform', `translate(${cx},${cy})`)
          .attr('cursor', 'pointer')

        // Glow ring for anomalies
        if (isAnomaly) {
          g.append('circle').attr('r', r + 5)
            .attr('fill', 'none')
            .attr('stroke', '#ef4444')
            .attr('stroke-width', 1.5)
            .attr('opacity', 0.5)
        }

        g.append('circle').attr('r', r)
          .attr('fill', color)
          .attr('stroke', '#0f172a')
          .attr('stroke-width', 1.5)

        if (isAnomaly) {
          g.append('text').attr('text-anchor', 'middle').attr('dy', '0.35em')
            .attr('font-size', 8).attr('fill', '#fff').attr('font-weight', 'bold').text('!')
        }

        g.on('mouseover', (event: MouseEvent) => {
          d3.select((event.currentTarget as Element).querySelector('circle'))
            .transition().duration(150).attr('r', r + 3)
          const rect = container.getBoundingClientRect()
          tooltip.style('display', 'block')
            .style('left', `${event.clientX - rect.left + 12}px`)
            .style('top', `${event.clientY - rect.top - 10}px`)
            .html(`
              <div style="font-weight:700;margin-bottom:4px;color:${color}">${d.name}</div>
              <div style="color:#94a3b8;font-size:10px;margin-bottom:3px">${TYPE_LABELS[d.type]} · ${d.year}</div>
              <div style="color:#67e8f9;font-size:10px;margin-bottom:4px;line-height:1.35">Repère dans la progression du récit — pas une simple date isolée.</div>
              ${isAnomaly ? '<div style="color:#ef4444;font-size:10px;margin-bottom:3px">⚠ Écart inhabituel par rapport aux autres dates</div>' : ''}
              ${d.context ? `<div style="color:#64748b;font-size:10px;line-height:1.4;font-style:italic">« ${d.context.slice(0, 100)}${d.context.length > 100 ? '…' : ''} »</div>` : ''}
            `)
        })
          .on('mousemove', (event: MouseEvent) => {
            const rect = container.getBoundingClientRect()
            tooltip
              .style('left', `${event.clientX - rect.left + 12}px`)
              .style('top', `${event.clientY - rect.top - 10}px`)
          })
          .on('mouseout', (event: MouseEvent) => {
            d3.select((event.currentTarget as Element).querySelector('circle'))
              .transition().duration(150).attr('r', r)
            tooltip.style('display', 'none')
          })
          .on('click', () => onEventClick?.(d))
      })
    }
    renderNodes(xBase)

    // Liens causaux entre événements consécutifs (même document)
    const seqG = root.append('g').attr('clip-path', 'url(#timeline-clip)')
    const renderSequence = (xScale: d3.ScaleLinear<number, number>) => {
      seqG.selectAll('*').remove()
      const sorted = [...visibleEntities].sort((a, b) => a.year - b.year)
      for (let i = 0; i < sorted.length - 1; i++) {
        const a = sorted[i]
        const b = sorted[i + 1]
        const laneA = activeTypesList.indexOf(a.type)
        const laneB = activeTypesList.indexOf(b.type)
        if (laneA < 0 || laneB < 0) continue
        const x1 = xScale(a.year)
        const y1 = laneA * LANE_H + LANE_H / 2
        const x2 = xScale(b.year)
        const y2 = laneB * LANE_H + LANE_H / 2
        seqG.append('path')
          .attr('d', `M${x1},${y1} Q${(x1 + x2) / 2},${(y1 + y2) / 2 - 18} ${x2},${y2}`)
          .attr('fill', 'none')
          .attr('stroke', '#38bdf8')
          .attr('stroke-width', 1.2)
          .attr('stroke-opacity', 0.45)
          .attr('stroke-dasharray', '4,3')
      }
    }
    renderSequence(xBase)

    // D3 zoom — rescales x-axis and moves nodes
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.5, 40])
      .translateExtent([[0, 0], [W, H]])
      .on('zoom', (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
        const newX = event.transform.rescaleX(xBase)
        renderAxis(newX)
        renderGrid(newX)
        renderNodes(newX)
        renderSequence(newX)
      })

    svg.call(zoom)

    return () => {
      tooltip.style('display', 'none')
    }
  }, [visibleEntities, activeTypes, anomalyIds, onEventClick])

  if (datedEntities.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-slate-500 bg-slate-900 rounded-xl">
        <svg className="w-14 h-14 mb-3 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p className="font-semibold">Aucune date extraite</p>
        <p className="text-sm mt-1 text-slate-600">Le texte ne contient pas de dates identifiables</p>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col gap-2">
      <UnderstandingPanel understanding={understanding} focus="temporal" variant="light" compact />

      {understanding.keyMoments.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 px-1">
          {understanding.keyMoments.map(m => (
            <div
              key={m.year}
              className="flex-shrink-0 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs"
            >
              <span className="font-bold text-cyan-800">{m.year}</span>
              <span className="text-slate-600 ml-2">{m.label}</span>
            </div>
          ))}
        </div>
      )}

      {/* Filter bar */}
      <div className="flex items-center gap-2 flex-wrap px-1">
        <span className="text-xs text-slate-500 font-medium">Filtrer par type :</span>
        {ALL_TYPES.map(type => (
          <button
            key={type}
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
        <span className="ml-auto text-xs text-slate-500">
          {visibleEntities.length} événement{visibleEntities.length !== 1 ? 's' : ''}
          &nbsp;·&nbsp;molette pour zoomer
        </span>
      </div>

      {/* SVG timeline */}
      <div ref={containerRef} className="relative flex-1 min-h-0">
        {visibleEntities.length === 0 ? (
          <div className="h-full flex items-center justify-center text-slate-500 text-sm bg-slate-900 rounded-xl">
            Aucune entité visible avec les filtres actifs
          </div>
        ) : (
          <svg ref={svgRef} className="w-full" style={{ display: 'block' }} />
        )}
      </div>
    </div>
  )
}
