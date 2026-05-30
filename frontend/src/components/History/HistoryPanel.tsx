import { useState, useEffect, useCallback } from 'react'
import { localHistory, type LocalHistoryEntry } from '@/services/historyStore'

const TYPE_COLORS = ['#3b82f6', '#22c55e', '#a855f7', '#ef4444', '#eab308']

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
  } catch {
    return iso
  }
}

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

interface HistoryPanelProps {
  isOpen: boolean
  onClose: () => void
  onLoadSession: (entry: LocalHistoryEntry) => void
  activeJobId?: string
}

export default function HistoryPanel({ isOpen, onClose, onLoadSession, activeJobId }: HistoryPanelProps) {
  const [jobs, setJobs] = useState<LocalHistoryEntry[]>([])
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const refresh = useCallback(() => {
    setJobs(localHistory.getAll())
  }, [])

  useEffect(() => {
    if (isOpen) refresh()
  }, [isOpen, refresh])

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    setDeletingId(id)
    localHistory.remove(id)
    setJobs(prev => prev.filter(j => j.id !== id))
    setDeletingId(null)
  }

  if (!isOpen) return null

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      {/* Drawer */}
      <aside className="fixed left-0 top-0 h-full z-50 w-72 flex flex-col bg-slate-900 border-r border-white/10 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <h2 className="text-sm font-semibold text-white">Historique</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white transition"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {jobs.length === 0 ? (
            <div className="px-4 py-10 text-center text-slate-500">
              <svg className="w-10 h-10 mx-auto mb-3 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              <p className="text-sm font-medium mb-1">Aucune analyse</p>
              <p className="text-xs text-slate-600">Vos analyses apparaîtront ici automatiquement.</p>
            </div>
          ) : (
            <ul className="py-2">
              {jobs.map((job, idx) => {
                const isActive = job.id === activeJobId
                const prevDate = idx > 0 ? formatDate(jobs[idx - 1].createdAt) : null
                const thisDate = formatDate(job.createdAt)
                const showDateSep = thisDate !== prevDate

                return (
                  <li key={job.id}>
                    {showDateSep && (
                      <div className="px-4 pt-3 pb-1">
                        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">{thisDate}</p>
                      </div>
                    )}
                    <button
                      onClick={() => onLoadSession(job)}
                      className={`w-full text-left group relative px-4 py-2.5 transition hover:bg-white/5 ${
                        isActive ? 'bg-cyan-500/10 border-l-2 border-cyan-400' : 'border-l-2 border-transparent'
                      }`}
                    >
                      <p className={`text-xs font-medium truncate pr-6 leading-snug ${
                        isActive ? 'text-cyan-300' : 'text-slate-200'
                      }`}>
                        {job.title}
                      </p>

                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] text-slate-500">{formatTime(job.createdAt)}</span>
                        {job.entityCount > 0 && (
                          <span className="text-[10px] text-slate-500">{job.entityCount} entités</span>
                        )}
                        {job.relationCount > 0 && (
                          <span className="text-[10px] text-slate-500">{job.relationCount} liens</span>
                        )}
                      </div>

                      <div className="flex gap-0.5 mt-1">
                        {TYPE_COLORS.slice(0, Math.min(5, Math.max(1, job.entityCount))).map((c, i) => (
                          <span key={i} className="w-1.5 h-1.5 rounded-full opacity-60" style={{ backgroundColor: c }} />
                        ))}
                      </div>

                      <button
                        onClick={(e) => handleDelete(e, job.id)}
                        disabled={deletingId === job.id}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded opacity-0 group-hover:opacity-100 text-slate-500 hover:text-red-400 hover:bg-red-400/10 transition"
                        title="Supprimer"
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {jobs.length > 0 && (
          <div className="px-4 py-3 border-t border-white/10">
            <p className="text-[10px] text-slate-600 text-center">
              {jobs.length} analyse{jobs.length > 1 ? 's' : ''} enregistrée{jobs.length > 1 ? 's' : ''}
            </p>
          </div>
        )}
      </aside>
    </>
  )
}
