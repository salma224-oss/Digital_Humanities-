/**
 * Local-first history store — saves analysis sessions to localStorage.
 * Backend DB persistence is a bonus; this always works.
 */

export interface LocalHistoryEntry {
  id: string
  title: string
  sessionId: string
  entityCount: number
  relationCount: number
  createdAt: string
  inputText: string
  entities: unknown[]
  relations: unknown[]
  graph?: unknown
}

const STORAGE_KEY = 'temporal-atlas:history'
const MAX_ENTRIES = 30

function load(): LocalHistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    return JSON.parse(raw) as LocalHistoryEntry[]
  } catch {
    return []
  }
}

function save(entries: LocalHistoryEntry[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)))
  } catch {
    // localStorage might be full — drop the oldest half and retry
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, Math.floor(MAX_ENTRIES / 2))))
    } catch { /* give up */ }
  }
}

export const localHistory = {
  getAll(): LocalHistoryEntry[] {
    return load()
  },

  add(entry: LocalHistoryEntry) {
    const existing = load().filter(e => e.id !== entry.id)
    save([entry, ...existing])
  },

  remove(id: string) {
    save(load().filter(e => e.id !== id))
  },

  get(id: string): LocalHistoryEntry | undefined {
    return load().find(e => e.id === id)
  },
}
