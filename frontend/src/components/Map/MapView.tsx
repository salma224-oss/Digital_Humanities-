/**
 * MapView Component - Open Source Alternative
 * Phase 3: Leaflet + OpenStreetMap (no API key needed)
 */

import { useEffect, useRef, useState } from 'react'
import type { Entity } from '@/types'

interface MapViewProps {
  entities: Entity[]
  onEntityClick?: (entity: Entity) => void
}

export default function MapView({ entities, onEntityClick }: MapViewProps) {
  const mapContainer = useRef<HTMLDivElement>(null)
  const map = useRef<any>(null)
  const markersRef = useRef<any[]>([])
  const [mapReady, setMapReady] = useState(false)

  // Filter entities with coordinates
  const geocodedEntities = entities.filter(
    (e) => e.latitude != null && e.longitude != null
  )

  useEffect(() => {
    if (!mapContainer.current || map.current) return

    // Dynamically import Leaflet
    import('leaflet').then((L) => {
      // Import Leaflet CSS
      import('leaflet/dist/leaflet.css')

      // Initialize map centered on Europe
      map.current = L.map(mapContainer.current).setView([48.8566, 2.3522], 4)

      // Add OpenStreetMap tiles (free, no API key)
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map.current)

      setMapReady(true)
    }).catch((err) => {
      console.error('Failed to load Leaflet:', err)
    })

    return () => {
      if (map.current) {
        map.current.remove()
        map.current = null
      }
    }
  }, [])

  // Update markers when entities change
  useEffect(() => {
    if (!map.current || !mapReady) return

    // Clear existing markers
    markersRef.current.forEach((marker) => {
      if (map.current.hasLayer(marker)) {
        map.current.removeLayer(marker)
      }
    })
    markersRef.current = []

    // Add new markers
    geocodedEntities.forEach((entity) => {
      if (entity.latitude == null || entity.longitude == null) return

      import('leaflet').then((L) => {
        const color = getEntityColor(entity.type)
        const initial = entity.name.charAt(0).toUpperCase()

        // Create custom icon
        const icon = L.divIcon({
          className: 'custom-marker',
          html: `
            <div style="
              width: 32px;
              height: 32px;
              background-color: ${color};
              border-radius: 50%;
              display: flex;
              align-items: center;
              justify-content: center;
              color: white;
              font-weight: bold;
              font-size: 14px;
              border: 3px solid white;
              box-shadow: 0 2px 8px rgba(0,0,0,0.3);
            ">${initial}</div>
          `,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
          popupAnchor: [0, -16],
        })

        // Create popup content
        const popupContent = `
          <div style="min-width: 150px; font-family: system-ui, sans-serif;">
            <h3 style="margin: 0 0 4px 0; font-weight: 600; font-size: 14px;">
              ${entity.name}
            </h3>
            <p style="margin: 0 0 4px 0; color: #666; font-size: 12px;">
              Type: <span style="font-weight: 500;">${entity.type}</span>
            </p>
            ${entity.date_iso ? `
              <p style="margin: 0 0 4px 0; color: #666; font-size: 12px;">
                📅 ${entity.date_iso}
              </p>
            ` : ''}
            ${entity.latitude && entity.longitude ? `
              <p style="margin: 0; color: #999; font-size: 10px;">
                ${entity.latitude.toFixed(4)}, ${entity.longitude.toFixed(4)}
              </p>
            ` : ''}
          </div>
        `

        // Create marker
        const marker = L.marker([entity.latitude, entity.longitude], { icon })
          .bindPopup(popupContent)
          .addTo(map.current)

        // Click handler
        marker.on('click', () => {
          onEntityClick?.(entity)
        })

        markersRef.current.push(marker)
      })
    })

    // Fit bounds to show all markers
    if (geocodedEntities.length > 0) {
      const bounds = geocodedEntities
        .filter((e) => e.latitude && e.longitude)
        .map((e) => [e.latitude!, e.longitude!])

      if (bounds.length > 0) {
        import('leaflet').then((L) => {
          map.current.fitBounds(bounds, { padding: [50, 50] })
        })
      }
    }
  }, [geocodedEntities, mapReady, onEntityClick])

  const typeColors: Record<string, string> = {
    PER: '#3b82f6',
    LOC: '#22c55e',
    ORG: '#a855f7',
    EVT: '#ef4444',
    DATE: '#eab308',
  }

  return (
    <div className="relative h-full w-full">
      {/* Map Container */}
      <div 
        ref={mapContainer} 
        className="h-full w-full rounded-lg"
        style={{ minHeight: '400px' }}
      />

      {/* Legend */}
      <div className="absolute bottom-4 left-4 bg-white/95 backdrop-blur-sm rounded-lg shadow-lg p-4 z-[1000]">
        <h4 className="font-semibold text-sm mb-2 text-gray-800">Types d'entités</h4>
        <div className="space-y-1">
          {[
            { type: 'PER', label: 'Personnes' },
            { type: 'LOC', label: 'Lieux' },
            { type: 'ORG', label: 'Organisations' },
            { type: 'EVT', label: 'Événements' },
            { type: 'DATE', label: 'Dates' },
          ].map(({ type, label }) => (
            <div key={type} className="flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: typeColors[type] }}
              />
              <span className="text-sm text-gray-700">{label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Stats */}
      <div className="absolute top-4 right-4 bg-white/95 backdrop-blur-sm rounded-lg shadow-lg px-3 py-2 z-[1000]">
        <span className="text-sm text-gray-700">
          <strong>{geocodedEntities.length}</strong> / {entities.length} entités géocodées
        </span>
      </div>

      {/* Attribution */}
      <div className="absolute bottom-4 right-4 text-xs text-gray-500 z-[1000]">
        © OpenStreetMap
      </div>
    </div>
  )
}

function getEntityColor(type: string): string {
  const colors: Record<string, string> = {
    PER: '#3b82f6',
    LOC: '#22c55e',
    ORG: '#a855f7',
    EVT: '#ef4444',
    DATE: '#eab308',
  }
  return colors[type] || '#6b7280'
}
