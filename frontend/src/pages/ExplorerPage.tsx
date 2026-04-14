/**
 * ExplorerPage - Main NLP Processing Interface
 * Phase 2: Real integration with backend NLP pipeline
 */

import { useState, useCallback } from 'react'
import { useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { api } from '@/services/api'
import { useStore } from '@/store'
import type { ProcessRequest, Entity, Relation } from '@/types'
import MapView from '@/components/Map/MapView'
import TimelineView from '@/components/Timeline/TimelineView'
import GraphView from '@/components/Graph/GraphView'

const SAMPLE_TEXT = `La Peste Noire frappa l'Europe en 1347, arrivant par les ports de Sicile. En 1348, elle atteignit Paris, tuant un tiers de la population. Le roi Philippe VI de France ordonna une enquête à la faculté de médecine de Paris. Les historiens estiments que la pandémie fit entre 30 et 60 millions de morts en Europe, soit environ un tiers de la population européenne. Cette catastrophe démographique eut des conséquences majeures sur l'économie, la société et la religion de l'époque.`

export default function ExplorerPage() {
  const [text, setText] = useState('')
  const [language, setLanguage] = useState('auto')
  const [activeTab, setActiveTab] = useState<'map' | 'timeline' | 'graph'>('map')

  const {
    entities,
    relations,
    knowledgeGraph,
    isProcessing,
    setEntities,
    setRelations,
    setKnowledgeGraph,
    setIsProcessing,
    setCurrentJob
  } = useStore()

  const processMutation = useMutation({
    mutationFn: async (data: ProcessRequest) => {
      setIsProcessing(true)
      const response = await api.process(data)
      return response.data
    },
    onSuccess: (data) => {
      if (data.entities) setEntities(data.entities)
      if (data.relations) setRelations(data.relations)
      if (data.graph) setKnowledgeGraph(data.graph)
      toast.success(`Analyse terminée: ${data.entities?.length || 0} entités extraites`)
    },
    onError: (error) => {
      toast.error('Erreur lors du traitement')
      console.error(error)
    },
    onSettled: () => {
      setIsProcessing(false)
    },
  })

  const handleProcess = useCallback(() => {
    if (!text.trim()) {
      toast.error('Veuillez entrer un texte')
      return
    }

    processMutation.mutate({
      text: text.trim(),
      language,
      options: {
        extractRelations: true,
        geocode: true,
        generateEmbeddings: false,
      },
    })
  }, [text, language, processMutation])

  const handleLoadSample = () => {
    setText(SAMPLE_TEXT)
    toast.success('Texte exemple chargé')
  }

  const entityTypeColors: Record<string, string> = {
    PER: 'bg-blue-500',
    LOC: 'bg-green-500',
    ORG: 'bg-purple-500',
    EVT: 'bg-red-500',
    DATE: 'bg-yellow-500',
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="font-serif text-3xl font-bold text-gray-900 mb-2">
            Mode Explorer
          </h1>
          <p className="text-gray-600">
            Collez un texte historique pour générer automatiquement une carte, 
            une timeline et un graphe de relations.
          </p>
        </div>

        {/* Input Section */}
        <div className="card mb-8">
          <div className="flex justify-between items-start mb-4">
            <h2 className="font-serif text-xl font-semibold">
              Entrez votre texte historique
            </h2>
            <button
              onClick={handleLoadSample}
              className="text-sm text-primary-600 hover:text-primary-700"
            >
              Charger un exemple
            </button>
          </div>

          <textarea
            className="input h-48 resize-none font-serif"
            placeholder="Collez votre texte ici... (ex: La Révolution française débuta en 1789...)"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={100000}
          />

          <div className="mt-4 flex justify-between items-center">
            <div className="flex gap-4 items-center">
              <select
                className="input w-auto"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
              >
                <option value="auto">Détection automatique</option>
                <option value="fr">Français</option>
                <option value="en">English</option>
                <option value="ar">العربية</option>
                <option value="es">Español</option>
                <option value="de">Deutsch</option>
              </select>

              <span className="text-sm text-gray-500">
                {text.length.toLocaleString()} / 100,000 caractères
              </span>
            </div>

            <button
              onClick={handleProcess}
              disabled={isProcessing || !text.trim()}
              className="btn-primary flex items-center gap-2"
            >
              {isProcessing ? (
                <>
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Analyse en cours...
                </>
              ) : (
                <>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                  Analyser
                </>
              )}
            </button>
          </div>
        </div>

        {/* Results Section */}
        {entities.length > 0 && (
          <>
            {/* Stats Bar */}
            <div className="bg-white rounded-lg shadow-sm p-4 mb-6 flex flex-wrap gap-6">
              <div className="flex items-center gap-2">
                <span className="text-gray-600">Entités:</span>
                <span className="font-semibold text-gray-900">{entities.length}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-gray-600">Relations:</span>
                <span className="font-semibold text-gray-900">{relations.length}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-gray-600">Géocodées:</span>
                <span className="font-semibold text-gray-900">
                  {entities.filter(e => e.latitude && e.longitude).length}
                </span>
              </div>
            </div>

            {/* Tab Navigation */}
            <div className="bg-white rounded-lg shadow-sm mb-6">
              <div className="border-b border-gray-200">
                <nav className="flex -mb-px">
                  <button
                    onClick={() => setActiveTab('map')}
                    className={`py-4 px-6 text-sm font-medium ${
                      activeTab === 'map'
                        ? 'border-b-2 border-primary-600 text-primary-600'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    Carte
                  </button>
                  <button
                    onClick={() => setActiveTab('timeline')}
                    className={`py-4 px-6 text-sm font-medium ${
                      activeTab === 'timeline'
                        ? 'border-b-2 border-primary-600 text-primary-600'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    Timeline
                  </button>
                  <button
                    onClick={() => setActiveTab('graph')}
                    className={`py-4 px-6 text-sm font-medium ${
                      activeTab === 'graph'
                        ? 'border-b-2 border-primary-600 text-primary-600'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    Graphe
                  </button>
                </nav>
              </div>

              {/* Tab Content */}
              <div className="p-6">
                {activeTab === 'map' && (
                  <div className="h-[500px] bg-gray-100 rounded-lg">
                    {knowledgeGraph ? (
                      <MapView
                        entities={entities}
                        onEntityClick={(entity) => {
                          console.log('Entity clicked:', entity)
                        }}
                      />
                    ) : (
                      <div className="h-full flex items-center justify-center text-gray-500">
                        Carte - En attente du géocodage
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'timeline' && (
                  <div className="h-[500px] bg-gray-100 rounded-lg">
                    <TimelineView
                      entities={entities}
                      onEventClick={(entity) => {
                        console.log('Event clicked:', entity)
                      }}
                    />
                  </div>
                )}

                {activeTab === 'graph' && (
                  <div className="h-[500px] bg-gray-100 rounded-lg">
                    <GraphView
                      entities={entities}
                      relations={relations}
                      onNodeClick={(entity) => {
                        console.log('Node clicked:', entity)
                      }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Entities List */}
            <div className="card">
              <h3 className="font-serif text-lg font-semibold mb-4">
                Entités extraites
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {entities.map((entity) => (
                  <div
                    key={entity.id}
                    className="flex items-center gap-2 p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                  >
                    <span
                      className={`w-3 h-3 rounded-full ${
                        entityTypeColors[entity.type] || 'bg-gray-400'
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900 truncate">
                        {entity.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {entity.type} • {(entity.confidence * 100).toFixed(0)}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Empty State */}
        {!entities.length && !isProcessing && (
          <div className="text-center py-16 bg-white rounded-lg shadow-sm">
            <svg
              className="mx-auto h-16 w-16 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            <h3 className="mt-4 text-lg font-medium text-gray-900">
              Aucune analyse
            </h3>
            <p className="mt-2 text-gray-500">
              Entrez un texte historique ci-dessus pour commencer l'analyse
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
