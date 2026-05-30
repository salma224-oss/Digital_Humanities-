/**
 * Zustand store - Global state management
 * Phase 1
 */

import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { Entity, Relation, KnowledgeGraph, ProcessingJob } from '@/types'

interface AppState {
  // Current session
  sessionId: string | null
  setSessionId: (id: string | null) => void

  // Processing
  currentJob: ProcessingJob | null
  isProcessing: boolean
  setCurrentJob: (job: ProcessingJob | null) => void
  setIsProcessing: (isProcessing: boolean) => void

  // NLP results
  entities: Entity[]
  relations: Relation[]
  knowledgeGraph: KnowledgeGraph | null
  setEntities: (entities: Entity[]) => void
  setRelations: (relations: Relation[]) => void
  setKnowledgeGraph: (graph: KnowledgeGraph | null) => void

  // UI state
  selectedEntity: Entity | null
  setSelectedEntity: (entity: Entity | null) => void
  timelineFilter: {
    dateStart: string | null
    dateEnd: string | null
    entityTypes: string[]
  }
  setTimelineFilter: (filter: Partial<AppState['timelineFilter']>) => void

  // Map state
  mapCenter: { lat: number; lng: number }
  mapZoom: number
  setMapCenter: (center: { lat: number; lng: number }) => void
  setMapZoom: (zoom: number) => void

  // Timeline state
  timelineDate: string | null
  setTimelineDate: (date: string | null) => void

  // Reset
  reset: () => void
}

const initialState = {
  sessionId: null,
  currentJob: null,
  isProcessing: false,
  entities: [],
  relations: [],
  knowledgeGraph: null,
  selectedEntity: null,
  timelineFilter: {
    dateStart: null,
    dateEnd: null,
    entityTypes: [],
  },
  mapCenter: { lat: 48.8566, lng: 2.3522 }, // Paris
  mapZoom: 5,
  timelineDate: null,
}

export const useStore = create<AppState>()(
  persist(
    (set) => ({
      ...initialState,

      setSessionId: (sessionId) => set({ sessionId }),
      setCurrentJob: (currentJob) => set({ currentJob }),
      setIsProcessing: (isProcessing) => set({ isProcessing }),

      setEntities: (entities) => set({ entities }),
      setRelations: (relations) => set({ relations }),
      setKnowledgeGraph: (knowledgeGraph) => set({ knowledgeGraph }),

      setSelectedEntity: (selectedEntity) => set({ selectedEntity }),
      setTimelineFilter: (filter) => set((state) => ({
        timelineFilter: { ...state.timelineFilter, ...filter }
      })),

      setMapCenter: (mapCenter) => set({ mapCenter }),
      setMapZoom: (mapZoom) => set({ mapZoom }),
      setTimelineDate: (timelineDate) => set({ timelineDate }),

      reset: () => set(initialState),
    }),
    {
      name: 'temporal-atlas-explorer-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        entities: state.entities,
        relations: state.relations,
        knowledgeGraph: state.knowledgeGraph,
        sessionId: state.sessionId,
      }),
    }
  )
)
