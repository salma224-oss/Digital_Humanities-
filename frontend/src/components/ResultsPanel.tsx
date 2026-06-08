import { useMemo, useState } from 'react'
import type { Entity, Relation } from '@/types'
import { useStore } from '@/store'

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
type EntityTypeKey = Entity['type']

// ── Formulaire inline (ajout ou modification) ────────────────────────────────

function EntityForm({
  initial,
  submitLabel,
  onSave,
  onCancel,
}: {
  initial: { name: string; type: EntityTypeKey }
  submitLabel: string
  onSave: (name: string, type: EntityTypeKey) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(initial.name)
  const [type, setType] = useState<EntityTypeKey>(initial.type)

  return (
    <div className="bg-slate-800/50 border border-cyan-500/30 rounded-xl px-4 py-3 space-y-2">
      <div className="flex gap-2">
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && name.trim()) onSave(name.trim(), type)
            if (e.key === 'Escape') onCancel()
          }}
          placeholder="Nom de l'entité…"
          className="flex-1 bg-slate-900/60 border border-white/10 rounded-lg px-3 py-1.5 text-sm
            text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/50"
        />
        <select
          value={type}
          onChange={(e) => setType(e.target.value as EntityTypeKey)}
          className="bg-slate-900/60 border border-white/10 rounded-lg px-2 py-1.5 text-xs
            text-slate-200 focus:outline-none focus:border-cyan-500/50"
        >
          {Object.entries(TYPE_CONFIG).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
      </div>
      <div className="flex gap-2 justify-end">
        <button
          onClick={onCancel}
          className="px-3 py-1 text-xs text-slate-400 hover:text-white border border-white/8
            rounded-lg hover:bg-white/5 transition"
        >
          Annuler
        </button>
        <button
          onClick={() => name.trim() && onSave(name.trim(), type)}
          disabled={!name.trim()}
          className="px-3 py-1 text-xs font-semibold bg-cyan-600 hover:bg-cyan-500
            disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg transition"
        >
          {submitLabel}
        </button>
      </div>
    </div>
  )
}

// ── Types de relations génériques (sans valeur sémantique précise) ───────────

const GENERIC_RELATION_TYPES = new Set([
  'associé_à', 'associé', 'lié_à', 'liée', 'affilié_à', 'affiliated_with',
  'co_occurrence', 'cooccurrence', 'connected_to', 'related_to',
])

const RELATION_TYPE_COLORS: Record<string, string> = {
  combat:       '#ef4444',
  attaque:      '#dc2626',
  dirige:       '#f97316',
  règne_sur:    '#ea580c',
  fonde:        '#f59e0b',
  épouse:       '#ec4899',
  né_à:         '#22c55e',
  mort_à:       '#6b7280',
  succède_à:    '#8b5cf6',
  participe_à:  '#06b6d4',
  situé_à:      '#10b981',
  appartient_à: '#a855f7',
  allie_à:      '#3b82f6',
  signe:        '#14b8a6',
  défait:       '#f43f5e',
  capture:      '#b45309',
  libère:       '#16a34a',
  représente:   '#6366f1',
}

function relColor(type: string): string {
  return RELATION_TYPE_COLORS[type] ?? (GENERIC_RELATION_TYPES.has(type) ? '#475569' : '#64748b')
}

// ── Types de relations suggérés ──────────────────────────────────────────────

const RELATION_SUGGESTIONS = [
  'combat', 'dirige', 'signe', 'participe_à', 'situé_à', 'appartient_à',
  'épouse', 'né_à', 'mort_à', 'succède_à', 'allie_à', 'attaque',
  'fonde', 'règne_sur', 'défait', 'capture', 'libère', 'représente',
]

// ── Formulaire de relation ────────────────────────────────────────────────────

function RelationForm({
  initial,
  entityNames,
  submitLabel,
  onSave,
  onCancel,
}: {
  initial: { sourceName: string; relType: string; targetName: string }
  entityNames: string[]
  submitLabel: string
  onSave: (sourceName: string, relType: string, targetName: string) => void
  onCancel: () => void
}) {
  const [sourceName, setSourceName] = useState(initial.sourceName)
  const [relType,    setRelType]    = useState(initial.relType)
  const [targetName, setTargetName] = useState(initial.targetName)

  const valid = sourceName.trim() && relType.trim() && targetName.trim()

  return (
    <div className="bg-slate-800/50 border border-cyan-500/30 rounded-xl px-4 py-3 space-y-2">
      {/* Noms des entités */}
      <datalist id="rel-entity-suggestions">
        {entityNames.map((n) => <option key={n} value={n} />)}
      </datalist>
      <datalist id="rel-type-suggestions">
        {RELATION_SUGGESTIONS.map((r) => <option key={r} value={r} />)}
      </datalist>

      <div className="flex gap-2 items-center">
        <input
          autoFocus
          value={sourceName}
          onChange={(e) => setSourceName(e.target.value)}
          list="rel-entity-suggestions"
          placeholder="Entité source…"
          className="flex-1 bg-slate-900/60 border border-white/10 rounded-lg px-3 py-1.5 text-xs
            text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/50"
        />
        <input
          value={relType}
          onChange={(e) => setRelType(e.target.value)}
          list="rel-type-suggestions"
          placeholder="type de relation…"
          className="w-36 bg-slate-900/60 border border-white/10 rounded-lg px-3 py-1.5 text-xs
            text-slate-400 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/50 text-center"
        />
        <input
          value={targetName}
          onChange={(e) => setTargetName(e.target.value)}
          list="rel-entity-suggestions"
          placeholder="Entité cible…"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && valid) onSave(sourceName.trim(), relType.trim(), targetName.trim())
            if (e.key === 'Escape') onCancel()
          }}
          className="flex-1 bg-slate-900/60 border border-white/10 rounded-lg px-3 py-1.5 text-xs
            text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/50"
        />
      </div>

      <div className="flex gap-2 justify-end">
        <button
          onClick={onCancel}
          className="px-3 py-1 text-xs text-slate-400 hover:text-white border border-white/8
            rounded-lg hover:bg-white/5 transition"
        >
          Annuler
        </button>
        <button
          onClick={() => valid && onSave(sourceName.trim(), relType.trim(), targetName.trim())}
          disabled={!valid}
          className="px-3 py-1 text-xs font-semibold bg-cyan-600 hover:bg-cyan-500
            disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg transition"
        >
          {submitLabel}
        </button>
      </div>
    </div>
  )
}

// ── Composant principal ───────────────────────────────────────────────────────

export default function ResultsPanel({
  entities,
  relations,
  sessionId,
  isProcessing,
  sourceText,
}: ResultsPanelProps) {
  const { addEntity, removeEntity, updateEntity, addRelation, removeRelation, updateRelation } = useStore()

  const [filter, setFilter]               = useState<FilterType>('ALL')
  const [showAll, setShowAll]             = useState(false)
  const [sourceExpanded, setSourceExpanded] = useState(false)
  const [editingId, setEditingId]         = useState<string | null>(null)
  const [showAddForm, setShowAddForm]     = useState(false)
  const [editingRelId, setEditingRelId]   = useState<string | null>(null)
  const [showAddRelForm, setShowAddRelForm] = useState(false)
  const [showGenericRel, setShowGenericRel] = useState(false)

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
    entities.forEach((e) => { m[e.id] = e.name })
    return m
  }, [entities])

  const avgConfidence = useMemo(() => {
    if (!entities.length) return 0
    return entities.reduce((s, e) => s + (e.confidence ?? 0.8), 0) / entities.length
  }, [entities])

  const filtered = useMemo(
    () => filter === 'ALL' ? entities : entities.filter((e) => e.type === filter),
    [entities, filter]
  )

  const displayed = showAll ? filtered : filtered.slice(0, 12)

  // ── Handlers de correction ─────────────────────────────────────────────────

  function handleUpdate(id: string, name: string, type: EntityTypeKey) {
    updateEntity(id, { name, type, isManual: true })
    setEditingId(null)
  }

  function handleDelete(id: string) {
    removeEntity(id)
    if (editingId === id) setEditingId(null)
  }

  function handleAdd(name: string, type: EntityTypeKey) {
    const newEntity: Entity = {
      id:             `manual_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      type,
      normalizedName: name.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, ''),
      confidence:     1.0,
      startPos:       0,
      endPos:         0,
      context:        '',
      sessionId:      sessionId ?? 'manual',
      isManual:       true,
    }
    addEntity(newEntity)
    setShowAddForm(false)
  }

  // ── Handlers de correction des relations ───────────────────────────────────

  function handleRelUpdate(id: string, sourceName: string, relType: string, targetName: string) {
    updateRelation(id, { sourceName, type: relType, targetName, isManual: true })
    setEditingRelId(null)
  }

  function handleRelDelete(id: string) {
    removeRelation(id)
    if (editingRelId === id) setEditingRelId(null)
  }

  function handleRelAdd(sourceName: string, relType: string, targetName: string) {
    const newRel: Relation = {
      id:         `manual_rel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      sourceName,
      targetName,
      type:       relType,
      confidence: 1.0,
      source:     'manual',
      sessionId:  sessionId ?? 'manual',
      isManual:   true,
    }
    addRelation(newRel)
    setShowAddRelForm(false)
  }

  // ── Rendu ──────────────────────────────────────────────────────────────────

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

      {/* ── Texte source ─────────────────────────────────────────────────── */}
      {sourceText && sourceText.trim().length > 0 && (
        <div className="bg-slate-800/40 border border-cyan-500/20 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold text-cyan-400 uppercase tracking-widest flex items-center gap-1.5">
              Texte source analysé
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

      {/* ── Statistiques ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Entités extraites',   value: entities.length,                        color: '#6366f1' },
          { label: 'Relations détectées', value: relations.length,                       color: '#22c55e' },
          { label: 'Lieux géocodés',      value: geocodedCount,                          color: '#3b82f6' },
          { label: 'Confiance moyenne',   value: `${Math.round(avgConfidence * 100)} %`, color: '#f59e0b' },
        ].map((s) => (
          <div key={s.label}
            className="bg-slate-800/60 border border-white/8 rounded-xl p-4 text-center">
            <p className="text-2xl font-bold" style={{ color: s.color }}>{s.value}</p>
            <p className="text-[11px] text-slate-400 mt-1 leading-snug">{s.label}</p>
          </div>
        ))}
      </div>

      {/* ── Répartition par type ─────────────────────────────────────────── */}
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

      {/* ── Filtres ──────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-2">
        {(['ALL', 'PER', 'LOC', 'ORG', 'EVT', 'DATE'] as FilterType[]).map((t) => {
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
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: cfg.color }} />
              )}
              {t === 'ALL' ? 'Tout' : cfg?.label}
              <span className={`ml-0.5 ${active ? 'text-slate-300' : 'text-slate-600'}`}>{count}</span>
            </button>
          )
        })}
      </div>

      {/* ── Liste des entités ─────────────────────────────────────────────── */}
      <div className="space-y-2">

        {/* En-tête avec bouton Ajouter */}
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest">
            Entités ({filtered.length})
          </h4>
          <button
            onClick={() => { setShowAddForm((v) => !v); setEditingId(null) }}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
              showAddForm
                ? 'border-cyan-500/50 text-cyan-400 bg-cyan-500/10'
                : 'border-white/10 text-slate-400 hover:text-cyan-400 hover:border-cyan-500/40 hover:bg-cyan-500/5'
            }`}
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
            Ajouter
          </button>
        </div>

        {/* Formulaire d'ajout */}
        {showAddForm && (
          <EntityForm
            initial={{ name: '', type: 'PER' }}
            submitLabel="Ajouter"
            onSave={handleAdd}
            onCancel={() => setShowAddForm(false)}
          />
        )}

        {/* Cartes d'entités */}
        {displayed.map((entity) => {
          const cfg = TYPE_CONFIG[entity.type] || { label: entity.type, color: '#6b7280', dot: 'bg-slate-400' }
          const conf = Math.round((entity.confidence ?? 0.8) * 100)

          if (editingId === entity.id) {
            return (
              <EntityForm
                key={entity.id}
                initial={{ name: entity.name, type: entity.type as EntityTypeKey }}
                submitLabel="Enregistrer"
                onSave={(name, type) => handleUpdate(entity.id, name, type)}
                onCancel={() => setEditingId(null)}
              />
            )
          }

          return (
            <div
              key={entity.id}
              className="group flex items-start gap-3 bg-slate-800/40 border border-white/6 rounded-xl px-4 py-3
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
                  {entity.isManual && (
                    <span className="text-[10px] text-amber-400/80 border border-amber-400/20 px-1.5 py-0.5 rounded">
                      Manuel
                    </span>
                  )}
                </div>
                {entity.context && (
                  <p className="text-[11px] text-slate-500 mt-1 leading-snug line-clamp-2">
                    {entity.context}
                  </p>
                )}
              </div>

              {/* Confiance + actions (visibles au hover) */}
              <div className="flex items-center gap-2 flex-shrink-0">
                <div className="flex flex-col items-end gap-1">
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

                {/* Boutons édition/suppression */}
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => { setEditingId(entity.id); setShowAddForm(false) }}
                    title="Corriger cette entité"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-cyan-400 hover:bg-cyan-500/10 transition"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M15.232 5.232l3.536 3.536M9 13l6.536-6.536a2 2 0 012.828 0l.172.172a2 2 0 010 2.828L12 16H9v-3z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleDelete(entity.id)}
                    title="Supprimer cette entité"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7V4h6v3M3 7h18" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Afficher plus / moins */}
      {filtered.length > 12 && (
        <button
          onClick={() => setShowAll((v) => !v)}
          className="w-full py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white
            border border-white/8 hover:border-white/20 hover:bg-white/5 transition"
        >
          {showAll ? 'Afficher moins' : `Afficher les ${filtered.length - 12} entités restantes`}
        </button>
      )}

      {/* ── Relations ─────────────────────────────────────────────────────── */}
      {(relations.length > 0 || showAddRelForm) && (
        <div className="bg-slate-800/60 border border-white/8 rounded-xl p-4 space-y-3">

          {/* En-tête avec bouton Ajouter */}
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest">
              Relations ({relations.length})
            </h4>
            <button
              onClick={() => { setShowAddRelForm((v) => !v); setEditingRelId(null) }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                showAddRelForm
                  ? 'border-cyan-500/50 text-cyan-400 bg-cyan-500/10'
                  : 'border-white/10 text-slate-400 hover:text-cyan-400 hover:border-cyan-500/40 hover:bg-cyan-500/5'
              }`}
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
              </svg>
              Ajouter
            </button>
          </div>

          {/* Formulaire d'ajout */}
          {showAddRelForm && (
            <RelationForm
              initial={{ sourceName: '', relType: '', targetName: '' }}
              entityNames={entities.map((e) => e.name)}
              submitLabel="Ajouter"
              onSave={handleRelAdd}
              onCancel={() => setShowAddRelForm(false)}
            />
          )}

          {/* Liste des relations — groupées par type, génériques masquées par défaut */}
          {(() => {
            const meaningful = relations.filter(r => !GENERIC_RELATION_TYPES.has(r.type))
            const generic    = relations.filter(r => GENERIC_RELATION_TYPES.has(r.type))
            const displayed  = showGenericRel ? relations : meaningful

            // Groupement par type de relation
            const byType = new Map<string, typeof relations>()
            displayed.forEach(r => {
              const t = r.type || 'inconnu'
              if (!byType.has(t)) byType.set(t, [])
              byType.get(t)!.push(r)
            })
            // Tri : manuelles > spécifiques > génériques, puis par count décroissant
            const groups = [...byType.entries()].sort((a, b) => {
              const aG = GENERIC_RELATION_TYPES.has(a[0]) ? 1 : 0
              const bG = GENERIC_RELATION_TYPES.has(b[0]) ? 1 : 0
              if (aG !== bG) return aG - bG
              return b[1].length - a[1].length
            })

            const RelCard = ({ rel }: { rel: (typeof relations)[0] }) => {
              const srcName = rel.sourceName || (rel.sourceId ? entityNameMap[rel.sourceId] : '') || rel.sourceId || '?'
              const tgtName = rel.targetName || (rel.targetId ? entityNameMap[rel.targetId] : '') || rel.targetId || '?'
              if (editingRelId === rel.id) {
                return (
                  <RelationForm
                    key={rel.id}
                    initial={{ sourceName: srcName, relType: rel.type, targetName: tgtName }}
                    entityNames={entities.map((e) => e.name)}
                    submitLabel="Enregistrer"
                    onSave={(s, t, tg) => handleRelUpdate(rel.id, s, t, tg)}
                    onCancel={() => setEditingRelId(null)}
                  />
                )
              }
              return (
                <div
                  key={rel.id}
                  className="group flex items-center gap-2 text-xs border border-white/6 rounded-lg px-3 py-2
                    hover:border-white/15 hover:bg-slate-800/40 transition"
                >
                  <span className="text-slate-200 font-medium truncate flex-1">{srcName}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full whitespace-nowrap flex-shrink-0 font-semibold"
                    style={{ color: relColor(rel.type), background: relColor(rel.type) + '22' }}>
                    {rel.type}
                  </span>
                  <span className="text-slate-200 font-medium truncate flex-1 text-right">{tgtName}</span>
                  {rel.isManual && (
                    <span className="text-[9px] text-amber-400/70 border border-amber-400/20 px-1 py-0.5 rounded flex-shrink-0">M</span>
                  )}
                  <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                    <button onClick={() => { setEditingRelId(rel.id); setShowAddRelForm(false) }}
                      title="Corriger" className="p-1 rounded text-slate-500 hover:text-cyan-400 hover:bg-cyan-500/10 transition">
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M15.232 5.232l3.536 3.536M9 13l6.536-6.536a2 2 0 012.828 0l.172.172a2 2 0 010 2.828L12 16H9v-3z" />
                      </svg>
                    </button>
                    <button onClick={() => handleRelDelete(rel.id)}
                      title="Supprimer" className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition">
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7V4h6v3M3 7h18" />
                      </svg>
                    </button>
                  </div>
                </div>
              )
            }

            return (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {meaningful.length === 0 && !showGenericRel && (
                  <p className="text-[11px] text-slate-500 italic text-center py-2">
                    Aucune relation sémantique précise détectée — seules des co-occurrences génériques sont disponibles.
                  </p>
                )}
                {groups.map(([type, rels]) => {
                  const color = relColor(type)
                  const isGeneric = GENERIC_RELATION_TYPES.has(type)
                  return (
                    <div key={type}>
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full"
                          style={{ color, background: color + '22' }}>
                          {type}
                        </span>
                        <span className="text-[10px] text-slate-600">{rels.length} relation{rels.length > 1 ? 's' : ''}</span>
                        {isGeneric && (
                          <span className="text-[9px] text-slate-700 italic">générique</span>
                        )}
                      </div>
                      <div className="space-y-1">
                        {rels.slice(0, 4).map(rel => <RelCard key={rel.id} rel={rel} />)}
                        {rels.length > 4 && (
                          <p className="text-[10px] text-slate-600 pl-3">
                            +{rels.length - 4} autres {type}…
                          </p>
                        )}
                      </div>
                    </div>
                  )
                })}
                {generic.length > 0 && !showGenericRel && (
                  <button onClick={() => setShowGenericRel(true)}
                    className="w-full py-1.5 text-[11px] text-slate-500 hover:text-slate-300 border border-dashed
                      border-white/8 hover:border-white/20 rounded-lg transition">
                    Voir aussi {generic.length} relation{generic.length > 1 ? 's' : ''} génériques (co-occurrence)
                  </button>
                )}
                {showGenericRel && generic.length > 0 && (
                  <button onClick={() => setShowGenericRel(false)}
                    className="w-full py-1.5 text-[11px] text-slate-500 hover:text-slate-300 border border-dashed
                      border-white/8 hover:border-white/20 rounded-lg transition">
                    Masquer les relations génériques
                  </button>
                )}
              </div>
            )
          })()}
        </div>
      )}

      {/* Bouton Ajouter une relation quand la section est vide */}
      {relations.length === 0 && !showAddRelForm && entities.length > 0 && (
        <button
          onClick={() => setShowAddRelForm(true)}
          className="w-full py-2 rounded-lg text-xs font-medium text-slate-500 hover:text-cyan-400
            border border-dashed border-white/8 hover:border-cyan-500/30 hover:bg-cyan-500/5 transition"
        >
          + Ajouter une relation manuellement
        </button>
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
