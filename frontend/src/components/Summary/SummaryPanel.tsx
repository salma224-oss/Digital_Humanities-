import { useCallback, useMemo, useState } from 'react'
import type { Entity, Relation } from '@/types'

interface SummaryPanelProps {
  entities: Entity[]
  relations: Relation[]
  sessionId: string
  originalText: string
  onExport: (format: 'pdf' | 'png', type: 'map' | 'timeline' | 'summary') => Promise<void>
}

const TYPE_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  PER: { label: 'Personnages', color: '#3b82f6', bg: '#eff6ff' },
  LOC: { label: 'Lieux',       color: '#22c55e', bg: '#f0fdf4' },
  ORG: { label: 'Organisations', color: '#a855f7', bg: '#faf5ff' },
  EVT: { label: 'Événements',  color: '#ef4444', bg: '#fef2f2' },
  DATE: { label: 'Dates',      color: '#eab308', bg: '#fefce8' },
}

export default function SummaryPanel({
  entities, relations, sessionId, originalText, onExport,
}: SummaryPanelProps) {
  const [summary, setSummary] = useState<string | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [exportLoading, setExportLoading] = useState<string | null>(null)

  // ── Statistics ──────────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const byType: Record<string, number> = {}
    entities.forEach(e => { byType[e.type] = (byType[e.type] || 0) + 1 })
    const geocoded = entities.filter(e => e.latitude != null && e.longitude != null).length
    const withDate = entities.filter(e => e.date).length
    const avgConf = entities.length
      ? entities.reduce((s, e) => s + (e.confidence ?? 0.8), 0) / entities.length
      : 0
    const topEntities = [...entities]
      .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0))
      .slice(0, 8)
    return { byType, geocoded, withDate, avgConf, topEntities }
  }, [entities])

  // ── Mistral summary ─────────────────────────────────────────────────────────
  const fetchSummary = useCallback(async () => {
    if (!originalText.trim()) return
    setSummaryLoading(true)
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000'
      const entityById = Object.fromEntries(entities.map(e => [e.id, e.name]))
      const resp = await fetch(`${apiUrl}/api/v1/analytics/${sessionId}/summarize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          original_text: originalText,
          entities: entities.map(e => ({ name: e.name, type: e.type })),
          relations: relations.map(r => ({
            source_name: r.sourceName || (r.sourceId ? entityById[r.sourceId] : '') || r.sourceId || '',
            target_name: r.targetName || (r.targetId ? entityById[r.targetId] : '') || r.targetId || '',
            relation_type: r.type ?? '',
          })),
        }),
      })
      const data = await resp.json()
      setSummary(data.success ? data.summary : 'Service Mistral non disponible pour le moment.')
    } catch {
      setSummary('Erreur lors de la génération de la synthèse.')
    } finally {
      setSummaryLoading(false)
    }
  }, [sessionId, originalText, entities, relations])

  // ── Export handler ──────────────────────────────────────────────────────────
  const handleExport = async (format: 'pdf' | 'png', type: 'map' | 'timeline' | 'summary') => {
    const key = `${type}-${format}`
    setExportLoading(key)
    try {
      await onExport(format, type)
    } finally {
      setExportLoading(null)
    }
  }

  if (entities.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
        <svg className="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        <p className="text-sm text-slate-500">Analysez un texte pour générer la synthèse</p>
      </div>
    )
  }

  return (
    <div className="p-5 space-y-6 text-white">

      {/* ── Global statistics ───────────────────────────────────────────────── */}
      <section>
        <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
          Statistiques globales
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Entités extraites', value: entities.length, color: '#6366f1' },
            { label: 'Relations détectées', value: relations.length, color: '#22c55e' },
            { label: 'Lieux géocodés', value: stats.geocoded, color: '#3b82f6' },
            { label: 'Confiance moyenne', value: `${Math.round(stats.avgConf * 100)} %`, color: '#f59e0b' },
          ].map(s => (
            <div key={s.label} className="bg-slate-800/60 border border-white/8 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold" style={{ color: s.color }}>{s.value}</p>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── By type ─────────────────────────────────────────────────────────── */}
      <section>
        <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
          Répartition par type
        </h4>
        <div className="space-y-2">
          {Object.entries(TYPE_CONFIG).map(([type, cfg]) => {
            const count = stats.byType[type] || 0
            const pct = entities.length ? (count / entities.length) * 100 : 0
            return (
              <div key={type} className="flex items-center gap-3">
                <span className="w-24 text-[11px] text-slate-400 text-right flex-shrink-0">{cfg.label}</span>
                <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, background: cfg.color }}
                  />
                </div>
                <span className="w-6 text-[11px] text-slate-300 font-semibold flex-shrink-0">{count}</span>
              </div>
            )
          })}
        </div>
      </section>

      {/* ── Top entities ────────────────────────────────────────────────────── */}
      {stats.topEntities.length > 0 && (
        <section>
          <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
            Entités principales (par confiance NER)
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {stats.topEntities.map(e => {
              const cfg = TYPE_CONFIG[e.type]
              return (
                <div
                  key={e.id}
                  className="rounded-lg border px-3 py-2"
                  style={{ borderColor: `${cfg?.color}40`, background: `${cfg?.color}10` }}
                >
                  <p className="text-xs font-semibold text-white truncate">{e.name}</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-[10px]" style={{ color: cfg?.color }}>{cfg?.label}</span>
                    <span className="text-[10px] text-slate-500">
                      {Math.round((e.confidence ?? 0.8) * 100)} %
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* ── Mistral academic summary ─────────────────────────────────────────── */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest">
            Synthèse académique
          </h4>
          {!summary && (
            <button
              onClick={fetchSummary}
              disabled={summaryLoading}
              className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500
                disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center gap-2"
            >
              {summaryLoading ? (
                <>
                  <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Génération…
                </>
              ) : 'Générer avec Mistral'}
            </button>
          )}
          {summary && (
            <button
              onClick={() => { setSummary(null); fetchSummary() }}
              className="text-[11px] text-slate-500 hover:text-slate-300 transition"
            >
              Régénérer
            </button>
          )}
        </div>

        {summary ? (
          <div className="bg-slate-800/40 border border-white/8 rounded-xl p-4">
            <p className="text-[13px] text-slate-200 leading-relaxed whitespace-pre-line">{summary}</p>
            <div className="flex items-center justify-end gap-2 mt-3 pt-3 border-t border-white/8">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-500 flex-shrink-0" />
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">Mistral AI</span>
            </div>
          </div>
        ) : !summaryLoading ? (
          <div className="bg-slate-800/20 border border-dashed border-white/10 rounded-xl p-6 text-center">
            <p className="text-sm text-slate-600">
              Cliquez sur "Générer avec Mistral" pour obtenir une synthèse académique du texte analysé.
            </p>
          </div>
        ) : (
          <div className="bg-slate-800/20 border border-white/8 rounded-xl p-6 text-center">
            <svg className="animate-spin w-5 h-5 text-blue-500 mx-auto mb-2" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <p className="text-sm text-slate-500">Mistral génère la synthèse…</p>
          </div>
        )}
      </section>

      {/* ── Export ──────────────────────────────────────────────────────────── */}
      <section>
        <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
          Exporter l'analyse
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { type: 'summary' as const, label: 'Fiche résumé', desc: 'Entités et relations — PDF', format: 'pdf' as const },
            { type: 'map'     as const, label: 'Carte',        desc: 'Carte des lieux — PNG',     format: 'png' as const },
            { type: 'timeline'as const, label: 'Timeline',     desc: 'Chronologie — PDF',         format: 'pdf' as const },
          ].map(({ type, label, desc, format }) => {
            const key = `${type}-${format}`
            const loading = exportLoading === key
            return (
              <button
                key={key}
                onClick={() => handleExport(format, type)}
                disabled={loading}
                className="flex flex-col items-start gap-1 bg-slate-800/60 hover:bg-slate-700/60
                  border border-white/8 hover:border-white/20 rounded-xl px-4 py-3.5
                  disabled:opacity-50 disabled:cursor-not-allowed transition text-left"
              >
                {loading ? (
                  <svg className="animate-spin w-4 h-4 text-blue-400 mb-1" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4 text-slate-400 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                )}
                <span className="text-sm font-semibold text-slate-200">{label}</span>
                <span className="text-[10px] text-slate-500">{desc}</span>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
