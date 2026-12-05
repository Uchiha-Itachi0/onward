import { describe, expect, test } from 'vitest'
import { PUNE_METRO } from './data/punemetro'
import { extractTrip, matchStation } from './assistant'

describe('matchStation', () => {
  test('matches exact, partial and differently spaced names', () => {
    expect(matchStation(PUNE_METRO, 'Maan')?.id).toBe('maan')
    expect(matchStation(PUNE_METRO, 'district court metro station')?.id).toBe('district-court')
    expect(matchStation(PUNE_METRO, 'phase 1')?.id).toBe('hinjawadi-phase-1')
  })

  test('matches Marathi names', () => {
    expect(matchStation(PUNE_METRO, 'माण')?.id).toBe('maan')
  })

  test('returns null for nonsense', () => {
    expect(matchStation(PUNE_METRO, 'zzzz')).toBeNull()
  })
})

describe('extractTrip', () => {
  test('reads "from X to Y"', () => {
    const t = extractTrip(PUNE_METRO, 'I am going from Vanaz to Maan')
    expect(t.from?.id).toBe('vanaz')
    expect(t.to?.id).toBe('maan')
  })
})
