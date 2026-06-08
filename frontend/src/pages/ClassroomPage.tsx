import { useState, useEffect, useMemo, useCallback } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuthStore } from '@/store/authStore'
import { classroomApi, api } from '@/services/api'
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
import { useClassroomSocket, type SharedAnalysis, type SocketParticipant } from '@/hooks/useClassroomSocket'
import ResultsPanel from '@/components/ResultsPanel'
import MapView from '@/components/Map/MapView'
import GraphView from '@/components/Graph/GraphView'
import TimelineView from '@/components/Timeline/TimelineView'
import WhatIfPanel from '@/components/WhatIf/WhatIfPanel'
import PropagationPanel from '@/components/Propagation/PropagationPanel'
import SummaryPanel from '@/components/Summary/SummaryPanel'
import type { Session, Entity, Relation, KnowledgeGraph, Annotation, SessionSharedAnalysis } from '@/types'

// ─── Icons ────────────────────────────────────────────────────────────────────
const Icon = {
  users: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  copy: (
    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
    </svg>
  ),
  check: (
    <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    </svg>
  ),
  exit: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
    </svg>
  ),
  share: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
    </svg>
  ),
  plus: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
    </svg>
  ),
  send: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
    </svg>
  ),
}

// ─── Analytics types ──────────────────────────────────────────────────────────
interface AnalyticsData {
  clusters:   Array<{ id: string; label: string; eventIds: string[]; centroid: { latitude: number; longitude: number }; temporalPeriod: string }>
  anomalies:  Array<{ entityId: string; anomalyScore: number; reason: string }>
  pagerank:   Array<{ nodeId: string; score: number; rank: number }>
  centrality: Array<{ nodeId: string; pagerankScore: number; betweennessScore: number; rank: number }>
  patterns:   Array<{ id: string; period1: string; period2: string; similarity: number; patternType: string; description: string }>
}

// ─── Tab definitions ──────────────────────────────────────────────────────────
const TABS = [
  { id: 'results',     label: 'Résultats'   },
  { id: 'map',         label: 'Carte'       },
  { id: 'timeline',    label: 'Timeline'    },
  { id: 'graph',       label: 'Graphe'      },
  { id: 'analytics',   label: 'Analytics'   },
  { id: 'whatif',      label: 'What If'     },
  { id: 'propagation', label: 'Propagation' },
  { id: 'summary',     label: 'Synthèse'    },
] as const
type TabId = typeof TABS[number]['id']

// ─── Pedagogical hint banner (helps students understand each tab) ────────────
function TabHint({ icon, title, children }: { icon: string; title: string; children: React.ReactNode }) {
  return (
    <div className="mx-4 mt-3 mb-1 px-3 py-2 bg-slate-800/40 border border-cyan-500/15 rounded-lg flex items-start gap-2.5">
      <span className="text-base flex-shrink-0 mt-0.5">{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-cyan-300 mb-0.5">{title}</p>
        <p className="text-[11px] text-slate-400 leading-snug">{children}</p>
      </div>
    </div>
  )
}

// ─── Shared visualization (professor + student) ───────────────────────────────
function SessionVisualization({
  entities, relations, graph, sessionId, isProcessing, sourceText, defaultTab, readOnly = false,
}: {
  entities: Entity[]
  relations: Relation[]
  graph?: KnowledgeGraph
  sessionId: string
  isProcessing: boolean
  sourceText?: string
  defaultTab?: TabId
  readOnly?: boolean
}) {
  const [tab, setTab] = useState<TabId>(defaultTab ?? 'results')
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null)

  // Fetch ML analytics whenever the NLP sessionId changes
  useEffect(() => {
    if (!sessionId || sessionId.startsWith('local-')) return
    setAnalyticsData(null)
    const nlpUrl = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8000'
    fetch(`${nlpUrl}/api/v1/analytics/${sessionId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (data?.success) setAnalyticsData(data) })
      .catch(() => {})
  }, [sessionId])

  const pagerankMap = useMemo(() => {
    const m: Record<string, { score: number; rank: number }> = {}
    analyticsData?.pagerank?.forEach((pr) => { m[pr.nodeId] = { score: pr.score, rank: pr.rank } })
    return m
  }, [analyticsData])

  const anomalyMap = useMemo(() => {
    const m: Record<string, string> = {}
    analyticsData?.anomalies?.forEach((a) => { m[a.entityId] = a.reason })
    return m
  }, [analyticsData])

  const anomalyIds = useMemo(() => new Set(Object.keys(anomalyMap)), [anomalyMap])

  const handleExport = useCallback(async (format: 'pdf' | 'png', type: 'map' | 'timeline' | 'summary') => {
    if (!sessionId) { toast.error('Aucune session active'); return }
    try {
      const response = await fetch(`/api/export/${type}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: {
            entities,
            relations,
            timeline: entities
              .filter(e => e.date)
              .map(e => ({ date: e.date, title: e.name, description: `Entité ${e.type} détectée` })),
            graph,
          },
          format,
        }),
      })
      if (!response.ok) {
        const err = await response.json().catch(() => ({}))
        throw new Error(err.error ?? `HTTP ${response.status}`)
      }
      const blob = await response.blob()
      const url  = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `temporal-atlas-${type}.${format}`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      toast.success('Export téléchargé')
    } catch (err) {
      console.error('Export error:', err)
      toast.error('Erreur lors de l\'export')
    }
  }, [sessionId, entities, relations, graph])

  return (
    <div className="flex flex-col h-full">
      {/* Tab bar — scrollable to accommodate all 8 tabs */}
      <div className="flex gap-0.5 px-3 pt-3 pb-0 border-b border-white/8 flex-shrink-0 overflow-x-auto scrollbar-none">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 text-[11px] font-medium rounded-t-lg transition-colors whitespace-nowrap flex-shrink-0 ${
              tab === t.id
                ? 'bg-slate-700 text-cyan-300 border border-b-slate-700 border-white/10'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Panel */}
      <div className="flex-1 overflow-auto">
        {tab === 'results' && (
          <>
            <TabHint icon="R" title="Résultats de l'extraction">
              Voici les <strong>entités</strong> (personnes, lieux, dates, organisations, événements) que l'IA a trouvées dans le texte, ainsi que les <strong>relations</strong> entre elles. Le texte source est affiché en haut pour situer l'analyse.
            </TabHint>
            <ResultsPanel entities={entities} relations={relations} sessionId={sessionId} isProcessing={isProcessing} sourceText={sourceText} />
          </>
        )}
        {tab === 'map' && (
          <>
            <TabHint icon="C" title="Carte géographique">
              Chaque lieu mentionné dans le texte est placé sur la carte grâce au <strong>géocodage automatique</strong>. Cliquez sur un marqueur pour voir le contexte d'apparition.
            </TabHint>
            <div className="h-full min-h-[400px]">
              <MapView entities={entities} relations={relations} sessionId={sessionId} originalText={sourceText} />
            </div>
          </>
        )}
        {tab === 'timeline' && (
          <>
            <TabHint icon="⏳" title="Frise chronologique">
              Les dates et événements détectés sont disposés dans l'ordre historique. Cela permet de visualiser <strong>la séquence des événements</strong> et de repérer les périodes denses.
            </TabHint>
            <div className="h-full min-h-[400px] p-4">
              <TimelineView entities={entities} anomalyIds={anomalyIds} />
            </div>
          </>
        )}
        {tab === 'graph' && (
          <>
            <TabHint icon="G" title="Graphe de connaissances">
              Chaque nœud est une entité, chaque arête une relation. Les <strong>nœuds plus gros</strong> sont plus centraux (PageRank élevé). Faites glisser pour explorer.
            </TabHint>
            <div className="h-full min-h-[400px]">
              <GraphView entities={entities} relations={relations} pagerankMap={pagerankMap} anomalyMap={anomalyMap} />
            </div>
          </>
        )}
        {tab === 'analytics' && (
          <ClassroomAnalyticsPanel data={analyticsData} entities={entities} />
        )}
        {tab === 'whatif' && (
          <>
            <TabHint icon="S" title="Simulation contrefactuelle « Et si… »">
              L'IA imagine ce qui se serait passé si un événement historique avait pris une autre tournure (ex. « Et si Napoléon avait gagné Waterloo ? »). Elle propose une <strong>chronologie alternative</strong> et des conséquences possibles.
            </TabHint>
            <WhatIfPanel sessionId={sessionId} entities={entities} readOnly={readOnly} />
          </>
        )}
        {tab === 'propagation' && (
          <>
            <TabHint icon="P" title="Propagation d'influence (modèle SIR)">
              Inspiré de l'épidémiologie : à partir d'une entité de départ, on simule comment une idée, une religion ou un conflit se serait <strong>propagé dans le réseau historique</strong>.
            </TabHint>
            <PropagationPanel sessionId={sessionId} entities={entities} readOnly={readOnly} />
          </>
        )}
        {tab === 'summary' && (
          <>
            <TabHint icon="A" title="Synthèse académique">
              Un résumé structuré du texte rédigé automatiquement par l'IA : contexte historique, acteurs principaux, enjeux. Utile pour <strong>réviser ou préparer un exposé</strong>.
            </TabHint>
            <SummaryPanel
              sessionId={sessionId}
              entities={entities}
              relations={relations}
              originalText={sourceText ?? ''}
              onExport={handleExport}
            />
          </>
        )}
      </div>
    </div>
  )
}

// ─── Analytics panel (classroom version) ─────────────────────────────────────

// Attribue un rôle lisible à une entité selon son type et son rang PageRank
function entityRole(type: string, rank: number): string {
  if (type === 'PER') {
    if (rank === 1) return 'Acteur central du récit'
    if (rank <= 3) return 'Figure historique importante'
    return 'Personnage secondaire'
  }
  if (type === 'LOC') {
    if (rank === 1) return 'Lieu déclencheur ou théâtre principal'
    if (rank <= 3) return 'Lieu stratégique clé'
    return 'Lieu mentionné dans le récit'
  }
  if (type === 'EVT') return 'Événement structurant du récit'
  if (type === 'ORG') return 'Organisation ou alliance centrale'
  if (type === 'DATE') return 'Repère chronologique majeur'
  return 'Entité centrale'
}

// Traduit les raisons techniques d'anomalie en langage accessible
function humanizeAnomalyReason(reason: string, score: number): { text: string; level: 'high' | 'medium' | 'low' } {
  const level: 'high' | 'medium' | 'low' = score >= 0.7 ? 'high' : score >= 0.4 ? 'medium' : 'low'
  const r = reason.toLowerCase()
  if (r.includes('geoloc') || r.includes('coordinates'))
    return { text: 'Lieu sans coordonnées géographiques identifiées — non visible sur la carte', level }
  if (r.includes('temporal') || r.includes('date') || r.includes('no_date'))
    return { text: 'Entité sans date précise — difficilement situable dans le temps', level }
  if (r.includes('isolated') || r.includes('no_relation'))
    return { text: 'Peu ou pas de relations avec les autres entités du texte', level }
  if (r.includes('outlier') || r.includes('distant'))
    return { text: 'Se distingue nettement des autres entités du même type', level }
  if (r.includes('confidence') || r.includes('low_conf'))
    return { text: 'Extraite avec une faible confiance — à vérifier dans le texte source', level }
  return { text: 'Caractéristiques inhabituelles par rapport au reste du texte', level }
}

// Génère une explication narrative pour chaque type de récurrence
function patternExplanation(patternType: string): string {
  const t = patternType.toLowerCase()
  if (t.includes('conflict') || t.includes('war') || t.includes('battle'))
    return 'Ces deux périodes partagent une structure de conflit armé : alliances militaires, affrontements et traités de paix.'
  if (t.includes('dynasty') || t.includes('empire') || t.includes('kingdom'))
    return 'Structure dynastique similaire : transmission du pouvoir, souverains et territoires comparables.'
  if (t.includes('revolution') || t.includes('revolt') || t.includes('uprising'))
    return 'Changements politiques majeurs dans les deux périodes : mêmes acteurs collectifs, mêmes tensions sociales.'
  if (t.includes('trade') || t.includes('commerce') || t.includes('economic'))
    return 'Réseaux commerciaux similaires : mêmes routes, mêmes acteurs économiques, mêmes produits échangés.'
  if (t.includes('religion') || t.includes('church') || t.includes('faith'))
    return 'Similitudes religieuses : institutions, propagation de croyances et conflits de doctrine comparables.'
  return 'Structure historique similaire : mêmes types d\'entités, mêmes relations, même dynamique narrative.'
}

function ClassroomAnalyticsPanel({ data, entities }: { data: AnalyticsData | null; entities: Entity[] }) {
  const entityMap = useMemo(() => {
    const m: Record<string, Entity> = {}
    entities.forEach((e) => { m[e.id] = e })
    return m
  }, [entities])

  const entityNameMap = useMemo(() => {
    const m: Record<string, string> = {}
    entities.forEach((e) => { m[e.id] = e.name })
    return m
  }, [entities])

  // ── Lecture guidée ──────────────────────────────────────────────────────────
  const guidedReading = useMemo(() => {
    const persons = entities.filter(e => e.type === 'PER').slice(0, 3)
    const locs    = entities.filter(e => e.type === 'LOC').slice(0, 3)
    const events  = entities.filter(e => e.type === 'EVT').slice(0, 2)
    const dates   = entities.filter(e => e.type === 'DATE')
    const years   = dates.map(d => parseInt((d.date ?? d.name).slice(0, 4), 10)).filter(y => y > 0 && y < 2200)
    const minYear = years.length ? Math.min(...years) : null
    const maxYear = years.length ? Math.max(...years) : null
    return { persons, locs, events, minYear, maxYear }
  }, [entities])

  // ── Résumé final ────────────────────────────────────────────────────────────
  const conclusion = useMemo(() => {
    const { persons, locs, events, minYear, maxYear } = guidedReading
    const parts: string[] = []
    if (minYear && maxYear && minYear !== maxYear)
      parts.push(`Le texte couvre la période ${minYear}–${maxYear} (${maxYear - minYear} ans).`)
    else if (minYear)
      parts.push(`Le texte se situe autour de l'année ${minYear}.`)
    if (persons.length)
      parts.push(`Les figures centrales sont ${persons.map(p => p.name).join(', ')}.`)
    if (events.length)
      parts.push(`L'événement structurant est « ${events[0].name} ».`)
    if (locs.length)
      parts.push(`L'action se déroule principalement à ${locs.slice(0, 2).map(l => l.name).join(' et ')}.`)
    if ((data?.clusters?.length ?? 0) > 1)
      parts.push(`L'analyse identifie ${data!.clusters!.length} foyers historiques distincts.`)
    if ((data?.patterns?.length ?? 0) > 0)
      parts.push(`Des récurrences structurelles sont détectées avec d'autres périodes historiques.`)
    return parts.join(' ')
  }, [guidedReading, data])

  if (!data) {
    return (
      <div className="p-8 text-center text-slate-500">
        <svg className="w-10 h-10 text-slate-600 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
        <p className="font-semibold text-sm">Données ML en cours de chargement…</p>
        <p className="text-xs mt-1 text-slate-600">Les analytics sont calculés automatiquement après l'analyse.</p>
      </div>
    )
  }

  const top5PR = [...(data.pagerank ?? [])].sort((a, b) => a.rank - b.rank).slice(0, 5)

  return (
    <div className="p-4 space-y-4 overflow-y-auto">

      {/* ── 1. Lecture guidée ──────────────────────────────────────────────── */}
      <section className="bg-gradient-to-br from-cyan-950/60 to-slate-900/60 border border-cyan-500/25 rounded-xl p-4">
        <h3 className="text-xs font-bold text-cyan-300 uppercase tracking-widest mb-3">
          Lecture guidée du document
        </h3>
        <div className="space-y-2 text-[12px] text-slate-300 leading-relaxed">
          {guidedReading.events.length > 0 && (
            <p>
              Ce texte traite principalement de{' '}
              <span className="font-semibold text-red-300">
                {guidedReading.events.map(e => e.name).join(' et ')}
              </span>.
            </p>
          )}
          {guidedReading.persons.length > 0 && (
            <p>
              Les acteurs principaux sont{' '}
              {guidedReading.persons.map((p, i) => (
                <span key={p.id}>
                  <span className="font-semibold text-blue-300">{p.name}</span>
                  {i < guidedReading.persons.length - 1 ? ', ' : ''}
                </span>
              ))}.
            </p>
          )}
          {guidedReading.locs.length > 0 && (
            <p>
              L'action se déroule à{' '}
              {guidedReading.locs.map((l, i) => (
                <span key={l.id}>
                  <span className="font-semibold text-emerald-300">{l.name}</span>
                  {i < guidedReading.locs.length - 1 ? ', ' : ''}
                </span>
              ))}.
            </p>
          )}
          {guidedReading.minYear && guidedReading.maxYear && (
            <p>
              La période couverte s'étend de{' '}
              <span className="font-semibold text-amber-300">{guidedReading.minYear}</span>
              {guidedReading.minYear !== guidedReading.maxYear && (
                <> à <span className="font-semibold text-amber-300">{guidedReading.maxYear}</span></>
              )}.
            </p>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        {/* ── 2. PageRank → Rôles ──────────────────────────────────────────── */}
        <section className="bg-slate-900 rounded-xl p-4 border border-slate-700">
          <h3 className="text-xs font-bold text-yellow-400 uppercase tracking-widest mb-1">
            Rôle de chaque entité
          </h3>
          <p className="text-[10px] text-slate-500 mb-3 leading-snug">
            L'algorithme PageRank identifie les entités les plus <em>connectées</em> dans le récit.
            Plus une entité est liée à d'autres, plus elle est centrale.
          </p>
          {top5PR.length === 0
            ? <p className="text-xs text-slate-500">Aucun résultat</p>
            : (
              <ol className="space-y-2.5">
                {top5PR.map((pr) => {
                  const ent = entityMap[pr.nodeId]
                  const name = entityNameMap[pr.nodeId] || pr.nodeId
                  const type = ent?.type ?? 'PER'
                  const role = entityRole(type, pr.rank)
                  const typeColors: Record<string, string> = {
                    PER: '#3b82f6', LOC: '#22c55e', ORG: '#a855f7', EVT: '#ef4444', DATE: '#eab308',
                  }
                  const color = typeColors[type] ?? '#94a3b8'
                  return (
                    <li key={pr.nodeId} className="flex items-start gap-2.5">
                      <span className="text-yellow-400 font-bold text-xs w-5 flex-shrink-0 mt-0.5">
                        #{pr.rank}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-slate-100 text-xs font-semibold truncate">{name}</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded font-medium"
                            style={{ color, background: `${color}20` }}>
                            {type}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">{role}</p>
                      </div>
                      <span className="text-[10px] text-slate-600 flex-shrink-0 mt-0.5">
                        {(pr.score * 100).toFixed(1)}%
                      </span>
                    </li>
                  )
                })}
              </ol>
            )}
        </section>

        {/* ── 3. Anomalies simplifiées ─────────────────────────────────────── */}
        <section className="bg-slate-900 rounded-xl p-4 border border-slate-700">
          <h3 className="text-xs font-bold text-red-400 uppercase tracking-widest mb-1">
            Signaux inhabituels ({data.anomalies?.length ?? 0})
          </h3>
          <p className="text-[10px] text-slate-500 mb-3 leading-snug">
            Ces entités présentent des caractéristiques atypiques par rapport au reste du texte.
            Chaque signal peut indiquer une information à approfondir.
          </p>
          {!data.anomalies?.length
            ? <p className="text-xs text-slate-500">Aucun signal inhabituel — toutes les entités sont cohérentes.</p>
            : (
              <ul className="space-y-2.5">
                {data.anomalies.slice(0, 5).map((a) => {
                  const { text, level } = humanizeAnomalyReason(a.reason, a.anomalyScore)
                  const dot = level === 'high' ? 'bg-red-400' : level === 'medium' ? 'bg-amber-400' : 'bg-emerald-400'
                  const badge = level === 'high'
                    ? 'text-red-300 bg-red-950/50 border-red-800/40'
                    : level === 'medium'
                    ? 'text-amber-300 bg-amber-950/50 border-amber-800/40'
                    : 'text-emerald-300 bg-emerald-950/50 border-emerald-800/40'
                  const levelLabel = level === 'high' ? 'A vérifier' : level === 'medium' ? 'Doute' : 'Mineur'
                  return (
                    <li key={a.entityId} className="flex items-start gap-2">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 mt-1 ${dot}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-slate-200 text-xs font-semibold">
                            {entityNameMap[a.entityId] || a.entityId}
                          </p>
                          <span className={`text-[9px] font-medium px-1.5 py-0.5 rounded border ${badge}`}>
                            {levelLabel}
                          </span>
                        </div>
                        <p className="text-slate-500 text-[10px] mt-0.5 leading-snug">{text}</p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
        </section>

        {/* ── 4. Clusters visuels (arbre temporel) ─────────────────────────── */}
        <section className="bg-slate-900 rounded-xl p-4 border border-slate-700">
          <h3 className="text-xs font-bold text-blue-400 uppercase tracking-widest mb-1">
            Foyers historiques ({data.clusters?.length ?? 0})
          </h3>
          <p className="text-[10px] text-slate-500 mb-3 leading-snug">
            L'IA regroupe les entités par époque et région géographique.
            Chaque foyer représente un « nœud » du récit historique.
          </p>
          {!data.clusters?.length
            ? <p className="text-xs text-slate-500">Aucun foyer identifié.</p>
            : (
              <div className="space-y-3">
                {data.clusters.map((c, ci) => {
                  const members = (c.eventIds ?? [])
                    .slice(0, 5)
                    .map(id => entityNameMap[id])
                    .filter(Boolean)
                  const clusterColors = ['#3b82f6', '#22c55e', '#a855f7', '#ef4444', '#eab308']
                  const clr = clusterColors[ci % clusterColors.length]
                  return (
                    <div key={c.id} className="relative pl-4">
                      {/* Ligne verticale */}
                      <div className="absolute left-0 top-1 bottom-1 w-px"
                        style={{ background: `${clr}50` }} />
                      {/* Période */}
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0 -ml-[5px]"
                          style={{ background: clr }} />
                        <span className="text-[11px] font-bold" style={{ color: clr }}>
                          {c.temporalPeriod || c.label}
                        </span>
                        <span className="text-[9px] text-slate-600">
                          {c.eventIds?.length ?? 0} entités
                        </span>
                      </div>
                      {/* Membres */}
                      {members.length > 0 && (
                        <div className="ml-3 space-y-0.5">
                          {members.map((m, i) => (
                            <div key={i} className="flex items-center gap-1.5 text-[10px] text-slate-400">
                              <span className="text-slate-700">└</span>
                              <span>{m}</span>
                            </div>
                          ))}
                          {(c.eventIds?.length ?? 0) > 5 && (
                            <p className="text-[10px] text-slate-600 ml-3">
                              + {(c.eventIds?.length ?? 0) - 5} autres
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
        </section>

        {/* ── 5. Récurrences expliquées ────────────────────────────────────── */}
        <section className="bg-slate-900 rounded-xl p-4 border border-slate-700">
          <h3 className="text-xs font-bold text-purple-400 uppercase tracking-widest mb-1">
            Récurrences historiques ({data.patterns?.length ?? 0})
          </h3>
          <p className="text-[10px] text-slate-500 mb-3 leading-snug">
            Schémas qui se répètent à travers les époques : deux conflits, deux révolutions ou deux dynasties
            présentant la même structure.
          </p>
          {!data.patterns?.length
            ? <p className="text-xs text-slate-500">Pas assez de données pour détecter des récurrences.</p>
            : (
              <ul className="space-y-3">
                {data.patterns.map((p) => {
                  const explanation = p.description || patternExplanation(p.patternType)
                  return (
                    <li key={p.id} className="border border-purple-900/40 bg-purple-950/20 rounded-lg p-3">
                      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <span className="text-purple-200 text-[10px] font-bold bg-purple-900/50 px-2 py-0.5 rounded">
                          {(p.similarity * 100).toFixed(0)}% similaires
                        </span>
                        <span className="text-slate-400 text-[10px] capitalize">{p.patternType}</span>
                      </div>
                      <p className="text-slate-200 text-xs font-medium mb-1">
                        {p.period1}
                        <span className="text-slate-600 mx-2">—</span>
                        {p.period2}
                      </p>
                      <p className="text-[10px] text-slate-500 leading-snug italic">
                        {explanation}
                      </p>
                    </li>
                  )
                })}
              </ul>
            )}
        </section>
      </div>

      {/* ── 6. Conclusion automatique ─────────────────────────────────────── */}
      {conclusion && (
        <section className="bg-gradient-to-br from-slate-800/60 to-slate-900/60 border border-white/10 rounded-xl p-4">
          <h3 className="text-xs font-bold text-slate-300 uppercase tracking-widest mb-2">
            Conclusion automatique
          </h3>
          <p className="text-[12px] text-slate-300 leading-relaxed">{conclusion}</p>
          <p className="text-[10px] text-slate-600 mt-2 italic">
            Generé automatiquement a partir des entités extraites — à compléter avec votre analyse.
          </p>
        </section>
      )}

    </div>
  )
}

// ─── Participants sidebar ─────────────────────────────────────────────────────
function ParticipantsList({ participants, connected }: { participants: SocketParticipant[]; connected: boolean }) {
  const professors = participants.filter((p) => p.role === 'professor')
  const students   = participants.filter((p) => p.role !== 'professor')

  const avatarGradient = (role: string) =>
    role === 'professor'
      ? 'from-purple-600 to-purple-800'
      : 'from-cyan-700 to-slate-700'

  const ParticipantRow = ({ p }: { p: SocketParticipant }) => {
    const displayName = p.fullName || p.username
    const initials = displayName.split(' ').map((w: string) => w[0]).join('').slice(0, 2).toUpperCase()
    return (
      <div className="flex items-center gap-2.5 py-1">
        <div className={`w-8 h-8 rounded-full bg-gradient-to-br ${avatarGradient(p.role)} flex items-center justify-center text-xs font-bold text-white flex-shrink-0`}>
          {initials}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-slate-200 truncate">{displayName}</p>
          {p.fullName && (
            <p className="text-[10px] text-slate-500 truncate">@{p.username}</p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1">
      {/* Connection status */}
      <div className="flex items-center gap-1.5 mb-2">
        <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-slate-500'}`} />
        <span className="text-[10px] text-slate-500">{connected ? 'Connecté en temps réel' : 'Déconnecté'}</span>
      </div>

      {participants.length === 0 ? (
        <p className="text-xs text-slate-600 italic text-center py-4">En attente des participants…</p>
      ) : (
        <>
          {/* Professors */}
          {professors.length > 0 && (
            <div className="mb-3">
              <p className="text-[9px] font-bold text-purple-400 uppercase tracking-widest mb-1">Professeur</p>
              {professors.map((p, i) => <ParticipantRow key={p.socketId || i} p={p} />)}
            </div>
          )}
          {/* Students */}
          {students.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <p className="text-[9px] font-bold text-blue-400 uppercase tracking-widest">Étudiants</p>
                <span className="text-[9px] px-1.5 py-0.5 bg-blue-500/20 text-blue-400 rounded-full font-semibold">{students.length}</span>
              </div>
              {students.map((p, i) => <ParticipantRow key={p.socketId || i} p={p} />)}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ─── Annotations panel ────────────────────────────────────────────────────────
function AnnotationsPanel({ annotations, onSend }: { annotations: Annotation[]; onSend: (text: string) => void }) {
  const [text, setText] = useState('')
  const user = useAuthStore((s) => s.user)

  const handleSend = () => {
    const trimmed = text.trim()
    if (!trimmed) return
    onSend(trimmed)
    setText('')
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto space-y-2 pr-1">
        {annotations.length === 0 ? (
          <p className="text-xs text-slate-600 italic text-center py-4">Aucune annotation</p>
        ) : (
          annotations.map((a, i) => (
            <div key={a.id || i} className="bg-slate-800/60 rounded-lg p-2.5 border border-white/5">
              <p className="text-[11px] text-slate-400 mb-1">
                {a.userId === user?.id ? 'Vous' : 'Participant'} · {new Date(a.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
              </p>
              <p className="text-xs text-slate-200">{a.data?.content as string}</p>
            </div>
          ))
        )}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
          placeholder="Ajouter une note..."
          className="flex-1 bg-slate-800 border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500/50"
        />
        <button
          onClick={handleSend}
          className="p-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg transition"
        >
          {Icon.send}
        </button>
      </div>
    </div>
  )
}

// ─── History types ────────────────────────────────────────────────────────────
interface HistoryEntry {
  id: string
  entities: Entity[]
  relations: Relation[]
  graph: KnowledgeGraph
  sessionId: string
  sourceText: string
  analyzedAt: string
  sharedAt?: string
}

// ─── History panel (shared by prof + student) ─────────────────────────────────
function HistoryPanel({
  history,
  currentId,
  onSelect,
  label,
}: {
  history: HistoryEntry[]
  currentId?: string
  onSelect: (entry: HistoryEntry) => void
  label: string
}) {
  if (history.length === 0) {
    return (
      <p className="text-xs text-slate-600 italic text-center py-6">
        {label}
      </p>
    )
  }
  return (
    <div className="space-y-2">
      {history.map((entry, i) => {
        const isActive = entry.id === currentId
        const time = new Date(entry.analyzedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
        const preview = entry.sourceText?.slice(0, 60).trim()
        return (
          <button
            key={entry.id}
            onClick={() => onSelect(entry)}
            className={`w-full text-left rounded-xl px-3 py-2.5 border transition ${
              isActive
                ? 'border-cyan-500/40 bg-cyan-500/10'
                : 'border-white/6 bg-slate-800/40 hover:border-white/15 hover:bg-slate-800/60'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-semibold text-slate-400">#{history.length - i} · {time}</span>
              {entry.sharedAt && (
                <span className="text-[9px] px-1.5 py-0.5 bg-emerald-500/20 text-emerald-400 rounded-full">Partagé</span>
              )}
            </div>
            <div className="flex gap-3 text-[11px]">
              <span className="text-indigo-400 font-semibold">{entry.entities.length} entités</span>
              <span className="text-slate-500">{entry.relations.length} relations</span>
            </div>
            {preview && (
              <p className="text-[10px] text-slate-600 mt-1 truncate">{preview}…</p>
            )}
          </button>
        )
      })}
    </div>
  )
}

// ─── Professor workspace ──────────────────────────────────────────────────────
function ProfessorWorkspace({
  session,
  onChangeSession,
  initialHistory,
  onHistoryChange,
}: {
  session: Session
  onChangeSession: () => void
  initialHistory: HistoryEntry[]
  onHistoryChange: (h: HistoryEntry[]) => void
}) {
  const [inputMode, setInputMode] = useState<'text' | 'pdf' | 'url'>('text')
  const [text, setText] = useState('')
  const [urlInput, setUrlInput] = useState('')
  const [pdfFile, setPdfFile] = useState<File | null>(null)
  const [pdfExtractedText, setPdfExtractedText] = useState('')
  const [isExtracting, setIsExtracting] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)

  // Extraction PDF client-side (pdfjs-dist) — affiche le texte sous la zone PDF
  const handlePdfSelect = useCallback(async (file: File) => {
    setPdfFile(file)
    setPdfExtractedText('')
    setIsExtracting(true)
    toast('Extraction du PDF…')
    try {
      const buffer = await file.arrayBuffer()
      const pdf = await pdfjsLib.getDocument({ data: buffer }).promise
      let extracted = ''
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i)
        const content = await page.getTextContent()
        extracted += content.items.map((item: any) => item.str).join(' ') + '\n'
      }
      const trimmed = extracted.trim()
      if (!trimmed) {
        toast.error('Aucun texte extractible dans ce PDF (PDF scanné ou protégé ?)')
        return
      }
      setPdfExtractedText(trimmed)
      toast.success(`PDF extrait — ${pdf.numPages} page(s), ${trimmed.length} caractères`)
    } catch (err) {
      console.error('PDF extraction error:', err)
      toast.error('Erreur lors de la lecture du PDF')
    } finally {
      setIsExtracting(false)
    }
  }, [])
  const [copied, setCopied] = useState(false)
  const [codeCopied, setCodeCopied] = useState(false)

  // Restore ALL professor shares not already in local history
  const _restoredEntries = (session.sharedAnalyses ?? (session.sharedAnalysis ? [session.sharedAnalysis] : []))
    .filter((sa) => !initialHistory.some((h) => h.sharedAt === sa.sharedAt))
    .map((sa): HistoryEntry => ({
      id: `restored-${sa.sessionId}-${sa.sharedAt}`,
      entities: sa.entities,
      relations: sa.relations,
      graph: sa.graph,
      sessionId: sa.sessionId,
      sourceText: sa.sourceText ?? '',
      analyzedAt: sa.sharedAt,
      sharedAt: sa.sharedAt,
    }))

  // Merge DB-restored + localStorage entries, newest first by analyzedAt
  const _initHistory = [..._restoredEntries, ...initialHistory].sort(
    (a, b) => new Date(b.analyzedAt).getTime() - new Date(a.analyzedAt).getTime()
  )
  const [activeEntry, setActiveEntry] = useState<HistoryEntry | null>(_initHistory[0] ?? null)
  const [history, setHistory] = useState<HistoryEntry[]>(_initHistory)

  // Default to history tab if previous analyses exist, otherwise participants
  const [sidebarTab, setSidebarTab] = useState<'participants' | 'annotations' | 'history'>(
    _initHistory.length > 0 ? 'history' : 'participants'
  )

  // Keep parent in sync whenever history changes
  useEffect(() => { onHistoryChange(history) }, [history])

  const { connected, participants, annotations, shareAnalysis, sendAnnotation } = useClassroomSocket(session.id)

  const handleAnalyze = async () => {
    let sourceText = ''
    try {
      setIsProcessing(true)
      if (inputMode === 'text') {
        if (!text.trim()) { toast.error('Saisissez un texte à analyser'); setIsProcessing(false); return }
        sourceText = text.trim()
      } else if (inputMode === 'pdf') {
        if (!pdfExtractedText.trim()) { toast.error('Sélectionnez un fichier PDF'); setIsProcessing(false); return }
        sourceText = pdfExtractedText.trim()
      } else if (inputMode === 'url') {
        if (!urlInput.trim()) { toast.error('Saisissez une URL'); setIsProcessing(false); return }
        toast('Extraction de l\'URL…')
        const extracted = await api.extractUrl(urlInput.trim())
        sourceText = extracted.text
      }
      const res = await api.process({ text: sourceText, language: 'auto' })
      const entry: HistoryEntry = {
        id: res.sessionId || `local-${Date.now()}`,
        entities: res.entities,
        relations: res.relations,
        graph: res.graph,
        sessionId: res.sessionId,
        sourceText,
        analyzedAt: new Date().toISOString(),
      }
      setActiveEntry(entry)
      setHistory((prev) => [entry, ...prev])
      setSidebarTab('history')
      toast.success(`${res.entities.length} entités extraites`)
    } catch {
      toast.error('Erreur lors de l\'analyse')
    } finally {
      setIsProcessing(false)
    }
  }

  const handleShare = () => {
    if (!activeEntry) return
    const sharedAt = new Date().toISOString()
    const analysis: SharedAnalysis = {
      entities: activeEntry.entities,
      relations: activeEntry.relations,
      graph: activeEntry.graph,
      sessionId: activeEntry.sessionId,
      sharedAt,
      sourceText: activeEntry.sourceText,
    }
    shareAnalysis(analysis)
    // Persist to DB — students who join later will see the last shared analysis
    classroomApi.updateSession(session.id, { shared_analysis: analysis as SessionSharedAnalysis }).catch(() => {})
    setActiveEntry((e) => e ? { ...e, sharedAt } : e)
    setHistory((prev) =>
      prev.map((h) => h.id === activeEntry.id ? { ...h, sharedAt } : h)
    )
    toast.success(`Analyse partagée avec ${participants.length} participant(s)`)
  }

  const copySessionId = () => {
    navigator.clipboard.writeText(session.id)
    setCodeCopied(true)
    setTimeout(() => setCodeCopied(false), 2500)
  }

  const copyShortCode = () => {
    navigator.clipboard.writeText(session.id)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      {/* Header */}
      <div className="bg-slate-900 border-b border-white/8 px-4 py-3 flex items-center gap-3 flex-shrink-0">
        {/* Changer de session */}
        <button
          onClick={onChangeSession}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition text-xs flex-shrink-0"
          title="Retour au lobby — l'historique est conservé"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h7" />
          </svg>
          <span>Mes sessions</span>
        </button>

        <div className="flex-1 min-w-0">
          <h1 className="text-sm font-semibold text-white truncate">{session.name}</h1>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="text-[10px] text-slate-500">Session :</span>
            <code className="text-[10px] text-cyan-400 font-mono">{session.id.slice(0, 8)}…</code>
            <button onClick={copyShortCode} className="text-slate-600 hover:text-cyan-400 transition">
              {copied ? Icon.check : Icon.copy}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 text-slate-400 text-xs flex-shrink-0">
          {Icon.users}
          <span>{participants.length} connecté(s)</span>
          <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-slate-600'}`} />
        </div>

        {activeEntry && (
          <button
            onClick={handleShare}
            disabled={!!activeEntry.sharedAt}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition flex-shrink-0 ${
              activeEntry.sharedAt
                ? 'bg-emerald-600/30 text-emerald-400 cursor-default'
                : 'bg-cyan-600 hover:bg-cyan-500 text-white'
            }`}
          >
            {Icon.share}
            {activeEntry.sharedAt ? 'Partagé' : 'Partager'}
          </button>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 min-h-0">
        {/* Left: session code + text input */}
        <div className="w-72 flex-shrink-0 bg-slate-900/50 border-r border-white/8 flex flex-col p-4 gap-3 overflow-y-auto">

          {/* ── Code session card ── */}
          <div className="bg-gradient-to-br from-purple-900/40 to-cyan-900/30 border border-purple-500/25 rounded-xl p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold text-purple-300 uppercase tracking-widest">Code session</span>
              <span className="text-[9px] text-slate-500">à donner aux étudiants</span>
            </div>
            <div className="bg-slate-900/70 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
              <code className="text-xs font-mono text-cyan-300 break-all leading-relaxed">{session.id}</code>
              <button
                onClick={copySessionId}
                className={`flex-shrink-0 p-1.5 rounded-lg transition ${
                  codeCopied ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-700 hover:bg-slate-600 text-slate-300'
                }`}
                title="Copier le code complet"
              >
                {codeCopied ? Icon.check : Icon.copy}
              </button>
            </div>
            {codeCopied && (
              <p className="text-[10px] text-emerald-400 mt-1.5 text-center">Code copié !</p>
            )}
          </div>

          {/* ── Input mode tabs ── */}
          <div>
            <h3 className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Source à analyser</h3>
            <div className="flex rounded-lg overflow-hidden border border-white/10">
              {(['text', 'pdf', 'url'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setInputMode(mode)}
                  className={`flex-1 py-1.5 text-[11px] font-medium transition ${
                    inputMode === mode
                      ? 'bg-slate-700 text-cyan-300'
                      : 'bg-slate-800/50 text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {mode === 'text' ? 'Texte' : mode === 'pdf' ? 'PDF' : 'URL'}
                </button>
              ))}
            </div>
          </div>

          {inputMode === 'text' && (
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Collez ici votre texte historique…"
              className="flex-1 min-h-[180px] bg-slate-800 border border-white/10 rounded-lg px-3 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500/40 resize-none"
            />
          )}

          {inputMode === 'url' && (
            <div className="flex flex-col gap-2">
              <input
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
                placeholder="https://..."
                type="url"
                className="w-full bg-slate-800 border border-white/10 rounded-lg px-3 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500/40"
              />
              <p className="text-[10px] text-slate-600">Le contenu de la page sera extrait automatiquement</p>
            </div>
          )}

          {inputMode === 'pdf' && (
            <div className="flex flex-col gap-2">
              {/* Zone de sélection du fichier PDF */}
              <label className={`flex flex-col items-center justify-center w-full min-h-[80px] border border-dashed rounded-lg cursor-pointer transition bg-slate-800/10 ${
                isExtracting
                  ? 'border-cyan-500/40 bg-slate-800/30'
                  : 'border-white/15 hover:border-cyan-500/30 hover:bg-slate-800/30'
              }`}>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handlePdfSelect(f) }}
                  className="hidden"
                  disabled={isExtracting}
                />
                {isExtracting ? (
                  <div className="text-center px-4 py-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-700 flex items-center justify-center text-xs font-bold text-slate-300 mx-auto mb-1">PDF</div>
                    <p className="text-xs text-cyan-400">Extraction en cours…</p>
                  </div>
                ) : pdfFile ? (
                  <div className="text-center px-4 py-3">
                    <p className="text-sm text-cyan-300 font-medium truncate max-w-[200px]">{pdfFile.name}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">{(pdfFile.size / 1024).toFixed(0)} Ko — cliquez pour changer</p>
                  </div>
                ) : (
                  <div className="text-center px-4 py-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-700 flex items-center justify-center text-xs font-bold text-slate-300 mx-auto mb-1">PDF</div>
                    <p className="text-xs text-slate-400">Cliquez pour choisir un PDF</p>
                  </div>
                )}
              </label>

              {/* Texte extrait — affiché sous la barre PDF, éditable */}
              {pdfExtractedText && (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-500 uppercase tracking-wider">
                      Texte extrait — {pdfExtractedText.length} caractères
                    </span>
                    <button
                      onClick={() => setPdfExtractedText('')}
                      className="text-[10px] text-slate-600 hover:text-red-400 transition"
                    >
                      ✕ effacer
                    </button>
                  </div>
                  <textarea
                    value={pdfExtractedText}
                    onChange={(e) => setPdfExtractedText(e.target.value)}
                    className="min-h-[180px] bg-slate-800 border border-cyan-500/20 rounded-lg px-3 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500/40 resize-none"
                  />
                </div>
              )}
            </div>
          )}

          <button
            onClick={handleAnalyze}
            disabled={
              isProcessing ||
              isExtracting ||
              (inputMode === 'text' && !text.trim()) ||
              (inputMode === 'url' && !urlInput.trim()) ||
              (inputMode === 'pdf' && !pdfExtractedText.trim())
            }
            className="w-full py-2.5 bg-gradient-to-r from-cyan-600 to-purple-600 text-white text-sm font-medium rounded-lg disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90 transition"
          >
            {isProcessing ? 'Analyse en cours…' : 'Analyser'}
          </button>
        </div>

        {/* Center: visualization */}
        <div className="flex-1 min-w-0 bg-slate-950">
          {activeEntry ? (
            <SessionVisualization
              entities={activeEntry.entities}
              relations={activeEntry.relations}
              graph={activeEntry.graph}
              sessionId={activeEntry.sessionId}
              isProcessing={isProcessing}
              sourceText={activeEntry.sourceText}
            />
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center px-8">
              <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center mb-4">
                <svg className="w-8 h-8 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <p className="text-slate-500 text-sm">Collez un texte et cliquez sur <strong className="text-slate-300">Analyser</strong></p>
              <p className="text-slate-600 text-xs mt-1">Partagez ensuite avec vos étudiants via le bouton en haut</p>
            </div>
          )}
        </div>

        {/* Right: sidebar */}
        <div className="w-64 flex-shrink-0 bg-slate-900/50 border-l border-white/8 flex flex-col">
          <div className="flex border-b border-white/8">
            {(['participants', 'history', 'annotations'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setSidebarTab(tab)}
                className={`flex-1 py-2 text-[10px] font-medium transition ${
                  sidebarTab === tab ? 'text-cyan-300 border-b-2 border-cyan-400' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {tab === 'participants' ? `Participants (${participants.length})`
                  : tab === 'history' ? `Historique (${history.length})`
                  : `Notes (${annotations.length})`}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            {sidebarTab === 'participants' && (
              <ParticipantsList participants={participants} connected={connected} />
            )}
            {sidebarTab === 'history' && (
              <HistoryPanel
                history={history}
                currentId={activeEntry?.id}
                onSelect={(entry) => { setActiveEntry(entry); setText(entry.sourceText) }}
                label="Aucune analyse — analysez un texte pour commencer"
              />
            )}
            {sidebarTab === 'annotations' && (
              <AnnotationsPanel annotations={annotations} onSend={sendAnnotation} />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Student workspace ────────────────────────────────────────────────────────
function StudentWorkspace({
  session,
  onChangeSession,
  onQuit,
  initialHistory,
  onHistoryChange,
  studentProfile,
  onEditProfile,
}: {
  session: Session
  onChangeSession: () => void
  onQuit: () => void
  initialHistory: HistoryEntry[]
  onHistoryChange: (h: HistoryEntry[]) => void
  studentProfile?: StudentProfile | null
  onEditProfile?: () => void
}) {
  const [sidebarTab, setSidebarTab] = useState<'history' | 'annotations'>('history')
  const [sidebarOpen, setSidebarOpen] = useState(true)

  // Restore ALL professor shares not already in local history
  const _restoredEntriesS = (session.sharedAnalyses ?? (session.sharedAnalysis ? [session.sharedAnalysis] : []))
    .filter((sa) => !initialHistory.some((h) => h.sharedAt === sa.sharedAt))
    .map((sa): HistoryEntry => ({
      id: `restored-${sa.sessionId}-${sa.sharedAt}`,
      entities: sa.entities,
      relations: sa.relations,
      graph: sa.graph,
      sessionId: sa.sessionId,
      sourceText: sa.sourceText ?? '',
      analyzedAt: sa.sharedAt,
      sharedAt: sa.sharedAt,
    }))

  // Merge DB-restored + localStorage, newest first
  const _initHistoryS = [..._restoredEntriesS, ...initialHistory].sort(
    (a, b) => new Date(b.analyzedAt).getTime() - new Date(a.analyzedAt).getTime()
  )
  const [history, setHistory] = useState<HistoryEntry[]>(_initHistoryS)
  const [activeEntry, setActiveEntry] = useState<HistoryEntry | null>(_initHistoryS[0] ?? null)

  const { connected, participants, sharedAnalysis, annotations, sendAnnotation, requestSync } = useClassroomSocket(session.id)

  // Keep parent in sync
  useEffect(() => { onHistoryChange(history) }, [history])

  // Each time professor shares a new analysis, push to history
  useEffect(() => {
    if (!sharedAnalysis) return
    const entry: HistoryEntry = {
      id: sharedAnalysis.sessionId + '-' + sharedAnalysis.sharedAt,
      entities: sharedAnalysis.entities,
      relations: sharedAnalysis.relations,
      graph: sharedAnalysis.graph,
      sessionId: sharedAnalysis.sessionId,
      sourceText: sharedAnalysis.sourceText || '',
      analyzedAt: sharedAnalysis.sharedAt,
      sharedAt: sharedAnalysis.sharedAt,
    }
    setHistory((prev) => {
      const exists = prev.some((h) => h.id === entry.id)
      if (exists) return prev
      return [entry, ...prev]
    })
    setActiveEntry(entry)
  }, [sharedAnalysis])

  useEffect(() => {
    const t = setTimeout(requestSync, 1500)
    return () => clearTimeout(t)
  }, [requestSync])

  // Personalize default visualization tab based on student's learning style
  const preferredTab: TabId = studentProfile?.styleApprentissage === 'visuel' ? 'map' : 'results'

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      {/* Header */}
      <div className="bg-slate-900 border-b border-white/8 px-4 py-3 flex items-center gap-3 flex-shrink-0">

        {/* Changer de session — garde l'historique, reste participant */}
        <button
          onClick={onChangeSession}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition text-xs flex-shrink-0"
          title="Retour au lobby — vous restez dans cette session, l'historique est conservé"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h7" />
          </svg>
          <span>Sessions</span>
        </button>

        {/* Quitter définitivement */}
        <button
          onClick={onQuit}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-500/20 hover:bg-red-500/10 text-red-400 hover:text-red-300 transition text-xs flex-shrink-0"
          title="Quitter et se désincrire de cette session"
        >
          {Icon.exit}
          <span>Quitter</span>
        </button>

        <div className="flex-1 min-w-0">
          <h1 className="text-sm font-semibold text-white truncate">{session.name}</h1>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {activeEntry
              ? `Analyse reçue · ${activeEntry.entities.length} entités · ${activeEntry.relations.length} relations`
              : 'En attente du professeur…'}
          </p>
        </div>

        {/* Student profile badge */}
        {studentProfile && (
          <button
            onClick={onEditProfile}
            title="Modifier mon profil"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/8 bg-slate-800/60 hover:border-white/20 transition text-[10px] text-slate-400 hover:text-slate-200 flex-shrink-0"
          >
            <span className="text-xs">{studentProfile.styleApprentissage === 'visuel' ? 'V' : studentProfile.styleApprentissage === 'lecture' ? 'L' : 'M'}</span>
            <span className="max-w-[80px] truncate">{studentProfile.filiere}</span>
            <span className="text-slate-600">·</span>
            <span>{studentProfile.niveau}</span>
          </button>
        )}

        <div className="flex items-center gap-2 text-slate-400 text-xs flex-shrink-0">
          {Icon.users}
          <span>{participants.length} connecté(s)</span>
          <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-slate-600'}`} />
        </div>

        <button
          onClick={() => setSidebarOpen((v) => !v)}
          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition text-xs flex-shrink-0"
        >
          {sidebarOpen ? 'Masquer ›' : '‹ Panneau'}
        </button>
      </div>

      {/* Body */}
      <div className="flex flex-1 min-h-0">
        {/* Main content */}
        <div className="flex-1 min-w-0">
          {!activeEntry ? (
            <WaitingScreen connected={connected} sessionName={session.name} />
          ) : (
            <SessionVisualization
              entities={activeEntry.entities}
              relations={activeEntry.relations}
              graph={activeEntry.graph}
              sessionId={activeEntry.sessionId}
              isProcessing={false}
              sourceText={activeEntry.sourceText}
              defaultTab={preferredTab}
              readOnly
            />
          )}
        </div>

        {/* Right sidebar: history + annotations */}
        {sidebarOpen && (
          <div className="w-64 flex-shrink-0 bg-slate-900/50 border-l border-white/8 flex flex-col">
            <div className="flex border-b border-white/8">
              {(['history', 'annotations'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setSidebarTab(tab)}
                  className={`flex-1 py-2.5 text-[10px] font-medium transition ${
                    sidebarTab === tab ? 'text-cyan-300 border-b-2 border-cyan-400' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {tab === 'history'
                    ? `Historique (${history.length})`
                    : `Notes (${annotations.length})`}
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              {sidebarTab === 'history' ? (
                <HistoryPanel
                  history={history}
                  currentId={activeEntry?.id}
                  onSelect={setActiveEntry}
                  label="En attente de la première analyse du professeur…"
                />
              ) : (
                <AnnotationsPanel annotations={annotations} onSend={sendAnnotation} />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Waiting screen ───────────────────────────────────────────────────────────
function WaitingScreen({ connected, sessionName }: { connected: boolean; sessionName: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center px-8">
      <div className="relative mb-6">
        <div className="w-20 h-20 rounded-full bg-slate-800/80 flex items-center justify-center">
          <svg className="w-10 h-10 text-cyan-400/60 animate-spin" style={{ animationDuration: '3s' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <span className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-slate-950 ${connected ? 'bg-emerald-400' : 'bg-slate-600'}`} />
      </div>
      <h2 className="text-lg font-semibold text-white mb-2">En attente du professeur</h2>
      <p className="text-slate-400 text-sm max-w-xs">
        Vous êtes connecté à la session <strong className="text-slate-200">« {sessionName} »</strong>.
        La visualisation apparaîtra automatiquement lorsque le professeur partage son analyse.
      </p>
      <div className="mt-6 flex gap-2">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="w-2 h-2 rounded-full bg-cyan-400/40 animate-bounce"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </div>
    </div>
  )
}

// ─── Session lobby ────────────────────────────────────────────────────────────
function SessionLobby({
  onEnterSession,
  sessionHistoryCount = {},
  studentProfile,
  onEditProfile,
}: {
  onEnterSession: (session: Session) => void
  sessionHistoryCount?: Record<string, HistoryEntry[]>
  studentProfile?: StudentProfile | null
  onEditProfile?: () => void
}) {
  const user = useAuthStore((s) => s.user)
  const isProfessor = useAuthStore((s) => s.isProfessor())

  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [joinCode, setJoinCode] = useState('')
  const [joining, setJoining] = useState(false)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newNiveau, setNewNiveau] = useState('')
  const [newMatiere, setNewMatiere] = useState('')
  const [showCreate, setShowCreate] = useState(false)

  const NIVEAUX = ['Bac', 'Bac+1 / Licence 1', 'Bac+2 / Licence 2', 'Bac+3 / Licence 3', 'Bac+4 / Master 1', 'Bac+5 / Master 2', 'Doctorat', 'Formation continue']
  const MATIERES = ['Histoire', 'Géographie', 'Histoire-Géographie', 'Sciences Sociales', 'Anthropologie', 'Archéologie', 'Langue & Civilisation arabe', 'Autre']

  useEffect(() => {
    loadSessions()
  }, [])

  async function loadSessions() {
    try {
      setLoading(true)
      const items = await classroomApi.listSessions()
      setSessions(items)
    } catch {
      toast.error('Impossible de charger les sessions')
    } finally {
      setLoading(false)
    }
  }

  async function handleCreate() {
    if (!newName.trim()) { toast.error('Saisissez un nom'); return }
    try {
      setCreating(true)
      const session = await classroomApi.createSession({
        name: newName.trim(),
        description: newDesc.trim(),
        niveau: newNiveau || undefined,
        matiere: newMatiere || undefined,
      })
      toast.success('Session créée')
      setNewName(''); setNewDesc(''); setNewNiveau(''); setNewMatiere('')
      setShowCreate(false)
      onEnterSession(session)
    } catch {
      toast.error('Impossible de créer la session')
    } finally {
      setCreating(false)
    }
  }

  async function handleJoin() {
    const code = joinCode.trim()
    if (!code) { toast.error('Saisissez un code de session'); return }
    try {
      setJoining(true)
      const session = await classroomApi.joinSession(code)
      toast.success('Session rejointe')
      onEnterSession(session)
    } catch {
      toast.error('Session introuvable ou accès refusé')
    } finally {
      setJoining(false)
    }
  }

  async function handleDelete(e: React.MouseEvent, sessionId: string) {
    e.stopPropagation()
    try {
      await classroomApi.deleteSession(sessionId)
      setSessions((prev) => prev.filter((s) => s.id !== sessionId))
      toast.success('Session supprimée')
    } catch {
      toast.error('Impossible de supprimer la session')
    }
  }

  return (
    <div className="min-h-screen bg-slate-950">
      {/* Header */}
      <div className="bg-slate-900 border-b border-white/8 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <span className="w-8 h-8 bg-gradient-to-br from-purple-500 to-cyan-500 rounded-lg flex items-center justify-center text-xs font-bold text-white">TA</span>
              Mode Classroom
            </h1>
            <p className="text-slate-500 text-sm mt-0.5">
              {isProfessor
                ? 'Créez une session et partagez vos analyses avec vos étudiants'
                : 'Rejoignez la session de votre professeur pour explorer les visualisations'}
            </p>
          </div>
          {isProfessor && (
            <button
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-cyan-600 text-white text-sm font-medium rounded-lg hover:opacity-90 transition"
            >
              {Icon.plus} Nouvelle session
            </button>
          )}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: join / create form */}
        <div className="lg:col-span-1 space-y-4">
          {/* Join card (always visible for students, also for professors who want to join someone else's) */}
          {!isProfessor && (
            <div className="bg-slate-900 rounded-xl border border-white/8 p-5">
              <h2 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-cyan-500/20 flex items-center justify-center text-cyan-400 text-xs">→</span>
                Rejoindre une session
              </h2>
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
                placeholder="Code ou ID de session"
                className="w-full bg-slate-800 border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-500/40 mb-3"
              />
              <button
                onClick={handleJoin}
                disabled={joining}
                className="w-full py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium rounded-lg disabled:opacity-40 transition"
              >
                {joining ? 'Connexion…' : 'Rejoindre'}
              </button>
              <p className="text-[11px] text-slate-600 mt-2 text-center">Demandez le code à votre professeur</p>
            </div>
          )}

          {/* Free analysis — students can experiment on their own texts (revision, exposés…) */}
          {!isProfessor && (
            <div className="bg-gradient-to-br from-purple-900/40 to-cyan-900/30 rounded-xl border border-purple-500/20 p-5">
              <h2 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-purple-500/20 flex items-center justify-center text-purple-300 text-xs font-bold">A</span>
                Analyse libre
              </h2>
              <p className="text-[11px] text-slate-400 leading-relaxed mb-3">
                Testez l'application sur vos propres textes — révisions, exposés, recherches personnelles.
              </p>
              <Link
                to="/explorer"
                className="block w-full text-center py-2.5 bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white text-sm font-medium rounded-lg transition shadow-sm"
              >
                Lancer une analyse →
              </Link>
            </div>
          )}

          {/* Create form (professor only) */}
          {isProfessor && showCreate && (
            <div className="bg-slate-900 rounded-xl border border-purple-500/20 p-5 space-y-2">
              <h2 className="text-sm font-semibold text-white mb-1">Nouvelle session</h2>

              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nom de la session *"
                className="w-full bg-slate-800 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-purple-500/40"
              />

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-500 mb-1 block">Niveau</label>
                  <select
                    value={newNiveau}
                    onChange={(e) => setNewNiveau(e.target.value)}
                    className="w-full bg-slate-800 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-purple-500/40"
                  >
                    <option value="">— Choisir —</option>
                    {NIVEAUX.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 mb-1 block">Matière</label>
                  <select
                    value={newMatiere}
                    onChange={(e) => setNewMatiere(e.target.value)}
                    className="w-full bg-slate-800 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-purple-500/40"
                  >
                    <option value="">— Choisir —</option>
                    {MATIERES.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
              </div>

              <textarea
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Description détaillée (objectifs pédagogiques, contexte…)"
                rows={3}
                className="w-full bg-slate-800 border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-purple-500/40 resize-none"
              />

              <div className="flex gap-2 pt-1">
                <button onClick={() => setShowCreate(false)} className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm rounded-lg transition">
                  Annuler
                </button>
                <button onClick={handleCreate} disabled={creating} className="flex-1 py-2 bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium rounded-lg disabled:opacity-40 transition">
                  {creating ? 'Création…' : 'Créer'}
                </button>
              </div>
            </div>
          )}

          {/* Profile card */}
          {!isProfessor && studentProfile ? (
            <div className="bg-slate-900/50 rounded-xl border border-white/5 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-300">Mon profil</p>
                <button onClick={onEditProfile} className="text-[10px] text-cyan-500 hover:text-cyan-400 transition">
                  Modifier
                </button>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 text-[10px] w-14 flex-shrink-0">Niveau</span>
                  <span className="text-[11px] text-slate-300 font-medium">{studentProfile.niveau}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 text-[10px] w-14 flex-shrink-0">Filière</span>
                  <span className="text-[11px] text-slate-300 font-medium">{studentProfile.filiere}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 text-[10px] w-14 flex-shrink-0">Objectif</span>
                  <span className="text-[11px] text-slate-300">
                    {studentProfile.objectif === 'revision' ? 'Révision'
                      : studentProfile.objectif === 'expose' ? 'Exposé'
                      : studentProfile.objectif === 'recherche' ? 'Recherche'
                      : 'Approfondissement'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 text-[10px] w-14 flex-shrink-0">Style</span>
                  <span className="text-[11px] text-slate-300">
                    {studentProfile.styleApprentissage === 'visuel' ? 'Visuel'
                      : studentProfile.styleApprentissage === 'lecture' ? 'Lecture'
                      : 'Mixte'}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-slate-900/50 rounded-xl border border-white/5 p-4 text-xs text-slate-500 space-y-1.5">
              <p className="font-medium text-slate-400">Votre rôle</p>
              <p className="capitalize">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                  isProfessor ? 'bg-purple-500/20 text-purple-300' : 'bg-blue-500/20 text-blue-300'
                }`}>
                  {user?.role}
                </span>
                {' '}{user?.fullName || user?.username}
              </p>
              {user?.institution && <p>{user.institution}</p>}
              {!isProfessor && (
                <button onClick={onEditProfile} className="mt-1 text-[11px] text-cyan-500 hover:text-cyan-400 transition underline underline-offset-2">
                  Compléter mon profil →
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right: sessions list */}
        <div className="lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-300 mb-3">
            {isProfessor ? 'Mes sessions' : 'Sessions rejointes'}
          </h2>
          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="h-24 bg-slate-900/50 rounded-xl border border-white/5 animate-pulse" />
              ))}
            </div>
          ) : sessions.length === 0 ? (
            <div className="bg-slate-900/30 rounded-xl border border-white/5 p-10 text-center">
              <p className="text-slate-500 text-sm">
                {isProfessor ? 'Aucune session — créez-en une pour commencer' : 'Aucune session rejointe'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  onClick={() => onEnterSession(session)}
                  className="bg-slate-900 rounded-xl border border-white/8 p-4 cursor-pointer hover:border-cyan-500/30 hover:bg-slate-800/60 transition group"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-semibold text-white truncate group-hover:text-cyan-300 transition">
                        {session.name}
                      </h3>
                      {session.description && (
                        <p className="text-xs text-slate-500 mt-0.5 truncate">{session.description}</p>
                      )}
                      {(session.niveau || session.matiere) && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {session.niveau && (
                            <span className="text-[10px] px-1.5 py-0.5 bg-purple-500/15 text-purple-300 rounded-full border border-purple-500/20">
                              {session.niveau}
                            </span>
                          )}
                          {session.matiere && (
                            <span className="text-[10px] px-1.5 py-0.5 bg-indigo-500/15 text-indigo-300 rounded-full border border-indigo-500/20">
                              {session.matiere}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="flex items-center gap-3 mt-2">
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                          session.status === 'active' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-700 text-slate-500'
                        }`}>
                          {session.status}
                        </span>
                        <span className="text-[11px] text-slate-600">
                          {new Date(session.createdAt).toLocaleDateString('fr-FR')}
                        </span>
                        <code className="text-[10px] text-slate-600 font-mono">{session.id.slice(0, 8)}</code>
                        {(sessionHistoryCount[session.id]?.length ?? 0) > 0 && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-indigo-500/20 text-indigo-400 rounded-full">
                            {sessionHistoryCount[session.id].length} analyse(s)
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 ml-3">
                      <span className="text-xs text-cyan-400 group-hover:text-cyan-300 transition">Entrer →</span>
                      {isProfessor && (
                        <button
                          onClick={(e) => handleDelete(e, session.id)}
                          className="opacity-0 group-hover:opacity-100 p-1 text-slate-600 hover:text-red-400 transition rounded"
                          title="Supprimer"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── localStorage helpers ─────────────────────────────────────────────────────
const HISTORY_STORAGE_KEY = 'ta-classroom-history'
const MAX_ENTRIES_PER_SESSION = 10

// ─── Student profile ──────────────────────────────────────────────────────────
interface StudentProfile {
  niveau: string
  filiere: string
  objectif: 'revision' | 'expose' | 'recherche' | 'approfondissement'
  styleApprentissage: 'visuel' | 'lecture' | 'mixte'
  completedAt: string
}

const STUDENT_PROFILE_KEY = 'ta-student-profile'

function loadStudentProfile(): StudentProfile | null {
  try {
    const raw = localStorage.getItem(STUDENT_PROFILE_KEY)
    return raw ? (JSON.parse(raw) as StudentProfile) : null
  } catch { return null }
}

function saveStudentProfile(profile: StudentProfile) {
  try { localStorage.setItem(STUDENT_PROFILE_KEY, JSON.stringify(profile)) } catch {}
}

function loadHistoryMap(): Record<string, HistoryEntry[]> {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Record<string, HistoryEntry[]>) : {}
  } catch {
    return {}
  }
}

function saveHistoryMap(map: Record<string, HistoryEntry[]>) {
  try {
    // Keep only MAX_ENTRIES_PER_SESSION per session to avoid storage quota issues
    const trimmed: Record<string, HistoryEntry[]> = {}
    for (const [sid, entries] of Object.entries(map)) {
      trimmed[sid] = entries.slice(0, MAX_ENTRIES_PER_SESSION)
    }
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(trimmed))
  } catch {
    // Storage full — clear and retry once
    try { localStorage.removeItem(HISTORY_STORAGE_KEY) } catch { /* ignore */ }
  }
}

// ─── Student onboarding modal ─────────────────────────────────────────────────
const NIVEAUX_PROF = ['Bac', 'Bac+1', 'Bac+2', 'Bac+3', 'Bac+4 / Master 1', 'Bac+5 / Master 2', 'Doctorat']
const FILIERES = ['Histoire', 'Géographie', 'Histoire-Géographie', 'Sciences Sociales', 'Droit', 'Économie', 'Langues & Civilisations', 'Anthropologie', 'Archéologie', 'Autre']

const OBJECTIFS = [
  { id: 'revision'        , label: 'Réviser un cours'      , desc: 'Consolider ce que j\'ai appris en classe' },
  { id: 'expose'          , label: 'Préparer un exposé'    , desc: 'Travailler sur une présentation ou un devoir' },
  { id: 'recherche'       , label: 'Recherche personnelle' , desc: 'Explorer un sujet qui m\'intéresse' },
  { id: 'approfondissement', label: 'Approfondir'          , desc: 'Aller au-delà du programme' },
] as const

const STYLES = [
  { id: 'visuel' , label: 'Cartes & Visuels', desc: 'Je comprends mieux avec des cartes, graphes et timelines' },
  { id: 'lecture', label: 'Lecture & Textes', desc: 'Je préfère lire les résultats et les détails textuels' },
  { id: 'mixte'  , label: 'Les deux'        , desc: 'Je m\'adapte selon le contenu' },
] as const

function StudentOnboardingModal({
  username,
  onComplete,
  onSkip,
}: {
  username: string
  onComplete: (p: StudentProfile) => void
  onSkip: () => void
}) {
  const [step, setStep]       = useState(1)
  const [niveau, setNiveau]   = useState('')
  const [filiere, setFiliere] = useState('')
  const [objectif, setObjectif] = useState<StudentProfile['objectif'] | ''>('')
  const [style, setStyle]       = useState<StudentProfile['styleApprentissage'] | ''>('')

  const canNext1 = niveau !== '' && filiere !== ''
  const canNext2 = objectif !== ''
  const canDone  = style !== ''

  const handleComplete = () => {
    if (!canDone || !objectif) return
    const profile: StudentProfile = {
      niveau, filiere,
      objectif: objectif as StudentProfile['objectif'],
      styleApprentissage: style as StudentProfile['styleApprentissage'],
      completedAt: new Date().toISOString(),
    }
    saveStudentProfile(profile)
    onComplete(profile)
  }

  return (
    <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="p-6 border-b border-white/8 flex-shrink-0">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center text-sm font-bold text-white">TA</div>
            <div>
              <h2 className="text-base font-bold text-white">Bienvenue, {username} !</h2>
              <p className="text-xs text-slate-400">Personnalisez votre expérience en 3 étapes</p>
            </div>
          </div>
          <div className="flex gap-1.5">
            {[1, 2, 3].map((s) => (
              <div key={s} className={`h-1 flex-1 rounded-full transition-all duration-300 ${s <= step ? 'bg-gradient-to-r from-cyan-400 to-purple-400' : 'bg-slate-700'}`} />
            ))}
          </div>
          <p className="text-[10px] text-slate-500 mt-2">
            {step === 1 ? 'Étape 1/3 — Profil académique' : step === 2 ? 'Étape 2/3 — Votre objectif' : 'Étape 3/3 — Style d\'apprentissage'}
          </p>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <label className="text-xs font-medium text-slate-300 mb-2 block">Niveau d'études</label>
                <div className="grid grid-cols-2 gap-2">
                  {NIVEAUX_PROF.map((n) => (
                    <button key={n} onClick={() => setNiveau(n)}
                      className={`px-3 py-2 rounded-lg text-xs border transition text-left ${
                        niveau === n
                          ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300 font-medium'
                          : 'border-white/8 bg-slate-800/60 text-slate-400 hover:border-white/20 hover:text-slate-200'
                      }`}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-300 mb-2 block">Filière / Domaine</label>
                <div className="grid grid-cols-2 gap-2">
                  {FILIERES.map((f) => (
                    <button key={f} onClick={() => setFiliere(f)}
                      className={`px-3 py-2 rounded-lg text-xs border transition text-left ${
                        filiere === f
                          ? 'border-purple-500/60 bg-purple-500/15 text-purple-300 font-medium'
                          : 'border-white/8 bg-slate-800/60 text-slate-400 hover:border-white/20 hover:text-slate-200'
                      }`}>
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-300 mb-3">Pourquoi utilisez-vous cette application ?</p>
              {OBJECTIFS.map((o) => (
                <button key={o.id} onClick={() => setObjectif(o.id)}
                  className={`w-full flex items-center gap-3 p-3.5 rounded-xl border transition ${
                    objectif === o.id
                      ? 'border-cyan-500/50 bg-cyan-500/10'
                      : 'border-white/8 bg-slate-800/40 hover:border-white/20 hover:bg-slate-800/60'
                  }`}>
                  <div className="text-left flex-1">
                    <p className={`text-sm font-medium ${objectif === o.id ? 'text-cyan-300' : 'text-slate-200'}`}>{o.label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{o.desc}</p>
                  </div>
                  {objectif === o.id && <span className="w-2 h-2 rounded-full bg-cyan-400 flex-shrink-0" />}
                </button>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-300 mb-3">Comment apprenez-vous le mieux ?</p>
              {STYLES.map((s) => (
                <button key={s.id} onClick={() => setStyle(s.id)}
                  className={`w-full flex items-center gap-3 p-3.5 rounded-xl border transition ${
                    style === s.id
                      ? 'border-purple-500/50 bg-purple-500/10'
                      : 'border-white/8 bg-slate-800/40 hover:border-white/20 hover:bg-slate-800/60'
                  }`}>
                  <div className="text-left flex-1">
                    <p className={`text-sm font-medium ${style === s.id ? 'text-purple-300' : 'text-slate-200'}`}>{s.label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{s.desc}</p>
                  </div>
                  {style === s.id && <span className="w-2 h-2 rounded-full bg-purple-400 flex-shrink-0" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 pb-6 pt-4 border-t border-white/8 flex items-center justify-between flex-shrink-0">
          <button onClick={onSkip} className="text-xs text-slate-600 hover:text-slate-400 transition underline underline-offset-2">
            Passer pour l'instant
          </button>
          <div className="flex gap-2">
            {step > 1 && (
              <button onClick={() => setStep((s) => s - 1)}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm transition">
                ← Retour
              </button>
            )}
            {step < 3 ? (
              <button onClick={() => setStep((s) => s + 1)}
                disabled={(step === 1 && !canNext1) || (step === 2 && !canNext2)}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium transition disabled:opacity-40 disabled:cursor-not-allowed">
                Suivant →
              </button>
            ) : (
              <button onClick={handleComplete} disabled={!canDone}
                className="px-5 py-2 rounded-lg bg-gradient-to-r from-cyan-600 to-purple-600 text-white text-sm font-medium transition disabled:opacity-40 disabled:cursor-not-allowed">
                Commencer
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Main ClassroomPage ───────────────────────────────────────────────────────
export default function ClassroomPage() {
  const [activeSession, setActiveSession] = useState<Session | null>(null)
  // History is kept per session — persisted to localStorage so page refresh keeps it
  const [historyMap, setHistoryMap] = useState<Record<string, HistoryEntry[]>>(loadHistoryMap)
  const isProfessor = useAuthStore((s) => s.isProfessor())
  const user = useAuthStore((s) => s.user)

  // Student profile — modal shown once on first classroom visit
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(() =>
    !useAuthStore.getState().isProfessor() ? loadStudentProfile() : null
  )
  const [showProfileModal, setShowProfileModal] = useState(() =>
    !useAuthStore.getState().isProfessor() && loadStudentProfile() === null
  )

  const updateHistory = (sessionId: string, entries: HistoryEntry[]) => {
    setHistoryMap((prev) => {
      const next = { ...prev, [sessionId]: entries }
      saveHistoryMap(next)
      return next
    })
  }

  // "Back to lobby" — keeps history, does NOT leave the session
  const handleChangeSession = () => setActiveSession(null)

  // "Quit session" — students leave the session participant list
  const handleQuit = async () => {
    if (activeSession && !isProfessor) {
      try { await classroomApi.leaveSession(activeSession.id) } catch { /* ignore */ }
    }
    setActiveSession(null)
  }

  const handleProfileComplete = (profile: StudentProfile) => {
    setStudentProfile(profile)
    setShowProfileModal(false)
  }

  if (!activeSession) {
    return (
      <>
        {showProfileModal && !isProfessor && (
          <StudentOnboardingModal
            username={user?.fullName || user?.username || 'étudiant'}
            onComplete={handleProfileComplete}
            onSkip={() => setShowProfileModal(false)}
          />
        )}
        <SessionLobby
          onEnterSession={setActiveSession}
          sessionHistoryCount={historyMap}
          studentProfile={studentProfile}
          onEditProfile={() => setShowProfileModal(true)}
        />
      </>
    )
  }

  if (isProfessor) {
    return (
      <ProfessorWorkspace
        session={activeSession}
        onChangeSession={handleChangeSession}
        initialHistory={historyMap[activeSession.id] ?? []}
        onHistoryChange={(h) => updateHistory(activeSession.id, h)}
      />
    )
  }

  return (
    <>
      {showProfileModal && (
        <StudentOnboardingModal
          username={user?.fullName || user?.username || 'étudiant'}
          onComplete={handleProfileComplete}
          onSkip={() => setShowProfileModal(false)}
        />
      )}
      <StudentWorkspace
        session={activeSession}
        onChangeSession={handleChangeSession}
        onQuit={handleQuit}
        initialHistory={historyMap[activeSession.id] ?? []}
        onHistoryChange={(h) => updateHistory(activeSession.id, h)}
        studentProfile={studentProfile}
        onEditProfile={() => setShowProfileModal(true)}
      />
    </>
  )
}
