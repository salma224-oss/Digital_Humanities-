import { describe, it, expect } from 'vitest'
import { HISTORICAL_SCENARIOS } from './historicalScenarios'

describe('HISTORICAL_SCENARIOS (playtest)', () => {
  it('exposes three academic demo scenarios', () => {
    expect(HISTORICAL_SCENARIOS).toHaveLength(3)
    const ids = HISTORICAL_SCENARIOS.map((s) => s.id)
    expect(ids).toContain('bataille-poitiers-732')
    expect(ids).toContain('empire-ottoman-soliman')
    expect(ids).toContain('napoleon-revolution-1789-1815')
  })

  it('each scenario has non-empty text and expected entity counts', () => {
    for (const scenario of HISTORICAL_SCENARIOS) {
      expect(scenario.text.length).toBeGreaterThan(200)
      expect(scenario.expectedEntities.PER).toBeGreaterThan(0)
      expect(scenario.expectedEntities.LOC).toBeGreaterThan(0)
      expect(['basic', 'intermediate', 'advanced']).toContain(scenario.difficulty)
    }
  })

  it('napoleon scenario is the richest for demo video', () => {
    const napoleon = HISTORICAL_SCENARIOS.find((s) => s.id === 'napoleon-revolution-1789-1815')!
    const totalExpected = Object.values(napoleon.expectedEntities).reduce((a, b) => a + b, 0)
    for (const other of HISTORICAL_SCENARIOS) {
      if (other.id === napoleon.id) continue
      const otherTotal = Object.values(other.expectedEntities).reduce((a, b) => a + b, 0)
      expect(totalExpected).toBeGreaterThanOrEqual(otherTotal)
    }
  })
})
