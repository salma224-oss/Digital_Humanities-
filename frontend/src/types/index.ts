/**
 * TypeScript interfaces - Phase 1
 */

// ===========================================
// NLP Types
// ===========================================

export interface Entity {
  id: string
  name: string
  type: 'PER' | 'LOC' | 'ORG' | 'EVT' | 'DATE'
  normalizedName?: string
  confidence: number
  startPos: number
  endPos: number
  context: string
  date?: string // ISO 8601
  latitude?: number
  longitude?: number
  countryCode?: string
  sessionId: string
  isManual?: boolean // entité ajoutée ou corrigée manuellement par l'utilisateur
}

export interface Relation {
  id: string
  // Backend returns entity names (sourceName/targetName), not IDs
  sourceName: string
  targetName: string
  // Legacy / optional — may be set by frontend graph fallback
  sourceId?: string
  targetId?: string
  type: string
  confidence: number
  source: string // 'rebel', 'llm', etc.
  sessionId?: string
  isManual?: boolean // relation ajoutée ou corrigée manuellement
}

export interface NERResult {
  entities: Entity[]
  language: string
  processingTime: number
}

export interface RelationResult {
  relations: Relation[]
  processingTime: number
}

// ===========================================
// Graph Types
// ===========================================

export interface GraphNode {
  id: string
  label: string
  type: string
  properties: Record<string, unknown>
  x?: number
  y?: number
}

export interface GraphEdge {
  id: string
  source: string
  target: string
  label: string
  properties: Record<string, unknown>
}

export interface KnowledgeGraph {
  nodes: GraphNode[]
  edges: GraphEdge[]
  sessionId: string
}

// ===========================================
// Processing Types
// ===========================================

export interface ProcessingJob {
  id: string
  sessionId?: string
  status: 'pending' | 'processing' | 'completed' | 'failed'
  progress: number
  currentStep?: string
  input: {
    text?: string
    source?: 'text' | 'pdf' | 'url'
    url?: string
  }
  result?: {
    entities: Entity[]
    relations: Relation[]
    graph: KnowledgeGraph
  }
  error?: string
  createdAt: string
  completedAt?: string
}

export interface ProcessRequest {
  text: string
  language?: 'auto' | 'fr' | 'en' | 'ar' | 'es' | 'de'
  options?: {
    extractRelations?: boolean
    geocode?: boolean
    generateEmbeddings?: boolean
  }
}

// ===========================================
// Analytics Types
// ===========================================

export interface Cluster {
  id: string
  label: string
  eventIds: string[]
  centroid: {
    latitude: number
    longitude: number
  }
  temporalPeriod: string
}

export interface Anomaly {
  entityId: string
  anomalyScore: number
  reason: string
}

export interface PageRankResult {
  nodeId: string
  score: number
  rank: number
}

export interface Analytics {
  clusters: Cluster[]
  anomalies: Anomaly[]
  pagerank: PageRankResult[]
}

// ===========================================
// What If Types
// ===========================================

export interface WhatIfRequest {
  sessionId: string
  hypothesis: string
  parameters?: {
    timeShift?: number
    locationChange?: string
    actorReplacement?: string
  }
}

export interface PropagateRequest {
  sessionId: string
  entityId: string
  parameters?: {
    maxDepth?: number
    relationTypes?: string[]
  }
}

export interface WhatIfResult {
  originalTimeline: TimelineEvent[]
  alternativeTimeline: TimelineEvent[]
  changes: {
    type: string
    description: string
    impact: number
  }[]
  reasoning: string
}

// ===========================================
// Timeline Types
// ===========================================

export interface TimelineEvent {
  id: string
  date: string // ISO 8601
  endDate?: string
  title: string
  description: string
  entities: string[]
  location?: {
    name: string
    latitude: number
    longitude: number
  }
  importance: number // 1-5
  cluster?: string
}

// ===========================================
// Classroom Types
// ===========================================

export interface Session {
  id: string
  name: string
  description?: string
  niveau?: string
  matiere?: string
  professorId: string
  status: 'active' | 'paused' | 'completed' | 'archived'
  settings: SessionSettings
  sharedAnalysis?: SessionSharedAnalysis
  sharedAnalyses?: SessionSharedAnalysis[]
  createdAt: string
  expiresAt?: string
}

export interface SessionSettings {
  allowAnnotations: boolean
  allowStudentsToSeeEachOther: boolean
  mapStyle: 'light' | 'dark' | 'historical'
  showTimeline: boolean
  showGraph: boolean
}

export interface SessionSharedAnalysis {
  entities: Entity[]
  relations: Relation[]
  graph: KnowledgeGraph
  sessionId: string
  sourceText?: string
  sharedAt: string
}

export interface Participant {
  id: string
  username: string
  role: 'professor' | 'student' | 'observer'
  joinedAt: string
}

export interface Annotation {
  id: string
  sessionId: string
  userId: string
  type: 'marker' | 'highlight' | 'comment' | 'link'
  data: {
    position?: { x: number; y: number }
    targetId?: string
    content?: string
    color?: string
  }
  createdAt: string
}

// ===========================================
// User Types
// ===========================================

export type UserRole = 'explorer' | 'student' | 'professor' | 'admin'
export type AuthRole = UserRole
export type PlatformMode = 'explorer' | 'classroom'
export type IntakeSourceType = 'text' | 'pdf' | 'url' | 'manual'
export type DocumentKind = 'historical-text' | 'course-material' | 'research-paper' | 'worksheet' | 'other'

export interface User {
  id: string
  email: string
  username: string
  role: UserRole
  fullName?: string
  institution?: string
  avatarUrl?: string
}

export interface AuthUser {
  id: string
  email: string
  username: string
  role: AuthRole
  fullName?: string
  institution?: string
  avatarUrl?: string
  preferredMode: PlatformMode
  createdAt?: string
  updatedAt?: string
}

export interface AuthProfile extends AuthUser {
  bio?: string
  lastLoginAt?: string
}

export interface AuthRegisterPayload {
  email: string
  password: string
  username: string
  fullName?: string
  role?: AuthRole
  institution?: string
  preferredMode?: PlatformMode
}

export interface AuthLoginPayload {
  email: string
  password: string
}

export interface AuthResult {
  success: boolean
  user: AuthUser
  token: string
  refreshToken?: string
  preferredMode: PlatformMode
}

export interface IntakePreferences {
  sourceType: IntakeSourceType
  documentKind?: DocumentKind
  language?: ProcessRequest['language']
  title?: string
  description?: string
  audience?: 'general' | 'student' | 'researcher' | 'educator'
  preserveFormatting?: boolean
  extractEntitiesFirst?: boolean
}

export interface AIInsightCard {
  id: string
  title: string
  summary: string
  category: 'temporal' | 'geospatial' | 'network' | 'pedagogical' | 'predictive' | 'custom'
  confidence?: number
  tags?: string[]
  actionLabel?: string
  actionTarget?: string
}

// ===========================================
// API Response Types
// ===========================================

export interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: {
    message: string
    code?: string
  }
}

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}