import axios from 'axios'
import type {
  Analytics,
  AuthLoginPayload,
  AuthRegisterPayload,
  AuthResult,
  AuthRole,
  AuthUser,
  Entity,
  GraphEdge,
  GraphNode,
  KnowledgeGraph,
  PlatformMode,
  ProcessRequest,
  Relation,
  Session,
  SessionSettings,
  SessionSharedAnalysis,
  User,
  WhatIfRequest,
  WhatIfResult,
} from '@/types'

type UnknownRecord = Record<string, unknown>

interface NormalizedProcessResponse {
  success: boolean
  sessionId: string
  entities: Entity[]
  relations: Relation[]
  graph: KnowledgeGraph
  languageDetected?: string
  processingTime?: Record<string, number>
  metadata?: Record<string, unknown>
}

interface PropagationResult {
  config?: Record<string, unknown>
  steps: Array<{
    step: number
    susceptible: number
    infected: number
    recovered: number
  }>
  animationFrames?: Array<{
    step: number
    entities: {
      susceptible: string[]
      infected: string[]
      recovered: string[]
    }
  }>
  finalState?: {
    susceptible: number
    infected: number
    recovered: number
  }
  statistics?: Record<string, number>
  propagatedEntities: Entity[]
}

interface SessionCreatePayload {
  name: string
  description?: string
  professorName?: string
  niveau?: string
  matiere?: string
}

interface SessionJoinPayload {
  username: string
  role?: User['role']
}

const AUTH_TOKEN_STORAGE_KEY = 'temporal-atlas-auth';
const DEFAULT_NLP_ROOT = sanitizeBaseUrl(import.meta.env.VITE_API_URL)
const DEFAULT_NODE_ROOT = sanitizeBaseUrl(import.meta.env.VITE_NODE_API_URL)

const nlpRootApi = axios.create({
  baseURL: DEFAULT_NLP_ROOT || '',
  timeout: 300000,
  headers: {
    'Content-Type': 'application/json',
  },
})

export const nlpApi = axios.create({
  baseURL: buildBaseUrl(DEFAULT_NODE_ROOT, '/api/analysis'),
  timeout: 300000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Attach auth token to NLP API as well, now that it's proxied through Node
nlpApi.interceptors.request.use((config) => {
  const token = getStoredAuthToken()

  if (token) {
    config.headers = config.headers || {}
    config.headers.Authorization = `Bearer ${token}`
  }

  console.log(`[NLP PROXY API] ${config.method?.toUpperCase()} ${config.url}`)
  return config
})

export const nodeApi = axios.create({
  baseURL: DEFAULT_NODE_ROOT || '',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

nlpApi.interceptors.request.use((config) => {
  console.log(`[NLP API] ${config.method?.toUpperCase()} ${config.url}`)
  return config
})

nodeApi.interceptors.request.use((config) => {
  const token = getStoredAuthToken()

  if (token) {
    config.headers = config.headers || {}
    config.headers.Authorization = `Bearer ${token}`
  }

  console.log(`[NODE API] ${config.method?.toUpperCase()} ${config.url}`)
  return config
})

nlpApi.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error('[NLP API] Error:', error.response?.data || error.message)
    return Promise.reject(error)
  }
)

// Track refresh state to prevent concurrent refresh attempts
let isRefreshing = false
let refreshSubscribers: Array<(token: string) => void> = []

const subscribeTokenRefresh = (cb: (token: string) => void) => {
  refreshSubscribers.push(cb)
}

const onTokenRefreshed = (token: string) => {
  refreshSubscribers.forEach((cb) => cb(token))
  refreshSubscribers = []
}

nodeApi.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    const errorCode = error.response?.data?.code

    // Auto-refresh on expired token (not on login/register/refresh routes)
    if (
      error.response?.status === 401 &&
      errorCode === 'TOKEN_EXPIRED' &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/login') &&
      !originalRequest.url?.includes('/auth/register') &&
      !originalRequest.url?.includes('/auth/refresh')
    ) {
      originalRequest._retry = true

      if (!isRefreshing) {
        isRefreshing = true

        try {
          const refreshToken = getStoredRefreshToken()
          if (!refreshToken) {
            throw new Error('No refresh token available')
          }

          const response = await nodeApi.post('/api/auth/refresh', { refreshToken })
          const { token: newToken, refreshToken: newRefresh } = response.data

          // Update store
          updateStoredTokens(newToken, newRefresh)

          isRefreshing = false
          onTokenRefreshed(newToken)

          // Retry original request with new token
          originalRequest.headers.Authorization = `Bearer ${newToken}`
          return nodeApi(originalRequest)
        } catch (refreshError) {
          isRefreshing = false
          refreshSubscribers = []

          // Clear auth state — token is fully expired
          clearStoredAuth()
          window.dispatchEvent(new CustomEvent('auth:session-expired'))

          return Promise.reject(refreshError)
        }
      } else {
        // Another refresh is in progress — wait for it
        return new Promise((resolve) => {
          subscribeTokenRefresh((newToken: string) => {
            originalRequest.headers.Authorization = `Bearer ${newToken}`
            resolve(nodeApi(originalRequest))
          })
        })
      }
    }

    console.error('[NODE API] Error:', error.response?.data || error.message)
    return Promise.reject(error)
  }
)

export const api = {
  health: async () => {
    const response = await nlpRootApi.get('/health')
    return response.data as { status: string; service: string; version?: string }
  },

  process: async (data: ProcessRequest) => {
    const response = await nlpApi.post('/process', {
      text: data.text,
      language: data.language,
      options: normalizeProcessOptions(data.options),
    })

    return normalizeProcessResponse(response.data)
  },

  whatif: async (data: WhatIfRequest) => {
    const response = await nlpApi.post('/whatif', {
      sessionId: data.sessionId,
      hypothesis: data.hypothesis,
      parameters: data.parameters,
    })

    return normalizeWhatIfResult(response.data)
  },

  propagate: async (data: {
    sessionId:        string
    entityId?:        string
    sourceEntityIds?: string[]
    entities?:        unknown[]
    relations?:       unknown[]
    beta?:            number
    gamma?:           number
    model?:           string
    iterations?:      number
    parameters?:      Record<string, unknown>
  }) => {
    const response = await nlpApi.post('/propagate', {
      sessionId:        data.sessionId,
      entityId:         data.entityId ?? data.sourceEntityIds?.[0] ?? '',
      sourceEntityIds:  data.sourceEntityIds,
      entitiesPayload:  data.entities  ?? [],
      relationsPayload: data.relations ?? [],
      beta:             data.beta       ?? 0.3,
      gamma:            data.gamma      ?? 0.1,
      iterations:       data.iterations ?? 50,
      parameters: { ...data.parameters, model: data.model ?? 'sir' },
    })

    return normalizePropagationResult(response.data)
  },

  getAnalytics: async (sessionId: string) => {
    const response = await nlpApi.get(`/analytics/${sessionId}`)
    return normalizeAnalytics(response.data)
  },

  extractUrl: async (url: string): Promise<{ success: boolean; text: string; url: string; char_count: number }> => {
    const response = await nlpApi.post('/extract-url', { url })
    return response.data
  },

  extractFile: async (file: File): Promise<{ success: boolean; text: string; filename: string; file_type: string; char_count: number }> => {
    const formData = new FormData()
    formData.append('file', file)
    const token = getStoredAuthToken()
    const headers: Record<string, string> = {}
    if (token) headers['Authorization'] = `Bearer ${token}`

    const response = await fetch(`${DEFAULT_NODE_ROOT}/api/analysis/extract`, {
      method: 'POST',
      body: formData,
      headers,
    })

    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error((err as Record<string, string>).detail || (err as Record<string, string>).message || 'Extraction échouée')
    }
    return response.json()
  },
}

export const authApi = {
  register: async (payload: AuthRegisterPayload) => {
    const response = await nodeApi.post('/api/auth/register', payload)
    return normalizeAuthResult(response.data)
  },

  login: async (payload: AuthLoginPayload) => {
    const response = await nodeApi.post('/api/auth/login', payload)
    return normalizeAuthResult(response.data)
  },

  me: async () => {
    const response = await nodeApi.get('/api/auth/me')
    return normalizeAuthResult(response.data, getStoredAuthToken())
  },

  refresh: async (refreshToken: string) => {
    const response = await nodeApi.post('/api/auth/refresh', { refreshToken })
    return normalizeAuthResult(response.data)
  },

  updateProfile: async (payload: { fullName?: string; institution?: string; preferredMode?: PlatformMode; avatarUrl?: string }) => {
    const response = await nodeApi.patch('/api/auth/profile', payload)
    return normalizeAuthResult(response.data)
  },

  logout: async () => {
    try {
      await nodeApi.post('/api/auth/logout')
    } catch {
      // Ignore logout errors — we clear local state regardless
    }
  },

  requestMagicLink: async (email: string) => {
    const response = await nodeApi.post('/api/auth/magic-link', { email })
    return response.data as { success: boolean; message: string; mockLink?: string; user?: AuthUser; token?: string; refreshToken?: string }
  },

  verifyMagicLink: async (token: string) => {
    const response = await nodeApi.get(`/api/auth/verify?token=${token}`)
    return normalizeAuthResult(response.data)
  },

  verifyEmail: async (token: string) => {
    const response = await nodeApi.get(`/api/auth/verify-email?token=${token}`)
    return normalizeAuthResult(response.data)
  },

  /**
   * Verify current session on app startup.
   * Returns true if token is valid, false otherwise.
   */
  verifySession: async (): Promise<boolean> => {
    const token = getStoredAuthToken()
    if (!token) return false

    try {
      await nodeApi.get('/api/auth/me')
      return true
    } catch {
      return false
    }
  },

  getToken: () => getStoredAuthToken(),
}

export interface HistoryJob {
  id: string
  sessionId: string
  title: string
  status: string
  entityCount: number
  createdAt: string
}

export interface HistoryJobDetail extends HistoryJob {
  inputText: string
  result: Record<string, unknown>
}

export const historyApi = {
  list: async (limit = 20, offset = 0): Promise<{ jobs: HistoryJob[]; total: number }> => {
    const response = await nodeApi.get(`/api/analysis/history?limit=${limit}&offset=${offset}`)
    return response.data
  },

  get: async (id: string): Promise<HistoryJobDetail> => {
    const response = await nodeApi.get(`/api/analysis/history/${id}`)
    return response.data
  },

  delete: async (id: string): Promise<void> => {
    await nodeApi.delete(`/api/analysis/history/${id}`)
  },
}

export const classroomApi = {
  listSessions: async () => {
    const response = await nodeApi.get('/api/sessions')
    return normalizeSessions(response.data)
  },

  createSession: async (payload: SessionCreatePayload) => {
    const response = await nodeApi.post('/api/sessions', payload)
    return normalizeSession(response.data)
  },

  getSession: async (sessionId: string) => {
    const response = await nodeApi.get(`/api/sessions/${sessionId}`)
    return normalizeSession(response.data)
  },

  joinSession: async (sessionId: string, _payload?: SessionJoinPayload) => {
    try {
      await nodeApi.post(`/api/sessions/${sessionId}/join`, _payload ?? {})
    } catch (err: unknown) {
      // 400 means already a participant — fall through to GET
      const status = (err as { response?: { status?: number } })?.response?.status
      if (status !== 400) throw err
    }
    const response = await nodeApi.get(`/api/sessions/${sessionId}`)
    return normalizeSession(response.data)
  },

  leaveSession: async (sessionId: string) => {
    await nodeApi.delete(`/api/sessions/${sessionId}/leave`)
  },

  deleteSession: async (sessionId: string) => {
    await nodeApi.delete(`/api/sessions/${sessionId}`)
  },

  updateSession: async (sessionId: string, payload: {
    name?: string
    description?: string
    niveau?: string
    matiere?: string
    shared_analysis?: SessionSharedAnalysis
  }) => {
    const response = await nodeApi.patch(`/api/sessions/${sessionId}`, payload)
    return normalizeSession(response.data)
  },
}

function normalizeProcessOptions(options?: ProcessRequest['options']) {
  if (!options) {
    return undefined
  }

  return {
    extract_relations: options.extractRelations ?? true,
    geocode: options.geocode ?? true,
    generate_embeddings: options.generateEmbeddings ?? false,
  }
}

function normalizeProcessResponse(payload: UnknownRecord): NormalizedProcessResponse {
  const sessionId = getString(payload.sessionId) || getString(payload.session_id)
  const entities = normalizeEntities(payload.entities, sessionId)
  const entityIndex = buildEntityIndex(entities)
  const relations = normalizeRelations(payload.relations, entityIndex, sessionId)
  const graph = normalizeGraph(payload.graph, sessionId)

  return {
    success: getBoolean(payload.success, true),
    sessionId,
    entities,
    relations,
    graph: graph.nodes.length || graph.edges.length ? graph : buildGraphFromEntities(entities, relations, sessionId),
    languageDetected: getString(payload.languageDetected) || getString(payload.language_detected),
    processingTime: (payload.processingTime || payload.processing_time || {}) as Record<string, number>,
    metadata: (payload.metadata || {}) as Record<string, unknown>,
  }
}

function normalizeAuthResult(payload: unknown, fallbackToken = ''): AuthResult {
  const value = payload as UnknownRecord
  const preferredMode = normalizePlatformMode(value.preferredMode || value.preferred_mode || (value.user as UnknownRecord | undefined)?.preferredMode)
  const user = normalizeAuthUser(value.user || value.profile || value.data || payload, preferredMode)

  return {
    success: getBoolean(value.success, true),
    user,
    token: getString(value.token) || fallbackToken,
    refreshToken: getString(value.refreshToken) || getString(value.refresh_token),
    preferredMode: normalizePlatformMode(preferredMode || user.preferredMode),
  }
}

function normalizeAuthUser(payload: unknown, fallbackMode: PlatformMode = 'explorer'): AuthUser {
  const value = payload as UnknownRecord

  return {
    id: getString(value.id) || getString(value._id) || getString(value.email),
    email: getString(value.email),
    username: getString(value.username) || getString(value.name) || getString(value.email).split('@')[0] || 'user',
    role: normalizeAuthRole(value.role),
    fullName: getString(value.fullName) || getString(value.full_name),
    institution: getString(value.institution),
    avatarUrl: getString(value.avatarUrl) || getString(value.avatar_url),
    preferredMode: normalizePlatformMode(value.preferredMode || value.preferred_mode || fallbackMode),
    createdAt: getString(value.createdAt) || getString(value.created_at),
    updatedAt: getString(value.updatedAt) || getString(value.updated_at),
  }
}

function normalizeAuthRole(value: unknown): AuthRole {
  const role = getString(value, 'explorer')
  return role === 'student' || role === 'professor' || role === 'admin' ? role : 'explorer'
}

function normalizePlatformMode(value: unknown): PlatformMode {
  return getString(value) === 'classroom' ? 'classroom' : 'explorer'
}

function normalizeWhatIfResult(payload: UnknownRecord): WhatIfResult & UnknownRecord {
  const originalTimeline = normalizeTimelineEvents(payload.originalTimeline || payload.original_timeline)
  const alternativeTimeline = normalizeTimelineEvents(
    payload.alternativeTimeline || payload.alternative_timeline || payload.timelineModified || payload.timeline_modified
  )
  const changes = Array.isArray(payload.changes)
    ? payload.changes
    : Array.isArray(payload.consequences)
      ? payload.consequences.map((item) => {
          const consequence = item as UnknownRecord
          return {
            type: getString(consequence.type, 'impact'),
            description: getString(consequence.description),
            impact: Number(consequence.impact ?? consequence.magnitude ?? 0),
          }
        })
      : []

  return {
    ...payload,
    originalTimeline,
    alternativeTimeline,
    changes,
    reasoning: getString(payload.reasoning) || getString(payload.raisonnement),
    uncertainties: Array.isArray(payload.uncertainties) ? payload.uncertainties.map(String) : [],
    consequences: Array.isArray(payload.consequences) ? payload.consequences : [],
    timeline_modified: Array.isArray(payload.timeline_modified) ? payload.timeline_modified : [],
  }
}

function normalizePropagationResult(payload: UnknownRecord): PropagationResult & Record<string, unknown> {
  const frames = Array.isArray(payload.animation_frames) ? payload.animation_frames : []
  const infectedIds = new Set<string>()

  frames.forEach((frame) => {
    const entities = (frame as UnknownRecord).entities as UnknownRecord | undefined
    if (!entities || !Array.isArray(entities.infected)) {
      return
    }

    entities.infected.forEach((id) => infectedIds.add(String(id)))
  })

  return {
    ...payload,
    config: (payload.config || {}) as Record<string, unknown>,
    graph:            payload.graph            ?? { nodes: [], edges: [] },
    infection_chains: payload.infection_chains ?? [],
    animation_frames: frames,
    steps: Array.isArray(payload.steps)
      ? payload.steps.map((step) => ({
          step: Number((step as UnknownRecord).step ?? 0),
          susceptible: Number((step as UnknownRecord).susceptible ?? 0),
          infected: Number((step as UnknownRecord).infected ?? 0),
          recovered: Number((step as UnknownRecord).recovered ?? 0),
        }))
      : [],
    animationFrames: frames as PropagationResult['animationFrames'],
    finalState: payload.final_state as PropagationResult['finalState'],
    statistics: (payload.statistics || {}) as Record<string, number>,
    propagatedEntities: Array.from(infectedIds).map((id) => ({
      id,
      name: id,
      type: 'EVT',
      confidence: 1,
      startPos: 0,
      endPos: 0,
      context: '',
      sessionId: getString((payload.config as UnknownRecord | undefined)?.sessionId, ''),
    })),
  }
}

function normalizeAnalytics(payload: UnknownRecord): Analytics {
  return {
    clusters: Array.isArray(payload.clusters)
      ? payload.clusters.map((cluster) => {
          const value = cluster as UnknownRecord
          return {
            id: getString(value.id),
            label: getString(value.label),
            eventIds: getStringArray(value.eventIds || value.event_ids),
            centroid: {
              latitude: Number(((value.centroid as UnknownRecord | undefined)?.latitude) ?? 0),
              longitude: Number(((value.centroid as UnknownRecord | undefined)?.longitude) ?? 0),
            },
            temporalPeriod: getString(value.temporalPeriod) || getString(value.temporal_period),
          }
        })
      : [],
    anomalies: Array.isArray(payload.anomalies)
      ? payload.anomalies.map((anomaly) => {
          const value = anomaly as UnknownRecord
          return {
            entityId: getString(value.entityId) || getString(value.entity_id),
            anomalyScore: Number(value.anomalyScore ?? value.anomaly_score ?? 0),
            reason: getString(value.reason),
          }
        })
      : [],
    pagerank: Array.isArray(payload.pagerank)
      ? payload.pagerank.map((row) => {
          const value = row as UnknownRecord
          return {
            nodeId: getString(value.nodeId) || getString(value.node_id),
            score: Number(value.score ?? 0),
            rank: Number(value.rank ?? 0),
          }
        })
      : [],
  }
}

function normalizeSessions(payload: unknown): Session[] {
  if (Array.isArray(payload)) {
    return payload.map(normalizeSession)
  }

  const value = payload as UnknownRecord
  if (Array.isArray(value.items)) {
    return value.items.map(normalizeSession)
  }

  if (Array.isArray(value.sessions)) {
    return value.sessions.map(normalizeSession)
  }

  return []
}

function normalizeSession(payload: unknown): Session {
  const outer = payload as UnknownRecord
  const value = (outer.session ?? payload) as UnknownRecord
  const defaultSettings: SessionSettings = {
    allowAnnotations: true,
    allowStudentsToSeeEachOther: true,
    mapStyle: 'light',
    showTimeline: true,
    showGraph: true,
  }

  // Restore persisted shared analysis if present
  let sharedAnalysis: SessionSharedAnalysis | undefined
  const raw = value.shared_analysis ?? value.sharedAnalysis
  if (raw && typeof raw === 'object') {
    const sa = raw as UnknownRecord
    const saSessionId = getString(sa.sessionId) || getString(sa.session_id) || getString(value.id)
    const entities = normalizeEntities(sa.entities, saSessionId)
    const entityIndex = buildEntityIndex(entities)
    const relations = normalizeRelations(sa.relations, entityIndex, saSessionId)
    const graph = normalizeGraph(sa.graph, saSessionId)
    sharedAnalysis = {
      entities,
      relations,
      graph,
      sessionId: saSessionId,
      sourceText: getString(sa.sourceText) || getString(sa.source_text),
      sharedAt: getString(sa.sharedAt) || getString(sa.shared_at) || new Date().toISOString(),
    }
  }

  // Parse the full shared_analyses array (all professor shares, oldest first)
  const sharedAnalyses: SessionSharedAnalysis[] = (() => {
    const rawArr = value.shared_analyses ?? value.sharedAnalyses
    if (!Array.isArray(rawArr)) return []
    return rawArr.map((item) => {
      const sa = item as UnknownRecord
      const saSessionId = getString(sa.sessionId) || getString(sa.session_id) || getString(value.id)
      const ents = normalizeEntities(sa.entities, saSessionId)
      const idx = buildEntityIndex(ents)
      return {
        entities: ents,
        relations: normalizeRelations(sa.relations, idx, saSessionId),
        graph: normalizeGraph(sa.graph, saSessionId),
        sessionId: saSessionId,
        sourceText: getString(sa.sourceText) || getString(sa.source_text),
        sharedAt: getString(sa.sharedAt) || getString(sa.shared_at) || new Date().toISOString(),
      } satisfies SessionSharedAnalysis
    }).filter((sa) => sa.sharedAt)
  })()

  return {
    id: getString(value.id),
    name: getString(value.name),
    description: getString(value.description),
    niveau: getString(value.niveau),
    matiere: getString(value.matiere),
    professorId: getString(value.professorId) || getString(value.professor_id) || 'professor-demo',
    status: (getString(value.status, 'active') as Session['status']) || 'active',
    settings: {
      ...defaultSettings,
      ...(value.settings as Partial<SessionSettings> | undefined),
    },
    sharedAnalysis,
    sharedAnalyses: sharedAnalyses.length > 0 ? sharedAnalyses : undefined,
    createdAt: getString(value.createdAt) || getString(value.created_at) || new Date().toISOString(),
    expiresAt: getString(value.expiresAt) || getString(value.expires_at),
  }
}

function normalizeEntities(payload: unknown, fallbackSessionId = ''): Entity[] {
  if (!Array.isArray(payload)) {
    return []
  }

  return payload.map((entry, index) => {
    const entity = entry as UnknownRecord
    const id = getString(entity.id, `entity-${index}`)

    return {
      id,
      name: getString(entity.name),
      type: (getString(entity.type, 'EVT') as Entity['type']) || 'EVT',
      normalizedName: getString(entity.normalizedName) || getString(entity.normalized_name),
      confidence: Number(entity.confidence ?? 0),
      startPos: Number(entity.startPos ?? entity.start_pos ?? 0),
      endPos: Number(entity.endPos ?? entity.end_pos ?? 0),
      context: getString(entity.context),
      date: getString(entity.date) || getString(entity.dateIso) || getString(entity.date_iso),
      latitude: getNumber(entity.latitude),
      longitude: getNumber(entity.longitude),
      countryCode: getString(entity.countryCode) || getString(entity.country_code),
      sessionId: getString(entity.sessionId) || getString(entity.session_id) || deriveSessionId(id) || fallbackSessionId,
    }
  })
}

function normalizeRelations(
  payload: unknown,
  entityIndex: Map<string, Entity>,
  fallbackSessionId = ''
): Relation[] {
  if (!Array.isArray(payload)) {
    return []
  }

  return payload.map((entry, index) => {
    const relation = entry as UnknownRecord
    const sourceName = getString(relation.sourceName) || getString(relation.source_name) || getString(relation.source)
    const targetName = getString(relation.targetName) || getString(relation.target_name) || getString(relation.target)
    const sourceId = getString(relation.sourceId) || getString(relation.source_id) || resolveEntityId(sourceName, entityIndex)
    const targetId = getString(relation.targetId) || getString(relation.target_id) || resolveEntityId(targetName, entityIndex)

    return {
      id: getString(relation.id, `relation-${index}`),
      sourceName: sourceName || '',
      targetName: targetName || '',
      sourceId,
      targetId,
      type: getString(relation.type) || getString(relation.relationType) || getString(relation.relation_type) || 'related_to',
      confidence: Number(relation.confidence ?? 0),
      source: getString(relation.source) || getString(relation.extractionMethod) || getString(relation.extraction_method) || 'backend',
      sessionId: getString(relation.sessionId) || getString(relation.session_id) || deriveSessionId(getString(relation.id)) || fallbackSessionId,
    }
  })
}

function normalizeGraph(payload: unknown, fallbackSessionId = ''): KnowledgeGraph {
  const value = (payload || {}) as UnknownRecord

  const nodes: GraphNode[] = Array.isArray(value.nodes)
    ? value.nodes.map((node) => {
        const item = node as UnknownRecord
        return {
          id: getString(item.id),
          label: getString(item.label) || getString(item.name),
          type: getString(item.type, 'EVT'),
          properties: (item.properties || {}) as Record<string, unknown>,
          x: getNumber(item.x),
          y: getNumber(item.y),
        }
      })
    : []

  const edges: GraphEdge[] = Array.isArray(value.edges)
    ? value.edges.map((edge, index) => {
        const item = edge as UnknownRecord
        return {
          id: getString(item.id, `edge-${index}`),
          source: getString(item.source),
          target: getString(item.target),
          label: getString(item.label) || getString(item.type, 'related_to'),
          properties: (item.properties || {}) as Record<string, unknown>,
        }
      })
    : []

  return {
    nodes,
    edges,
    sessionId: getString(value.sessionId) || getString(value.session_id) || fallbackSessionId,
  }
}

function normalizeTimelineEvents(payload: unknown) {
  if (!Array.isArray(payload)) {
    return []
  }

  return payload.map((event, index) => {
    const value = event as UnknownRecord
    return {
      id: getString(value.id, `timeline-${index}`),
      date: getString(value.date),
      endDate: getString(value.endDate) || getString(value.end_date),
      title: getString(value.title) || getString(value.evenement) || getString(value.event),
      description: getString(value.description),
      entities: getStringArray(value.entities),
      location: value.location as { name: string; latitude: number; longitude: number } | undefined,
      importance: Number(value.importance ?? 1),
      cluster: getString(value.cluster),
    }
  })
}

function buildGraphFromEntities(entities: Entity[], relations: Relation[], sessionId: string): KnowledgeGraph {
  return {
    sessionId,
    nodes: entities.map((entity) => ({
      id: entity.id,
      label: entity.name,
      type: entity.type,
      properties: {
        confidence: entity.confidence,
        date: entity.date || '',
        latitude: entity.latitude,
        longitude: entity.longitude,
      },
    })),
    edges: relations
      .filter((relation) => (relation.sourceId || relation.sourceName) && (relation.targetId || relation.targetName))
      .map((relation) => {
        const srcId = relation.sourceId || entities.find(e => e.name === relation.sourceName)?.id || relation.sourceName || ''
        const tgtId = relation.targetId || entities.find(e => e.name === relation.targetName)?.id || relation.targetName || ''
        return {
          id: relation.id,
          source: srcId,
          target: tgtId,
          label: relation.type,
          properties: { confidence: relation.confidence, source: relation.source },
        }
      }),
  }
}

function buildEntityIndex(entities: Entity[]) {
  const index = new Map<string, Entity>()

  entities.forEach((entity) => {
    index.set(normalizeKey(entity.id), entity)
    index.set(normalizeKey(entity.name), entity)

    if (entity.normalizedName) {
      index.set(normalizeKey(entity.normalizedName), entity)
    }
  })

  return index
}

function resolveEntityId(name: string, entityIndex: Map<string, Entity>) {
  if (!name) {
    return ''
  }

  return entityIndex.get(normalizeKey(name))?.id || ''
}

function getStoredAuthToken(): string {
  if (typeof window === 'undefined') return '';

  try {
    const raw = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    // Zustand persist format: { state: { token, user, ... }, version: ... }
    return parsed.state?.token || '';
  } catch {
    return '';
  }
}

function getStoredRefreshToken(): string {
  if (typeof window === 'undefined') return '';

  try {
    const raw = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    return parsed.state?.refreshToken || '';
  } catch {
    return '';
  }
}

function updateStoredTokens(accessToken: string, refreshToken?: string) {
  if (typeof window === 'undefined') return;

  try {
    const raw = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed.state) {
      parsed.state.token = accessToken;
      if (refreshToken) {
        parsed.state.refreshToken = refreshToken;
      }
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, JSON.stringify(parsed));
    }
  } catch {
    // Ignore
  }
}

function clearStoredAuth() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
}

function sanitizeBaseUrl(value?: string) {
  const sanitized = value?.trim()
  if (!sanitized) {
    return ''
  }

  return sanitized.replace(/\/+$/, '')
}

function buildBaseUrl(root: string, path: string) {
  return root ? `${root}${path}` : path
}

function deriveSessionId(id: string) {
  const match = id.match(/^(.*)_entity_\d+$/) || id.match(/^(.*)_rel_\d+$/)
  return match?.[1] || ''
}

function normalizeKey(value: string) {
  return value.trim().toLowerCase()
}

function getString(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

function getBoolean(value: unknown, fallback = false) {
  return typeof value === 'boolean' ? value : fallback
}

function getNumber(value: unknown) {
  if (typeof value === 'number' && !Number.isNaN(value)) {
    return value
  }

  if (typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value))) {
    return Number(value)
  }

  return undefined
}

function getStringArray(value: unknown) {
  return Array.isArray(value) ? value.map(String) : []
}