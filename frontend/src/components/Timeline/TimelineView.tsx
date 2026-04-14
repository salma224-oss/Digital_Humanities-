/**
 * TimelineView Component
 * Phase 2: D3.js interactive timeline
 */

import { useEffect, useRef, useState } from 'react'
import * as d3 from 'd3'
import type { Entity } from '@/types'

interface TimelineViewProps {
  entities: Entity[]
  onEventClick?: (entity: Entity) => void
}

export default function TimelineView({ entities, onEventClick }: TimelineViewProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  // Filter entities with dates
  const datedEntities = entities
    .filter((e) => e.date_iso || (e.context && /\d{3,4}/.test(e.context)))
    .map((e) => ({
      ...e,
      year: parseInt((e.date_iso || '1000').substring(0, 4), 10),
    }))
    .filter((e) => e.year > 0 && e.year < 2100)
    .sort((a, b) => a.year - b.year)

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || datedEntities.length === 0) return

    const container = containerRef.current
    const width = container.clientWidth
    const height = container.clientHeight
    const margin = { top: 40, right: 40, bottom: 60, left: 60 }
    const innerWidth = width - margin.left - margin.right
    const innerHeight = height - margin.top - margin.bottom

    // Clear previous
    d3.select(svgRef.current).selectAll('*').remove()

    const svg = d3.select(svgRef.current)
      .attr('width', width)
      .attr('height', height)

    const g = svg.append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    // Scales
    const xExtent = d3.extent(datedEntities, (d) => d.year) as [number, number]
    const xScale = d3.scaleLinear()
      .domain([xExtent[0] - 10, xExtent[1] + 10])
      .range([0, innerWidth])

    const yScale = d3.scaleBand()
      .domain(datedEntities.map((_, i) => String(i)))
      .range([0, innerHeight])
      .padding(0.5)

    // Axes
    const xAxis = d3.axisBottom(xScale)
      .tickFormat((d) => String(d))
      .ticks(10)

    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis)
      .selectAll('text')
      .attr('fill', '#6b7280')
      .attr('font-size', '12px')

    // Grid lines
    g.append('g')
      .attr('class', 'grid')
      .selectAll('line')
      .data(xScale.ticks(10))
      .enter()
      .append('line')
      .attr('x1', (d) => xScale(d))
      .attr('x2', (d) => xScale(d))
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .attr('stroke', '#e5e7eb')
      .attr('stroke-dasharray', '2,2')

    // Color scale
    const colorScale = (type: string) => {
      const colors: Record<string, string> = {
        PER: '#3b82f6',
        LOC: '#22c55e',
        ORG: '#a855f7',
        EVT: '#ef4444',
        DATE: '#eab308',
      }
      return colors[type] || '#6b7280'
    }

    // Event circles
    const events = g.selectAll('.event')
      .data(datedEntities)
      .enter()
      .append('g')
      .attr('class', 'event')
      .attr('transform', (_, i) => `translate(${xScale(datedEntities[i].year)},${yScale(String(i))})`)

    events.append('circle')
      .attr('r', 8)
      .attr('fill', (d) => colorScale(d.type))
      .attr('stroke', 'white')
      .attr('stroke-width', 2)
      .attr('cursor', 'pointer')
      .on('mouseover', function(event, d) {
        d3.select(this)
          .transition()
          .duration(200)
          .attr('r', 12)
        
        // Show tooltip
        const tooltip = d3.select('#timeline-tooltip')
        tooltip
          .style('display', 'block')
          .style('left', `${event.pageX + 10}px`)
          .style('top', `${event.pageY - 10}px`)
          .html(`
            <div class="font-semibold">${d.name}</div>
            <div class="text-sm text-gray-600">${d.type} • ${d.year}</div>
            ${d.context ? `<div class="text-xs text-gray-500 mt-1">${d.context.substring(0, 50)}...</div>` : ''}
          `)
      })
      .on('mouseout', function() {
        d3.select(this)
          .transition()
          .duration(200)
          .attr('r', 8)
        
        d3.select('#timeline-tooltip')
          .style('display', 'none')
      })
      .on('click', (_, d) => {
        onEventClick?.(d)
      })

    // Event labels
    events.append('text')
      .attr('x', 15)
      .attr('y', 4)
      .attr('fill', '#374151')
      .attr('font-size', '12px')
      .attr('font-weight', '500')
      .text((d) => d.name.length > 20 ? d.name.substring(0, 20) + '...' : d.name)

    // Title
    svg.append('text')
      .attr('x', width / 2)
      .attr('y', 24)
      .attr('text-anchor', 'middle')
      .attr('font-size', '16px')
      .attr('font-weight', '600')
      .attr('fill', '#111827')
      .text(`Timeline - ${datedEntities.length} événements`)

    // Legend
    const legendData = ['PER', 'LOC', 'ORG', 'EVT', 'DATE']
    const legend = svg.append('g')
      .attr('transform', `translate(${width - 120}, 20)`)

    legendData.forEach((type, i) => {
      const g = legend.append('g')
        .attr('transform', `translate(0, ${i * 20})`)

      g.append('circle')
        .attr('r', 6)
        .attr('fill', colorScale(type))

      g.append('text')
        .attr('x', 15)
        .attr('y', 4)
        .attr('font-size', '12px')
        .attr('fill', '#6b7280')
        .text(type)
    })

  }, [datedEntities, onEventClick])

  if (datedEntities.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-gray-500">
        <svg className="w-16 h-16 mb-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p className="text-lg font-medium">Aucune date extraite</p>
        <p className="text-sm mt-2">Le texte ne contient pas de dates identifiables</p>
      </div>
    )
  }

  return (
    <div ref={containerRef} className="relative h-full w-full">
      <svg ref={svgRef} className="w-full h-full" />
      
      {/* Tooltip */}
      <div
        id="timeline-tooltip"
        className="fixed bg-white rounded-lg shadow-lg px-4 py-2 z-50 hidden"
        style={{ display: 'none' }}
      />
    </div>
  )
}
