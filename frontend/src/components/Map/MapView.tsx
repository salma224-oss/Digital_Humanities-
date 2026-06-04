/**
 * MapView — Carte d'interprétation spatiale (marqueurs rouges + lecture du récit)
 */

import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import type { Entity, Relation } from '@/types'
import { buildDocumentUnderstanding } from '@/services/documentInsights'
import UnderstandingPanel from '@/components/Insight/UnderstandingPanel'

const MARKER_COLOR = '#dc2626'

const DASH_SEQUENCE = [
  [0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5],
  [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0],
  [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5],
  [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1],
  [0, 3.5, 3, 0.5], [0, 4, 3],
]

const TYPE_COLORS: Record<string, string> = {
  PER: '#3b82f6', LOC: '#22c55e', ORG: '#a855f7', EVT: '#ef4444', DATE: '#eab308',
}
const TYPE_LABELS: Record<string, string> = {
  PER: 'Personnes', LOC: 'Lieux', ORG: 'Organisations', EVT: 'Événements', DATE: 'Dates',
}

// Accent-free lowercase key for fuzzy name matching between backend names and entity names
function normName(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(/\s+/g, ' ')
}

function findEntityByName(entities: Entity[], name: string): Entity | undefined {
  const key = normName(name)
  return entities.find(e => normName(e.name) === key || (e.normalizedName && normName(e.normalizedName) === key))
}

// Comic panel color schemes per type
const COMIC_THEMES: Record<string, { bg: string; accent: string; dark: string; label: string }> = {
  PER: { bg: '#fef3c7', accent: '#f59e0b', dark: '#92400e', label: 'PERSONNAGE' },
  LOC: { bg: '#ecfdf5', accent: '#10b981', dark: '#064e3b', label: 'LIEU' },
  ORG: { bg: '#f5f3ff', accent: '#8b5cf6', dark: '#4c1d95', label: 'ORGANISATION' },
  EVT: { bg: '#fff1f2', accent: '#f43f5e', dark: '#881337', label: 'ÉVÉNEMENT' },
  DATE: { bg: '#fffbeb', accent: '#d97706', dark: '#78350f', label: 'ÉPOQUE' },
}

// SVG illustrations per entity type
const TYPE_ILLUSTRATIONS: Record<string, string> = {
  PER: `<svg viewBox="0 0 100 110" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="50" cy="28" rx="20" ry="22" fill="white" stroke="black" stroke-width="3"/>
    <path d="M30 22 L34 10 L39 20 L44 8 L50 18 L56 8 L61 20 L66 10 L70 22 Z" fill="#f59e0b" stroke="black" stroke-width="2.5"/>
    <path d="M20 58 Q50 46 80 58 L84 108 H16 Z" fill="white" stroke="black" stroke-width="3"/>
    <line x1="35" y1="62" x2="32" y2="108" stroke="black" stroke-width="2"/>
    <line x1="65" y1="62" x2="68" y2="108" stroke="black" stroke-width="2"/>
    <circle cx="42" cy="24" r="3" fill="black"/>
    <circle cx="58" cy="24" r="3" fill="black"/>
    <path d="M43 34 Q50 40 57 34" stroke="black" stroke-width="2" fill="none" stroke-linecap="round"/>
  </svg>`,
  LOC: `<svg viewBox="0 0 100 110" xmlns="http://www.w3.org/2000/svg">
    <rect x="38" y="5" width="24" height="35" fill="white" stroke="black" stroke-width="3"/>
    <rect x="10" y="38" width="80" height="70" fill="white" stroke="black" stroke-width="3"/>
    <rect x="35" y="5" width="10" height="12" fill="white" stroke="black" stroke-width="2.5"/>
    <rect x="55" y="5" width="10" height="12" fill="white" stroke="black" stroke-width="2.5"/>
    <rect x="75" y="5" width="10" height="12" fill="white" stroke="black" stroke-width="2.5"/>
    <rect x="15" y="5" width="10" height="12" fill="white" stroke="black" stroke-width="2.5"/>
    <path d="M42 108 L42 78 Q50 68 58 78 L58 108 Z" fill="#9ca3af" stroke="black" stroke-width="2.5"/>
    <rect x="22" y="50" width="16" height="16" fill="#bfdbfe" stroke="black" stroke-width="2"/>
    <rect x="62" y="50" width="16" height="16" fill="#bfdbfe" stroke="black" stroke-width="2"/>
    <line x1="50" y1="5" x2="50" y2="0" stroke="black" stroke-width="2"/>
  </svg>`,
  ORG: `<svg viewBox="0 0 100 110" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="30" width="60" height="78" fill="white" stroke="black" stroke-width="3"/>
    <polygon points="50,5 85,30 15,30" fill="white" stroke="black" stroke-width="3"/>
    <rect x="38" y="55" width="24" height="53" fill="#e5e7eb" stroke="black" stroke-width="2.5"/>
    <rect x="24" y="42" width="15" height="15" fill="#bfdbfe" stroke="black" stroke-width="2"/>
    <rect x="61" y="42" width="15" height="15" fill="#bfdbfe" stroke="black" stroke-width="2"/>
    <line x1="30" y1="5" x2="50" y2="5" stroke="black" stroke-width="2.5"/>
    <circle cx="50" cy="20" r="5" fill="#f59e0b" stroke="black" stroke-width="2"/>
  </svg>`,
  EVT: `<svg viewBox="0 0 100 110" xmlns="http://www.w3.org/2000/svg">
    <polygon points="50,2 58,35 90,35 65,55 75,88 50,68 25,88 35,55 10,35 42,35" fill="#fbbf24" stroke="black" stroke-width="3"/>
    <line x1="15" y1="5" x2="35" y2="25" stroke="black" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="85" y1="5" x2="65" y2="25" stroke="black" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="5" y1="50" x2="30" y2="48" stroke="black" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="95" y1="50" x2="70" y2="48" stroke="black" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="20" y1="95" x2="38" y2="75" stroke="black" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="80" y1="95" x2="62" y2="75" stroke="black" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`,
  DATE: `<svg viewBox="0 0 100 110" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="2" width="60" height="106" rx="8" fill="white" stroke="black" stroke-width="3"/>
    <path d="M24 54 Q50 35 76 54" stroke="black" stroke-width="2.5" fill="none"/>
    <path d="M24 56 Q50 75 76 56" stroke="black" stroke-width="2.5" fill="none"/>
    <ellipse cx="50" cy="25" rx="22" ry="20" fill="#fef9c3" stroke="black" stroke-width="2.5"/>
    <ellipse cx="50" cy="85" rx="22" ry="20" fill="#dbeafe" stroke="black" stroke-width="2.5"/>
    <text x="50" y="30" text-anchor="middle" font-size="14" font-weight="bold" fill="black">XII</text>
    <circle cx="50" cy="85" r="8" fill="#93c5fd" stroke="black" stroke-width="2"/>
  </svg>`,
}

function injectMarkerStyles() {
  if (document.getElementById('ta-marker-styles')) return
  const style = document.createElement('style')
  style.id = 'ta-marker-styles'
  style.textContent = `
    .ta-marker-ring {
      animation: ta-ring 2.2s ease-out infinite;
    }
    @keyframes ta-ring {
      0%   { transform: scale(1);   opacity: 0.5; }
      100% { transform: scale(2.8); opacity: 0;   }
    }
    @keyframes ta-slide-in {
      from { opacity: 0; transform: translateX(16px) scale(0.97); }
      to   { opacity: 1; transform: translateX(0)    scale(1);    }
    }
    .ta-detail-card { animation: ta-slide-in 0.22s ease-out forwards; }
  `
  document.head.appendChild(style)
}

interface MapViewProps {
  entities: Entity[]
  relations?: Relation[]
  sessionId?: string
  originalText?: string
  onEntityClick?: (entity: Entity) => void
  onEntityExplain?: (entity: Entity, explanation: string) => void
}

interface StorypinState {
  entity: Entity
  narrative: string | null
  loading: boolean
}

export default function MapView({
  entities, relations = [], sessionId, originalText = '', onEntityClick, onEntityExplain,
}: MapViewProps) {
  const mapContainer = useRef<HTMLDivElement>(null)
  const map = useRef<mapboxgl.Map | null>(null)
  const markersRef = useRef<Record<string, mapboxgl.Marker>>({})
  const animFrameRef = useRef<number | null>(null)
  const dashStepRef = useRef(0)
  const initialFitDoneRef = useRef(false)
  const [mapReady, setMapReady] = useState(false)
  const [currentTime, setCurrentTime] = useState<Date | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const playIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const [storypin, setStorypin] = useState<StorypinState | null>(null)
  const [webglError, setWebglError] = useState(false)
  const [selectedEntity, setSelectedEntity] = useState<Entity | null>(null)

  const understanding = useMemo(
    () => buildDocumentUnderstanding(entities, relations, originalText),
    [entities, relations, originalText],
  )

  const geocodedEntities = useMemo(
    () => entities.filter(e => e.latitude != null && e.longitude != null),
    [entities]
  )

  const timeRange = useMemo(() => {
    const dated = geocodedEntities.filter(e => e.date)
    if (!dated.length) return null
    const ms = dated.map(e => new Date(e.date!).getTime()).filter(n => !isNaN(n))
    if (!ms.length) return null
    return { min: new Date(Math.min(...ms)), max: new Date(Math.max(...ms)) }
  }, [geocodedEntities])

  useEffect(() => {
    if (timeRange && !currentTime) setCurrentTime(timeRange.min)
  }, [timeRange, currentTime])

  const visibleEntities = useMemo(() => {
    if (!currentTime) return geocodedEntities
    return geocodedEntities.filter(e => {
      if (!e.date) return true
      return new Date(e.date) <= currentTime
    })
  }, [geocodedEntities, currentTime])

  const visibleIds = useMemo(() => new Set(visibleEntities.map(e => e.id)), [visibleEntities])

  const visibleRelations = useMemo(
    () => relations.filter(r => {
      // Backend returns sourceName/targetName (entity names, not IDs)
      const src = r.sourceId
        ? entities.find(e => e.id === r.sourceId)
        : findEntityByName(entities, r.sourceName)
      const tgt = r.targetId
        ? entities.find(e => e.id === r.targetId)
        : findEntityByName(entities, r.targetName)
      if (!src || !tgt || src.id === tgt.id) return false
      return visibleIds.has(src.id) && visibleIds.has(tgt.id)
    }),
    [relations, entities, visibleIds]
  )

  // StoryPin request handler
  const handleStorypinRequest = useCallback(async (entity: Entity) => {
    setStorypin({ entity, narrative: null, loading: true })
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000'
      const resp = await fetch(`${apiUrl}/api/v1/analytics/${sessionId || 'default'}/storypin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity, original_text: originalText }),
      })
      const result = await resp.json()
      setStorypin(prev => prev ? {
        ...prev,
        loading: false,
        narrative: result.narrative || fallbackNarrative(entity),
      } : null)
    } catch {
      setStorypin(prev => prev ? {
        ...prev, loading: false, narrative: fallbackNarrative(entity),
      } : null)
    }
  }, [sessionId, originalText])

  // Initialize map
  useEffect(() => {
    if (!mapContainer.current || map.current) return
    injectMarkerStyles()
    const token = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || ''
    if (!token) { console.warn('VITE_MAPBOX_ACCESS_TOKEN not set'); return }

    // failIfMajorPerformanceCaveat:false → accepte le software rendering (pas de GPU dédié)
    if (!mapboxgl.supported({ failIfMajorPerformanceCaveat: false })) {
      setWebglError(true)
      return
    }

    mapboxgl.accessToken = token

    // Globe projection requires WebGL2; fall back to mercator on WebGL1 / software renderer
    const hasWebGL2 = (() => { try { const c = document.createElement('canvas'); return !!c.getContext('webgl2') } catch { return false } })()

    try {
      map.current = new mapboxgl.Map({
        container: mapContainer.current,
        style: 'mapbox://styles/mapbox/dark-v11',
        center: [10, 46], zoom: 3, pitch: 35, bearing: -10,
        antialias: false,          // désactivé en software rendering pour les performances
        ...(hasWebGL2 ? { projection: { name: 'globe' } as mapboxgl.Projection } : {}),
        failIfMajorPerformanceCaveat: false,
      })
    } catch {
      setWebglError(true)
      return
    }
    map.current.addControl(new mapboxgl.NavigationControl(), 'top-right')
    map.current.addControl(new mapboxgl.FullscreenControl(), 'top-right')
    map.current.on('load', () => {
      // Terrain DEM source (used by the 3D relief toggle)
      map.current!.addSource('mapbox-dem', {
        type: 'raster-dem',
        url: 'mapbox://mapbox.mapbox-terrain-dem-v1',
        tileSize: 512,
        maxzoom: 14,
      })
      // Sky atmosphere — visible when pitch > 45° with terrain on
      map.current!.addLayer({
        id: 'sky',
        type: 'sky',
        paint: {
          'sky-type': 'atmosphere',
          'sky-atmosphere-sun': [0.0, 90.0],
          'sky-atmosphere-sun-intensity': 15,
        },
      } as mapboxgl.AnyLayer)
      // Globe atmosphere
      try {
        map.current!.setFog({
          color: 'rgba(26,27,44,0.8)',
          'high-color': 'rgb(36,92,223)',
          'horizon-blend': 0.02,
          'space-color': 'rgb(11,11,25)',
          'star-intensity': 0.6,
        } as Parameters<mapboxgl.Map['setFog']>[0])
      } catch { /* fog unsupported in older GL versions */ }

      setMapReady(true)
    })
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
      map.current?.remove()
      map.current = null
      initialFitDoneRef.current = false
    }
  }, [])

  // ── Markers (Mapbox GL — pointe de l'épingle sur [lng, lat]) ─────────────
  useEffect(() => {
    if (!map.current || !mapReady) return
    Object.values(markersRef.current).forEach(m => m.remove())
    markersRef.current = {}

    visibleEntities.forEach(entity => {
      if (entity.latitude == null || entity.longitude == null) return
      const lng = Number(entity.longitude)
      const lat = Number(entity.latitude)
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) return

      const popup = buildPopup(entity, entities, relations, sessionId, originalText, onEntityExplain, handleStorypinRequest)

      const marker = new mapboxgl.Marker({ color: MARKER_COLOR, anchor: 'bottom', scale: 0.95 })
        .setLngLat([lng, lat])
        .setPopup(popup)
        .addTo(map.current!)

      marker.getElement().style.cursor = 'pointer'
      marker.getElement().addEventListener('click', () => {
        setSelectedEntity(entity)
        onEntityClick?.(entity)
      })
      markersRef.current[entity.id] = marker
    })

    if (!initialFitDoneRef.current && visibleEntities.length > 0) {
      const bounds = new mapboxgl.LngLatBounds()
      visibleEntities.forEach(e => { if (e.latitude && e.longitude) bounds.extend([e.longitude, e.latitude]) })
      map.current.fitBounds(bounds, { padding: 60, maxZoom: 10, duration: 1200 })
      initialFitDoneRef.current = true
    }
  }, [visibleEntities, mapReady, entities, relations, sessionId, onEntityClick, onEntityExplain, handleStorypinRequest])

  // ── Heatmap (densité — automatique si ≥ 2 lieux) ─────────────────────────
  useEffect(() => {
    if (!map.current || !mapReady) return
    if (map.current.getLayer('heatmap-layer')) map.current.removeLayer('heatmap-layer')
    if (map.current.getSource('heatmap-src')) map.current.removeSource('heatmap-src')

    if (visibleEntities.length < 2) return

    const features: GeoJSON.Feature<GeoJSON.Point>[] = visibleEntities
      .filter(e => e.latitude != null && e.longitude != null)
      .map(e => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [Number(e.longitude), Number(e.latitude)],
        },
        properties: { weight: e.confidence ?? 0.8 },
      }))

    map.current.addSource('heatmap-src', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features },
    })
    map.current.addLayer({
      id: 'heatmap-layer',
      type: 'heatmap',
      source: 'heatmap-src',
      paint: {
        'heatmap-weight': ['interpolate', ['linear'], ['get', 'weight'], 0, 0, 1, 1],
        'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 0, 0.8, 9, 2.5],
        'heatmap-color': [
          'interpolate', ['linear'], ['heatmap-density'],
          0, 'rgba(33,102,172,0)',
          0.25, 'rgba(59,130,246,0.35)',
          0.5, 'rgba(234,179,8,0.55)',
          0.75, 'rgba(249,115,22,0.7)',
          1, 'rgba(220,38,38,0.85)',
        ],
        'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 0, 18, 9, 40],
        'heatmap-opacity': 0.65,
      },
    } as mapboxgl.AnyLayer)
  }, [visibleEntities, mapReady])

  // ── Routes entre entités liées (automatique si relations géocodées) ───────
  const stopArcAnimation = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current)
      animFrameRef.current = null
    }
  }, [])

  const startArcAnimation = useCallback(() => {
    stopArcAnimation()
    const animate = (timestamp: number) => {
      if (!map.current?.getLayer('arcs-flow')) return
      const step = Math.floor((timestamp / 60) % DASH_SEQUENCE.length)
      if (step !== dashStepRef.current) {
        dashStepRef.current = step
        map.current.setPaintProperty('arcs-flow', 'line-dasharray', DASH_SEQUENCE[step])
      }
      animFrameRef.current = requestAnimationFrame(animate)
    }
    animFrameRef.current = requestAnimationFrame(animate)
  }, [stopArcAnimation])

  useEffect(() => {
    if (!map.current || !mapReady) return
    for (const id of ['arcs-flow', 'arcs-glow']) {
      if (map.current.getLayer(id)) map.current.removeLayer(id)
    }
    if (map.current.getSource('arcs')) map.current.removeSource('arcs')
    stopArcAnimation()

    if (!visibleRelations.length) return

    const features: GeoJSON.Feature<GeoJSON.LineString>[] = visibleRelations.flatMap(rel => {
      const src = rel.sourceId
        ? entities.find(e => e.id === rel.sourceId)
        : findEntityByName(entities, rel.sourceName)
      const tgt = rel.targetId
        ? entities.find(e => e.id === rel.targetId)
        : findEntityByName(entities, rel.targetName)
      if (
        !src || !tgt
        || src.latitude == null || src.longitude == null
        || tgt.latitude == null || tgt.longitude == null
      ) return []

      const s: [number, number] = [Number(src.longitude), Number(src.latitude)]
      const t: [number, number] = [Number(tgt.longitude), Number(tgt.latitude)]
      const mx = (s[0] + t[0]) / 2
      const my = (s[1] + t[1]) / 2
      const dist = Math.hypot(t[0] - s[0], t[1] - s[1])
      const ctrl: [number, number] = [mx, my + dist * 0.2]
      const pts: [number, number][] = []
      for (let i = 0; i <= 30; i++) {
        const tt = i / 30
        pts.push([
          (1 - tt) ** 2 * s[0] + 2 * (1 - tt) * tt * ctrl[0] + tt ** 2 * t[0],
          (1 - tt) ** 2 * s[1] + 2 * (1 - tt) * tt * ctrl[1] + tt ** 2 * t[1],
        ])
      }
      return [{
        type: 'Feature' as const,
        geometry: { type: 'LineString' as const, coordinates: pts },
        properties: { relType: rel.type },
      }]
    })

    if (!features.length) return

    map.current.addSource('arcs', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features },
    })
    map.current.addLayer({
      id: 'arcs-glow',
      type: 'line',
      source: 'arcs',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': '#f97316',
        'line-width': 5,
        'line-opacity': 0.2,
        'line-blur': 2,
      },
    })
    map.current.addLayer({
      id: 'arcs-flow',
      type: 'line',
      source: 'arcs',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': '#fb923c',
        'line-width': 2.5,
        'line-opacity': 0.85,
        'line-dasharray': DASH_SEQUENCE[0],
      },
    })
    startArcAnimation()
  }, [visibleRelations, entities, mapReady, startArcAnimation, stopArcAnimation])

  // Auto-play slider
  useEffect(() => {
    if (!isPlaying || !timeRange) return
    playIntervalRef.current = setInterval(() => {
      setCurrentTime(prev => {
        if (!prev) return timeRange.min
        const next = new Date(prev.getTime() + (timeRange.max.getTime() - timeRange.min.getTime()) / 60)
        if (next >= timeRange.max) { setIsPlaying(false); return timeRange.max }
        return next
      })
    }, 200)
    return () => { if (playIntervalRef.current) clearInterval(playIntervalRef.current) }
  }, [isPlaying, timeRange])

  const formatDate = (d: Date) => d.toLocaleDateString('fr-FR', { year: 'numeric', month: 'short' })

  if (entities.length === 0) return <EmptyState icon="map" message="Analysez un texte pour afficher la carte" />
  if (geocodedEntities.length === 0) return <EmptyState icon="warn" message={`Aucun lieu géocodé — ${entities.length} entité(s) extraite(s)`} />

  // WebGL not available — show rich static fallback instead of a blank screen
  if (webglError) return <WebGLFallback entities={geocodedEntities} relations={visibleRelations} />

  return (
    <div className="relative h-full w-full">
      <div ref={mapContainer} className="h-full w-full rounded-lg" style={{ minHeight: 400 }} />

      {/* Interprétation spatiale */}
      <div className="absolute top-4 left-4 z-10 max-w-sm">
        <UnderstandingPanel understanding={understanding} focus="geographic" compact />
      </div>

      {/* Légende */}
      <div className="absolute bottom-4 left-4 z-10 bg-black/70 backdrop-blur-sm rounded-lg px-3 py-2 space-y-1.5">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: MARKER_COLOR }} />
          <span className="text-xs text-white/80">Lieu du récit ({visibleEntities.length})</span>
        </div>
        {visibleEntities.length >= 2 && (
          <div className="flex items-center gap-2">
            <span className="w-6 h-2 rounded-full flex-shrink-0 bg-gradient-to-r from-blue-500/40 via-amber-400/70 to-red-600/90" />
            <span className="text-xs text-white/70">Densité (heatmap)</span>
          </div>
        )}
        {visibleRelations.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="w-6 h-0.5 flex-shrink-0 bg-orange-400" style={{ borderTop: '2px dashed #fb923c' }} />
            <span className="text-xs text-white/70">Routes · {visibleRelations.length} lien{visibleRelations.length !== 1 ? 's' : ''}</span>
          </div>
        )}
      </div>

      {/* Frise temporelle intégrée — filtre les lieux visibles selon la date */}
      {timeRange && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 bg-black/75 backdrop-blur-sm rounded-2xl shadow-2xl p-4 w-80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-white/80">Évolution dans le temps</span>
            <div className="flex items-center gap-2">
              <span className="text-xs text-white/60">{currentTime ? formatDate(currentTime) : ''}</span>
              <button onClick={() => setIsPlaying(p => !p)} className="w-6 h-6 rounded-full bg-blue-500 hover:bg-blue-400 flex items-center justify-center text-white transition-colors" title={isPlaying ? 'Pause' : 'Play'}>
                {isPlaying ? '⏸' : '▶'}
              </button>
            </div>
          </div>
          <input type="range" min={timeRange.min.getTime()} max={timeRange.max.getTime()} value={currentTime?.getTime() ?? timeRange.min.getTime()} onChange={e => { setIsPlaying(false); setCurrentTime(new Date(+e.target.value)) }} className="w-full h-1.5 rounded-full appearance-none cursor-pointer" style={{ accentColor: '#3b82f6', background: 'rgba(255,255,255,0.2)' }} />
          <div className="flex justify-between mt-1.5">
            <span className="text-[10px] text-white/40">{formatDate(timeRange.min)}</span>
            <span className="text-[10px] text-white/40">{formatDate(timeRange.max)}</span>
          </div>
        </div>
      )}

      {/* Entity detail card — bottom-right */}
      {selectedEntity && !storypin && (
        <LocationDetailCard
          entity={selectedEntity}
          entities={entities}
          relations={relations}
          onClose={() => setSelectedEntity(null)}
          onStorypinRequest={e => { setSelectedEntity(null); handleStorypinRequest(e) }}
        />
      )}

      {/* StoryPin Overlay */}
      {storypin && (
        <StorypinOverlay
          entity={storypin.entity}
          narrative={storypin.narrative}
          loading={storypin.loading}
          onClose={() => setStorypin(null)}
        />
      )}
    </div>
  )
}

// ── StoryPin Overlay ─────────────────────────────────────────────────────────

function StorypinOverlay({
  entity, narrative, loading, onClose,
}: {
  entity: Entity
  narrative: string | null
  loading: boolean
  onClose: () => void
}) {
  const theme = COMIC_THEMES[entity.type] || COMIC_THEMES.EVT
  const illustration = TYPE_ILLUSTRATIONS[entity.type] || TYPE_ILLUSTRATIONS.EVT
  const color = TYPE_COLORS[entity.type] || '#6b7280'

  const handleExport = () => {
    if (!narrative) return
    const svgContent = buildComicSVG(entity, narrative, theme, illustration)
    const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `storypin-${entity.name.replace(/\s+/g, '-')}.svg`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(4px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      {/* Comic panel */}
      <div
        style={{
          width: 340,
          background: theme.bg,
          border: '5px solid #000',
          borderRadius: 4,
          boxShadow: '6px 6px 0 #000',
          fontFamily: 'Georgia, serif',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Halftone background pattern */}
        <div style={{
          position: 'absolute', inset: 0, zIndex: 0,
          backgroundImage: `radial-gradient(circle, ${theme.accent}40 1px, transparent 1px)`,
          backgroundSize: '12px 12px',
          pointerEvents: 'none',
        }} />

        {/* Action lines (radial SVG) */}
        <div style={{ position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none' }}>
          <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" style={{ position: 'absolute', inset: 0 }}>
            {Array.from({ length: 16 }, (_, i) => {
              const angle = (i * 360) / 16
              const rad = (angle * Math.PI) / 180
              return (
                <line key={i} x1="170" y1="80"
                  x2={170 + Math.cos(rad) * 300} y2={80 + Math.sin(rad) * 300}
                  stroke={theme.accent} strokeWidth="0.8" opacity="0.2"
                />
              )
            })}
          </svg>
        </div>

        <div style={{ position: 'relative', zIndex: 1 }}>
          {/* Top label */}
          <div style={{
            background: '#000', color: theme.bg, padding: '4px 12px',
            fontSize: 10, fontWeight: 900, letterSpacing: 3,
            textTransform: 'uppercase' as const, fontFamily: 'Impact, Arial, sans-serif',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <span>STORYPIN</span>
            <span style={{ color: theme.accent }}>{theme.label}</span>
          </div>

          {/* Illustration panel */}
          <div style={{
            background: `linear-gradient(135deg, ${theme.accent}30, ${theme.bg})`,
            borderBottom: '4px solid #000',
            padding: '16px 20px 12px',
            display: 'flex', gap: 14, alignItems: 'flex-start',
          }}>
            <div
              style={{ width: 90, height: 90, flexShrink: 0, border: '3px solid #000', borderRadius: 4, background: theme.bg, overflow: 'hidden', padding: 4 }}
              dangerouslySetInnerHTML={{ __html: illustration }}
            />
            <div style={{ flex: 1 }}>
              <div style={{
                fontFamily: 'Impact, Arial Black, sans-serif',
                fontSize: 22, fontWeight: 900, color: '#000',
                lineHeight: 1.1, textTransform: 'uppercase' as const,
                textShadow: `2px 2px 0 ${theme.accent}`,
                wordBreak: 'break-word' as const,
              }}>
                {entity.name}
              </div>
              {entity.date && (
                <div style={{ fontSize: 11, color: theme.dark, marginTop: 4, fontWeight: 700 }}>
                  {entity.date}
                </div>
              )}
              <div style={{
                display: 'inline-block', marginTop: 6, padding: '2px 8px',
                background: color, color: '#fff', fontSize: 9, fontWeight: 900,
                borderRadius: 2, letterSpacing: 1.5, textTransform: 'uppercase' as const,
                border: '1.5px solid #000',
              }}>
                {TYPE_LABELS[entity.type] || entity.type}
              </div>
            </div>
          </div>

          {/* Speech bubble */}
          <div style={{ padding: '16px 18px 12px', position: 'relative' }}>
            <div style={{
              background: '#fff',
              border: '3.5px solid #000',
              borderRadius: 16,
              padding: '14px 16px',
              position: 'relative',
              minHeight: 90,
            }}>
              {/* Bubble tail */}
              <div style={{
                position: 'absolute', left: 28, bottom: -18,
                width: 0, height: 0,
                borderLeft: '10px solid transparent',
                borderRight: '10px solid transparent',
                borderTop: '18px solid #000',
              }} />
              <div style={{
                position: 'absolute', left: 31, bottom: -12,
                width: 0, height: 0,
                borderLeft: '7px solid transparent',
                borderRight: '7px solid transparent',
                borderTop: '14px solid #fff',
              }} />

              {loading ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#666' }}>
                  <div style={{
                    width: 20, height: 20, border: '2.5px solid #e5e7eb',
                    borderTopColor: color, borderRadius: '50%',
                    animation: 'ta-sp-spin 0.8s linear infinite',
                  }} />
                  <style>{`@keyframes ta-sp-spin { to { transform: rotate(360deg) } }`}</style>
                  <span style={{ fontSize: 13, fontStyle: 'italic' }}>Mistral génère la narration…</span>
                </div>
              ) : (
                <p style={{
                  fontSize: 14, lineHeight: 1.65, color: '#111', margin: 0,
                  fontStyle: 'italic', fontFamily: 'Georgia, serif',
                }}>
                  "{narrative}"
                </p>
              )}
            </div>

            {/* Context excerpt */}
            {entity.context && (
              <div style={{
                marginTop: 20, padding: '8px 12px',
                borderLeft: `4px solid ${color}`,
                background: `${color}15`,
                borderRadius: '0 6px 6px 0',
                fontSize: 11, color: '#555', fontStyle: 'italic',
              }}>
                <span style={{ color: theme.dark, fontWeight: 700, fontSize: 10 }}>Extrait du texte : </span>
                «&nbsp;{entity.context.slice(0, 100)}{entity.context.length > 100 ? '…' : ''}&nbsp;»
              </div>
            )}
          </div>

          {/* Footer */}
          <div style={{
            borderTop: '3px solid #000',
            padding: '10px 16px',
            display: 'flex', gap: 8, alignItems: 'center',
          }}>
            <button
              onClick={handleExport}
              disabled={!narrative}
              style={{
                flex: 1, padding: '7px 0',
                background: narrative ? '#000' : '#9ca3af',
                color: narrative ? theme.bg : '#fff',
                border: 'none', cursor: narrative ? 'pointer' : 'default',
                fontWeight: 900, fontSize: 11, letterSpacing: 1,
                textTransform: 'uppercase' as const,
                fontFamily: 'Impact, Arial, sans-serif',
                borderRadius: 2,
              }}
            >
              Exporter en SVG
            </button>
            <button
              onClick={onClose}
              style={{
                flex: 1, padding: '7px 0',
                background: theme.bg, color: '#000',
                border: '2.5px solid #000', cursor: 'pointer',
                fontWeight: 900, fontSize: 11, letterSpacing: 1,
                textTransform: 'uppercase' as const,
                fontFamily: 'Impact, Arial, sans-serif',
                borderRadius: 2,
              }}
            >
              Fermer
            </button>
          </div>

          {/* Mistral credit */}
          <div style={{
            background: '#000', padding: '3px 10px',
            display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4,
          }}>
            <div style={{ width: 8, height: 8, background: theme.accent, borderRadius: 2 }} />
            <span style={{ fontSize: 8, color: '#888', letterSpacing: 1.5, textTransform: 'uppercase' as const }}>
              NARRATION · MISTRAL AI · TEMPORAL ATLAS
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── SVG export builder ───────────────────────────────────────────────────────

function buildComicSVG(
  entity: Entity,
  narrative: string,
  theme: { bg: string; accent: string; dark: string; label: string },
  illustrationSvg: string,
): string {
  const name = entity.name.toUpperCase()
  const typeLabel = TYPE_LABELS[entity.type] || entity.type
  const color = TYPE_COLORS[entity.type] || '#6b7280'
  const dateStr = entity.date ? entity.date : ''

  // Word-wrap narrative into SVG tspan lines (~38 chars per line)
  const words = narrative.replace(/[""]/g, '"').split(' ')
  const lines: string[] = []
  let currentLine = ''
  for (const word of words) {
    if ((currentLine + ' ' + word).trim().length > 38) {
      if (currentLine) lines.push(currentLine)
      currentLine = word
    } else {
      currentLine = currentLine ? currentLine + ' ' + word : word
    }
  }
  if (currentLine) lines.push(currentLine)

  const narrativeTspans = lines
    .map((line, i) => `<tspan x="250" dy="${i === 0 ? 0 : 28}">${escSvg(line)}</tspan>`)
    .join('\n    ')

  const bubbleHeight = Math.max(90, lines.length * 28 + 40)
  const totalHeight = 520 + bubbleHeight

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="500" height="${totalHeight}" xmlns="http://www.w3.org/2000/svg">
  <!-- Background -->
  <rect width="500" height="${totalHeight}" fill="${theme.bg}"/>
  <pattern id="dots" x="0" y="0" width="14" height="14" patternUnits="userSpaceOnUse">
    <circle cx="7" cy="7" r="2" fill="${theme.accent}" opacity="0.25"/>
  </pattern>
  <rect width="500" height="${totalHeight}" fill="url(#dots)"/>

  <!-- Action lines -->
  <g opacity="0.12">
    ${Array.from({ length: 16 }, (_, i) => {
      const a = (i * 360) / 16
      const r = (a * Math.PI) / 180
      return `<line x1="250" y1="130" x2="${250 + Math.cos(r) * 600}" y2="${130 + Math.sin(r) * 600}" stroke="${theme.accent}" stroke-width="1.5"/>`
    }).join('\n    ')}
  </g>

  <!-- Outer border -->
  <rect x="10" y="10" width="480" height="${totalHeight - 20}" fill="none" stroke="#000" stroke-width="8"/>

  <!-- Top header bar -->
  <rect x="10" y="10" width="480" height="36" fill="#000"/>
  <text x="26" y="33" font-family="Impact, Arial, sans-serif" font-size="14" fill="${theme.bg}" letter-spacing="3">STORYPIN</text>
  <text x="474" y="33" font-family="Impact, Arial, sans-serif" font-size="14" fill="${theme.accent}" text-anchor="end" letter-spacing="3">${theme.label}</text>

  <!-- Illustration panel -->
  <rect x="10" y="46" width="480" height="170" fill="${theme.bg}"/>
  <rect x="10" y="46" width="480" height="170" fill="url(#dots)" opacity="0.5"/>
  <rect x="10" y="210" width="480" height="6" fill="#000"/>

  <!-- Entity illustration box -->
  <rect x="30" y="62" width="120" height="120" fill="white" stroke="#000" stroke-width="3.5"/>
  <svg x="34" y="66" width="112" height="112">${illustrationSvg}</svg>

  <!-- Entity name (Impact / comic style) -->
  <text x="172" y="105" font-family="Impact, Arial Black, sans-serif" font-size="30" fill="#000"
        stroke="white" stroke-width="4" paint-order="stroke">${escSvg(name)}</text>
  ${dateStr ? `<text x="172" y="130" font-family="Arial, sans-serif" font-size="13" fill="${theme.dark}" font-weight="bold">${escSvg(dateStr)}</text>` : ''}

  <!-- Type badge -->
  <rect x="172" y="${dateStr ? 140 : 120}" width="${typeLabel.length * 9 + 16}" height="22" fill="${color}" stroke="#000" stroke-width="2" rx="2"/>
  <text x="${172 + (typeLabel.length * 9 + 16) / 2}" y="${dateStr ? 155 : 135}" font-family="Impact, Arial, sans-serif" font-size="11"
        fill="white" text-anchor="middle" letter-spacing="2">${typeLabel.toUpperCase()}</text>

  <!-- Speech bubble -->
  <rect x="30" y="230" width="440" height="${bubbleHeight}" rx="18" fill="white" stroke="#000" stroke-width="4"/>

  <!-- Bubble tail -->
  <polygon points="70,${230 + bubbleHeight} 45,${230 + bubbleHeight + 24} 100,${230 + bubbleHeight}" fill="white" stroke="#000" stroke-width="4"/>
  <polygon points="73,${230 + bubbleHeight} 48,${230 + bubbleHeight + 18} 97,${230 + bubbleHeight}" fill="white"/>

  <!-- Narrative text -->
  <text x="250" y="${253}" font-family="Georgia, serif" font-size="17" fill="#111" text-anchor="middle"
        font-style="italic">
    ${narrativeTspans}
  </text>

  <!-- Context strip -->
  <rect x="30" y="${230 + bubbleHeight + 40}" width="440" height="60" fill="${color}22" rx="4"/>
  <rect x="30" y="${230 + bubbleHeight + 40}" width="6" height="60" fill="${color}" rx="2"/>
  <text x="46" y="${230 + bubbleHeight + 60}" font-family="Arial, sans-serif" font-size="11" fill="${theme.dark}" font-weight="bold">Extrait du texte :</text>
  <text x="46" y="${230 + bubbleHeight + 78}" font-family="Georgia, serif" font-size="12" fill="#444" font-style="italic">
    « ${escSvg((entity.context || '').slice(0, 70))}${(entity.context || '').length > 70 ? '…' : ''} »
  </text>

  <!-- Footer -->
  <rect x="10" y="${totalHeight - 32}" width="480" height="22" fill="#000"/>
  <text x="250" y="${totalHeight - 17}" font-family="Arial, sans-serif" font-size="9" fill="#888"
        text-anchor="middle" letter-spacing="2">TEMPORAL ATLAS · STORYPIN BD · NARRATION MISTRAL AI</text>
</svg>`
}

function escSvg(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// ── Popup builder ────────────────────────────────────────────────────────────

function buildPopup(
  entity: Entity,
  entities: Entity[],
  relations: Relation[],
  sessionId: string | undefined,
  originalText: string,
  onEntityExplain?: (entity: Entity, explanation: string) => void,
  onStorypinRequest?: (entity: Entity) => void,
): mapboxgl.Popup {
  const color = TYPE_COLORS[entity.type] || '#6b7280'

  const TYPE_META: Record<string, { label: string; icon: string }> = {
    PER: {
      label: 'Personnage historique',
      icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.5"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>`,
    },
    LOC: {
      label: 'Lieu',
      icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.5"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/><circle cx="12" cy="9" r="2.5"/></svg>`,
    },
    ORG: {
      label: 'Organisation',
      icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.5"><rect x="3" y="9" width="18" height="13" rx="1"/><path d="M8 9V5a4 4 0 018 0v4"/></svg>`,
    },
    EVT: {
      label: 'Événement',
      icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
    },
    DATE: {
      label: 'Période',
      icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.5"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`,
    },
  }
  const meta = TYPE_META[entity.type] || TYPE_META.EVT

  const container = document.createElement('div')
  container.style.cssText = 'width:290px;font-family:system-ui,sans-serif;overflow:hidden;border-radius:10px;background:#fff;'

  const renderLoading = () => {
    container.innerHTML = `
      <div style="border-bottom:3px solid ${color};padding:12px 14px 10px;background:#fff;">
        <div style="display:flex;align-items:center;gap:8px;">
          ${meta.icon}
          <strong style="font-size:14px;color:#111;line-height:1.2;">${entity.name}</strong>
        </div>
        <span style="display:inline-block;margin-top:5px;font-size:10px;font-weight:600;
          color:${color};background:${color}15;padding:2px 8px;border-radius:3px;letter-spacing:.5px;">
          ${meta.label.toUpperCase()}
        </span>
      </div>
      <div style="padding:24px 14px;text-align:center;background:#fafafa;">
        <div style="width:28px;height:28px;border:2.5px solid #e5e7eb;border-top-color:${color};
          border-radius:50%;animation:ta-pop-spin .8s linear infinite;margin:0 auto 10px;"></div>
        <p style="font-size:11px;color:#888;margin:0;letter-spacing:.3px;">Analyse en cours…</p>
        <style>@keyframes ta-pop-spin{to{transform:rotate(360deg)}}</style>
      </div>
    `
  }

  const renderResult = (explanation: string, imgUrl: string | null) => {
    const wikiLink = `https://fr.wikipedia.org/wiki/${encodeURIComponent(entity.name)}`
    container.innerHTML = `
      <div style="border-bottom:3px solid ${color};padding:12px 14px 10px;background:#fff;">
        <div style="display:flex;align-items:center;gap:8px;">
          ${meta.icon}
          <strong style="font-size:14px;color:#111;line-height:1.2;">${entity.name}</strong>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:5px;">
          <span style="font-size:10px;font-weight:600;color:${color};background:${color}15;
            padding:2px 8px;border-radius:3px;letter-spacing:.5px;">${meta.label.toUpperCase()}</span>
          ${entity.date ? `<span style="font-size:10px;color:#888;">${entity.date}</span>` : ''}
        </div>
      </div>

      ${imgUrl ? `
      <div style="position:relative;overflow:hidden;height:168px;background:#f3f4f6;">
        <img src="${imgUrl}" alt="${entity.name}"
          style="width:100%;height:100%;object-fit:cover;display:block;"
          onerror="this.parentElement.style.display='none'"/>
        <div style="position:absolute;bottom:0;left:0;right:0;padding:5px 9px;
          background:linear-gradient(to top,rgba(0,0,0,0.6),transparent);">
          <span style="font-size:9px;color:rgba(255,255,255,0.75);letter-spacing:.3px;">Source : Wikimedia Commons</span>
        </div>
      </div>` : ''}

      <div style="padding:12px 14px 11px;background:#fff;">
        <p style="font-size:12px;line-height:1.8;color:#1a1a1a;margin:0 0 12px;">${explanation}</p>
        <div style="display:flex;align-items:center;justify-content:space-between;
          padding-top:9px;border-top:1px solid #efefef;">
          <a href="${wikiLink}" target="_blank" rel="noopener noreferrer"
            style="font-size:10px;color:#2563eb;text-decoration:none;font-weight:600;letter-spacing:.2px;">
            En savoir plus sur Wikipedia
          </a>
          <span style="font-size:9px;color:#bbb;letter-spacing:.4px;text-transform:uppercase;">Mistral AI</span>
        </div>
      </div>

      <div style="border-top:1px solid #f0f0f0;padding:9px 14px;background:#fafafa;">
        <button id="storypin-btn-${entity.id}" style="
          width:100%;padding:7px 0;font-size:11px;font-weight:600;color:#fff;border:none;
          border-radius:5px;cursor:pointer;letter-spacing:.4px;
          background:linear-gradient(135deg,#1e3a5f,#2563eb);
        ">Vignette narrative</button>
      </div>
    `

    const storypinBtn = document.getElementById(`storypin-btn-${entity.id}`)
    if (storypinBtn) {
      storypinBtn.onclick = () => { popup.remove(); onStorypinRequest?.(entity) }
    }
  }

  renderLoading()

  const popup = new mapboxgl.Popup({ offset: 22, closeButton: true, closeOnClick: false, maxWidth: '310px' })
    .setDOMContent(container)

  popup.on('open', async () => {
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000'
      const [explainRes, imgUrl] = await Promise.allSettled([
        fetch(`${apiUrl}/api/v1/analytics/${sessionId}/explain`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entity, entities, relations, original_text: originalText }),
        }).then(r => r.json()),
        fetchWikipediaImage(entity.name),
      ])

      const explanation = explainRes.status === 'fulfilled' && explainRes.value?.success
        ? explainRes.value.explanation
        : generateFallbackExplanation(entity)

      const img = imgUrl.status === 'fulfilled' ? imgUrl.value : null
      onEntityExplain?.(entity, explanation)
      renderResult(explanation, img)
    } catch {
      renderResult(generateFallbackExplanation(entity), null)
    }
  })

  return popup
}

async function fetchWikipediaImage(entityName: string): Promise<string | null> {
  const langs = ['fr', 'en']
  for (const lang of langs) {
    try {
      const encoded = encodeURIComponent(entityName.trim())
      const resp = await fetch(
        `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encoded}`,
        { headers: { Accept: 'application/json' } }
      )
      if (resp.ok) {
        const data = await resp.json()
        if (data.thumbnail?.source) return data.thumbnail.source
        if (data.originalimage?.source) return data.originalimage.source
      }
    } catch { /* try next lang */ }
  }
  return null
}

function fallbackNarrative(entity: Entity): string {
  const map: Record<string, string> = {
    PER: `Je suis ${entity.name}. L'histoire m'a forgé dans le feu des événements. Ce moment changera tout ce qui viendra après.`,
    LOC: `Je suis ${entity.name}. Des générations entières m'ont traversé, laissant leurs traces dans mes pierres et ma mémoire.`,
    ORG: `Nous sommes ${entity.name}. Notre force réside dans notre unité face aux tempêtes de l'histoire.`,
    EVT: `Cet événement — ${entity.name} — éclate comme un coup de tonnerre. Rien ne sera plus jamais comme avant.`,
    DATE: `En cette époque, l'histoire s'écrit sous mes yeux. Chaque jour apporte son lot de bouleversements.`,
  }
  return map[entity.type] || `Je suis ${entity.name}. Mon rôle dans ces événements est fondamental.`
}

function generateFallbackExplanation(entity: Entity): string {
  const labels: Record<string, string> = { PER: 'personne', LOC: 'lieu', ORG: 'organisation', EVT: 'événement', DATE: 'date' }
  const art = entity.type === 'PER' || entity.type === 'EVT' ? 'une' : 'un'
  let s = `Ceci est ${art} ${labels[entity.type] || 'entité'} nommée "${entity.name}"`
  if (entity.date) s += `, mentionnée en ${entity.date}`
  if (entity.confidence) s += `. Confiance : ${Math.round(entity.confidence * 100)} %`
  return s + '.'
}

// ── Location Detail Card (IntellyWeave-style Geospatial Analyst) ─────────────

function countryFlag(code: string): string {
  if (!code || code.length < 2) return ''
  return [...code.slice(0, 2).toUpperCase()]
    .map(c => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65))
    .join('')
}

const COUNTRY_NAMES: Record<string, string> = {
  FR: 'France', DE: 'Allemagne', GB: 'Royaume-Uni', ES: 'Espagne', IT: 'Italie',
  PT: 'Portugal', NL: 'Pays-Bas', BE: 'Belgique', CH: 'Suisse', AT: 'Autriche',
  PL: 'Pologne', RU: 'Russie', UA: 'Ukraine', TR: 'Turquie', GR: 'Grèce',
  MA: 'Maroc', DZ: 'Algérie', TN: 'Tunisie', EG: 'Égypte', LY: 'Libye',
  SN: 'Sénégal', CI: 'Côte d\'Ivoire', ML: 'Mali', CM: 'Cameroun', MR: 'Mauritanie',
  US: 'États-Unis', CA: 'Canada', MX: 'Mexique', BR: 'Brésil', AR: 'Argentine',
  CL: 'Chili', CO: 'Colombie', PE: 'Pérou', VE: 'Venezuela', BO: 'Bolivie',
  SA: 'Arabie Saoudite', IR: 'Iran', IQ: 'Irak', SY: 'Syrie', LB: 'Liban',
  IN: 'Inde', CN: 'Chine', JP: 'Japon', KR: 'Corée du Sud', PK: 'Pakistan',
  AF: 'Afghanistan', PS: 'Palestine', IL: 'Israël', JO: 'Jordanie',
  NG: 'Nigéria', GH: 'Ghana', KE: 'Kenya', ET: 'Éthiopie', ZA: 'Afrique du Sud',
}

const LOC_TYPE_META: Record<string, { label: string; icon: string; desc: string }> = {
  PER: { label: 'Personnage', icon: 'P', desc: 'Figure historique mentionnée dans le texte' },
  LOC: { label: 'Lieu géographique', icon: 'L', desc: 'Localisation géocodée via Mapbox API v6' },
  ORG: { label: 'Organisation', icon: 'O', desc: 'Institution ou groupe mentionné dans le texte' },
  EVT: { label: 'Événement', icon: 'E', desc: 'Événement historique extrait par le modèle NER' },
  DATE: { label: 'Époque / Date', icon: 'D', desc: 'Référence temporelle détectée dans le texte' },
}

function LocationDetailCard({
  entity, entities, relations, onClose, onStorypinRequest,
}: {
  entity: Entity
  entities: Entity[]
  relations: Relation[]
  onClose: () => void
  onStorypinRequest?: (entity: Entity) => void
}) {
  const color = TYPE_COLORS[entity.type] || '#6b7280'
  const meta = LOC_TYPE_META[entity.type] || LOC_TYPE_META.EVT
  const countryCode = (entity as any).countryCode || (entity as any).country_code || ''
  const countryName = countryCode ? COUNTRY_NAMES[countryCode.toUpperCase()] || countryCode : ''

  // Fix: backend returns sourceName/targetName, not sourceId/targetId
  const entityKey = normName(entity.name)
  const connected = relations
    .filter(r => {
      const srcKey = normName(r.sourceName || r.sourceId || '')
      const tgtKey = normName(r.targetName || r.targetId || '')
      return r.sourceId === entity.id || r.targetId === entity.id
        || srcKey === entityKey || tgtKey === entityKey
    })
    .slice(0, 5)
    .map(r => {
      const srcKey = normName(r.sourceName || r.sourceId || '')
      const isSource = r.sourceId === entity.id || srcKey === entityKey
      const otherName = isSource
        ? (r.targetName || r.targetId || '')
        : (r.sourceName || r.sourceId || '')
      const other = findEntityByName(entities, otherName)
        || entities.find(e => e.id === otherName)
      return other && other.id !== entity.id
        ? { entity: other, relType: r.type || '' }
        : null
    })
    .filter(Boolean) as { entity: Entity; relType: string }[]

  return (
    <div className="ta-detail-card absolute bottom-20 right-4 z-20" style={{ width: 296 }}>
      <div
        className="rounded-2xl shadow-2xl overflow-hidden"
        style={{ background: 'rgba(8,10,20,0.97)', border: '1px solid rgba(255,255,255,0.09)' }}
      >
        {/* Header — coloured left border + type badge */}
        <div style={{ borderLeft: `4px solid ${color}`, padding: '13px 13px 10px' }}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                <span
                  style={{ background: `${color}20`, color, fontSize: 9, fontWeight: 700, letterSpacing: '0.8px' }}
                  className="px-2 py-0.5 rounded-full uppercase"
                >
                  {meta.icon} {meta.label}
                </span>
                <span className="text-white/30 text-[10px]">
                  {Math.round((entity.confidence ?? 0) * 100)} % confiance
                </span>
              </div>
              <h3 className="text-white font-bold text-[16px] leading-snug">
                {entity.name}
              </h3>
              {entity.date && (
                <span className="text-[10px] text-white/40 mt-0.5 block">{entity.date}</span>
              )}
            </div>
            <button
              onClick={onClose}
              className="text-white/25 hover:text-white/70 transition-colors mt-0.5 flex-shrink-0"
              aria-label="Fermer"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Geographic context — Geospatial Analyst section */}
        {entity.latitude != null && entity.longitude != null && (
          <div style={{ background: `${color}0d`, borderTop: '1px solid rgba(255,255,255,0.05)', padding: '10px 14px' }}>
            <div className="flex items-center gap-1.5 mb-2">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5">
                <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 010 20M12 2a15.3 15.3 0 000 20"/>
              </svg>
              <span className="text-[9px] text-white/35 uppercase tracking-widest font-bold">Contexte géospatial</span>
            </div>
            <div className="flex items-center gap-2 mb-1.5">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2">
                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
                <circle cx="12" cy="9" r="2.5"/>
              </svg>
              <span className="text-[11px] text-white/65 font-mono">
                {entity.latitude > 0 ? entity.latitude.toFixed(4) + '° N' : Math.abs(entity.latitude).toFixed(4) + '° S'}
                {', '}
                {entity.longitude > 0 ? entity.longitude.toFixed(4) + '° E' : Math.abs(entity.longitude).toFixed(4) + '° O'}
              </span>
              {countryCode && (
                <span className="ml-auto text-base leading-none" title={countryName}>
                  {countryFlag(countryCode)}
                </span>
              )}
            </div>
            {countryName && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-white/35">Pays :</span>
                <span className="text-[10px] text-white/60 font-medium">{countryName}</span>
              </div>
            )}
            <div className="flex items-center gap-1.5 mt-1.5">
              <span className="text-[9px] text-white/25 italic">{meta.desc}</span>
            </div>
          </div>
        )}

        {/* Context excerpt */}
        {entity.context && (
          <div className="mx-3 my-2.5 px-3 py-2 rounded-lg" style={{ background: `${color}0f`, borderLeft: `2px solid ${color}55` }}>
            <p className="text-[9px] text-white/30 uppercase tracking-wider mb-1 font-bold">Extrait du texte source</p>
            <p className="text-[11px] text-white/55 italic leading-relaxed line-clamp-3">
              «&nbsp;{entity.context.slice(0, 140)}{entity.context.length > 140 ? '…' : ''}&nbsp;»
            </p>
          </div>
        )}

        {/* Connected entities */}
        {connected.length > 0 ? (
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)', padding: '10px 14px 8px' }}>
            <p className="text-[9px] uppercase tracking-widest text-white/25 mb-2 font-bold">
              Relations détectées ({connected.length})
            </p>
            <div className="space-y-2">
              {connected.map((item, i) => {
                const ec = TYPE_COLORS[item.entity.type] || '#6b7280'
                return (
                  <div key={i} className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: ec }} />
                    <span className="text-[11px] text-white/65 truncate flex-1">{item.entity.name}</span>
                    <span
                      className="text-[9px] px-1.5 py-0.5 rounded text-white/40 truncate max-w-[80px]"
                      style={{ background: 'rgba(255,255,255,0.06)' }}
                    >
                      {item.relType.replace(/_/g, ' ')}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        ) : relations.length > 0 ? (
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)', padding: '8px 14px' }}>
            <p className="text-[10px] text-white/25 italic">Aucune relation directe détectée</p>
          </div>
        ) : null}

        {/* Action buttons */}
        <div className="flex gap-2 p-3" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
          <button
            onClick={() => onStorypinRequest?.(entity)}
            style={{ background: `linear-gradient(135deg,#1e3a5f,${color})` }}
            className="flex-1 py-2 rounded-lg text-white text-[11px] font-semibold hover:opacity-90 transition-opacity"
          >
            Vignette BD
          </button>
          <a
            href={`https://fr.wikipedia.org/wiki/${encodeURIComponent(entity.name)}`}
            target="_blank" rel="noopener noreferrer"
            className="flex-1 py-2 rounded-lg text-center text-white/55 text-[11px] font-semibold hover:text-white hover:bg-white/10 transition-all"
            style={{ border: '1px solid rgba(255,255,255,0.09)' }}
          >
            Wikipedia
          </a>
        </div>
      </div>
    </div>
  )
}

// ── WebGL Fallback — shown when GPU/WebGL is unavailable ─────────────────────

function WebGLFallback({ entities, relations }: { entities: Entity[]; relations: Relation[] }) {
  const byType = entities.reduce<Record<string, Entity[]>>((acc, e) => {
    ;(acc[e.type] = acc[e.type] || []).push(e)
    return acc
  }, {})

  return (
    <div className="h-full w-full flex flex-col bg-slate-900 rounded-lg overflow-hidden">
      {/* Warning banner */}
      <div className="flex items-center gap-3 px-4 py-3 bg-amber-500/15 border-b border-amber-500/20">
        <svg className="w-5 h-5 text-amber-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4v.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
        </svg>
        <div className="flex-1">
          <p className="text-sm font-semibold text-amber-300">WebGL non disponible</p>
          <p className="text-xs text-amber-400/70 mt-0.5">
            La carte 3D nécessite WebGL. Activez l'accélération matérielle dans votre navigateur :
            <span className="ml-1 font-mono text-amber-300">Paramètres → Système → Accélération matérielle</span>
          </p>
        </div>
      </div>

      {/* Stats row */}
      <div className="flex gap-4 px-6 py-4 border-b border-white/5">
        {Object.entries(TYPE_LABELS).map(([type, label]) => {
          const count = (byType[type] || []).length
          if (!count) return null
          return (
            <div key={type} className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: TYPE_COLORS[type] }} />
              <span className="text-xs text-white/50">{label}</span>
              <span className="text-xs font-bold text-white">{count}</span>
            </div>
          )
        })}
        {relations.length > 0 && (
          <div className="flex items-center gap-2 ml-2 pl-2 border-l border-white/10">
            <span className="text-xs text-white/50">Relations</span>
            <span className="text-xs font-bold text-white">{relations.length}</span>
          </div>
        )}
      </div>

      {/* Entity list — grouped by type */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
        {Object.entries(byType).map(([type, list]) => (
          <div key={type}>
            <h3 className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: TYPE_COLORS[type] }}>
              {TYPE_LABELS[type] || type} ({list.length})
            </h3>
            <div className="grid grid-cols-1 gap-2">
              {list.map(entity => {
                const color = TYPE_COLORS[entity.type] || '#6b7280'
                const connCount = relations.filter(r =>
                  normName(r.sourceName || '') === normName(entity.name) ||
                  normName(r.targetName || '') === normName(entity.name)
                ).length
                return (
                  <div
                    key={entity.id}
                    className="flex items-start gap-3 rounded-xl px-3 py-2.5"
                    style={{ background: `${color}0d`, border: `1px solid ${color}20` }}
                  >
                    <div className="flex-shrink-0 mt-0.5">
                      <span className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white"
                        style={{ background: color }}>
                        {entity.name.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-white truncate">{entity.name}</span>
                        {entity.date && <span className="text-[10px] text-white/35">{entity.date}</span>}
                        {connCount > 0 && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full text-white/50"
                            style={{ background: `${color}20` }}>
                            {connCount} relation{connCount > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                      {entity.latitude != null && entity.longitude != null && (
                        <p className="text-[11px] text-white/40 mt-0.5 font-mono">
                          {entity.latitude.toFixed(3)}°, {entity.longitude.toFixed(3)}°
                        </p>
                      )}
                      {entity.context && (
                        <p className="text-[11px] text-white/35 italic mt-1 line-clamp-1">
                          «{entity.context.slice(0, 80)}{entity.context.length > 80 ? '…' : ''}»
                        </p>
                      )}
                    </div>
                    <div className="flex-shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full text-white/70"
                      style={{ background: `${color}25` }}>
                      {Math.round((entity.confidence ?? 0) * 100)}%
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function EmptyState({ icon, message }: { icon: 'map' | 'warn'; message: string }) {
  return (
    <div className="h-full flex flex-col items-center justify-center bg-gray-50 rounded-lg gap-3">
      {icon === 'map'
        ? <svg className="w-14 h-14 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.553-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 17.618V6.382a1 1 0 00-1.553-.894L15 8" /></svg>
        : <svg className="w-14 h-14 text-yellow-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4m0 4v.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
      }
      <p className="text-sm text-gray-500 text-center px-6">{message}</p>
    </div>
  )
}
