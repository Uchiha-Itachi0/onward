import { describe, expect, test } from 'vitest'
import { planJourney, type Network } from './network'
import { fromMinutes, nextTrain, timeJourney, toMinutes } from './timetable'

const st = (id: string, lng: number, lat: number, interchange: string[] = []) => ({ id, name: id, nameMr: null, lat, lng, interchange, open: true })

/** A cross of two lines meeting at `court` (aqua) / `court-p` (pink), 300 m apart. */
const NET: Network = {
  lines: [
    { id: 'aqua', name: 'Aqua', color: '#007cb0', operator: 'm', termini: ['a1', 'a4'], stations: [st('a1', 73.80, 18.52), st('a2', 73.82, 18.52), st('court', 73.84, 18.52, ['pink']), st('a4', 73.86, 18.52)] },
    { id: 'pink', name: 'Pink', color: '#f91c91', operator: 'p', termini: ['p1', 'court-p'], stations: [st('p1', 73.84, 18.58), st('p2', 73.84, 18.55), st('court-p', 73.8425, 18.5205, ['aqua'])] },
  ],
  fares: {},
  frequency: { peakMinutes: 8, offPeakMinutes: 10, firstTrain: '06:00', lastTrain: '22:00' },
}

describe('planJourney', () => {
  test('rides one line in the right direction', () => {
    const j = planJourney(NET, 'a1', 'a4')
    expect(j.legs).toHaveLength(1)
    expect(j.legs[0]).toMatchObject({ lineId: 'aqua', direction: 'up', stops: 3 })
    expect(j.transfers).toBe(0)
  })

  test('changes lines at a walking-distance interchange', () => {
    const j = planJourney(NET, 'a2', 'p1')
    expect(j.legs.map((l) => l.lineId)).toEqual(['aqua', 'pink'])
    expect(j.legs[1]).toMatchObject({ fromId: 'court-p', toId: 'p1', direction: 'down', stops: 2 })
    expect(j.transfers).toBe(1)
  })

  test('rejects unknown and identical stations', () => {
    expect(() => planJourney(NET, 'nope', 'a1')).toThrow('Unknown station')
    expect(() => planJourney(NET, 'a1', 'a1')).toThrow('same station')
  })
})

describe('timetable', () => {
  test('formats and parses clock minutes', () => {
    expect(toMinutes('11:42')).toBe(702)
    expect(fromMinutes(702)).toBe('11:42')
  })

  test('finds the next train at a station using the peak headway', () => {
    const line = NET.lines[0]
    const call = nextTrain(NET, line, 'up', 2, toMinutes('09:01'))
    expect(call?.atStation).toBeGreaterThanOrEqual(toMinutes('09:01'))
    expect(call?.trainId).toMatch(/^aqua-up-\d{4}$/)
  })

  test('returns null after the last train', () => {
    expect(nextTrain(NET, NET.lines[0], 'up', 0, toMinutes('23:30'))).toBeNull()
  })

  test('times a journey with a change and reports the arriving train', () => {
    const j = planJourney(NET, 'a2', 'p1')
    const timed = timeJourney(NET, j, toMinutes('10:00'))
    expect(timed?.arrivalTrainId).toMatch(/^pink-down-/)
    expect(timed!.arriveAt).toBeGreaterThan(timed!.boardAt)
  })
})
