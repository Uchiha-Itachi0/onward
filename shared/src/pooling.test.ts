import { describe, expect, test } from 'vitest'
import { assignBays, buildPools, fareForPool, type QueuedAuto, type Rider } from './pooling'

const rider = (id: string, trainId: string, zoneId: string): Rider => ({ id, trainId, zoneId })

describe('buildPools', () => {
  test('groups riders on the same train going to the same zone', () => {
    const riders = [rider('a', 't1', 'p3'), rider('b', 't1', 'p3'), rider('c', 't1', 'mg')]

    const pools = buildPools(riders, 4)

    expect(pools).toEqual([
      { trainId: 't1', zoneId: 'p3', riderIds: ['a', 'b'] },
      { trainId: 't1', zoneId: 'mg', riderIds: ['c'] },
    ])
  })

  test('never pools riders from different trains', () => {
    const pools = buildPools([rider('a', 't1', 'p3'), rider('b', 't2', 'p3')], 4)

    expect(pools).toHaveLength(2)
  })

  test('splits a zone into several autos when it exceeds capacity', () => {
    const riders = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => rider(id, 't1', 'p3'))

    const pools = buildPools(riders, 4)

    expect(pools.map((p) => p.riderIds.length)).toEqual([4, 2])
  })

  test('does not mutate the input list', () => {
    const riders = Object.freeze([rider('a', 't1', 'p3')])

    expect(() => buildPools(riders, 4)).not.toThrow()
  })
})

describe('fareForPool', () => {
  test('driver earns 25% over a solo trip, split and rounded up to ₹5', () => {
    expect(fareForPool(96, 4)).toEqual({ perRider: 30, driverTotal: 120 })
  })

  test('a single rider pays the solo fare', () => {
    expect(fareForPool(96, 1)).toEqual({ perRider: 96, driverTotal: 96 })
  })

  test('rejects an empty pool', () => {
    expect(() => fareForPool(96, 0)).toThrow('at least one rider')
  })
})

describe('assignBays', () => {
  const queue: QueuedAuto[] = [
    { plate: 'MH12 A 1', position: 1 },
    { plate: 'MH12 B 2', position: 2 },
  ]

  test('first auto in the queue gets the first and fullest pool', () => {
    const pools = [
      { trainId: 't1', zoneId: 'mg', riderIds: ['c'] },
      { trainId: 't1', zoneId: 'p3', riderIds: ['a', 'b', 'd'] },
    ]

    const { assigned } = assignBays(pools, queue)

    expect(assigned[0]).toMatchObject({ bay: 1, plate: 'MH12 A 1', zoneId: 'p3' })
    expect(assigned[1]).toMatchObject({ bay: 2, plate: 'MH12 B 2', zoneId: 'mg' })
  })

  test('respects queue position, not array order', () => {
    const shuffled = [queue[1], queue[0]]
    const pools = [{ trainId: 't1', zoneId: 'p3', riderIds: ['a'] }]

    const { assigned } = assignBays(pools, shuffled)

    expect(assigned[0].plate).toBe('MH12 A 1')
  })

  test('pools wait when autos run out, spare autos stay queued', () => {
    const pools = ['x', 'y', 'z'].map((zoneId) => ({ trainId: 't1', zoneId, riderIds: ['r'] }))

    const result = assignBays(pools, queue)

    expect(result.assigned).toHaveLength(2)
    expect(result.waiting).toHaveLength(1)
    expect(assignBays([], queue).idle).toHaveLength(2)
  })
})
