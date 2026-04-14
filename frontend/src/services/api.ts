/**
 * API client - Backend NLP (FastAPI)
 * Phase 1
 */

import axios from 'axios'
import type { ProcessRequest, WhatIfRequest } from '@/types'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export const nlpApi = axios.create({
  baseURL: `${API_URL}/api/v1`,
  timeout: 300000, // 5 minutes for ML processing
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request interceptor
nlpApi.interceptors.request.use(
  (config) => {
    console.log(`[NLP API] ${config.method?.toUpperCase()} ${config.url}`)
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// Response interceptor
nlpApi.interceptors.response.use(
  (response) => {
    return response
  },
  (error) => {
    console.error('[NLP API] Error:', error.response?.data || error.message)
    return Promise.reject(error)
  }
)

export const api = {
  // Health
  health: () => nlpApi.get('/health'),

  // Process text
  process: (data: ProcessRequest) => nlpApi.post('/process', data),

  // What If Engine
  whatif: (data: WhatIfRequest) => nlpApi.post('/whatif', data),

  // Propagation Engine
  propagate: (sessionId: string, params?: object) => 
    nlpApi.post('/propagate', { sessionId, ...params }),

  // Analytics
  getAnalytics: (sessionId: string) => 
    nlpApi.get(`/analytics/${sessionId}`),
}
