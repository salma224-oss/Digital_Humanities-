/**
 * TimelineView — frise chronologique narrative
 *
 * Affiche uniquement les entités DATE avec :
 *   • année (year_label)
 *   • titre court (dérivé du contexte)
 *   • description (phrase complète du texte source)
 *
 * Pas de filtres. Pas de badges d'entités. Texte pur.
 */

import { useState, useMemo, useEffect, useCallback } from 'react'
import type { Entity } from '@/types'
import {
  extractDatedEntities,
  buildTimelineEvents,
  formatYear,
} from '@/services/timelinePipeline'
import { fetchTimeline, type TimelineEventAPI } from '@/services/timelineApi'

// ── Type interne unifié ───────────────────────────────────────────────────────
interface DisplayEvent {
  yearNum:     number
  year:        string   // "1347" | "49 av. J.-C."
  title:       string
  description: string
  entity?:     Entity
}

interface TimelineViewProps {
  entities:      Entity[]
  relations?:    unknown[]
  originalText?: string
  anomalyIds?:   Set<string>
  onEventClick?: (entity: Entity) => void
}

export default function TimelineView({
  entities,
  originalText,
  onEventClick,
}: TimelineViewProps) {

  const [selectedIdx, setSelectedIdx] = useState<number>(0)

  // ── État backend ─────────────────────────────────────────────────────────
  const [apiEvents,  setApiEvents]  = useState<TimelineEventAPI[] | null>(null)
  const [apiLoading, setApiLoading] = useState(false)
  const [apiError,   setApiError]   = useState<string | null>(null)

  // ── Appel backend quand le texte ou les entités changent ─────────────────
  const callBackend = useCallback(async () => {
    console.log('[TimelineView] callBackend — text length:', originalText?.length ?? 0, '— entities:', entities.length)
    if (!originalText || entities.length === 0) {
      console.warn('[TimelineView] ⚠ Skipping API call — originalText empty or no entities')
      return
    }
    setApiLoading(true)
    setApiError(null)
    try {
      const res = await fetchTimeline(originalText, entities)
      if (res.success && res.events.length > 0) {
        setApiEvents(res.events)
        setApiError(null)
      } else {
        setApiEvents(null)
        // Show the real error so it's visible in the UI
        setApiError(res.error ?? 'Le backend n\'a retourné aucun événement.')
        console.error('[TimelineView] Backend error:', res.error)
      }
    } catch (err) {
      setApiEvents(null)
      setApiError('Impossible de contacter le serveur NLP. Vérifiez que le backend est démarré.')
      console.error('[TimelineView] Network error:', err)
    } finally {
      setApiLoading(false)
    }
  }, [originalText, entities])

  useEffect(() => { callBackend() }, [callBackend])

  // ── Fallback : pipeline client (uniquement entités DATE) ─────────────────
  const datedEntities = useMemo(
    () => extractDatedEntities(entities).filter(e => e.type === 'DATE'),
    [entities],
  )

  const fallbackEvents = useMemo(
    () => buildTimelineEvents(datedEntities),
    [datedEntities],
  )

  // ── Liste finale : backend en priorité, fallback sinon ───────────────────
  const allEvents = useMemo<DisplayEvent[]>(() => {
    if (apiEvents && apiEvents.length > 0) {
      return apiEvents
        .filter(e => e.entity_type === 'DATE')
        .map(e => ({
          yearNum:     e.year,
          year:        e.year_label,
          title:       e.title,
          description: e.description,
        }))
    }
    return fallbackEvents.map(e => ({
      yearNum:     e.yearNum,
      year:        e.year,
      title:       e.title,
      description: e.description,
      entity:      e.entities?.[0],
    }))
  }, [apiEvents, fallbackEvents])

  // ── En-tête ──────────────────────────────────────────────────────────────
  const yearRange = useMemo(() => {
    const nums = allEvents.map(e => e.yearNum)
    if (nums.length === 0) return ''
    const mn = Math.min(...nums), mx = Math.max(...nums)
    return mn === mx ? formatYear(mn) : `${formatYear(mn)} – ${formatYear(mx)}`
  }, [allEvents])

  const mainTitle = useMemo(() => {
    const per = entities.find(e => e.type === 'PER' && (e.confidence ?? 0) > 0.6)
    const evt = entities.find(e => e.type === 'EVT' && (e.confidence ?? 0) > 0.6)
    return per?.name || evt?.name || 'Chronologie'
  }, [entities])

  const usingBackend = !!(apiEvents && apiEvents.length > 0)

  // ── État vide ────────────────────────────────────────────────────────────
  if (!apiLoading && allEvents.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-slate-500 bg-slate-900 rounded-xl">
        <svg className="w-14 h-14 mb-3 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p className="font-semibold">Aucune date extraite</p>
        <p className="text-sm mt-1 text-slate-600">Le texte ne contient pas de dates identifiables</p>
        {apiError && (
          <p className="text-xs mt-2 text-red-500/70 max-w-xs text-center">{apiError}</p>
        )}
      </div>
    )
  }

  // ── Rendu principal ──────────────────────────────────────────────────────
  return (
    <div
      className="h-full flex flex-col overflow-hidden rounded-xl"
      style={{ background: '#0a1628', border: '1px solid rgba(34,211,238,0.10)' }}
    >

      {/* ── En-tête ──────────────────────────────────────────────────── */}
      <div className="flex-shrink-0 px-6 pt-5 pb-4"
        style={{ borderBottom: '1px solid rgba(34,211,238,0.12)' }}>
        <div className="flex items-center justify-between mb-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.25em]"
            style={{ color: '#0e7490' }}>
            Frise Chronologique
          </p>
          {apiLoading ? (
            <span className="flex items-center gap-1.5 text-[9px] text-slate-500">
              <span className="w-2 h-2 rounded-full bg-cyan-700 animate-pulse" />
              Génération…
            </span>
          ) : usingBackend ? (
            <span className="text-[9px] px-2 py-0.5 rounded-full"
              style={{ background: 'rgba(34,211,238,0.10)', color: '#22d3ee' }}>
              Texte source
            </span>
          ) : (
            <span className="text-[9px] px-2 py-0.5 rounded-full text-slate-600"
              style={{ background: 'rgba(255,255,255,0.03)' }}>
              Pipeline local
              {apiError && <span className="ml-1 text-red-500/60" title={apiError}>⚠</span>}
            </span>
          )}
        </div>

        <h2 className="text-[20px] font-bold leading-tight" style={{ color: '#f0f9ff' }}>
          {mainTitle}
          {yearRange && (
            <span className="text-[14px] font-normal ml-2" style={{ color: '#22d3ee' }}>
              — {yearRange}
            </span>
          )}
        </h2>

        <p className="text-[11px] mt-1" style={{ color: '#475569' }}>
          {allEvents.length} événement{allEvents.length !== 1 ? 's' : ''} détecté{allEvents.length !== 1 ? 's' : ''}
        </p>

        {/* Erreur backend visible — aide au diagnostic */}
        {!apiLoading && !usingBackend && apiError && (
          <div className="mt-2 px-3 py-2 rounded-lg text-[11px] leading-snug"
            style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.20)', color: '#fca5a5' }}>
            <span className="font-semibold">Backend non disponible : </span>{apiError}
          </div>
        )}
      </div>

      {/* ── Chargement ───────────────────────────────────────────────── */}
      {apiLoading && allEvents.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-500">
          <div className="w-8 h-8 rounded-full border-2 border-cyan-700 border-t-cyan-400 animate-spin" />
          <span className="text-sm">Extraction des événements…</span>
        </div>
      )}

      {/* ── Frise verticale ──────────────────────────────────────────── */}
      {allEvents.length > 0 && (
        <div className="flex-1 overflow-y-auto px-6 pt-6 pb-10">
          <div className="relative">

            {/* Ligne verticale */}
            <div className="absolute top-2 bottom-2 w-[2px] pointer-events-none"
              style={{
                left: '11px',
                background: 'linear-gradient(180deg,transparent,#0e7490 6%,#22d3ee 50%,#0e7490 94%,transparent)',
              }} />

            {allEvents.map((ev, i) => {
              const isActive = selectedIdx === i
              return (
                <div key={`${ev.yearNum}-${i}`}
                  className="relative flex gap-5 mb-2 cursor-pointer"
                  onClick={() => {
                    setSelectedIdx(i)
                    if (ev.entity) onEventClick?.(ev.entity)
                  }}>

                  {/* Point de la frise */}
                  <div className="flex-shrink-0 w-6 flex justify-center pt-[14px]">
                    <div className="w-[14px] h-[14px] rounded-full transition-all duration-300"
                      style={{
                        background: isActive ? '#22d3ee' : '#0a1628',
                        border:     `2px solid ${isActive ? '#22d3ee' : '#0e7490'}`,
                        boxShadow:  isActive ? '0 0 12px rgba(34,211,238,0.55)' : 'none',
                      }} />
                  </div>

                  {/* Carte événement : année / titre / description */}
                  <div className="flex-1 mb-6 p-5 rounded-xl transition-all duration-200"
                    style={{
                      background: isActive ? 'rgba(34,211,238,0.08)' : 'rgba(255,255,255,0.02)',
                      border: `1px solid ${isActive ? 'rgba(34,211,238,0.30)' : 'rgba(34,211,238,0.07)'}`,
                    }}>

                    {/* Année */}
                    <p className="text-[11px] font-bold tracking-[0.2em] uppercase mb-1"
                      style={{ color: '#22d3ee' }}>
                      {ev.year}
                    </p>

                    {/* Titre */}
                    <p className="text-[15px] font-semibold mb-3 leading-snug"
                      style={{ color: '#f0f9ff' }}>
                      {ev.title}
                    </p>

                    {/* Séparateur */}
                    <div className="mb-3 h-px"
                      style={{ background: 'linear-gradient(90deg,rgba(34,211,238,0.25),transparent)' }} />

                    {/* Description — plusieurs phrases possibles */}
                    <p className="text-[13px] leading-relaxed"
                      style={{ color: '#94a3b8', whiteSpace: 'pre-line' }}>
                      {ev.description}
                    </p>

                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
