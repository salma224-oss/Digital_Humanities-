/**
 * TimelineView — D3.js interactive timeline
 * - Swim lanes per entity type
 * - Zoom + pan on time axis
 * - Anomaly badges
 * - Légende pédagogique, mots-clés, résumé chronologique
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

const TYPE_DESC: Record<string, string> = {
  PER: 'Acteurs historiques du récit',
  LOC: 'Espaces géographiques cités',
  ORG: 'Groupes, États, institutions',
  EVT: 'Faits marquants, batailles, traités',
  DATE: 'Repères temporels précis',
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
  const [showLegend, setShowLegend] = useState(false)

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

  // ── Données pédagogiques ─────────────────────────────────────────────────────

  // Top 2 entités par type → mots-clés à afficher
  const keywords = useMemo(() => {
    const result: Array<{ type: string; name: string; year: number }> = []
    ALL_TYPES.forEach(type => {
      datedEntities
        .filter(e => e.type === type)
        .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0))
        .slice(0, 2)
        .forEach(e => result.push({ type, name: e.name, year: e.year }))
    })
    return result
  }, [datedEntities])

  // Résumé chronologique calculé à partir des entités datées
  const chronoSummary = useMemo(() => {
    if (datedEntities.length === 0) return null
    const years = datedEntities.map(e => e.year)
    const minYear = Math.min(...years)
    const maxYear = Math.max(...years)
    const span = maxYear - minYear

    const counts: Record<string, number> = {}
    datedEntities.forEach(e => { counts[e.type] = (counts[e.type] || 0) + 1 })

    // Année avec le plus d'entités
    const yearBuckets: Record<number, number> = {}
    datedEntities.forEach(e => { yearBuckets[e.year] = (yearBuckets[e.year] || 0) + 1 })
    const peakYear = Number(
      Object.entries(yearBuckets).sort((a, b) => b[1] - a[1])[0]?.[0] ?? minYear
    )

    // Période dominante
    const dominantType = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'EVT'

    return { minYear, maxYear, span, counts, peakYear, dominantType }
  }, [datedEntities])

  // Questions de révision générées depuis les entités
  const reviewQuestions = useMemo(() => {
    const questions: string[] = []
    const persons = datedEntities.filter(e => e.type === 'PER').slice(0, 2)
    const events  = datedEntities.filter(e => e.type === 'EVT').slice(0, 2)
    const dates   = datedEntities.filter(e => e.type === 'DATE').slice(0, 1)
    const locs    = datedEntities.filter(e => e.type === 'LOC').slice(0, 1)

    if (persons[0]) questions.push(`Quel rôle a joué ${persons[0].name} (${persons[0].year}) dans les événements du texte ?`)
    if (events[0])  questions.push(`Quelles sont les causes et conséquences de : « ${events[0].name} » ?`)
    if (persons[1] && events[1]) questions.push(`Comment ${persons[1].name} est-il lié à « ${events[1].name} » ?`)
    if (dates[0])   questions.push(`Que s'est-il passé en ${dates[0].year} ? Pourquoi cette date est-elle importante ?`)
    if (locs[0])    questions.push(`Quel est le rôle géographique de ${locs[0].name} dans ce texte ?`)

    return questions.slice(0, 4)
  }, [datedEntities])

  const toggleType = (type: string) =>
    setActiveTypes(prev => {
      const next = new Set(prev)
      next.has(type) ? next.delete(type) : next.add(type)
      return next
    })

  // ── D3 rendering ─────────────────────────────────────────────────────────────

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

    svg.append('defs').append('clipPath').attr('id', 'timeline-clip')
      .append('rect').attr('width', innerW).attr('height', innerH)

    const root = svg.append('g').attr('transform', `translate(${MARGIN.left},${MARGIN.top})`)

    activeTypesList.forEach((type, i) => {
      const y = i * LANE_H
      root.append('rect')
        .attr('x', 0).attr('y', y)
        .attr('width', innerW).attr('height', LANE_H)
        .attr('fill', i % 2 === 0 ? '#1e293b' : '#162032')

      root.append('text')
        .attr('x', -8).attr('y', y + LANE_H / 2 + 4)
        .attr('text-anchor', 'end')
        .attr('font-size', 11).attr('font-weight', '600')
        .attr('fill', TYPE_COLORS[type])
        .text(TYPE_LABELS[type])
    })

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

    const nodesG = root.append('g').attr('clip-path', 'url(#timeline-clip)')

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
        .style('max-width', '240px')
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

        if (isAnomaly) {
          g.append('circle').attr('r', r + 5)
            .attr('fill', 'none').attr('stroke', '#ef4444')
            .attr('stroke-width', 1.5).attr('opacity', 0.5)
        }

        g.append('circle').attr('r', r)
          .attr('fill', color).attr('stroke', '#0f172a').attr('stroke-width', 1.5)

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
              <div style="color:#94a3b8;font-size:10px;margin-bottom:2px">${TYPE_LABELS[d.type]} · ${d.year}</div>
              <div style="color:#67e8f9;font-size:10px;margin-bottom:4px">
                ${TYPE_DESC[d.type] ?? ''}
              </div>
              ${isAnomaly ? '<div style="color:#ef4444;font-size:10px;margin-bottom:3px">[Anomalie] Écart inhabituel par rapport aux autres dates</div>' : ''}
              ${d.context ? `<div style="color:#64748b;font-size:10px;line-height:1.4;font-style:italic;border-top:1px solid #1e3a5f;padding-top:4px;margin-top:2px">« ${d.context.slice(0, 110)}${d.context.length > 110 ? '…' : ''} »</div>` : ''}
            `)
        })
          .on('mousemove', (event: MouseEvent) => {
            const rect = container.getBoundingClientRect()
            tooltip.style('left', `${event.clientX - rect.left + 12}px`)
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

    const seqG = root.append('g').attr('clip-path', 'url(#timeline-clip)')
    const renderSequence = (xScale: d3.ScaleLinear<number, number>) => {
      seqG.selectAll('*').remove()
      const sorted = [...visibleEntities].sort((a, b) => a.year - b.year)
      for (let i = 0; i < sorted.length - 1; i++) {
        const a = sorted[i]; const b = sorted[i + 1]
        const laneA = activeTypesList.indexOf(a.type)
        const laneB = activeTypesList.indexOf(b.type)
        if (laneA < 0 || laneB < 0) continue
        seqG.append('path')
          .attr('d', `M${xScale(a.year)},${laneA * LANE_H + LANE_H / 2} Q${(xScale(a.year) + xScale(b.year)) / 2},${(laneA * LANE_H + laneB * LANE_H) / 2 + LANE_H / 2 - 18} ${xScale(b.year)},${laneB * LANE_H + LANE_H / 2}`)
          .attr('fill', 'none').attr('stroke', '#38bdf8')
          .attr('stroke-width', 1.2).attr('stroke-opacity', 0.35)
          .attr('stroke-dasharray', '4,3')
      }
    }
    renderSequence(xBase)

    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.5, 40])
      .translateExtent([[0, 0], [W, H]])
      .on('zoom', (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
        const newX = event.transform.rescaleX(xBase)
        renderAxis(newX); renderGrid(newX); renderNodes(newX); renderSequence(newX)
      })
    svg.call(zoom)

    return () => { tooltip.style('display', 'none') }
  }, [visibleEntities, activeTypes, anomalyIds, onEventClick])

  // ── Rendu vide ───────────────────────────────────────────────────────────────

  if (datedEntities.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-slate-500 bg-slate-900 rounded-xl">
        <svg className="w-14 h-14 mb-3 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p className="font-semibold">Aucune date extraite</p>
        <p className="text-sm mt-1 text-slate-600">Le texte ne contient pas de dates identifiables</p>
      </div>
    )
  }

  // ── Rendu principal ───────────────────────────────────────────────────────────

  return (
    <div className="h-full flex flex-col gap-3 overflow-y-auto">

      {/* Interprétation temporelle automatique */}
      <UnderstandingPanel understanding={understanding} focus="temporal" variant="light" compact />

      {/* ── Moments-clés ─────────────────────────────────────────────────── */}
      {understanding.keyMoments.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 px-1">
          {understanding.keyMoments.map(m => (
            <div key={m.year}
              className="flex-shrink-0 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs">
              <span className="font-bold text-cyan-800">{m.year}</span>
              <span className="text-slate-600 ml-2">{m.label}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Mots-clés par catégorie ───────────────────────────────────────── */}
      {keywords.length > 0 && (
        <div className="bg-slate-800/40 border border-white/8 rounded-xl px-4 py-3">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
              Mots-clés extraits
            </h4>
            <span className="text-[10px] text-slate-600">Entités les plus significatives</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {keywords.map((kw, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium"
                style={{
                  background: `${TYPE_COLORS[kw.type]}18`,
                  color: TYPE_COLORS[kw.type],
                  border: `1px solid ${TYPE_COLORS[kw.type]}40`,
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                  style={{ background: TYPE_COLORS[kw.type] }} />
                {kw.name}
                <span className="opacity-50 text-[9px] ml-0.5">{kw.year}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ── Filtres + légende ─────────────────────────────────────────────── */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 flex-wrap px-1">
          <span className="text-xs text-slate-500 font-medium">Filtrer :</span>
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
              <span className="w-2 h-2 rounded-full"
                style={{ backgroundColor: activeTypes.has(type) ? TYPE_COLORS[type] : '#475569' }} />
              {TYPE_LABELS[type]}
            </button>
          ))}
          <button
            onClick={() => setShowLegend(v => !v)}
            className="ml-auto text-[10px] text-slate-500 hover:text-cyan-400 border border-white/10
              hover:border-cyan-500/30 px-2 py-1 rounded-lg transition"
          >
            {showLegend ? 'Masquer légende' : '? Légende'}
          </button>
          <span className="text-xs text-slate-600">
            {visibleEntities.length} élément{visibleEntities.length !== 1 ? 's' : ''}
            &nbsp;·&nbsp;molette = zoom
          </span>
        </div>

        {/* Légende pédagogique dépliable */}
        {showLegend && (
          <div className="bg-slate-800/50 border border-white/8 rounded-xl px-4 py-3">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
              Comment lire cette timeline
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
              {ALL_TYPES.map(type => (
                <div key={type} className="flex items-start gap-2 text-[11px]">
                  <span className="w-2.5 h-2.5 rounded-full mt-0.5 flex-shrink-0"
                    style={{ background: TYPE_COLORS[type] }} />
                  <div>
                    <span className="font-semibold" style={{ color: TYPE_COLORS[type] }}>
                      {TYPE_LABELS[type]}
                    </span>
                    <span className="text-slate-500 ml-1">— {TYPE_DESC[type]}</span>
                  </div>
                </div>
              ))}
              <div className="flex items-start gap-2 text-[11px] col-span-full mt-1 pt-1
                border-t border-white/5">
                <span className="w-2 h-2 rounded-full bg-red-400 flex-shrink-0 mt-1" />
                <span className="text-slate-500">
                  Les points <span className="text-red-400 font-semibold">rouges</span> avec "!"
                  indiquent des anomalies temporelles (dates inhabituelles dans le contexte).
                  Les <span className="text-cyan-400">lignes bleues</span> relient les entités
                  dans l'ordre chronologique.
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── SVG timeline ─────────────────────────────────────────────────── */}
      <div ref={containerRef} className="relative min-h-[200px]">
        {visibleEntities.length === 0 ? (
          <div className="h-40 flex items-center justify-center text-slate-500 text-sm
            bg-slate-900 rounded-xl">
            Aucune entité visible avec les filtres actifs
          </div>
        ) : (
          <svg ref={svgRef} className="w-full" style={{ display: 'block' }} />
        )}
      </div>

      {/* ── Résumé chronologique ─────────────────────────────────────────── */}
      {chronoSummary && (
        <div className="bg-slate-800/40 border border-white/8 rounded-xl px-4 py-3 space-y-2">
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
            Résumé chronologique
          </h4>
          <p className="text-[12px] text-slate-300 leading-relaxed">
            Ce document couvre la période{' '}
            <span className="font-bold text-cyan-400">{chronoSummary.minYear}</span> –{' '}
            <span className="font-bold text-cyan-400">{chronoSummary.maxYear}</span>
            {chronoSummary.span > 0 && (
              <span className="text-slate-500"> ({chronoSummary.span} an{chronoSummary.span > 1 ? 's' : ''})</span>
            )}.{' '}
            {chronoSummary.counts['EVT'] > 0 && (
              <>Il recense <span className="font-semibold text-red-400">{chronoSummary.counts['EVT']} événement{chronoSummary.counts['EVT'] > 1 ? 's' : ''}</span>, </>
            )}
            {chronoSummary.counts['PER'] > 0 && (
              <><span className="font-semibold text-blue-400">{chronoSummary.counts['PER']} personnage{chronoSummary.counts['PER'] > 1 ? 's' : ''}</span> et </>
            )}
            {chronoSummary.counts['LOC'] > 0 && (
              <><span className="font-semibold text-emerald-400">{chronoSummary.counts['LOC']} lieu{chronoSummary.counts['LOC'] > 1 ? 'x' : ''}</span>. </>
            )}
            {chronoSummary.peakYear !== chronoSummary.minYear && (
              <>L'année la plus dense en entités est{' '}
                <span className="font-bold text-amber-400">{chronoSummary.peakYear}</span>.</>
            )}
          </p>

          {/* Barre de progression des types */}
          <div className="flex gap-1 h-2 rounded-full overflow-hidden">
            {ALL_TYPES.map(type => {
              const count = chronoSummary.counts[type] || 0
              const pct = datedEntities.length ? (count / datedEntities.length) * 100 : 0
              return pct > 0 ? (
                <div key={type} title={`${TYPE_LABELS[type]} : ${count}`}
                  className="h-full transition-all"
                  style={{ width: `${pct}%`, background: TYPE_COLORS[type] }} />
              ) : null
            })}
          </div>
          <p className="text-[10px] text-slate-600">
            Répartition des entités datées par type
          </p>
        </div>
      )}

      {/* ── Questions de révision ─────────────────────────────────────────── */}
      {reviewQuestions.length > 0 && (
        <div className="bg-slate-800/30 border border-amber-500/20 rounded-xl px-4 py-3">
          <h4 className="text-[10px] font-bold text-amber-400/80 uppercase tracking-widest mb-2">
            Questions de révision
          </h4>
          <ol className="space-y-1.5">
            {reviewQuestions.map((q, i) => (
              <li key={i} className="flex gap-2 text-[11px] text-slate-300 leading-snug">
                <span className="font-bold text-amber-400/60 flex-shrink-0 w-4">{i + 1}.</span>
                {q}
              </li>
            ))}
          </ol>
        </div>
      )}

    </div>
  )
}
