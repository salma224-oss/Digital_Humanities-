import { useEffect, useMemo, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { api } from '@/services/api'
import type { Entity } from '@/types'

interface PropagationPanelProps {
  sessionId: string
  entities: Entity[]
  onPropagationComplete?: (result: unknown) => void
  readOnly?: boolean
}

interface PropagationResult {
  config?: Record<string, unknown>
  steps: Array<{
    step: number
    susceptible: number
    infected: number
    recovered: number
  }>
  animationFrames?: Array<{
    step: number
    entities: {
      susceptible: string[]
      infected: string[]
      recovered: string[]
    }
  }>
  finalState?: {
    susceptible: number
    infected: number
    recovered: number
  }
  statistics?: Record<string, number>
  propagatedEntities?: Array<{
    id: string
    name: string
    type: string
    confidence: number
    startPos: number
    endPos: number
    context: string
  }>
}

export default function PropagationPanel({ sessionId, entities, onPropagationComplete, readOnly = false }: PropagationPanelProps) {
  const [selectedEntity, setSelectedEntity] = useState('')
  const [result, setResult] = useState<PropagationResult | null>(null)

  useEffect(() => {
    if (!selectedEntity && entities.length > 0) {
      setSelectedEntity(entities[0].id)
    }
  }, [entities, selectedEntity])

  const propagationMutation = useMutation({
    mutationFn: (entityId: string) =>
      api.propagate({ sessionId, entityId, entities }) as Promise<PropagationResult>,
    onSuccess: (data) => {
      setResult(data)
      onPropagationComplete?.(data)
      toast.success('Simulation terminée')
    },
    onError: (error) => {
      toast.error('Erreur de propagation')
      console.error(error)
    },
  })

  const infectedEntities = useMemo(() => {
    if (!result?.animationFrames?.length) return result?.propagatedEntities || []
    const lastFrame = result.animationFrames[result.animationFrames.length - 1]
    const infectedIds = new Set(lastFrame.entities.infected)
    return (result.propagatedEntities || []).filter(e => infectedIds.has(e.id))
  }, [result])

  if (entities.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-center p-6">
        <svg className="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
        <p className="text-sm text-slate-500">Analysez un texte pour utiliser la simulation de propagation</p>
      </div>
    )
  }

  if (readOnly && !result) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-center p-6">
        <svg className="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
        <p className="text-sm text-slate-400 font-medium">Propagation SIR — vue professeur</p>
        <p className="text-xs text-slate-500 max-w-xs">
          Les simulations de propagation sont lancées par votre professeur. Les résultats apparaîtront ici dès qu'il en partagera une.
        </p>
      </div>
    )
  }

  const stats = result?.statistics
  const final = result?.finalState

  return (
    <div className="p-5 space-y-5 text-white">

      {/* ── Configuration ──────────────────────────────────────────────────── */}
      {!readOnly && (
      <div className="bg-slate-800/60 border border-white/8 rounded-xl p-5">
        <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-4">
          Configuration de la simulation
        </h4>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Entité source (nœud initial)
            </label>
            <select
              value={selectedEntity}
              onChange={e => setSelectedEntity(e.target.value)}
              className="w-full bg-slate-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200
                focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition"
            >
              <option value="">Sélectionner une entité…</option>
              {entities.map(e => (
                <option key={e.id} value={e.id}>
                  {e.name} — {e.type}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => propagationMutation.mutate(selectedEntity)}
            disabled={propagationMutation.isPending || !selectedEntity}
            className="w-full py-2.5 rounded-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-500
              disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
          >
            {propagationMutation.isPending ? (
              <>
                <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Simulation en cours…
              </>
            ) : 'Lancer la propagation SIR'}
          </button>
        </div>
      </div>
      )}

      {/* ── Results ────────────────────────────────────────────────────────── */}
      {result && (
        <>
          {/* Final state cards */}
          {final && (
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Susceptibles', value: final.susceptible, color: '#3b82f6', bg: 'rgba(59,130,246,0.12)', border: 'rgba(59,130,246,0.3)' },
                { label: 'Infectés',     value: final.infected,    color: '#ef4444', bg: 'rgba(239,68,68,0.12)',  border: 'rgba(239,68,68,0.3)' },
                { label: 'Rétablis',     value: final.recovered,   color: '#22c55e', bg: 'rgba(34,197,94,0.12)', border: 'rgba(34,197,94,0.3)' },
              ].map(c => (
                <div
                  key={c.label}
                  className="rounded-xl border p-4 text-center"
                  style={{ background: c.bg, borderColor: c.border }}
                >
                  <p className="text-2xl font-bold" style={{ color: c.color }}>{c.value}</p>
                  <p className="text-[11px] text-slate-400 mt-1">{c.label}</p>
                </div>
              ))}
            </div>
          )}

          {/* Statistics */}
          {stats && Object.keys(stats).length > 0 && (
            <div className="bg-slate-800/60 border border-white/8 rounded-xl p-4">
              <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
                Statistiques
              </h4>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                {Object.entries(stats).map(([key, val]) => (
                  <div key={key} className="flex justify-between gap-3 text-sm">
                    <span className="text-slate-400 capitalize">{key.replace(/_/g, ' ')}</span>
                    <span className="font-semibold text-slate-200">{typeof val === 'number' && val < 1 ? val.toFixed(3) : val}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step evolution */}
          {result.steps.length > 0 && (
            <div className="bg-slate-800/60 border border-white/8 rounded-xl p-4">
              <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
                Évolution par étape
              </h4>
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                {result.steps.map(s => (
                  <div
                    key={s.step}
                    className="grid grid-cols-4 gap-2 rounded-lg border border-white/6 px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-300">Étape {s.step}</span>
                    <span className="text-blue-400">S : {s.susceptible}</span>
                    <span className="text-red-400">I : {s.infected}</span>
                    <span className="text-emerald-400">R : {s.recovered}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Infected entities */}
          {infectedEntities.length > 0 && (
            <div className="bg-slate-800/60 border border-white/8 rounded-xl p-4">
              <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
                Entités touchées ({infectedEntities.length})
              </h4>
              <div className="space-y-2">
                {infectedEntities.map(e => (
                  <div
                    key={e.id}
                    className="flex items-center gap-3 border border-white/6 rounded-lg px-3 py-2"
                  >
                    <span className="w-2 h-2 rounded-full bg-red-400 flex-shrink-0" />
                    <span className="text-sm font-medium text-slate-200 flex-1">{e.name}</span>
                    <span className="text-[10px] text-slate-500 uppercase">{e.type}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {!result && !propagationMutation.isPending && (
        <div className="text-center py-8 text-slate-600 text-sm">
          Sélectionnez une entité source et lancez la simulation.
        </div>
      )}
    </div>
  )
}
