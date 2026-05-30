import { useMemo, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { api } from '@/services/api'
import type { Entity } from '@/types'

// ── Types ──────────────────────────────────────────────────────────────────────

interface Consequence {
  type: string
  description: string
  magnitude: 'faible' | 'modere' | 'eleve' | 'majeur'
  estimation_quantitative?: string
  affected_entities?: string[]
}

interface TimelineEvent {
  year?: string
  original_event: string
  modified_outcome: string
  confidence: 'eleve' | 'modere' | 'faible'
  impact: 'positif' | 'negatif' | 'neutre'
}

interface CausalStep {
  step: number
  description: string
}

interface ImpactedEntity {
  name: string
  impact_type: 'supprime' | 'modifie' | 'emergerait'
  description: string
}

interface SimulationResult {
  success?: boolean
  hypothesis: string
  consequences: Consequence[]
  timelineModified: TimelineEvent[]
  causalChains: CausalStep[]
  impactedEntities: ImpactedEntity[]
  reasoning: string
  uncertainties: string[]
  processingTime?: number
}

interface WhatIfPanelProps {
  sessionId: string
  entities: Entity[]
  onSimulationComplete?: (result: SimulationResult) => void
  readOnly?: boolean
}

// ── Constants ──────────────────────────────────────────────────────────────────

const MAGNITUDE_CONFIG = {
  faible:  { label: 'Faible',   color: '#16a34a', bg: '#f0fdf4', bar: 25 },
  modere:  { label: 'Modéré',   color: '#ca8a04', bg: '#fefce8', bar: 50 },
  eleve:   { label: 'Élevé',    color: '#ea580c', bg: '#fff7ed', bar: 75 },
  majeur:  { label: 'Majeur',   color: '#dc2626', bg: '#fef2f2', bar: 100 },
}

const IMPACT_CONFIG = {
  positif: { label: 'Positif', color: '#15803d', bg: '#dcfce7', border: '#86efac' },
  negatif: { label: 'Négatif', color: '#b91c1c', bg: '#fee2e2', border: '#fca5a5' },
  neutre:  { label: 'Neutre',  color: '#6b7280', bg: '#f9fafb', border: '#e5e7eb' },
}

const ENTITY_IMPACT_CONFIG = {
  supprime:   { label: 'Supprimé',  color: '#dc2626', bg: '#fef2f2', border: '#fca5a5', dot: '#ef4444' },
  modifie:    { label: 'Modifié',   color: '#b45309', bg: '#fffbeb', border: '#fcd34d', dot: '#f59e0b' },
  emergerait: { label: 'Émergent', color: '#1d4ed8', bg: '#eff6ff', border: '#93c5fd', dot: '#3b82f6' },
}

const CONFIDENCE_CONFIG = {
  eleve:  { label: 'Élevée',  color: '#16a34a' },
  modere: { label: 'Modérée', color: '#ca8a04' },
  faible: { label: 'Faible',  color: '#9ca3af' },
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
      {children}
    </h4>
  )
}

function Divider() {
  return <div className="border-t border-white/8 my-5" />
}

function EmptyPanel({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
      <svg className="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
          d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9 5h.01M12 8v4" />
      </svg>
      <p className="text-sm text-slate-500">{message}</p>
    </div>
  )
}

// Parallel timeline — real (left) | alternative (right)
function ParallelTimeline({
  events,
  entities,
}: {
  events: TimelineEvent[]
  entities: Entity[]
}) {
  const realEvents = useMemo(() => {
    const dated = entities
      .filter(e => e.date)
      .sort((a, b) => (a.date! < b.date! ? -1 : 1))
      .slice(0, Math.max(events.length, 4))
    return dated
  }, [entities, events])

  const rows = Math.max(realEvents.length, events.length)

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[480px]">
        {/* Header */}
        <div className="grid grid-cols-[1fr_2px_1fr] gap-0 mb-3">
          <div className="text-center">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
              Scénario réel
            </span>
          </div>
          <div />
          <div className="text-center">
            <span className="text-[10px] font-semibold text-blue-400 uppercase tracking-wider">
              Scénario alternatif
            </span>
          </div>
        </div>

        {/* Timeline rows */}
        <div className="relative">
          {/* Central axis */}
          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/10 -translate-x-1/2" />

          {Array.from({ length: rows }).map((_, i) => {
            const real = realEvents[i]
            const alt = events[i]
            const impCfg = alt ? IMPACT_CONFIG[alt.impact] || IMPACT_CONFIG.neutre : null
            const confCfg = alt ? CONFIDENCE_CONFIG[alt.confidence] || CONFIDENCE_CONFIG.faible : null

            return (
              <div key={i} className="grid grid-cols-[1fr_24px_1fr] gap-0 mb-3 items-start">
                {/* Real side */}
                <div className="pr-3">
                  {real ? (
                    <div className="bg-slate-800/60 border border-white/8 rounded-lg p-3 text-right">
                      {real.date && (
                        <p className="text-[10px] text-slate-500 font-mono mb-1">{real.date}</p>
                      )}
                      <p className="text-xs text-slate-200 font-medium leading-snug">{real.name}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5 capitalize">{real.type}</p>
                    </div>
                  ) : (
                    <div className="h-12 rounded-lg border border-dashed border-white/8" />
                  )}
                </div>

                {/* Node on axis */}
                <div className="flex flex-col items-center justify-start pt-3 gap-1">
                  <div className={`w-3 h-3 rounded-full border-2 ${
                    alt
                      ? alt.impact === 'positif' ? 'bg-green-500 border-green-400'
                      : alt.impact === 'negatif' ? 'bg-red-500 border-red-400'
                      : 'bg-slate-500 border-slate-400'
                      : 'bg-slate-700 border-slate-600'
                  }`} />
                  {i < rows - 1 && <div className="w-px flex-1 bg-white/10" style={{ minHeight: 16 }} />}
                </div>

                {/* Alternative side */}
                <div className="pl-3">
                  {alt ? (
                    <div
                      className="rounded-lg p-3 border"
                      style={{
                        background: impCfg!.bg,
                        borderColor: impCfg!.border,
                      }}
                    >
                      {alt.year && (
                        <p className="text-[10px] font-mono mb-1" style={{ color: impCfg!.color }}>
                          {alt.year}
                        </p>
                      )}
                      <p className="text-xs font-medium leading-snug" style={{ color: impCfg!.color }}>
                        {alt.modified_outcome}
                      </p>
                      <div className="flex items-center gap-2 mt-1.5">
                        <span
                          className="text-[9px] font-semibold px-1.5 py-0.5 rounded"
                          style={{ background: `${impCfg!.color}20`, color: impCfg!.color }}
                        >
                          {impCfg!.label}
                        </span>
                        {confCfg && (
                          <span className="text-[9px]" style={{ color: confCfg.color }}>
                            Confiance {confCfg.label}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="h-12 rounded-lg border border-dashed border-white/8" />
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// Causal chain — horizontal steps
function CausalChain({ steps }: { steps: CausalStep[] }) {
  if (!steps.length) return null
  return (
    <div className="flex flex-wrap gap-0 items-start">
      {steps.map((step, i) => (
        <div key={i} className="flex items-start gap-0">
          <div className="flex flex-col items-center">
            <div className="flex items-center gap-2 bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2.5 max-w-[180px]">
              <span className="flex-shrink-0 w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center">
                {step.step}
              </span>
              <p className="text-[11px] text-slate-300 leading-snug">{step.description}</p>
            </div>
          </div>
          {i < steps.length - 1 && (
            <div className="flex items-center self-center px-1 text-slate-600">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

// Impacted entities grid
function ImpactedEntitiesGrid({ items }: { items: ImpactedEntity[] }) {
  if (!items.length) return null
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {items.map((item, i) => {
        const cfg = ENTITY_IMPACT_CONFIG[item.impact_type] || ENTITY_IMPACT_CONFIG.modifie
        return (
          <div
            key={i}
            className="rounded-lg border p-3"
            style={{ background: cfg.bg, borderColor: cfg.border }}
          >
            <div className="flex items-start gap-2">
              <span
                className="mt-0.5 flex-shrink-0 w-2 h-2 rounded-full"
                style={{ background: cfg.dot }}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-xs font-semibold leading-tight" style={{ color: cfg.color }}>
                    {item.name}
                  </p>
                  <span
                    className="text-[9px] font-semibold px-1.5 py-0.5 rounded border"
                    style={{ color: cfg.color, borderColor: cfg.border, background: '#fff' }}
                  >
                    {cfg.label}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">{item.description}</p>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// Consequences list
function ConsequencesList({ items }: { items: Consequence[] }) {
  return (
    <div className="space-y-2">
      {items.map((item, i) => {
        const mag = MAGNITUDE_CONFIG[item.magnitude] || MAGNITUDE_CONFIG.modere
        return (
          <div
            key={i}
            className="rounded-lg border p-3"
            style={{ background: mag.bg, borderColor: `${mag.color}40` }}
          >
            <div className="flex items-start justify-between gap-3 mb-2">
              <p className="text-xs text-slate-700 font-medium leading-snug flex-1">
                {item.description}
              </p>
              <span
                className="flex-shrink-0 text-[9px] font-bold px-2 py-0.5 rounded uppercase tracking-wide"
                style={{ background: mag.color, color: '#fff' }}
              >
                {mag.label}
              </span>
            </div>

            {/* Magnitude bar */}
            <div className="h-1 bg-black/10 rounded-full overflow-hidden mb-2">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${mag.bar}%`, background: mag.color }}
              />
            </div>

            <div className="flex flex-wrap gap-3 text-[10px] text-slate-500">
              {item.estimation_quantitative && item.estimation_quantitative !== 'N/A' && (
                <span>Estimation : {item.estimation_quantitative}</span>
              )}
              {item.type && (
                <span className="capitalize">Type : {item.type}</span>
              )}
            </div>

            {item.affected_entities && item.affected_entities.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {item.affected_entities.map(e => (
                  <span
                    key={e}
                    className="text-[9px] px-1.5 py-0.5 rounded bg-black/8 text-slate-600"
                  >
                    {e}
                  </span>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

// ── Main component ─────────────────────────────────────────────────────────────

export default function WhatIfPanel({ sessionId, entities, onSimulationComplete, readOnly = false }: WhatIfPanelProps) {
  const [hypothesis, setHypothesis] = useState('')
  const [result, setResult] = useState<SimulationResult | null>(null)
  const [reasoningOpen, setReasoningOpen] = useState(false)

  const exampleHypotheses = useMemo(() => {
    const fromEntities = entities
      .filter(e => e.type === 'EVT' || e.type === 'PER')
      .slice(0, 2)
      .map(e =>
        e.type === 'EVT'
          ? `Et si ${e.name} n'avait pas eu lieu ?`
          : `Et si ${e.name} avait pris une décision différente ?`
      )
    return [
      "Et si la Peste Noire n'avait pas atteint l'Europe ?",
      "Et si Napoléon avait gagné à Waterloo ?",
      ...fromEntities,
    ].slice(0, 4)
  }, [entities])

  const simulationMutation = useMutation({
    mutationFn: (h: string) =>
      api.whatif({ sessionId, hypothesis: h }) as unknown as Promise<SimulationResult>,
    onSuccess: (data) => {
      setResult(data)
      onSimulationComplete?.(data)
      if (data.success === false) {
        toast.error(data.reasoning || 'Service Mistral non disponible')
      } else {
        toast.success('Simulation terminée')
      }
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      toast.error(msg || 'Erreur lors de la simulation')
    },
  })

  const handleSimulate = () => {
    if (!hypothesis.trim()) {
      toast.error('Formulez une hypothèse contrefactuelle')
      return
    }
    simulationMutation.mutate(hypothesis.trim())
  }

  if (entities.length === 0) {
    return <EmptyPanel message="Analysez un texte pour utiliser le moteur de simulation" />
  }

  const normalizeTimeline = (raw: unknown[]): TimelineEvent[] =>
    raw.map((r: any) => ({
      year: r.year || r.new_date || '',
      original_event: r.original_event || '',
      modified_outcome: r.modified_outcome || r.description || '',
      confidence: r.confidence || 'modere',
      impact: r.impact || 'neutre',
    }))

  const normalizeCausalChains = (raw: unknown[]): CausalStep[] =>
    raw.map((r: any, i) =>
      typeof r === 'string'
        ? { step: i + 1, description: r }
        : { step: r.step ?? i + 1, description: r.description || String(r) }
    )

  const normalizeImpactedEntities = (raw: unknown[]): ImpactedEntity[] =>
    raw.map((r: any) => ({
      name: r.name || '',
      impact_type: r.impact_type || 'modifie',
      description: r.description || '',
    }))

  if (readOnly && !result) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-center p-6">
        <svg className="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9 5h.01M12 8v4" />
        </svg>
        <p className="text-sm text-slate-400 font-medium">Simulation contrefactuelle — vue professeur</p>
        <p className="text-xs text-slate-500 max-w-xs">
          Les hypothèses « Et si… » sont lancées par votre professeur. Les résultats apparaîtront ici dès qu'il en partagera une.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-0 text-white">

      {/* ── Input section ─────────────────────────────────────────────────── */}
      {!readOnly && (
      <div className="bg-slate-900/50 border border-white/8 rounded-xl p-5 mb-5">
        <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
          Hypothèse contrefactuelle
        </label>
        <textarea
          value={hypothesis}
          onChange={e => setHypothesis(e.target.value)}
          placeholder="Ex. : Et si la Peste Noire n'avait pas atteint l'Europe ?"
          rows={3}
          className="w-full bg-slate-800/60 border border-white/10 rounded-lg px-4 py-3 text-sm text-slate-100
            placeholder:text-slate-600 resize-none focus:outline-none focus:border-blue-500/50
            focus:ring-1 focus:ring-blue-500/30 transition"
        />

        {/* Example chips */}
        <div className="flex flex-wrap gap-2 mt-3">
          {exampleHypotheses.map(ex => (
            <button
              key={ex}
              onClick={() => setHypothesis(ex)}
              className="text-[11px] text-slate-400 bg-slate-800 hover:bg-slate-700 border border-white/8
                hover:border-white/20 px-3 py-1.5 rounded-full transition max-w-[260px] text-left truncate"
            >
              {ex}
            </button>
          ))}
        </div>

        <button
          onClick={handleSimulate}
          disabled={simulationMutation.isPending}
          className="mt-4 w-full py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-500
            disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
        >
          {simulationMutation.isPending ? (
            <>
              <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Simulation en cours…
            </>
          ) : (
            'Lancer la simulation'
          )}
        </button>
      </div>
      )}

      {/* ── Results ───────────────────────────────────────────────────────── */}
      {result && (() => {
        const timeline = normalizeTimeline(
          Array.isArray(result.timelineModified) ? result.timelineModified : []
        )
        const causal = normalizeCausalChains(
          Array.isArray(result.causalChains) ? result.causalChains : []
        )
        const impacted = normalizeImpactedEntities(
          Array.isArray(result.impactedEntities) ? result.impactedEntities : []
        )
        const consequences: Consequence[] = Array.isArray(result.consequences)
          ? result.consequences as Consequence[]
          : []

        return (
          <div className="bg-slate-900/50 border border-white/8 rounded-xl p-5 space-y-0">

            {/* Hypothesis recap */}
            <div className="bg-blue-950/40 border border-blue-800/40 rounded-lg px-4 py-3 mb-5">
              <p className="text-[10px] font-semibold text-blue-400 uppercase tracking-wider mb-1">
                Hypothèse simulée
              </p>
              <p className="text-sm text-blue-100 italic leading-snug">« {result.hypothesis} »</p>
            </div>

            {/* Parallel timeline */}
            {timeline.length > 0 && (
              <>
                <SectionTitle>Frise temporelle comparative</SectionTitle>
                <ParallelTimeline events={timeline} entities={entities} />
                <Divider />
              </>
            )}

            {/* Impacted entities */}
            {impacted.length > 0 && (
              <>
                <SectionTitle>Entités du graphe impactées</SectionTitle>
                <div className="flex gap-4 mb-3 flex-wrap">
                  {(['supprime', 'modifie', 'emergerait'] as const).map(k => {
                    const count = impacted.filter(e => e.impact_type === k).length
                    if (!count) return null
                    const cfg = ENTITY_IMPACT_CONFIG[k]
                    return (
                      <div key={k} className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full" style={{ background: cfg.dot }} />
                        <span className="text-[11px] text-slate-400">
                          {cfg.label} <strong className="text-slate-200">{count}</strong>
                        </span>
                      </div>
                    )
                  })}
                </div>
                <ImpactedEntitiesGrid items={impacted} />
                <Divider />
              </>
            )}

            {/* Causal chain */}
            {causal.length > 0 && (
              <>
                <SectionTitle>Chaîne causale</SectionTitle>
                <div className="overflow-x-auto pb-1">
                  <CausalChain steps={causal} />
                </div>
                <Divider />
              </>
            )}

            {/* Consequences */}
            {consequences.length > 0 && (
              <>
                <SectionTitle>Conséquences ({consequences.length})</SectionTitle>
                <ConsequencesList items={consequences} />
                <Divider />
              </>
            )}

            {/* Uncertainties */}
            {result.uncertainties && result.uncertainties.length > 0 && (
              <>
                <SectionTitle>Incertitudes historiographiques</SectionTitle>
                <ul className="space-y-1.5">
                  {result.uncertainties.map((u, i) => (
                    <li key={i} className="flex items-start gap-2 text-[11px] text-slate-400">
                      <span className="mt-1 w-1.5 h-1.5 rounded-full bg-slate-600 flex-shrink-0" />
                      {u}
                    </li>
                  ))}
                </ul>
                <Divider />
              </>
            )}

            {/* Reasoning — collapsible */}
            {result.reasoning && (
              <>
                <button
                  onClick={() => setReasoningOpen(o => !o)}
                  className="flex items-center gap-2 text-[11px] font-semibold text-slate-400 hover:text-slate-200
                    uppercase tracking-wider transition mb-2"
                >
                  <svg
                    className={`w-3.5 h-3.5 transition-transform ${reasoningOpen ? 'rotate-90' : ''}`}
                    viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                  >
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                  Raisonnement méthodologique
                </button>
                {reasoningOpen && (
                  <div className="bg-slate-800/40 border border-white/8 rounded-lg px-4 py-3">
                    <p className="text-[12px] text-slate-300 leading-relaxed whitespace-pre-line">
                      {result.reasoning}
                    </p>
                  </div>
                )}
              </>
            )}

            {/* Processing time */}
            {result.processingTime && (
              <p className="text-[10px] text-slate-600 text-right mt-3">
                Simulé en {result.processingTime.toFixed(2)} s · Mistral AI
              </p>
            )}
          </div>
        )
      })()}

      {/* Idle state */}
      {!result && !simulationMutation.isPending && (
        <div className="text-center py-10 text-slate-600">
          <p className="text-sm">Formulez une hypothèse et lancez la simulation.</p>
        </div>
      )}
    </div>
  )
}
