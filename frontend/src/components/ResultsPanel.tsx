import { useMemo, useState } from 'react'
import type { Entity, Relation } from '@/types'

interface ResultsPanelProps {
  entities: Entity[]
  relations: Relation[]
  sessionId: string | null
  isProcessing: boolean
  sourceText?: string
}

const TYPE_CONFIG: Record<string, { label: string; color: string; dot: string }> = {
  PER:  { label: 'Personne',      color: '#3b82f6', dot: 'bg-blue-400'   },
  LOC:  { label: 'Lieu',          color: '#22c55e', dot: 'bg-emerald-400' },
  ORG:  { label: 'Organisation',  color: '#a855f7', dot: 'bg-purple-400'  },
  EVT:  { label: 'Événement',     color: '#ef4444', dot: 'bg-red-400'     },
  DATE: { label: 'Date',          color: '#eab308', dot: 'bg-yellow-400'  },
}

type FilterType = 'ALL' | 'PER' | 'LOC' | 'ORG' | 'EVT' | 'DATE'

export default function ResultsPanel({
  entities,
  relations,
  sessionId,
  isProcessing,
  sourceText,
}: ResultsPanelProps) {
  const [filter, setFilter] = useState<FilterType>('ALL')
  const [showAll, setShowAll] = useState(false)
  const [sourceExpanded, setSourceExpanded] = useState(false)

  const entityCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    entities.forEach((e) => { counts[e.type] = (counts[e.type] || 0) + 1 })
    return counts
  }, [entities])

  const geocodedCount = useMemo(
    () => entities.filter((e) => e.latitude != null && e.longitude != null).length,
    [entities]
  )

  const entityNameMap = useMemo(() => {
    const m: Record<string, string> = {}
    entities.forEach(e => { m[e.id] = e.name })
    return m
  }, [entities])

  const avgConfidence = useMemo(() => {
    if (!entities.length) return 0
    return entities.reduce((s, e) => s + (e.confidence ?? 0.8), 0) / entities.length
  }, [entities])

  const filtered = useMemo(
    () => filter === 'ALL' ? entities : entities.filter(e => e.type === filter),
    [entities, filter]
  )

  const displayed = showAll ? filtered : filtered.slice(0, 12)

  if (isProcessing) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
        <svg className="animate-spin h-8 w-8 text-cyan-500" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
        <p className="text-slate-400 text-sm">Extraction NER, relations et géocodage…</p>
      </div>
    )
  }

  if (entities.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
        <svg className="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p className="text-sm text-slate-500">Aucun résultat — analysez un texte pour commencer.</p>
      </div>
    )
  }

  const sourcePreviewLimit = 600
  const hasLongSource = (sourceText?.length ?? 0) > sourcePreviewLimit
  const displayedSource = sourceText
    ? (sourceExpanded || !hasLongSource ? sourceText : sourceText.slice(0, sourcePreviewLimit) + '…')
    : ''

  return (
    <div className="p-5 space-y-5 text-white">

      {/* ── Source text (helps students situate the analysis) ─────────────── */}
      {sourceText && sourceText.trim().length > 0 && (
        <div className="bg-slate-800/40 border border-cyan-500/20 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold text-cyan-400 uppercase tracking-widest flex items-center gap-1.5">
              <span>📄</span> Texte source analysé
            </h4>
            <span className="text-[10px] text-slate-500">
              {sourceText.length.toLocaleString('fr-FR')} caractères
            </span>
          </div>
          <p className="text-[13px] text-slate-300 leading-relaxed whitespace-pre-wrap font-serif">
            {displayedSource}
          </p>
          {hasLongSource && (
            <button
              onClick={() => setSourceExpanded((v) => !v)}
              className="mt-2 text-[11px] text-cyan-400 hover:text-cyan-300 transition font-medium"
            >
              {sourceExpanded ? '↑ Réduire le texte' : '↓ Afficher le texte complet'}
            </button>
          )}
          <p className="text-[10px] text-slate-500 mt-2 italic">
            C'est le document à partir duquel l'IA a extrait les entités et relations ci-dessous.
          </p>
        </div>
      )}

      {/* ── Summary stats ──────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Entités extraites',   value: entities.length,                     color: '#6366f1' },
          { label: 'Relations détectées', value: relations.length,                    color: '#22c55e' },
          { label: 'Lieux géocodés',      value: geocodedCount,                       color: '#3b82f6' },
          { label: 'Confiance moyenne',   value: `${Math.round(avgConfidence * 100)} %`, color: '#f59e0b' },
        ].map(s => (
          <div key={s.label}
            className="bg-slate-800/60 border border-white/8 rounded-xl p-4 text-center">
            <p className="text-2xl font-bold" style={{ color: s.color }}>{s.value}</p>
            <p className="text-[11px] text-slate-400 mt-1 leading-snug">{s.label}</p>
          </div>
        ))}
      </div>

      {/* ── Type distribution ──────────────────────────────────────────────── */}
      <div className="bg-slate-800/60 border border-white/8 rounded-xl p-4">
        <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
          Répartition par type
        </h4>
        <div className="space-y-2">
          {Object.entries(TYPE_CONFIG).map(([type, cfg]) => {
            const count = entityCounts[type] || 0
            const pct = entities.length ? (count / entities.length) * 100 : 0
            return (
              <div key={type} className="flex items-center gap-3">
                <span className="w-24 text-[11px] text-slate-400 text-right flex-shrink-0">{cfg.label}</span>
                <div className="flex-1 h-2 bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, background: cfg.color }}
                  />
                </div>
                <span className="w-6 text-[11px] text-slate-300 font-semibold flex-shrink-0 text-right">
                  {count}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {/* ── Filter chips ───────────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-2">
        {(['ALL', 'PER', 'LOC', 'ORG', 'EVT', 'DATE'] as FilterType[]).map(t => {
          const cfg = t === 'ALL' ? null : TYPE_CONFIG[t]
          const count = t === 'ALL' ? entities.length : (entityCounts[t] || 0)
          const active = filter === t
          return (
            <button
              key={t}
              onClick={() => { setFilter(t); setShowAll(false) }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                active
                  ? 'border-white/30 text-white bg-white/10'
                  : 'border-white/8 text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              {cfg && (
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ background: cfg.color }}
                />
              )}
              {t === 'ALL' ? 'Tout' : cfg?.label}
              <span className={`ml-0.5 ${active ? 'text-slate-300' : 'text-slate-600'}`}>
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {/* ── Entity list ────────────────────────────────────────────────────── */}
      <div className="space-y-2">
        {displayed.map((entity) => {
          const cfg = TYPE_CONFIG[entity.type] || { label: entity.type, color: '#6b7280', dot: 'bg-slate-400' }
          const conf = Math.round((entity.confidence ?? 0.8) * 100)
          return (
            <div
              key={entity.id}
              className="flex items-start gap-3 bg-slate-800/40 border border-white/6 rounded-xl px-4 py-3
                hover:border-white/15 hover:bg-slate-800/60 transition"
            >
              <span
                className="mt-1 w-2.5 h-2.5 rounded-full flex-shrink-0"
                style={{ background: cfg.color }}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-slate-100 truncate">{entity.name}</span>
                  <span
                    className="text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wide"
                    style={{ color: cfg.color, background: `${cfg.color}18` }}
                  >
                    {cfg.label}
                  </span>
                  {entity.latitude != null && (
                    <span className="text-[10px] text-emerald-500">Géocodé</span>
                  )}
                </div>
                {entity.context && (
                  <p className="text-[11px] text-slate-500 mt-1 leading-snug line-clamp-2">
                    {entity.context}
                  </p>
                )}
              </div>
              <div className="flex flex-col items-end gap-1 flex-shrink-0">
                <span className="text-[11px] font-semibold text-slate-300">{conf} %</span>
                <div className="w-12 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${conf}%`,
                      background: conf >= 80 ? '#22c55e' : conf >= 60 ? '#f59e0b' : '#ef4444',
                    }}
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Show more / less */}
      {filtered.length > 12 && (
        <button
          onClick={() => setShowAll(v => !v)}
          className="w-full py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white
            border border-white/8 hover:border-white/20 hover:bg-white/5 transition"
        >
          {showAll ? 'Afficher moins' : `Afficher les ${filtered.length - 12} entités restantes`}
        </button>
      )}

      {/* ── Relations ──────────────────────────────────────────────────────── */}
      {relations.length > 0 && (
        <div className="bg-slate-800/60 border border-white/8 rounded-xl p-4">
          <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
            Relations extraites ({relations.length})
          </h4>
          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {relations.map((rel) => (
              <div
                key={rel.id}
                className="flex items-center gap-2 text-xs border border-white/6 rounded-lg px-3 py-2"
              >
                <span className="text-slate-200 font-medium truncate flex-1">{rel.sourceName || (rel.sourceId ? entityNameMap[rel.sourceId] : '') || rel.sourceId || '?'}</span>
                <span className="text-[10px] text-slate-500 bg-slate-700 px-2 py-0.5 rounded-full whitespace-nowrap flex-shrink-0">
                  {rel.type}
                </span>
                <span className="text-slate-200 font-medium truncate flex-1 text-right">{rel.targetName || (rel.targetId ? entityNameMap[rel.targetId] : '') || rel.targetId || '?'}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Session ID */}
      {sessionId && (
        <p className="text-[10px] text-slate-700 text-right font-mono">
          Session : {sessionId.slice(0, 12)}…
        </p>
      )}
    </div>
  )
}
