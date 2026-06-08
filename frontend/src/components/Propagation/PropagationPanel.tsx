/**
 * PropagationPanel — Propagation Engine
 * Layout : carte pleine largeur en haut, panneau horizontal en bas.
 */

import { useEffect, useRef, useState, useMemo, useCallback } from 'react'
import { useMutation } from '@tanstack/react-query'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import toast from 'react-hot-toast'
import { api } from '@/services/api'
import type { Entity, Relation } from '@/types'

// ── Types ─────────────────────────────────────────────────────────────────────

interface SIRFrame {
  step: number
  entities: { susceptible: string[]; infected: string[]; recovered: string[] }
}
interface InfectionLink {
  step: number; from_id: string; to_id: string; from_name: string; to_name: string
}
interface GraphNode { id: string; name: string }
interface PropResult {
  config?:          Record<string, unknown>
  graph:            { nodes: GraphNode[] }
  animation_frames: SIRFrame[]
  infection_chains: InfectionLink[]
  statistics?:      Record<string, number>
}
interface Props {
  sessionId: string; entities: Entity[]; relations?: Relation[]
  onPropagationComplete?: (r: unknown) => void; readOnly?: boolean
}

// ── Configuration interne des types d'événements ──────────────────────────────

const EVENTS = [
  { key: 'epidemic', label: 'Épidémie',         color: '#ef4444',
    phrase: 'se propage vers',        beta: 0.40, gamma: 0.08, radius: 500 },
  { key: 'conflict', label: 'Guerre / Invasion', color: '#f97316',
    phrase: 'est envahi depuis',      beta: 0.55, gamma: 0.06, radius: 700 },
  { key: 'culture',  label: 'Idée / Religion',   color: '#f59e0b',
    phrase: "adopte l'influence de",  beta: 0.15, gamma: 0.02, radius: 900 },
  { key: 'trade',    label: 'Route commerciale', color: '#22c55e',
    phrase: 'échange avec',           beta: 0.25, gamma: 0.04, radius: 800 },
] as const

type EventKey = typeof EVENTS[number]['key']

// ── Helpers ───────────────────────────────────────────────────────────────────

function detectEventKey(name: string): EventKey {
  const n = name.toLowerCase()
  if (/guerre|combat|invasion|bataille|armée|conquête|croisade|siège|conflict/.test(n)) return 'conflict'
  if (/commerce|trade|route|soie|silk|échange|caravane|marchand/.test(n))               return 'trade'
  if (/religion|islam|christianisme|idée|croyance|philosophie|culture|mouvement/.test(n)) return 'culture'
  return 'epidemic'
}

function findOriginLocations(evt: Entity, entities: Entity[], relations: Relation[]): Entity[] {
  const linked = new Set<string>()
  for (const r of relations) {
    if (r.sourceName === evt.name || r.sourceId === evt.id) linked.add(r.targetName)
    if (r.targetName === evt.name || r.targetId === evt.id) linked.add(r.sourceName)
  }
  const locs = entities.filter(e => e.type === 'LOC' && e.latitude != null && linked.has(e.name))
  return locs.length > 0 ? locs : entities.filter(e => e.type === 'LOC' && e.latitude != null)
}

function geoCircle(lng: number, lat: number, km: number, pts = 48): number[][] {
  const r: number[][] = []
  const dx = km / (111.32 * Math.cos((lat * Math.PI) / 180))
  const dy = km / 110.574
  for (let i = 0; i <= pts; i++) {
    const a = (i / pts) * 2 * Math.PI
    r.push([lng + dx * Math.cos(a), lat + dy * Math.sin(a)])
  }
  return r
}

function nodesGeoJSON(entities: Entity[], frame: SIRFrame | null): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: entities.filter(e => e.latitude != null && e.longitude != null).map(e => {
      let sir = 'S'
      if (frame?.entities.infected.includes(e.id))       sir = 'I'
      else if (frame?.entities.recovered.includes(e.id)) sir = 'R'
      return {
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [e.longitude!, e.latitude!] },
        properties: { id: e.id, name: e.name, sir },
      }
    }),
  }
}

function radiusGeoJSON(ids: string[], entities: Entity[], km: number): GeoJSON.FeatureCollection {
  const map = new Map(entities.map(e => [e.id, e]))
  return {
    type: 'FeatureCollection',
    features: ids.map(id => map.get(id))
      .filter((e): e is Entity => !!e && e.latitude != null && e.longitude != null)
      .map(e => ({
        type: 'Feature' as const,
        geometry: { type: 'Polygon' as const, coordinates: [geoCircle(e.longitude!, e.latitude!, km)] },
        properties: {},
      })),
  }
}

const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }

// ── Composant principal ───────────────────────────────────────────────────────

export default function PropagationPanel({
  sessionId, entities, relations = [], onPropagationComplete, readOnly = false,
}: Props) {

  const [selectedEventId, setSelectedEventId] = useState<string | null>(null)
  const [result,          setResult]          = useState<PropResult | null>(null)
  const [frameIdx,        setFrameIdx]        = useState(0)
  const [isPlaying,       setIsPlaying]       = useState(false)

  const mapRef        = useRef<mapboxgl.Map | null>(null)
  const mapContainer  = useRef<HTMLDivElement>(null)
  const mapReady      = useRef(false)
  const playInterval  = useRef<ReturnType<typeof setInterval> | null>(null)
  const pulseInterval = useRef<ReturnType<typeof setInterval> | null>(null)
  const pulsePhase    = useRef(0)

  const evtEntities   = useMemo(() => entities.filter(e => e.type === 'EVT'), [entities])
  const selectedEvent = useMemo(() => entities.find(e => e.id === selectedEventId) ?? null, [entities, selectedEventId])
  const eventKey      = useMemo(() => selectedEvent ? detectEventKey(selectedEvent.name) : 'epidemic', [selectedEvent])
  const event         = EVENTS.find(e => e.key === eventKey) ?? EVENTS[0]
  const originLocs    = useMemo(() => selectedEvent ? findOriginLocations(selectedEvent, entities, relations) : [], [selectedEvent, entities, relations])
  const geocoded      = useMemo(() => entities.filter(e => e.latitude != null && e.longitude != null), [entities])
  const frame         = useMemo(() => result?.animation_frames[frameIdx] ?? null, [result, frameIdx])
  const totalSteps    = result?.animation_frames.length ?? 0
  const canSimulate   = selectedEvent !== null && originLocs.length > 0 && geocoded.length >= 2

  const cascadeLog = useMemo(() => {
    const m = new Map<number, InfectionLink[]>()
    for (const c of result?.infection_chains ?? []) {
      const l = m.get(c.step) ?? []; l.push(c); m.set(c.step, l)
    }
    return m
  }, [result])

  // ── Mapbox init ───────────────────────────────────────────────────────────

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return
    const token = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || ''
    if (!token) return
    mapboxgl.accessToken = token
    const map = new mapboxgl.Map({
      container: mapContainer.current,
      style: 'mapbox://styles/mapbox/dark-v11',
      center: [15, 45], zoom: 2.5, pitch: 20,
      antialias: false, failIfMajorPerformanceCaveat: false,
    })
    mapRef.current = map
    map.addControl(new mapboxgl.NavigationControl(), 'top-right')
    map.on('load', () => {
      map.addSource('nodes',  { type: 'geojson', data: EMPTY })
      map.addSource('radius', { type: 'geojson', data: EMPTY })
      map.addSource('pulse',  { type: 'geojson', data: EMPTY })
      map.addLayer({ id: 'radius-fill', type: 'fill', source: 'radius',
        paint: { 'fill-color': event.color, 'fill-opacity': 0.08 } })
      map.addLayer({ id: 'radius-line', type: 'line', source: 'radius',
        paint: { 'line-color': event.color, 'line-opacity': 0.35, 'line-width': 1.5, 'line-dasharray': [4, 3] } })
      map.addLayer({ id: 'pulse-layer', type: 'circle', source: 'pulse',
        paint: { 'circle-radius': 18, 'circle-color': event.color, 'circle-opacity': 0.2, 'circle-stroke-width': 0 } })
      map.addLayer({ id: 'nodes-layer', type: 'circle', source: 'nodes',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 6, 6, 10, 10, 14],
          'circle-color': ['match', ['get', 'sir'], 'I', event.color, 'R', '#22c55e', '#3b82f6'],
          'circle-stroke-color': 'rgba(255,255,255,0.5)', 'circle-stroke-width': 1.5,
        },
      })
      map.addLayer({ id: 'labels-layer', type: 'symbol', source: 'nodes',
        layout: { 'text-field': ['get', 'name'], 'text-size': 11, 'text-offset': [0, 1.4], 'text-anchor': 'top' },
        paint: { 'text-color': 'rgba(255,255,255,0.85)', 'text-halo-color': 'rgba(0,0,0,0.9)', 'text-halo-width': 1.5 },
      })
      mapReady.current = true
      if (geocoded.length > 0)
        (map.getSource('nodes') as mapboxgl.GeoJSONSource)?.setData(nodesGeoJSON(geocoded, null))
    })
    return () => { mapReady.current = false; map.remove(); mapRef.current = null }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!mapReady.current || !mapRef.current) return
    const map = mapRef.current
    const c = event.color
    map.setPaintProperty('radius-fill', 'fill-color',   c)
    map.setPaintProperty('radius-line', 'line-color',   c)
    map.setPaintProperty('pulse-layer', 'circle-color', c)
    map.setPaintProperty('nodes-layer', 'circle-color', ['match', ['get', 'sir'], 'I', c, 'R', '#22c55e', '#3b82f6'])
    ;(map.getSource('nodes')  as mapboxgl.GeoJSONSource)?.setData(nodesGeoJSON(geocoded, frame))
    const infected = frame?.entities.infected ?? []
    ;(map.getSource('radius') as mapboxgl.GeoJSONSource)?.setData(radiusGeoJSON(infected, geocoded, event.radius))
    ;(map.getSource('pulse')  as mapboxgl.GeoJSONSource)?.setData(radiusGeoJSON(infected, geocoded, 0))
  }, [frame, event, geocoded])

  useEffect(() => {
    if (pulseInterval.current) clearInterval(pulseInterval.current)
    pulseInterval.current = setInterval(() => {
      if (!mapReady.current || !mapRef.current) return
      pulsePhase.current = (pulsePhase.current + 0.12) % (2 * Math.PI)
      const p = pulsePhase.current
      mapRef.current.setPaintProperty('pulse-layer', 'circle-radius',  16 + 8 * Math.sin(p))
      mapRef.current.setPaintProperty('pulse-layer', 'circle-opacity', 0.15 + 0.12 * Math.sin(p))
    }, 60)
    return () => { if (pulseInterval.current) clearInterval(pulseInterval.current) }
  }, [])

  useEffect(() => {
    if (!result || !mapRef.current || !mapReady.current || geocoded.length === 0) return
    const b = new mapboxgl.LngLatBounds()
    geocoded.forEach(e => b.extend([e.longitude!, e.latitude!]))
    mapRef.current.fitBounds(b, { padding: 80, maxZoom: 7, duration: 1200 })
  }, [result, geocoded])

  useEffect(() => {
    const id = setTimeout(() => mapRef.current?.resize(), 120)
    return () => clearTimeout(id)
  }, [result])

  useEffect(() => {
    if (playInterval.current) clearInterval(playInterval.current)
    if (!isPlaying || !result) return
    playInterval.current = setInterval(() => {
      setFrameIdx(p => { if (p >= totalSteps - 1) { setIsPlaying(false); return p } return p + 1 })
    }, 700)
    return () => { if (playInterval.current) clearInterval(playInterval.current) }
  }, [isPlaying, result, totalSteps])

  const reset = useCallback(() => { setIsPlaying(false); setFrameIdx(0) }, [])

  const simulate = useMutation({
    mutationFn: () => {
      if (!selectedEvent) return Promise.reject('Aucun événement sélectionné')
      return api.propagate({
        sessionId,
        sourceEntityIds: originLocs.map(e => e.id),
        entityId:        originLocs[0]?.id || entities[0]?.id,
        beta: event.beta, gamma: event.gamma,
        model: eventKey, iterations: 60, entities, relations,
      }) as unknown as Promise<PropResult>
    },
    onSuccess: data => {
      setResult(data); setFrameIdx(0); setIsPlaying(false)
      onPropagationComplete?.(data)
      setTimeout(() => setIsPlaying(true), 800)
    },
    onError: () => toast.error('Vérifiez que le texte contient des lieux géographiques.'),
  })

  // ── États vides ───────────────────────────────────────────────────────────

  if (entities.length === 0 || (readOnly && !result)) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-20 gap-3 text-center p-6">
        <p className="text-sm font-semibold text-white">Propagation sur carte</p>
        <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
          {entities.length === 0
            ? "Analysez d'abord un texte historique pour visualiser la propagation de ses événements."
            : 'Votre professeur va lancer la simulation. La carte animée apparaîtra ici.'}
        </p>
      </div>
    )
  }

  if (evtEntities.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-20 gap-3 text-center p-6">
        <p className="text-sm font-semibold text-white">Aucun événement détecté</p>
        <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
          Le texte analysé ne contient pas d'entités de type événement.
          La propagation nécessite qu'un événement historique soit mentionné dans le texte.
        </p>
      </div>
    )
  }

  const f             = frame
  const activeCount   = f?.entities.infected.length  ?? 0
  const resolvedCount = f?.entities.recovered.length ?? 0
  const stats         = result?.statistics

  return (
    <div className="flex flex-col text-white" style={{ height: '100%', minHeight: 560 }}>

      {/* ═══════════════════════════════════════════════════════════════════
          HAUT : Carte pleine largeur
      ═══════════════════════════════════════════════════════════════════ */}
      <div className="flex-1 relative min-h-0" style={{ minHeight: 300 }}>
        <div ref={mapContainer} className="absolute inset-0" />

        {/* Compteurs SIR */}
        {f && (
          <div className="absolute top-3 left-3 z-10 flex gap-2">
            <CountBadge count={f.entities.susceptible.length} color="#3b82f6"    label="Non touché" />
            <CountBadge count={activeCount}                   color={event.color} label="En cours"  />
            <CountBadge count={resolvedCount}                 color="#22c55e"    label="Terminé"    />
          </div>
        )}

        {/* Badge événement */}
        {selectedEvent && (
          <div className="absolute top-3 right-14 z-10 rounded-xl px-3 py-2"
            style={{ background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <p className="text-[12px] font-semibold text-white">{selectedEvent.name}</p>
            <p className="text-[10px] mt-0.5" style={{ color: event.color }}>{event.label}</p>
            {result && (
              <p className="text-[9px] text-slate-500 mt-0.5">Étape {frameIdx + 1} / {totalSteps}</p>
            )}
          </div>
        )}

        {/* Légende */}
        <div className="absolute bottom-3 left-3 z-10 rounded-xl px-3 py-2.5"
          style={{ background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(255,255,255,0.08)' }}>
          {[
            { color: '#3b82f6',    label: 'Non touché' },
            { color: event.color, label: 'En cours de propagation' },
            { color: '#22c55e',   label: 'Terminé' },
          ].map(l => (
            <div key={l.label} className="flex items-center gap-2 mb-1 last:mb-0">
              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: l.color }} />
              <span className="text-[10px] text-slate-300">{l.label}</span>
            </div>
          ))}
        </div>

        {/* Message avant simulation */}
        {!result && !simulate.isPending && (
          <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
            <div className="text-center rounded-2xl px-6 py-4 max-w-xs"
              style={{ background: 'rgba(2,6,23,0.82)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <p className="text-sm font-semibold text-white mb-1">
                {selectedEvent
                  ? 'Lancez la simulation pour visualiser la propagation'
                  : 'Sélectionnez un événement ci-dessous'}
              </p>
              {selectedEvent && (
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Propagation de "{selectedEvent.name}" depuis{' '}
                  {originLocs.length} lieu{originLocs.length > 1 ? 'x' : ''} d'origine détecté{originLocs.length > 1 ? 's' : ''}.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          CONTRÔLES de lecture
      ═══════════════════════════════════════════════════════════════════ */}
      <div className="flex-shrink-0 border-t border-white/8 px-4 py-2 flex items-center gap-3"
        style={{ background: 'rgba(2,6,23,0.95)' }}>
        <button onClick={() => setIsPlaying(p => !p)} disabled={!result}
          className="w-9 h-9 rounded-full flex items-center justify-center transition-all disabled:opacity-30 flex-shrink-0"
          style={{ background: isPlaying ? event.color : '#4f46e5' }}>
          {isPlaying
            ? <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                <rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>
              </svg>
            : <svg className="w-3.5 h-3.5 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                <polygon points="5,3 19,12 5,21"/>
              </svg>
          }
        </button>
        <input type="range" min={0} max={Math.max(0, totalSteps - 1)} value={frameIdx}
          disabled={!result}
          onChange={e => { setIsPlaying(false); setFrameIdx(+e.target.value) }}
          className="flex-1 h-1.5 rounded-full appearance-none cursor-pointer disabled:opacity-30"
          style={{ accentColor: event.color, background: 'rgba(255,255,255,0.08)' }} />
        <button onClick={reset} disabled={!result}
          className="text-[10px] text-slate-500 hover:text-white transition disabled:opacity-30 px-2 py-1 rounded flex-shrink-0">
          Debut
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          BAS : Sélection | Stats horizontales | Journal
      ═══════════════════════════════════════════════════════════════════ */}
      <div className="flex-shrink-0 border-t border-white/8 flex"
        style={{ background: 'rgba(2,6,23,0.97)', minHeight: 180, maxHeight: 240 }}>

        {/* ── Colonne gauche : sélection de l'événement ─────────────────── */}
        {!readOnly && (
          <div className="w-56 flex-shrink-0 border-r border-white/8 flex flex-col overflow-y-auto">
            <p className="px-3 pt-3 pb-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex-shrink-0">
              Événement
            </p>
            <div className="px-3 pb-3 space-y-1.5 flex-1 overflow-y-auto">
              {evtEntities.map(evt => {
                const sel = selectedEventId === evt.id
                const cfg = EVENTS.find(e => e.key === detectEventKey(evt.name)) ?? EVENTS[0]
                return (
                  <button key={evt.id}
                    onClick={() => { setSelectedEventId(evt.id); setResult(null); setFrameIdx(0); setIsPlaying(false) }}
                    className="w-full text-left px-3 py-2 rounded-xl transition-all"
                    style={{
                      background: sel ? cfg.color + '18' : 'rgba(255,255,255,0.04)',
                      border: `1px solid ${sel ? cfg.color + '60' : 'rgba(255,255,255,0.07)'}`,
                    }}>
                    <p className="text-[12px] font-semibold leading-snug truncate"
                      style={{ color: sel ? '#fff' : '#94a3b8' }}>
                      {evt.name}
                    </p>
                    <p className="text-[10px] mt-0.5" style={{ color: cfg.color }}>{cfg.label}</p>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* ── Zone centrale : avant sim → lieux + bouton / après sim → stats ─ */}
        <div className="flex-1 flex flex-col min-w-0">

          {/* Avant simulation : lieux d'origine + bouton */}
          {!result && selectedEvent && (
            <div className="flex flex-col h-full px-4 py-3 justify-between">
              <div>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-2">
                  Lieux d'origine détectés
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {originLocs.length > 0 ? originLocs.map(loc => (
                    <span key={loc.id}
                      className="px-2 py-1 rounded-lg text-[11px] text-slate-300"
                      style={{ background: 'rgba(59,130,246,0.12)', border: '1px solid rgba(59,130,246,0.25)' }}>
                      {loc.name}
                    </span>
                  )) : (
                    <p className="text-[11px] text-amber-400">
                      Aucun lieu géographique trouvé pour cet événement.
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={() => simulate.mutate()}
                disabled={simulate.isPending || !canSimulate}
                className="self-start mt-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all
                  disabled:opacity-40 flex items-center gap-2"
                style={{ background: simulate.isPending ? '#374151' : event.color }}>
                {simulate.isPending ? (
                  <>
                    <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                    </svg>
                    Calcul en cours...
                  </>
                ) : 'Lancer la simulation'}
              </button>
            </div>
          )}

          {/* Aucun événement sélectionné */}
          {!result && !selectedEvent && (
            <div className="flex items-center justify-center h-full">
              <p className="text-[12px] text-slate-600">
                Sélectionnez un événement dans la liste pour démarrer.
              </p>
            </div>
          )}

          {/* Après simulation : 3 statistiques horizontales */}
          {result && stats && (
            <div className="flex flex-1 gap-px min-h-0">

              <StatCard
                label="Lieux touchés au maximum"
                value={`${stats.peak_infected} lieu${stats.peak_infected > 1 ? 'x' : ''}`}
                color={event.color}
                description={`Au moment le plus intense de la simulation, ${stats.peak_infected} lieu${stats.peak_infected > 1 ? 'x étaient simultanément affectés' : ' était simultanément affecté'}. Ce chiffre représente le pic de propagation — la phase où l'événement exerçait sa plus grande influence géographique.`}
              />

              <StatCard
                label="Propagations observées"
                value={`${stats.total_transmissions}`}
                color={event.color}
                description={`${stats.total_transmissions} transmission${stats.total_transmissions > 1 ? 's directes ont été enregistrées' : ' directe a été enregistrée'} d'un lieu vers un autre au fil du temps. Chaque transmission représente un lien de diffusion entre deux entités géographiques reliées dans le texte.`}
              />

              <StatCard
                label="Taux de diffusion"
                value={`${((stats.attack_rate ?? 0) * 100).toFixed(0)} %`}
                color={event.color}
                description={`${((stats.attack_rate ?? 0) * 100).toFixed(0)} % des lieux du réseau ont été atteints au total par cet événement. Un taux élevé indique une diffusion large et rapide ; un taux faible signifie que l'événement est resté concentré sur quelques zones.`}
                action={
                  <button
                    onClick={() => { setResult(null); setFrameIdx(0) }}
                    className="mt-auto text-[10px] text-slate-500 hover:text-white transition-all px-2 py-1 rounded border border-white/8 hover:border-white/20">
                    Nouvelle simulation
                  </button>
                }
              />

            </div>
          )}
        </div>

        {/* ── Journal de propagation ─────────────────────────────────────── */}
        {result && (
          <div className="w-52 flex-shrink-0 border-l border-white/8 flex flex-col overflow-hidden">
            <p className="px-3 pt-3 pb-2 text-[11px] font-bold text-white border-b border-white/8 flex-shrink-0">
              Déroulement
            </p>
            <div className="flex-1 overflow-y-auto px-3 py-2 space-y-3">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider mb-1"
                  style={{ color: event.color }}>
                  Origine
                </p>
                {(result.config?.initial_infected_ids as string[] ?? []).map(id => {
                  const node = result.graph.nodes.find(n => n.id === id)
                  return node
                    ? <p key={id} className="text-[11px] text-white font-medium ml-1">{node.name}</p>
                    : null
                })}
              </div>
              {Array.from(cascadeLog.entries())
                .filter(([s]) => s <= frameIdx)
                .map(([s, chains]) => (
                  <div key={s}>
                    <p className="text-[9px] text-slate-500 uppercase tracking-wider font-semibold mb-1">
                      Étape {s + 1}
                    </p>
                    {chains.map((c, i) => (
                      <p key={i} className="text-[11px] text-slate-300 leading-snug mb-1.5 ml-1">
                        <span className="font-semibold text-white">{c.to_name}</span>
                        {' '}<span className="text-slate-500">{event.phrase}</span>{' '}
                        <span className="text-slate-400">{c.from_name}</span>
                      </p>
                    ))}
                  </div>
                ))}
              {cascadeLog.size === 0 && (
                <p className="text-[11px] text-slate-600 italic text-center py-4">
                  Aucune propagation détectée entre les lieux géolocalisés.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Sous-composants ───────────────────────────────────────────────────────────

function CountBadge({ count, color, label }: { count: number; color: string; label: string }) {
  return (
    <div className="rounded-xl px-3 py-1.5 text-center min-w-[52px]"
      style={{ background: color + '20', border: `1px solid ${color}50` }}>
      <p className="text-lg font-bold leading-none" style={{ color }}>{count}</p>
      <p className="text-[9px] text-slate-400 mt-0.5">{label}</p>
    </div>
  )
}

function StatCard({ label, value, color, description, action }: {
  label: string; value: string; color: string; description: string; action?: React.ReactNode
}) {
  return (
    <div className="flex-1 flex flex-col px-4 py-3 border-r border-white/8 last:border-r-0 overflow-y-auto">
      <p className="text-[9px] text-slate-500 uppercase tracking-wider mb-1 flex-shrink-0">{label}</p>
      <p className="text-[22px] font-bold leading-none mb-2 flex-shrink-0" style={{ color }}>{value}</p>
      <p className="text-[11px] text-slate-400 leading-relaxed flex-1">{description}</p>
      {action && <div className="mt-2 flex-shrink-0">{action}</div>}
    </div>
  )
}
