import { describe, expect, test } from 'vitest'
import { PUNE_METRO } from './data/punemetro'
import { planJourney } from './network'
import { timeJourney, toMinutes } from './timetable'

describe('Pune Metro network', () => {
  test('has the three lines with Maan as a Pink Line terminus', () => {
    expect(PUNE_METRO.lines.map((l) => l.id).sort()).toEqual(['aqua', 'pink', 'purple'])
    expect(PUNE_METRO.lines.find((l) => l.id === 'pink')?.stations[0].id).toBe('maan')
  })

  test('Vanaz to Maan changes from Aqua to Pink at District Court', () => {
    const j = planJourney(PUNE_METRO, 'vanaz', 'maan')
    expect(j.legs.map((l) => l.lineId)).toEqual(['aqua', 'pink'])
    expect(j.legs[0].toId).toBe('district-court')
    expect(j.legs[1].toId).toBe('maan')
  })

  test('does not change at Shivaji Nagar while the Pink station is closed', () => {
    const j = planJourney(PUNE_METRO, 'pcmc', 'maan')
    expect(j.legs.map((l) => l.toId)).toContain('district-court')
    expect(j.legs.some((l) => l.fromId === 'shivaji-nagar' && l.lineId === 'pink')).toBe(false)
  })

  test('times a morning journey on the real timetable', () => {
    const timed = timeJourney(PUNE_METRO, planJourney(PUNE_METRO, 'vanaz', 'maan'), toMinutes('09:00'))
    expect(timed?.arrivalTrainId).toMatch(/^pink-down-/)
  })
})
