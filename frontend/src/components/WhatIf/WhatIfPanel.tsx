import { useMemo, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { api } from '@/services/api'
import type { Entity } from '@/types'

// ── Types ──────────────────────────────────────────────────────────────────────

interface Consequence {
  type:              string
  description:       string
  nature?:           string                          // toujours "hypothese"
  uncertainty:       'faible' | 'moyen' | 'eleve'   // nouveau champ
  magnitude?:        string                          // ancien champ ignoré
  affected_entities?: string[]
}

interface CausalStep {
  step:        number
  description: string
}

interface ImpactedEntity {
  name:        string
  impact_type: 'supprime' | 'modifie' | 'emergerait'
  description: string
}

interface SimulationResult {
  success?:          boolean
  hypothesis:        string
  consequences:      Consequence[]
  causalChains:      CausalStep[]
  impactedEntities:  ImpactedEntity[]
  reasoning:         string
  uncertainties:     string[]
  processingTime?:   number
}

interface WhatIfPanelProps {
  sessionId:              string
  entities:               Entity[]
  onSimulationComplete?:  (result: SimulationResult) => void
  readOnly?:              boolean
}

// ── Niveaux d'incertitude ──────────────────────────────────────────────────────

const UNCERTAINTY_CONFIG = {
  faible: {
    label:  'Incertitude faible',
    hint:   'Logique causale directe, peu de facteurs perturbateurs',
    color:  '#16a34a',
    bg:     'rgba(22,163,74,0.10)',
    border: 'rgba(22,163,74,0.30)',
    dot:    '#4ade80',
  },
  moyen: {
    label:  'Incertitude moyenne',
    hint:   'Plusieurs chemins causaux possibles',
    color:  '#ca8a04',
    bg:     'rgba(202,138,4,0.10)',
    border: 'rgba(202,138,4,0.30)',
    dot:    '#facc15',
  },
  eleve: {
    label:  'Incertitude élevée',
    hint:   'Très spéculatif, nombreuses variables inconnues',
    color:  '#dc2626',
    bg:     'rgba(220,38,38,0.10)',
    border: 'rgba(220,38,38,0.30)',
    dot:    '#f87171',
  },
}

const ENTITY_IMPACT_CONFIG = {
  supprime:   { label: 'Aurait disparu',   dot: '#ef4444', border: 'rgba(239,68,68,0.30)',   bg: 'rgba(239,68,68,0.08)'   },
  modifie:    { label: 'Aurait été modifié', dot: '#f59e0b', border: 'rgba(245,158,11,0.30)', bg: 'rgba(245,158,11,0.08)'  },
  emergerait: { label: 'Aurait pu émerger', dot: '#3b82f6', border: 'rgba(59,130,246,0.30)', bg: 'rgba(59,130,246,0.08)'  },
}

// ── Sous-composants ────────────────────────────────────────────────────────────

function SectionTitle({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <h4 className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">
      {icon}
      {children}
    </h4>
  )
}

function Divider() {
  return <div className="border-t border-white/8 my-5" />
}

function HypothesisWarning() {
  return (
    <div className="flex items-start gap-2.5 rounded-lg px-3 py-2.5 mb-5"
      style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)' }}>
      <svg className="w-4 h-4 flex-shrink-0 mt-0.5" fill="none" stroke="#f59e0b" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
      </svg>
      <p className="text-[11px] leading-relaxed" style={{ color: '#fbbf24' }}>
        <span className="font-bold">Ces résultats sont des hypothèses spéculatives</span>, non des faits historiques.
        Chaque conséquence est conditionnelle et son niveau d'incertitude est indiqué.
      </p>
    </div>
  )
}

// Chaîne causale — étapes horizontales scrollables
function CausalChain({ steps }: { steps: CausalStep[] }) {
  if (!steps.length) return null
  return (
    <div className="space-y-2">
      {steps.map((step, i) => (
        <div key={i} className="flex items-start gap-3">
          <div className="flex flex-col items-center flex-shrink-0">
            <span className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white"
              style={{ background: '#3b82f6' }}>
              {step.step}
            </span>
            {i < steps.length - 1 && (
              <div className="w-px flex-1 my-1" style={{ minHeight: 12, background: 'rgba(59,130,246,0.25)' }} />
            )}
          </div>
          <div className="rounded-lg px-3 py-2.5 flex-1 mb-1"
            style={{ background: 'rgba(59,130,246,0.07)', border: '1px solid rgba(59,130,246,0.18)' }}>
            <p className="text-[12px] text-slate-300 leading-relaxed">{step.description}</p>
          </div>
        </div>
      ))}
      <p className="text-[10px] text-slate-600 italic pl-9">
        Cette chaîne est logique mais non déterministe — d'autres scénarios restaient possibles.
      </p>
    </div>
  )
}

// Conséquences — avec badge hypothèse + niveau d'incertitude
function ConsequencesList({ items }: { items: Consequence[] }) {
  return (
    <div className="space-y-3">
      {items.map((item, i) => {
        const key = (item.uncertainty ?? 'moyen') as keyof typeof UNCERTAINTY_CONFIG
        const unc = UNCERTAINTY_CONFIG[key] || UNCERTAINTY_CONFIG.moyen
        return (
          <div key={i} className="rounded-lg p-4"
            style={{ background: unc.bg, border: `1px solid ${unc.border}` }}>

            {/* En-tête : type + HYPOTHÈSE + incertitude */}
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
                style={{ background: 'rgba(255,255,255,0.08)', color: '#94a3b8' }}>
                {item.type}
              </span>
              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
                style={{ background: 'rgba(139,92,246,0.15)', color: '#c4b5fd', border: '1px solid rgba(139,92,246,0.3)' }}>
                Hypothèse
              </span>
              <span className="ml-auto flex items-center gap-1 text-[10px] font-semibold"
                style={{ color: unc.color }}>
                <span className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ background: unc.dot }} />
                {unc.label}
              </span>
            </div>

            {/* Description — le LLM est forcé d'utiliser "il est probable que…" */}
            <p className="text-[13px] text-slate-200 leading-relaxed mb-2">{item.description}</p>

            {/* Explication de l'incertitude */}
            <p className="text-[10px] italic mb-2" style={{ color: unc.color + 'bb' }}>
              {unc.hint}
            </p>

            {/* Entités concernées */}
            {item.affected_entities && item.affected_entities.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {item.affected_entities.map(e => (
                  <span key={e} className="text-[10px] px-2 py-0.5 rounded-full"
                    style={{ background: 'rgba(255,255,255,0.06)', color: '#94a3b8', border: '1px solid rgba(255,255,255,0.10)' }}>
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

// Entités impactées
function ImpactedEntitiesGrid({ items }: { items: ImpactedEntity[] }) {
  if (!items.length) return null
  return (
    <div className="space-y-2">
      {items.map((item, i) => {
        const cfg = ENTITY_IMPACT_CONFIG[item.impact_type] || ENTITY_IMPACT_CONFIG.modifie
        return (
          <div key={i} className="rounded-lg p-3"
            style={{ background: cfg.bg, border: `1px solid ${cfg.border}` }}>
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: cfg.dot }} />
              <span className="text-[12px] font-semibold text-white">{item.name}</span>
              <span className="ml-auto text-[9px] font-medium px-1.5 py-0.5 rounded"
                style={{ color: cfg.dot, background: 'rgba(255,255,255,0.05)' }}>
                {cfg.label}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-snug pl-4">{item.description}</p>
          </div>
        )
      })}
    </div>
  )
}

// ── Composant principal ────────────────────────────────────────────────────────

export default function WhatIfPanel({ sessionId, entities, onSimulationComplete, readOnly = false }: WhatIfPanelProps) {
  const [hypothesis,    setHypothesis]    = useState('')
  const [result,        setResult]        = useState<SimulationResult | null>(null)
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
        toast.success('Analyse terminée')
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
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
        <svg className="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p className="text-sm text-slate-500">Analysez un texte pour utiliser le moteur de simulation</p>
      </div>
    )
  }

  if (readOnly && !result) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-center p-6">
        <svg className="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p className="text-sm text-slate-400 font-medium">Simulation contrefactuelle — vue étudiant</p>
        <p className="text-xs text-slate-500 max-w-xs">
          Les hypothèses « Et si… » sont lancées par votre professeur. Les résultats apparaîtront ici dès qu'il en partagera une.
        </p>
      </div>
    )
  }

  const normalizeCausalChains = (raw: unknown[]): CausalStep[] =>
    raw.map((r: any, i) =>
      typeof r === 'string'
        ? { step: i + 1, description: r }
        : { step: r.step ?? i + 1, description: r.description || String(r) }
    )

  const normalizeImpactedEntities = (raw: unknown[]): ImpactedEntity[] =>
    raw.map((r: any) => ({
      name:        r.name || '',
      impact_type: r.impact_type || 'modifie',
      description: r.description || '',
    }))

  const normalizeConsequences = (raw: unknown[]): Consequence[] =>
    raw.map((r: any) => ({
      type:              r.type || 'indirect',
      description:       r.description || '',
      nature:            r.nature || 'hypothese',
      uncertainty:       r.uncertainty || (r.magnitude === 'faible' ? 'faible' : r.magnitude === 'eleve' || r.magnitude === 'majeur' ? 'eleve' : 'moyen'),
      affected_entities: r.affected_entities || [],
    }))

  return (
    <div className="flex flex-col gap-0 text-white">

      {/* ── Zone de saisie ─────────────────────────────────────────────── */}
      {!readOnly && (
        <div className="rounded-xl p-5 mb-5"
          style={{ background: 'rgba(30,41,59,0.6)', border: '1px solid rgba(255,255,255,0.08)' }}>
          <label className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider mb-2">
            Hypothèse contrefactuelle
          </label>
          <textarea
            value={hypothesis}
            onChange={e => setHypothesis(e.target.value)}
            placeholder="Ex. : Et si la Peste Noire n'avait pas atteint l'Europe ?"
            rows={3}
            className="w-full rounded-lg px-4 py-3 text-sm text-slate-100
              placeholder:text-slate-600 resize-none focus:outline-none transition"
            style={{
              background: 'rgba(15,23,42,0.6)',
              border: '1px solid rgba(255,255,255,0.10)',
            }}
          />

          <div className="flex flex-wrap gap-2 mt-3">
            {exampleHypotheses.map(ex => (
              <button key={ex} onClick={() => setHypothesis(ex)}
                className="text-[11px] text-slate-400 hover:text-slate-200 transition max-w-[280px] text-left truncate
                  px-3 py-1.5 rounded-full"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                {ex}
              </button>
            ))}
          </div>

          <button onClick={handleSimulate} disabled={simulationMutation.isPending}
            className="mt-4 w-full py-2.5 rounded-lg text-sm font-semibold transition
              flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ background: '#3b82f6' }}>
            {simulationMutation.isPending ? (
              <>
                <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Analyse en cours…
              </>
            ) : 'Analyser ce scénario'}
          </button>
        </div>
      )}

      {/* ── Résultats ──────────────────────────────────────────────────── */}
      {result && (() => {
        const causal      = normalizeCausalChains(Array.isArray(result.causalChains)     ? result.causalChains     : [])
        const consequences = normalizeConsequences(Array.isArray(result.consequences)    ? result.consequences     : [])
        const impacted    = normalizeImpactedEntities(Array.isArray(result.impactedEntities) ? result.impactedEntities : [])

        return (
          <div className="rounded-xl p-5 space-y-0"
            style={{ background: 'rgba(15,23,42,0.6)', border: '1px solid rgba(255,255,255,0.08)' }}>

            {/* ①  Hypothèse de départ */}
            <div className="rounded-lg px-4 py-3 mb-5"
              style={{ background: 'rgba(59,130,246,0.10)', border: '1px solid rgba(59,130,246,0.25)' }}>
              <p className="text-[9px] font-bold text-blue-400 uppercase tracking-widest mb-1">
                Hypothèse de départ
              </p>
              <p className="text-sm text-blue-100 italic leading-snug">« {result.hypothesis} »</p>
            </div>

            {/* Avertissement épistémique */}
            <HypothesisWarning />

            {/* ②  Chaîne causale */}
            {causal.length > 0 && (
              <>
                <SectionTitle
                  icon={
                    <svg className="w-3.5 h-3.5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                    </svg>
                  }>
                  Chaîne causale plausible
                </SectionTitle>
                <CausalChain steps={causal} />
                <Divider />
              </>
            )}

            {/* ③  Conséquences possibles */}
            {consequences.length > 0 && (
              <>
                <SectionTitle
                  icon={
                    <svg className="w-3.5 h-3.5 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                    </svg>
                  }>
                  {consequences.length} conséquence{consequences.length > 1 ? 's' : ''} possible{consequences.length > 1 ? 's' : ''}
                </SectionTitle>
                <ConsequencesList items={consequences} />
                <Divider />
              </>
            )}

            {/* Entités impactées */}
            {impacted.length > 0 && (
              <>
                <SectionTitle
                  icon={
                    <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0" />
                    </svg>
                  }>
                  Entités potentiellement affectées
                </SectionTitle>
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

            {/* ④  Incertitudes et limites */}
            {result.uncertainties && result.uncertainties.length > 0 && (
              <>
                <SectionTitle
                  icon={
                    <svg className="w-3.5 h-3.5 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  }>
                  Incertitudes et limites du raisonnement
                </SectionTitle>
                <ul className="space-y-2">
                  {result.uncertainties.map((u, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-[12px] text-slate-300 leading-relaxed">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-500/60 flex-shrink-0" />
                      {u}
                    </li>
                  ))}
                </ul>
                <Divider />
              </>
            )}

            {/* Raisonnement méthodologique (collapsible) */}
            {result.reasoning && (
              <>
                <button onClick={() => setReasoningOpen(o => !o)}
                  className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 hover:text-slate-300
                    uppercase tracking-wider transition mb-2">
                  <svg className={`w-3.5 h-3.5 transition-transform ${reasoningOpen ? 'rotate-90' : ''}`}
                    viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                  Raisonnement méthodologique
                </button>
                {reasoningOpen && (
                  <div className="rounded-lg px-4 py-3"
                    style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                    <p className="text-[12px] text-slate-400 leading-relaxed whitespace-pre-line">
                      {result.reasoning}
                    </p>
                  </div>
                )}
              </>
            )}

            {result.processingTime && (
              <p className="text-[10px] text-slate-700 text-right mt-3">
                Généré en {result.processingTime.toFixed(2)} s · Mistral AI
              </p>
            )}
          </div>
        )
      })()}

      {/* Idle state */}
      {!result && !simulationMutation.isPending && (
        <div className="text-center py-10 text-slate-600">
          <p className="text-sm">Formulez une hypothèse et lancez l'analyse.</p>
        </div>
      )}
    </div>
  )
}
