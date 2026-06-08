import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import { api } from '@/services/api'
import { localHistory, type LocalHistoryEntry } from '@/services/historyStore'
import { useStore } from '@/store'
import type { AIInsightCard, DocumentKind, IntakePreferences, ProcessRequest } from '@/types'
import ResultsPanel from '@/components/ResultsPanel'
import HistoryPanel from '@/components/History/HistoryPanel'
import { useAuthStore } from '@/store/authStore'
import { buildDocumentUnderstanding } from '@/services/documentInsights'
import UnderstandingPanel from '@/components/Insight/UnderstandingPanel'

const MapView          = lazy(() => import('@/components/Map/MapView'))
const TimelineView     = lazy(() => import('@/components/Timeline/TimelineView'))
const HistoricalGraphView = lazy(() => import('@/components/HistoricalGraph/HistoricalGraphView'))
const WhatIfPanel      = lazy(() => import('@/components/WhatIf/WhatIfPanel'))
const PropagationPanel = lazy(() => import('@/components/Propagation/PropagationPanel'))
const SummaryPanel     = lazy(() => import('@/components/Summary/SummaryPanel'))

function TabSkeleton() {
  return (
    <div className="p-8 flex flex-col items-center justify-center gap-4 min-h-[300px]">
      <div className="w-10 h-10 rounded-full border-2 border-cyan-500/40 border-t-cyan-400 animate-spin" />
      <p className="text-xs text-slate-500">Chargement du module…</p>
    </div>
  )
}

// Fonction utilitaire pour déclencher le téléchargement
const downloadFile = (blob: Blob, filename: string) => {
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.URL.revokeObjectURL(url)
}

// PDF.js for text extraction
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

// Use bundled local worker — avoids CDN version mismatch with pdfjs-dist v5.x
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl


type ExplorerTab = 'results' | 'map' | 'frise' | 'knowledge' | 'analytics' | 'summary' | 'whatif' | 'propagation'

const TAB_DESCRIPTIONS: Record<ExplorerTab, string> = {
  results:     'Vue structurée de ce que le texte nomme — chaque entité renvoie au passage source pour comprendre son rôle dans le document.',
  map:         'Où le récit se déroule : marqueurs rouges sur les lieux, lecture spatiale du document et frise pour voir l\'évolution dans le temps.',
  frise:       'Frise chronologique narrative : événements ordonnés dans le temps, extraits et nettoyés du texte source.',
  knowledge:   'Knowledge Graph historique avancé : 14 types d\'entités, 13 relations canoniques, physics ForceAtlas2, détection de communautés géopolitiques et analyse d\'influence NetworkX.',
  analytics:   'Ce que les algorithmes révèlent sur votre document : acteurs centraux, dates atypiques, regroupements — traduits en phrases compréhensibles.',
  whatif:      'Explorer une hypothèse alternative (« Et si… ») pour tester la cohérence du récit et ses conséquences possibles.',
  propagation: 'Simuler comment une idée, une épidémie ou une influence se diffuse dans le réseau d\'entités de votre texte.',
  summary:     'Synthèse lisible du document : thèse, acteurs clés et fil conducteur — prête à exporter.',
}

interface AnalyticsData {
  clusters: Array<{ id: string; label: string; eventIds: string[]; centroid: { latitude: number; longitude: number }; temporalPeriod: string }>
  anomalies: Array<{ entityId: string; anomalyScore: number; reason: string }>
  pagerank: Array<{ nodeId: string; score: number; rank: number }>
  centrality: Array<{ nodeId: string; pagerankScore: number; betweennessScore: number; rank: number }>
  patterns: Array<{ id: string; period1: string; period2: string; similarity: number; patternType: string; description: string }>
}
type SupportedFileType = 'pdf' | 'txt' | 'pptx' | 'ppt' | 'docx' | 'doc'

type SelectedFileMeta = {
  name: string
  sizeLabel: string
  lastModifiedLabel: string
  fileType: SupportedFileType
}


function getFileExtension(filename: string): SupportedFileType | null {
  const ext = filename.split('.').pop()?.toLowerCase()
  if (ext === 'pdf' || ext === 'txt' || ext === 'pptx' || ext === 'ppt' || ext === 'docx' || ext === 'doc') {
    return ext
  }
  return null
}

const ACCEPTED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', // pptx
  'application/vnd.ms-powerpoint',                                              // ppt
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',   // docx
  'application/msword',                                                          // doc
])

const documentKindOptions: Array<{ value: DocumentKind; label: string; description: string }> = [
  {
    value: 'course-material',
    label: 'Cours',
    description: 'Support pédagogique, diapositive ou fiche de séance.',
  },
  {
    value: 'research-paper',
    label: 'Article',
    description: 'Publication scientifique ou analyse académique.',
  },
  {
    value: 'historical-text',
    label: 'Chapitre',
    description: 'Extrait d ouvrage, chronique ou source historique.',
  },
  {
    value: 'worksheet',
    label: 'Résumé / Notes',
    description: 'Synthèse, prise de notes ou feuille d activités.',
  },
  {
    value: 'other',
    label: 'Autre document',
    description: 'Source libre à analyser dans le pipeline Explorer.',
  },
]


const workflowSteps = [
  {
    step: '01',
    title: 'Qualifier la source',
    description: 'Choisissez texte ou PDF, puis précisez le type de document et le public visé.',
  },
  {
    step: '02',
    title: 'Préparer l analyse',
    description: 'Définissez la langue, chargez un exemple ou importez un PDF prêt pour extraction.',
  },
  {
    step: '03',
    title: 'Explorer les résultats',
    description: 'Accédez aux entités, à la carte, à la timeline, au graphe et aux simulations.',
  },
]

const insightCards: AIInsightCard[] = [
  {
    id: 'temporal-readiness',
    title: 'Chronologie activable',
    summary: 'Les dates détectées alimentent la timeline et les scénarios contrefactuels.',
    category: 'temporal',
    tags: ['dates', 'timeline'],
  },
  {
    id: 'geospatial-readiness',
    title: 'Cartographie prête',
    summary: 'Les lieux nommés seront géocodés pour la visualisation spatiale.',
    category: 'geospatial',
    tags: ['lieux', 'carte'],
  },
  {
    id: 'network-readiness',
    title: 'Réseau relationnel',
    summary: 'Les personnes, organisations et événements enrichissent le graphe de connaissances.',
    category: 'network',
    tags: ['graphe', 'relations'],
  },
]

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} o`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`
}

export default function ImprovedExplorerPage() {
  const [text, setText] = useState('')
  const [language, setLanguage] = useState<'auto' | 'fr' | 'en'>('fr')
  const [activeTab, setActiveTab] = useState<ExplorerTab>('results')
  const [sourceType, setSourceType] = useState<IntakePreferences['sourceType']>('text')
  const [documentKind, setDocumentKind] = useState<DocumentKind>('course-material')
  const [selectedFile, setSelectedFile] = useState<SelectedFileMeta | null>(null)
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [activeJobId, setActiveJobId] = useState<string | undefined>(undefined)
  const [highlightedEntityId, setHighlightedEntityId] = useState<string | null>(null)
  const [showResetConfirm, setShowResetConfirm] = useState(false)
  const [analysisDuration, setAnalysisDuration] = useState<number | null>(null)
  const analysisStartTime = useRef<number>(0)

  const {
    entities,
    relations,
    knowledgeGraph,
    isProcessing,
    sessionId,
    setEntities,
    setRelations,
    setKnowledgeGraph,
    setIsProcessing,
    setSessionId,
    reset: resetStore,
  } = useStore()

  const { user } = useAuthStore()

  const handleReset = useCallback(() => {
    resetStore()
    setText('')
    setSelectedFile(null)
    setAnalyticsData(null)
    setActiveJobId(undefined)
    setActiveTab('results')
    setHighlightedEntityId(null)
    setShowResetConfirm(false)
    toast.success('Espace de travail réinitialisé')
  }, [resetStore])

  // Mutation pour traiter le texte
  const processMutation = useMutation({
    mutationFn: async (data: ProcessRequest) => {
      return await api.process(data)
    },
    onSuccess: async (result) => {
      if (result.success) {
        const elapsed = Date.now() - analysisStartTime.current
        setAnalysisDuration(elapsed)
        setSessionId(result.sessionId)
        setEntities(result.entities)
        setRelations(result.relations)
        setKnowledgeGraph(result.graph)
        setActiveTab('results')
        setActiveJobId(result.sessionId)
        toast.success(`Analyse terminée en ${(elapsed / 1000).toFixed(1)} s`)

        // Save to local history immediately
        const historyEntry: LocalHistoryEntry = {
          id: result.sessionId,
          title: text.trim().slice(0, 80).replace(/\s+/g, ' ') || 'Analyse sans titre',
          sessionId: result.sessionId,
          entityCount: result.entities.length,
          relationCount: result.relations.length,
          createdAt: new Date().toISOString(),
          inputText: text.trim(),
          entities: result.entities,
          relations: result.relations,
          graph: result.graph,
        }
        localHistory.add(historyEntry)

        // Fetch ML analytics in background
        try {
          const nlpUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000'
          const res = await fetch(`${nlpUrl}/api/v1/analytics/${result.sessionId}`)
          if (res.ok) {
            const data = await res.json()
            if (data.success) setAnalyticsData(data)
          }
        } catch {
          // analytics are non-critical — silently ignore
        }
      }
    },
    onError: (error: any) => {
      console.error('Processing error:', error)
      toast.error(error.response?.data?.message || 'Erreur lors de l\'analyse')
    },
    onSettled: () => {
      setIsProcessing(false)
    },
  })

  const handleFileSelect = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    // Reset input so the same file can be re-selected after a change
    event.target.value = ''

    const ext = getFileExtension(file.name)
    const mimeOk = ACCEPTED_MIME_TYPES.has(file.type)

    // Accept by extension OR by MIME (browsers sometimes report generic MIME for pptx/docx)
    if (!ext && !mimeOk) {
      toast.error('Format non supporté. Formats acceptés : PDF, PPTX, DOCX, TXT')
      return
    }

    const fileType: SupportedFileType = ext ?? (file.type === 'application/pdf' ? 'pdf' : 'txt')

    if (file.size > 20 * 1024 * 1024) {
      toast.error('Le fichier ne doit pas dépasser 20 Mo')
      return
    }

    setSelectedFile({
      name: file.name,
      sizeLabel: formatFileSize(file.size),
      lastModifiedLabel: new Date(file.lastModified).toLocaleDateString('fr-FR'),
      fileType,
    })

    // ── PDF : extraction client-side (pdfjs-dist) ──────────────────
    if (fileType === 'pdf') {
      const reader = new FileReader()
      reader.onload = async (e) => {
        try {
          const arrayBuffer = e.target?.result as ArrayBuffer
          const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise
          let extractedText = ''
          for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i)
            const textContent = await page.getTextContent()
            extractedText += textContent.items.map((item: any) => item.str).join(' ') + '\n'
          }
          setText(extractedText.trim())
          toast.success(`PDF lu — ${pdf.numPages} page(s) extraite(s)`)
        } catch (err) {
          console.error('PDF extraction error:', err)
          toast.error('Impossible de lire ce PDF (fichier scanné ou protégé ?)')
        }
      }
      reader.readAsArrayBuffer(file)
      return
    }

    // ── TXT : lecture directe ────────────────────────────────────────
    if (fileType === 'txt') {
      const reader = new FileReader()
      reader.onload = (e) => {
        setText(e.target?.result as string)
        toast.success('Fichier texte chargé')
      }
      reader.readAsText(file)
      return
    }

    // ── PPTX / DOCX : extraction serveur ────────────────────────────
    const loadingToast = toast.loading(`Extraction du texte depuis ${file.name}…`)
    try {
      const result = await api.extractFile(file)
      setText(result.text)
      toast.dismiss(loadingToast)
      toast.success(`${result.char_count.toLocaleString('fr-FR')} caractères extraits depuis ${file.name}`)
    } catch (err: any) {
      toast.dismiss(loadingToast)
      console.error('Server extraction error:', err)
      toast.error(err.message || 'Erreur lors de l\'extraction du fichier')
    }
  }, [])

  const handleSubmit = useCallback(async () => {
    if (!text.trim()) {
      toast.error('Veuillez saisir ou charger un texte à analyser')
      return
    }

    setIsProcessing(true)
    analysisStartTime.current = Date.now()

    const processData: ProcessRequest = {
      text: text.trim(),
      language: language === 'auto' ? 'auto' : language,
      options: {
        extractRelations: true,
        geocode: true,
        generateEmbeddings: false,
      },
    }

    processMutation.mutate(processData)
  }, [text, language, processMutation])

  const handleExport = useCallback(async (format: 'pdf' | 'png', type: 'map' | 'timeline' | 'summary') => {
    if (!sessionId) {
      toast.error('Aucune session active')
      return
    }

    // Parse token safely — JSON.parse peut planter si le localStorage est corrompu
    let token = ''
    try {
      const raw = localStorage.getItem('temporal-atlas-auth')
      if (raw) token = JSON.parse(raw)?.state?.token ?? ''
    } catch { /* token reste vide — optionalAuth accepte les requêtes sans token */ }

    try {
      const response = await fetch(`/api/export/${type}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          data: {
            entities,
            relations,
            timeline: entities.filter(e => e.date).map(e => ({
              date: e.date,
              title: e.name,
              description: `Entité ${e.type} — confiance ${Math.round((e.confidence ?? 0.8) * 100)}%`,
            })),
            graph: knowledgeGraph,
          },
          format,
        }),
      })

      if (!response.ok) {
        const err = await response.json().catch(() => ({}))
        throw new Error(err.error ?? `HTTP ${response.status}`)
      }

      const blob = await response.blob()
      downloadFile(blob, `temporal-atlas-${type}.${format}`)
      toast.success('Export téléchargé')
    } catch (error) {
      console.error('Export error:', error)
      toast.error('Erreur lors de l\'export')
    }
  }, [sessionId, entities, relations, knowledgeGraph])

  const loadFromHistory = useCallback((entry: LocalHistoryEntry) => {
    setSessionId(entry.sessionId)
    setText(entry.inputText || '')
    setEntities(entry.entities as Parameters<typeof setEntities>[0])
    setRelations(entry.relations as Parameters<typeof setRelations>[0])
    if (entry.graph) setKnowledgeGraph(entry.graph as Parameters<typeof setKnowledgeGraph>[0])
    setAnalyticsData(null)
    setActiveJobId(entry.id)
    setHistoryOpen(false)
    setActiveTab('results')
    toast.success('Analyse chargée depuis l\'historique')

    // Reload analytics in background
    if (entry.sessionId) {
      const nlpUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000'
      fetch(`${nlpUrl}/api/v1/analytics/${entry.sessionId}`)
        .then(r => r.ok ? r.json() : null)
        .then(data => { if (data?.success) setAnalyticsData(data) })
        .catch(() => { /* non-critical */ })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setSessionId, setEntities, setRelations, setKnowledgeGraph])

  const tabs = [
    { id: 'results',     label: 'Résultats' },
    { id: 'map',         label: 'Carte' },
    { id: 'frise',       label: 'Frise' },
    { id: 'knowledge',   label: 'Knowledge Graph' },
    { id: 'analytics',   label: 'ML Analytics' },
    { id: 'whatif',      label: 'What If' },
    { id: 'propagation', label: 'Propagation' },
    { id: 'summary',     label: 'Synthèse' },
  ]

  const anomalyIds = useMemo(() => {
    const ids = analyticsData?.anomalies?.map(a => a.entityId) ?? []
    return new Set(ids)
  }, [analyticsData])

  const hasResults = entities.length > 0 || relations.length > 0

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <HistoryPanel
        isOpen={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onLoadSession={loadFromHistory}
        activeJobId={activeJobId}
      />

      {/* Header */}
      <div className="border-b border-white/10 bg-slate-900/50 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              {/* History toggle */}
              <button
                onClick={() => setHistoryOpen(true)}
                title="Historique des analyses"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </button>
              <div>
                <h1 className="text-3xl font-serif font-bold">Temporal Atlas Explorer</h1>
                <p className="text-slate-400 mt-1">Transformez vos textes historiques en visualisations interactives</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Reset button */}
              {entities.length > 0 && !showResetConfirm && (
                <button
                  onClick={() => setShowResetConfirm(true)}
                  title="Nouvelle analyse"
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-slate-400
                    hover:text-white hover:bg-white/10 border border-white/10 hover:border-white/20
                    transition text-xs font-medium"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M12 4v1m0 14v1M4 12h1m14 0h1M6.343 6.343l.707.707m9.9 9.9l.707.707M6.343 17.657l.707-.707m9.9-9.9l.707-.707" />
                  </svg>
                  Nouvelle analyse
                </button>
              )}
              {showResetConfirm && (
                <div className="flex items-center gap-2 bg-red-950/60 border border-red-700/50 rounded-lg px-3 py-2">
                  <span className="text-xs text-red-300">Effacer l'analyse en cours ?</span>
                  <button
                    onClick={handleReset}
                    className="text-xs font-semibold text-white bg-red-600 hover:bg-red-500 px-2 py-1 rounded transition"
                  >
                    Confirmer
                  </button>
                  <button
                    onClick={() => setShowResetConfirm(false)}
                    className="text-xs text-slate-400 hover:text-white transition"
                  >
                    Annuler
                  </button>
                </div>
              )}

              {user && (
                <div className="text-right">
                  <div className="text-sm font-medium">{user.fullName || user.username}</div>
                  <div className="text-xs text-slate-400 capitalize">{user.role}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-8">
          {/* Left Panel - Input */}
          <div className="xl:col-span-1 space-y-6">
            {/* Document Qualification */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
              <h3 className="font-semibold mb-4 text-cyan-300">
                Qualifier la source
              </h3>

              <div className="space-y-4">
                {/* Source Type */}
                <div>
                  <label className="block text-sm font-medium mb-2">Type de source</label>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setSourceType('text')}
                      className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition ${
                        sourceType === 'text'
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30'
                          : 'bg-white/5 text-slate-400 hover:bg-white/10'
                      }`}
                    >
                      Texte
                    </button>
                    <button
                      onClick={() => setSourceType('pdf')}
                      className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition ${
                        sourceType === 'pdf'
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30'
                          : 'bg-white/5 text-slate-400 hover:bg-white/10'
                      }`}
                    >
                      PDF
                    </button>
                  </div>
                </div>

                {/* Document Kind */}
                <div>
                  <label className="block text-sm font-medium mb-2">Type de document</label>
                  <select
                    value={documentKind}
                    onChange={(e) => setDocumentKind(e.target.value as DocumentKind)}
                    className="w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-sm"
                  >
                    {documentKindOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

              </div>
            </div>

            {/* Text Input */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
              <h3 className="font-semibold mb-4 text-emerald-300">
                Saisir ou charger le texte
              </h3>

              <div className="space-y-4">
                {/* Language */}
                <div>
                  <label className="block text-sm font-medium mb-2">Langue</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as 'auto' | 'fr' | 'en')}
                    className="w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-sm"
                  >
                    <option value="auto">Auto-détection</option>
                    <option value="fr">Français</option>
                    <option value="en">English</option>
                  </select>
                </div>

                {/* Text Area */}
                <div>
                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={sourceType === 'pdf' ? 'Le texte sera extrait automatiquement du PDF...' : 'Collez ou saisissez votre texte historique ici...'}
                    className="w-full h-48 rounded-lg border border-white/10 bg-slate-800 px-4 py-3 text-sm resize-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                    disabled={sourceType === 'pdf' && !selectedFile}
                  />
                </div>

                {/* File Upload */}
                {sourceType === 'pdf' && (
                  <div>
                    <input
                      type="file"
                      accept=".pdf,.txt,.pptx,.ppt,.docx,.doc"
                      onChange={handleFileSelect}
                      className="hidden"
                      id="file-upload"
                    />
                    <label
                      htmlFor="file-upload"
                      className="flex items-center justify-center w-full px-4 py-3 border border-white/10 border-dashed rounded-lg cursor-pointer hover:bg-white/5 transition"
                    >
                      <div className="text-center">
                        <svg className="mx-auto h-6 w-6 text-slate-400 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                        </svg>
                        <span className="text-sm text-slate-400">
                          {selectedFile ? `${selectedFile.name} (${selectedFile.sizeLabel})` : 'PDF, PPTX, DOCX ou TXT — max 20 Mo'}
                        </span>
                      </div>
                    </label>
                  </div>
                )}

                {/* Submit Button */}
                <button
                  onClick={handleSubmit}
                  disabled={isProcessing || !text.trim()}
                  className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg hover:shadow-xl transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isProcessing ? 'Analyse en cours...' : 'Analyser le texte'}
                </button>
              </div>
            </div>
          </div>

          {/* Main Content Area */}
          <div className="xl:col-span-3">
            {!hasResults ? (
              /* Welcome Screen */
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/50 to-slate-800/50 p-12 text-center backdrop-blur-sm"
              >
                <div className="mb-8">
                  <div className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500/20 to-blue-600/20 mb-6">
                    <svg className="h-10 w-10 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                    </svg>
                  </div>
                  <h2 className="text-2xl font-serif font-bold mb-4">Prêt à explorer l'histoire ?</h2>
                  <p className="text-slate-400 max-w-2xl mx-auto">
                    Saisissez un texte historique dans le panneau de gauche ou chargez un document PDF.
                    Notre IA analysera automatiquement les entités, relations et événements pour créer des visualisations interactives.
                  </p>
                </div>

                {/* Workflow Steps */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                  {workflowSteps.map((step, index) => (
                    <div key={step.step} className="relative">
                      <div className="bg-white/5 rounded-xl p-6 border border-white/10">
                        <div className="text-cyan-400 font-mono text-sm font-bold mb-2">{step.step}</div>
                        <h3 className="font-semibold mb-2">{step.title}</h3>
                        <p className="text-sm text-slate-400">{step.description}</p>
                      </div>
                      {index < workflowSteps.length - 1 && (
                        <div className="hidden md:block absolute top-1/2 -right-3 w-6 h-0.5 bg-white/20 transform -translate-y-1/2" />
                      )}
                    </div>
                  ))}
                </div>

                {/* Insight Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
                  {insightCards.map((card) => (
                    <div key={card.id} className="bg-white/5 rounded-xl p-4 border border-white/10">
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${card.category === 'temporal' ? 'bg-cyan-400' : card.category === 'geospatial' ? 'bg-emerald-400' : 'bg-purple-400'}`} />
                        <h4 className="font-medium text-sm">{card.title}</h4>
                      </div>
                      <p className="text-xs text-slate-400">{card.summary}</p>
                      <div className="flex gap-1 mt-2">
                        {(card.tags ?? []).map((tag) => (
                          <span key={tag} className="px-2 py-0.5 bg-white/10 rounded text-xs text-slate-300">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

              </motion.div>
            ) : (
              /* Results Screen */
              <div className="space-y-6">
                <div className="flex gap-1 p-1 bg-white/5 rounded-xl border border-white/10">
                  {tabs.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as ExplorerTab)}
                      className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-medium transition ${
                        activeTab === tab.id
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30'
                          : 'text-slate-400 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between px-1">
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {TAB_DESCRIPTIONS[activeTab]}
                  </p>
                  {analysisDuration !== null && (
                    <span className="flex-shrink-0 ml-4 flex items-center gap-1.5 text-[10px] text-slate-600
                      bg-slate-800/80 border border-slate-700/60 rounded px-2 py-1">
                      <svg className="w-3 h-3 text-cyan-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      {(analysisDuration / 1000).toFixed(1)} s · {entities.length} entités · {relations.length} relations
                    </span>
                  )}
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm overflow-hidden">
                  {activeTab === 'results' && (
                    <ResultsPanel
                      entities={entities}
                      relations={relations}
                      sessionId={sessionId || 'default'}
                      isProcessing={isProcessing}
                    />
                  )}
                  {activeTab === 'map' && (
                    <Suspense fallback={<TabSkeleton />}>
                      <div style={{ height: 680 }}>
                        <MapView
                          entities={entities}
                          relations={relations}
                          sessionId={sessionId || 'default'}
                          originalText={text}
                          onEntityClick={e => setHighlightedEntityId(e.id)}
                        />
                      </div>
                    </Suspense>
                  )}
                  {activeTab === 'frise' && (
                    <Suspense fallback={<TabSkeleton />}>
                      <div className="p-4" style={{ height: 680 }}>
                        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-3">
                          Frise chronologique
                        </p>
                        <TimelineView
                          entities={entities}
                          relations={relations}
                          originalText={text}
                          anomalyIds={anomalyIds}
                          onEventClick={e => setHighlightedEntityId(e.id)}
                        />
                      </div>
                    </Suspense>
                  )}
                  {activeTab === 'knowledge' && (
                    <Suspense fallback={<TabSkeleton />}>
                      <div className="p-4 h-[680px]">
                        <HistoricalGraphView
                          entities={entities}
                          relations={relations}
                          sessionId={sessionId || 'default'}
                          originalText={text}
                        />
                      </div>
                    </Suspense>
                  )}
                  {activeTab === 'analytics' && (
                    <AnalyticsPanel
                      data={analyticsData}
                      entities={entities}
                      relations={relations}
                      originalText={text}
                    />
                  )}
                  {activeTab === 'summary' && (
                    <Suspense fallback={<TabSkeleton />}>
                      <SummaryPanel
                        entities={entities}
                        relations={relations}
                        sessionId={sessionId || 'default'}
                        originalText={text}
                        onExport={handleExport}
                      />
                    </Suspense>
                  )}
                  {activeTab === 'whatif' && (
                    <Suspense fallback={<TabSkeleton />}>
                      <div className="p-5">
                        <WhatIfPanel
                          sessionId={sessionId || 'default'}
                          entities={entities}
                          onSimulationComplete={(result) => console.log('Simulation:', result)}
                        />
                      </div>
                    </Suspense>
                  )}
                  {activeTab === 'propagation' && (
                    <Suspense fallback={<TabSkeleton />}>
                      <PropagationPanel
                        sessionId={sessionId || 'default'}
                        entities={entities}
                        relations={relations}
                        onPropagationComplete={(result) => console.log('Propagation:', result)}
                      />
                    </Suspense>
                  )}
                </div>

                {/* Highlighted entity context strip */}
                {highlightedEntityId && (() => {
                  const ent = entities.find(e => e.id === highlightedEntityId)
                  if (!ent) return null
                  const TYPE_COLORS: Record<string, string> = {
                    PER: '#3b82f6', LOC: '#22c55e', ORG: '#a855f7', EVT: '#ef4444', DATE: '#eab308',
                  }
                  const color = TYPE_COLORS[ent.type] || '#6b7280'
                  return (
                    <div
                      className="mt-3 rounded-xl border p-4 relative"
                      style={{ borderColor: `${color}40`, background: `${color}10` }}
                    >
                      <button
                        onClick={() => setHighlightedEntityId(null)}
                        className="absolute top-3 right-3 text-slate-500 hover:text-slate-200 transition"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                      <p className="text-[10px] font-semibold uppercase tracking-wider mb-1" style={{ color }}>
                        Extrait source — {ent.name}
                      </p>
                      {ent.context ? (
                        <p className="text-sm text-slate-200 leading-relaxed">
                          {ent.context.split(new RegExp(`(${ent.name})`, 'gi')).map((part, i) =>
                            part.toLowerCase() === ent.name.toLowerCase()
                              ? <mark key={i} style={{ background: `${color}50`, color: '#fff', borderRadius: 3, padding: '1px 3px' }}>{part}</mark>
                              : part
                          )}
                        </p>
                      ) : (
                        <p className="text-sm text-slate-400 italic">Aucun contexte disponible pour cette entité.</p>
                      )}
                    </div>
                  )
                })()}
              </div>
            )}

            {isProcessing && (
              <div className="rounded-3xl border border-white/10 bg-white p-8 text-center text-gray-900 shadow-xl shadow-slate-950/10">
                <div className="mb-4 flex justify-center">
                  <svg className="h-12 w-12 animate-spin text-primary-600" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">Analyse en cours...</h3>
                <p className="mt-2 text-gray-600">Extraction NER, relations et géocodage en préparation.</p>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  )
}

// ── Analytics Panel ────────────────────────────────────────────────────────────

function AnalyticsPanel({
  data, entities, relations = [], originalText = '',
}: {
  data: AnalyticsData | null
  entities: import('@/types').Entity[]
  relations?: import('@/types').Relation[]
  originalText?: string
}) {
  const understanding = useMemo(
    () => buildDocumentUnderstanding(entities, relations, originalText),
    [entities, relations, originalText],
  )

  const entityNameMap = useMemo(() => {
    const m: Record<string, string> = {}
    entities.forEach(e => { m[e.id] = e.name })
    return m
  }, [entities])

  if (!data) {
    return (
      <div className="p-8 text-center text-slate-500">
        <svg className="w-10 h-10 text-slate-600 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
        <p className="font-semibold">Données ML non disponibles</p>
        <p className="text-sm mt-1 text-slate-600">Lancez une analyse pour obtenir les résultats ML.</p>
      </div>
    )
  }

  const top5PR = [...(data.pagerank ?? [])].sort((a, b) => a.rank - b.rank).slice(0, 5)
  const topHub = top5PR[0]
  const hubName = topHub ? entityNameMap[topHub.nodeId] || topHub.nodeId : null

  return (
    <div className="p-6 space-y-6">
      <UnderstandingPanel understanding={understanding} focus="network" variant="light" />

      <p className="text-sm text-slate-300 leading-relaxed border-l-2 border-cyan-500/50 pl-4">
        {hubName
          ? `Dans votre document, « ${hubName} » concentre le plus de connexions : c'est le personnage, lieu ou événement autour duquel le récit s'organise. Les indicateurs ci-dessous expliquent pourquoi.`
          : understanding.networkReading}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* PageRank Top 5 */}
      <section className="bg-slate-900 rounded-xl p-4 border border-slate-700">
        <h3 className="text-sm font-semibold text-yellow-400 mb-1">
          Pivots du récit
        </h3>
        <p className="text-[10px] text-slate-500 mb-3">Qui ou quoi structure le plus de liens dans votre texte</p>
        {top5PR.length === 0 ? <p className="text-xs text-slate-500">Aucun résultat</p> : (
          <ol className="space-y-2">
            {top5PR.map(pr => (
              <li key={pr.nodeId} className="flex items-center gap-3">
                <span className="text-yellow-400 font-bold text-xs w-5">#{pr.rank}</span>
                <span className="text-slate-200 text-sm truncate flex-1">{entityNameMap[pr.nodeId] || pr.nodeId}</span>
                <span className="text-slate-500 text-xs">{(pr.score * 100).toFixed(0)} % centralité</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Anomalies */}
      <section className="bg-slate-900 rounded-xl p-4 border border-slate-700">
        <h3 className="text-sm font-semibold text-red-400 mb-1">
          Éléments atypiques ({data.anomalies?.length ?? 0})
        </h3>
        <p className="text-[10px] text-slate-500 mb-3">Dates ou entités qui sortent du schéma habituel du document</p>
        {!data.anomalies?.length ? <p className="text-xs text-slate-500">Récit homogène — pas d'écart marquant</p> : (
          <ul className="space-y-2">
            {data.anomalies.slice(0, 6).map(a => (
              <li key={a.entityId} className="flex items-start gap-2">
                <span className="text-red-400 text-xs mt-0.5">●</span>
                <div>
                  <p className="text-slate-200 text-xs font-medium">{entityNameMap[a.entityId] || a.entityId}</p>
                  <p className="text-slate-500 text-[10px]">{a.reason} — à croiser avec le passage source</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Clusters */}
      <section className="bg-slate-900 rounded-xl p-4 border border-slate-700">
        <h3 className="text-sm font-semibold text-blue-400 mb-1">
          Regroupements ({data.clusters?.length ?? 0})
        </h3>
        <p className="text-[10px] text-slate-500 mb-3">Événements qui se produisent au même moment ou dans la même zone</p>
        {!data.clusters?.length ? <p className="text-xs text-slate-500">Aucun cluster</p> : (
          <ul className="space-y-2">
            {data.clusters.map(c => (
              <li key={c.id} className="border border-slate-700 rounded-lg p-2.5">
                <p className="text-slate-200 text-xs font-medium truncate">{c.label}</p>
                <p className="text-slate-500 text-[10px] mt-0.5">{c.temporalPeriod} · {c.eventIds?.length ?? 0} entités</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Cross-civilisation Patterns */}
      <section className="bg-slate-900 rounded-xl p-4 border border-slate-700">
        <h3 className="text-sm font-semibold text-purple-400 mb-1">
          Récurrences historiques ({data.patterns?.length ?? 0})
        </h3>
        <p className="text-[10px] text-slate-500 mb-3">Similarités entre périodes — utile pour comparer des dynamiques répétées</p>
        {!data.patterns?.length ? (
          <p className="text-xs text-slate-500">Pas assez de données pour détecter des récurrences.</p>
        ) : (
          <ul className="space-y-2">
            {data.patterns.map(p => (
              <li key={p.id} className="border border-purple-900/50 bg-purple-950/20 rounded-lg p-2.5">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-purple-300 text-[10px] font-bold bg-purple-900/40 px-2 py-0.5 rounded">
                    {(p.similarity * 100).toFixed(0)}% similaires
                  </span>
                  <span className="text-slate-400 text-[10px]">{p.patternType}</span>
                </div>
                <p className="text-slate-300 text-xs">{p.period1} ↔ {p.period2}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
    </div>
  )
}