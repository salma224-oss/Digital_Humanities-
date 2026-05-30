import { useEffect, useRef, useState, useCallback } from 'react'
import { io, type Socket } from 'socket.io-client'
import { useAuthStore } from '@/store/authStore'
import type { Entity, Relation, KnowledgeGraph, Annotation } from '@/types'

export interface SharedAnalysis {
  entities: Entity[]
  relations: Relation[]
  graph: KnowledgeGraph
  sessionId: string
  sharedAt: string
  sourceText?: string
  languageDetected?: string
}

export interface SocketParticipant {
  id: string
  username: string
  fullName?: string
  role: string
  socketId: string
}

interface UseClassroomSocketResult {
  connected: boolean
  participants: SocketParticipant[]
  sharedAnalysis: SharedAnalysis | null
  annotations: Annotation[]
  shareAnalysis: (analysis: SharedAnalysis) => void
  sendAnnotation: (content: string) => void
  requestSync: () => void
}

export function useClassroomSocket(sessionId: string | null): UseClassroomSocketResult {
  const socketRef = useRef<Socket | null>(null)
  const [connected, setConnected] = useState(false)
  const [participants, setParticipants] = useState<SocketParticipant[]>([])
  const [sharedAnalysis, setSharedAnalysis] = useState<SharedAnalysis | null>(null)
  const [annotations, setAnnotations] = useState<Annotation[]>([])

  const user = useAuthStore((s) => s.user)
  const token = useAuthStore((s) => s.token)

  useEffect(() => {
    if (!sessionId || !user) return

    const nodeApiUrl = (import.meta.env.VITE_NODE_API_URL as string) || 'http://localhost:3000'
    const socket = io(nodeApiUrl, {
      transports: ['websocket', 'polling'],
      auth: { token },
    })
    socketRef.current = socket

    socket.on('connect', () => {
      setConnected(true)
      socket.emit('join-session', {
        sessionId,
        user: { id: user.id, username: user.username, fullName: user.fullName, role: user.role },
      })
      // Request latest analysis in case professor already shared
      socket.emit('request-sync', { sessionId })
    })

    socket.on('disconnect', () => setConnected(false))

    socket.on('session-participants', (pts: SocketParticipant[]) => {
      setParticipants(pts)
    })

    socket.on('user-joined', (u: { username: string; fullName?: string; role: string; socketId?: string }) => {
      setParticipants((prev) => {
        const exists = prev.some((p) => p.username === u.username)
        if (exists) return prev
        return [...prev, { id: u.socketId || '', username: u.username, fullName: u.fullName, role: u.role, socketId: u.socketId || '' }]
      })
    })

    socket.on('user-left', (u: { username: string }) => {
      setParticipants((prev) => prev.filter((p) => p.username !== u.username))
    })

    socket.on('analysis-shared', (analysis: SharedAnalysis) => {
      setSharedAnalysis(analysis)
    })

    socket.on('new-annotation', (annotation: Annotation) => {
      setAnnotations((prev) => [...prev, annotation])
    })

    return () => {
      socket.disconnect()
      socketRef.current = null
      setConnected(false)
    }
  }, [sessionId, user?.id, token])

  const shareAnalysis = useCallback(
    (analysis: SharedAnalysis) => {
      if (socketRef.current && sessionId) {
        socketRef.current.emit('share-analysis', { sessionId, analysis })
      }
    },
    [sessionId]
  )

  const sendAnnotation = useCallback(
    (content: string) => {
      if (!socketRef.current || !sessionId || !user) return
      const annotation = {
        sessionId,
        userId: user.id,
        type: 'comment' as const,
        data: { content },
      }
      socketRef.current.emit('annotation', { sessionId, annotation })
      setAnnotations((prev) => [
        ...prev,
        { ...annotation, id: `local-${Date.now()}`, createdAt: new Date().toISOString() } as Annotation,
      ])
    },
    [sessionId, user]
  )

  const requestSync = useCallback(() => {
    if (socketRef.current && sessionId) {
      socketRef.current.emit('request-sync', { sessionId })
    }
  }, [sessionId])

  return { connected, participants, sharedAnalysis, annotations, shareAnalysis, sendAnnotation, requestSync }
}
