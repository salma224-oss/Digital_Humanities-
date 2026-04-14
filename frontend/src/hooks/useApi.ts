/**
 * Custom hooks - Phase 1
 */

import { useQuery, useMutation } from '@tanstack/react-query'
import { api } from '@/services/api'
import { useStore } from '@/store'
import type { ProcessRequest, WhatIfRequest } from '@/types'

export function useHealthCheck() {
  return useQuery({
    queryKey: ['health'],
    queryFn: api.health,
    retry: 3,
    staleTime: 30000,
  })
}

export function useProcessText() {
  const { setEntities, setRelations, setKnowledgeGraph, setCurrentJob, setIsProcessing } = useStore()

  return useMutation({
    mutationFn: async (data: ProcessRequest) => {
      setIsProcessing(true)
      const response = await api.process(data)
      return response.data
    },
    onSuccess: (data) => {
      if (data.entities) setEntities(data.entities)
      if (data.relations) setRelations(data.relations)
      if (data.graph) setKnowledgeGraph(data.graph)
    },
    onSettled: () => {
      setIsProcessing(false)
    },
  })
}

export function useWhatIf() {
  return useMutation({
    mutationFn: api.whatif,
  })
}

export function useAnalytics(sessionId: string) {
  return useQuery({
    queryKey: ['analytics', sessionId],
    queryFn: () => api.getAnalytics(sessionId),
    enabled: !!sessionId,
  })
}
