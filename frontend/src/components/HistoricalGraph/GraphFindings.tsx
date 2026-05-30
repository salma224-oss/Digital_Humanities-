/**
 * GraphFindings — narrative analysis panel for the Historical Knowledge Graph
 */

import type { GraphFinding } from '@/types/historical'
import { FINDING_ICONS } from '@/types/historical'

interface Props {
  findings: GraphFinding[]
}

const FINDING_COLORS: Record<string, string> = {
  hub:       '#f59e0b',
  broker:    '#06b6d4',
  alliance:  '#22c55e',
  conflict:  '#ef4444',
  cluster:   '#a855f7',
  hierarchy: '#f97316',
}

export default function GraphFindings({ findings }: Props) {
  if (findings.length === 0) {
    return (
      <div className="py-6 text-center">
        <p className="text-xs text-slate-500">Aucune analyse disponible — le graphe manque de données.</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-[9px] font-semibold text-slate-500 uppercase tracking-widest">
        {findings.length} découverte{findings.length > 1 ? 's' : ''} analytique{findings.length > 1 ? 's' : ''}
      </p>

      {findings.map((f, i) => {
        const color   = FINDING_COLORS[f.type] || '#64748b'
        const icon    = FINDING_ICONS[f.type]  || '◆'
        const barPct  = Math.round(f.importance * 100)

        return (
          <div
            key={i}
            className="rounded-lg border p-3 relative overflow-hidden"
            style={{ borderColor: color + '30', background: color + '08' }}
          >
            {/* importance bar */}
            <div
              className="absolute bottom-0 left-0 h-0.5 rounded-full transition-all duration-700"
              style={{ width: `${barPct}%`, background: color }}
            />

            <div className="flex items-start gap-2">
              <span className="text-base flex-shrink-0 leading-none mt-0.5">{icon}</span>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-bold text-slate-200 leading-snug">{f.title}</p>
                <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">{f.description}</p>

                {f.entities.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {f.entities.slice(0, 3).map(eid => (
                      <span
                        key={eid}
                        className="inline-block px-1.5 py-0.5 rounded text-[9px] font-mono"
                        style={{ background: color + '20', color }}
                      >
                        {eid.slice(0, 12)}…
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between mt-2">
                  <span
                    className="text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded"
                    style={{ background: color + '25', color }}
                  >
                    {f.type}
                  </span>
                  <span className="text-[9px] text-slate-600">
                    Score {barPct}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
