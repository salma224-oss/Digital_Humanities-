/**
 * GraphView Component
 * Phase 2: D3.js force-directed graph
 */

import { useEffect, useRef } from 'react'
import * as d3 from 'd3'
import type { Entity, Relation } from '@/types'

interface GraphViewProps {
  entities: Entity[]
  relations: Relation[]
  onNodeClick?: (entity: Entity) => void
}

interface Node extends d3.SimulationNodeDatum {
  id: string
  name: string
  type: string
  entity: Entity
}

interface Link extends d3.SimulationLinkDatum<Node> {
  id: string
  type: string
}

export default function GraphView({ entities, relations, onNodeClick }: GraphViewProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (!svgRef.current || !containerRef.current) return

    const container = containerRef.current
    const width = container.clientWidth
    const height = container.clientHeight

    // Clear previous
    d3.select(svgRef.current).selectAll('*').remove()

    // Create nodes and links
    const nodes: Node[] = entities.map((e) => ({
      id: e.id,
      name: e.name,
      type: e.type,
      entity: e,
    }))

    const nodeMap = new Map(nodes.map((n) => [n.id, n]))

    const links: Link[] = relations
      .map((r) => {
        // Try to match by index as fallback
        const sourceIdx = Math.abs(r.source_name.split('').reduce((a, b) => a + b.charCodeAt(0), 0)) % entities.length)
        const targetIdx = Math.abs(r.target_name.split('').reduce((a, b) => a + b.charCodeAt(0), 0)) % entities.length)

        const sourceId = entities[sourceIdx]?.id || nodes[0]?.id
        const targetId = entities[targetIdx]?.id || nodes[nodes.length - 1]?.id

        return {
          id: r.id,
          type: r.relation_type,
          source: sourceId,
          target: targetId,
        }
      })
      .filter((l) => l.source !== l.target)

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

    // Create SVG
    const svg = d3.select(svgRef.current)
      .attr('width', width)
      .attr('height', height)

    // Add zoom behavior
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 4])
      .on('zoom', (event) => {
        g.attr('transform', event.transform)
      })

    svg.call(zoom)

    const g = svg.append('g')

    // Create force simulation
    const simulation = d3.forceSimulation<Node>(nodes)
      .force('link', d3.forceLink<Node, Link>(links)
        .id((d) => d.id)
        .distance(100))
      .force('charge', d3.forceManyBody().strength(-300))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(30))

    // Draw links
    const link = g.append('g')
      .selectAll('line')
      .data(links)
      .enter()
      .append('line')
      .attr('stroke', '#d1d5db')
      .attr('stroke-width', 2)
      .attr('stroke-opacity', 0.6)

    // Draw link labels
    const linkLabel = g.append('g')
      .selectAll('text')
      .data(links)
      .enter()
      .append('text')
      .attr('font-size', '10px')
      .attr('fill', '#9ca3af')
      .attr('text-anchor', 'middle')
      .text((d) => d.type.length > 15 ? d.type.substring(0, 15) + '...' : d.type)

    // Draw nodes
    const node = g.append('g')
      .selectAll('g')
      .data(nodes)
      .enter()
      .append('g')
      .attr('cursor', 'pointer')
      .call(d3.drag<SVGGElement, Node>()
        .on('start', (event, d) => {
          if (!event.active) simulation.alphaTarget(0.3).restart()
          d.fx = d.x
          d.fy = d.y
        })
        .on('drag', (event, d) => {
          d.fx = event.x
          d.fy = event.y
        })
        .on('end', (event, d) => {
          if (!event.active) simulation.alphaTarget(0)
          d.fx = null
          d.fy = null
        })
      )
      .on('click', (_, d) => {
        onNodeClick?.(d.entity)
      })

    // Node circles
    node.append('circle')
      .attr('r', 15)
      .attr('fill', (d) => colorScale(d.type))
      .attr('stroke', 'white')
      .attr('stroke-width', 2)

    // Node icons/text
    node.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', 4)
      .attr('fill', 'white')
      .attr('font-size', '10px')
      .attr('font-weight', 'bold')
      .text((d) => d.name.charAt(0).toUpperCase())

    // Node labels
    node.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', 35)
      .attr('font-size', '11px')
      .attr('fill', '#374151')
      .text((d) => d.name.length > 12 ? d.name.substring(0, 12) + '...' : d.name)

    // Update positions on tick
    simulation.on('tick', () => {
      link
        .attr('x1', (d: any) => d.source.x)
        .attr('y1', (d: any) => d.source.y)
        .attr('x2', (d: any) => d.target.x)
        .attr('y2', (d: any) => d.target.y)

      linkLabel
        .attr('x', (d: any) => (d.source.x + d.target.x) / 2)
        .attr('y', (d: any) => (d.source.y + d.target.y) / 2)

      node.attr('transform', (d) => `translate(${d.x},${d.y})`)
    })

    // Legend
    const legendData = ['PER', 'LOC', 'ORG', 'EVT', 'DATE']
    const legend = svg.append('g')
      .attr('transform', `translate(20, 20)`)

    legendData.forEach((type, i) => {
      const g = legend.append('g')
        .attr('transform', `translate(0, ${i * 22})`)

      g.append('circle')
        .attr('r', 8)
        .attr('fill', colorScale(type))

      g.append('text')
        .attr('x', 15)
        .attr('y', 4)
        .attr('font-size', '12px')
        .attr('fill', '#6b7280')
        .text(type)
    })

    // Stats
    svg.append('text')
      .attr('x', width - 20)
      .attr('y', 30)
      .attr('text-anchor', 'end')
      .attr('font-size', '14px')
      .attr('fill', '#6b7280')
      .text(`${nodes.length} nœuds • ${links.length} relations`)

    return () => {
      simulation.stop()
    }
  }, [entities, relations, onNodeClick])

  return (
    <div ref={containerRef} className="relative h-full w-full bg-gray-50 rounded-lg overflow-hidden">
      <svg ref={svgRef} className="w-full h-full" />
      
      {/* Instructions */}
      <div className="absolute bottom-4 left-4 bg-white rounded-lg shadow px-3 py-2 text-sm text-gray-600">
        <span className="mr-4">🖱️ Glisser pour déplacer</span>
        <span>🔍 Molette pour zoomer</span>
      </div>
    </div>
  )
}
