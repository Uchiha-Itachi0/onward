import { describe, expect, test } from 'vitest'
import type { PoolView } from '@onward/shared'
import { bayAnnouncement, poolsNewlyAtBay, returnPickups } from './announcements'

const pool = (over: Partial<PoolView>): PoolView => ({
  id: 'p1',
  stationId: 'maan',
  arrivalTrainId: 'pink-down-0845',
  arriveAt: '2026-12-05T03:15:00.000Z',
  lateMin: 0,
  cell: 'cell',
  label: 'Phase 3 North',
  riders: [{ name: 'Asha', synthetic: false, needsHelp: false }],
  meterFare: 90,
  perRider: 30,
  driverTotal: 90,
  status: 'assigned',
  bay: 2,
  driver: null,
  pickupCode: '4821',
  dropLat: 18.58,
  dropLng: 73.7,
  direction: 'from_metro',
  womenOnly: false,
  needsHelp: false,
  capacity: 4,
  meetAt: '2026-12-05T03:15:00.000Z',
  ...over,
})

describe('poolsNewlyAtBay', () => {
  test('returns exit pools with a bay that were not seen, in bay order', () => {
    const pools = [pool({ id: 'a', bay: 4 }), pool({ id: 'b', bay: 1 }), pool({ id: 'c', bay: 3 })]
    expect(poolsNewlyAtBay(new Set(['c']), pools).map((p) => p.id)).toEqual(['b', 'a'])
  })

  test('skips pools without a bay, return trips and departed pools', () => {
    const pools = [pool({ id: 'a', bay: null, status: 'forming' }), pool({ id: 'b', bay: null, direction: 'to_metro' }), pool({ id: 'c', status: 'departed' })]
    expect(poolsNewlyAtBay(new Set(), pools)).toEqual([])
  })
})

describe('bayAnnouncement', () => {
  test('reads the bay and area in Marathi and English', () => {
    const a = bayAnnouncement(pool({ id: 'x' }))
    expect(a).toEqual({ poolId: 'x', mr: 'बे 2, Phase 3 North, रिक्षा तयार आहे.', hi: 'बे 2, Phase 3 North, ऑटो तैयार है.', en: 'Bay 2, Phase 3 North, autos are ready.' })
  })

  test('mentions women-only pools', () => {
    const a = bayAnnouncement(pool({ womenOnly: true }))
    expect(a.en).toContain('Women riders only')
    expect(a.mr).toContain('महिला')
  })

  test('says when a rider needs help boarding', () => {
    const a = bayAnnouncement(pool({ needsHelp: true }))
    expect(a.en).toContain('One rider needs help boarding')
    expect(a.mr).toContain('मदत')
  })
})

describe('returnPickups', () => {
  test('lists live return trips by pickup time', () => {
    const pools = [
      pool({ id: 'late', direction: 'to_metro', bay: null, meetAt: '2026-12-05T04:00:00.000Z' }),
      pool({ id: 'exit' }),
      pool({ id: 'gone', direction: 'to_metro', status: 'departed' }),
      pool({ id: 'early', direction: 'to_metro', bay: null, meetAt: '2026-12-05T03:30:00.000Z' }),
    ]
    expect(returnPickups(pools).map((p) => p.id)).toEqual(['early', 'late'])
  })
})
