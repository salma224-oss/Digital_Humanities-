/**
 * MapView Component
 * Phase 2: Mapbox GL JS integration for geospatiale visualization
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
  const [mapLoaded, setMapLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Filter entities with coordinates
  const geocodedEntities = entities.filter(
    (e) => e.latitude && e.longitude
  )

  useEffect(() => {
    if (!mapContainer.current || map.current) return

    // Check for Mapbox token
    const mapboxToken = import.meta.env.VITE_MAPBOX_TOKEN
    if (!mapboxToken || mapboxToken === 'your_mapbox_token_here') {
      setError('Mapbox token not configured')
      return
    }

    // Dynamically import mapbox-gl
    import('mapbox-gl').then((mapboxgl) => {
      import('mapbox-gl/dist/mapbox-gl.css')

      mapboxgl.default.accessToken = mapboxToken

      map.current = new mapboxgl.default.Map({
        container: mapContainer.current!,
        style: 'mapbox://styles/mapbox/light-v11',
        center: [2.3522, 48.8566], // Paris
        zoom: 4,
      })

      map.current.on('load', () => {
        setMapLoaded(true)
      })

      map.current.on('error', (e: any) => {
        console.error('Map error:', e)
        setError('Error loading map')
      })
    }).catch((err) => {
      console.error('Failed to load Mapbox:', err)
      setError('Failed to load Mapbox')
    })

    return () => {
      if (map.current) {
        map.current.remove()
        map.current = null
      }
    }
  }, [])

  // Add markers when entities change
  useEffect(() => {
    if (!map.current || !mapLoaded) return

    // Clear existing markers
    const existingMarkers = document.querySelectorAll('.entity-marker')
    existingMarkers.forEach((m) => m.remove())

    // Add new markers
    geocodedEntities.forEach((entity) => {
      if (!entity.latitude || !entity.longitude) return

      import('mapbox-gl').then((mapboxgl) => {
        const el = document.createElement('div')
        el.className = 'entity-marker cursor-pointer'
        el.innerHTML = `
          <div class="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-lg"
               style="background-color: ${getEntityColor(entity.type)}">
            ${entity.name.charAt(0).toUpperCase()}
          </div>
        `

        el.addEventListener('click', () => {
          onEntityClick?.(entity)
        })

        new mapboxgl.default.Marker(el)
          .setLngLat([entity.longitude!, entity.latitude!])
          .setPopup(
            new mapboxgl.default.Popup({ offset: 25 }).setHTML(`
              <div class="p-2">
                <h3 class="font-semibold">${entity.name}</h3>
                <p class="text-sm text-gray-600">${entity.type}</p>
                ${entity.date_iso ? `<p class="text-sm">📅 ${entity.date_iso}</p>` : ''}
              </div>
            `)
          )
          .addTo(map.current)
      })
    })

    // Fit bounds to show all markers
    if (geocodedEntities.length > 0) {
      const bounds = new (window as any).mapboxgl.LngLatBounds()
      geocodedEntities.forEach((e) => {
        if (e.longitude && e.latitude) {
          bounds.extend([e.longitude, e.latitude])
        }
      })
      map.current.fitBounds(bounds, { padding: 50 })
    }
  }, [geocodedEntities, mapLoaded, onEntityClick])

  if (error) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-gray-500">
        <svg className="w-16 h-16 mb-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
        </svg>
        <p className="text-lg font-medium">{error}</p>
        <p className="text-sm mt-2">Configurez VITE_MAPBOX_TOKEN dans votre fichier .env</p>
      </div>
    )
  }

  return (
    <div className="relative h-full w-full">
      <div ref={mapContainer} className="h-full w-full rounded-lg" />
      
      {/* Legend */}
      <div className="absolute bottom-4 left-4 bg-white rounded-lg shadow-lg p-4">
        <h4 className="font-semibold text-sm mb-2">Types d'entités</h4>
        <div className="space-y-1">
          {Object.entries({
            PER: 'Personnes',
            LOC: 'Lieux',
            ORG: 'Organisations',
            EVT: 'Événements',
            DATE: 'Dates',
          }).map(([type, label]) => (
            <div key={type} className="flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: getEntityColor(type) }}
              />
              <span className="text-sm">{label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Stats */}
      <div className="absolute top-4 right-4 bg-white rounded-lg shadow-lg px-3 py-2">
        <span className="text-sm">
          <strong>{geocodedEntities.length}</strong> / {entities.length} entités géocodées
        </span>
      </div>
    </div>
  )
}

function getEntityColor(type: string): string {
  const colors: Record<string, string> = {
    PER: '#3b82f6', // blue
    LOC: '#22c55e',  // green
    ORG: '#a855f7',  // purple
    EVT: '#ef4444',  // red
    DATE: '#eab308', // yellow
  }
  return colors[type] || '#6b7280'
}
