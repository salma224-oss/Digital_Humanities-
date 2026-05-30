/**
 * Panneau d'interprétation — donne du sens au document, pas seulement des listes d'entités.
 */

import type { DocumentUnderstanding } from '@/services/documentInsights'

interface UnderstandingPanelProps {
  understanding: DocumentUnderstanding
  variant?: 'dark' | 'light'
  compact?: boolean
  focus?: 'geographic' | 'temporal' | 'network' | 'all'
}

export default function UnderstandingPanel({
  understanding: u,
  variant = 'dark',
  compact = false,
  focus = 'all',
}: UnderstandingPanelProps) {
  const isDark = variant === 'dark'
  const box = isDark
    ? 'bg-black/75 border-white/10 text-white'
    : 'bg-slate-50 border-slate-200 text-slate-900'
  const muted = isDark ? 'text-white/60' : 'text-slate-600'
  const accent = isDark ? 'text-cyan-300' : 'text-cyan-700'

  const readings = [
    focus === 'all' || focus === 'geographic' ? { title: 'Lecture spatiale', text: u.geographicReading } : null,
    focus === 'all' || focus === 'temporal' ? { title: 'Lecture temporelle', text: u.temporalReading } : null,
    focus === 'all' || focus === 'network' ? { title: 'Lecture du réseau', text: u.networkReading } : null,
  ].filter(Boolean) as Array<{ title: string; text: string }>

  return (
    <div className={`rounded-xl border backdrop-blur-sm p-4 ${box}`}>
      <p className={`text-[10px] font-bold uppercase tracking-widest ${accent} mb-1`}>
        Comprendre votre document
      </p>
      <h3 className={`font-semibold leading-snug ${compact ? 'text-sm' : 'text-base'} mb-2`}>
        {u.headline}
      </h3>
      {!compact && <p className={`text-xs leading-relaxed mb-3 ${muted}`}>{u.narrative}</p>}

      <div className={`space-y-2 ${compact ? '' : 'mb-3'}`}>
        {readings.map(r => (
          <div key={r.title}>
            <p className={`text-[10px] font-semibold uppercase tracking-wide ${accent}`}>{r.title}</p>
            <p className={`text-xs leading-relaxed ${muted}`}>{r.text}</p>
          </div>
        ))}
      </div>

      {!compact && u.readingQuestions.length > 0 && (
        <div className={`pt-3 border-t ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
          <p className={`text-[10px] font-semibold uppercase tracking-wide mb-2 ${muted}`}>
            Questions pour approfondir
          </p>
          <ul className="space-y-1">
            {u.readingQuestions.slice(0, 3).map((q, i) => (
              <li key={i} className={`text-xs ${muted} flex gap-2`}>
                <span className={accent}>?</span>
                <span>{q}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
