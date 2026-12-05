import { describe, expect, test } from 'vitest'
import { autoMeterFare, metroFare, splitPoolFare } from './fares'

describe('autoMeterFare (Pune RTO tariff from 1 Sep 2026)', () => {
  test('charges the ₹30 minimum up to 1.5 km', () => {
    expect(autoMeterFare(0.4)).toBe(30)
    expect(autoMeterFare(1.5)).toBe(30)
  })

  test('adds ₹20 per km after the first 1.5 km, rounded to the rupee', () => {
    expect(autoMeterFare(3.5)).toBe(70)
    expect(autoMeterFare(2.25)).toBe(45)
  })

  test('adds 25% between midnight and 5 am', () => {
    expect(autoMeterFare(3.5, { night: true })).toBe(88)
  })

  test('rejects negative distances', () => {
    expect(() => autoMeterFare(-1)).toThrow('distance')
  })
})

describe('metroFare', () => {
  const slabs = [
    { upToKm: 2, fare: 10 },
    { upToKm: 6, fare: 20 },
    { upToKm: 12, fare: 30 },
    { upToKm: Number.POSITIVE_INFINITY, fare: 35 },
  ]

  test('picks the first slab that covers the distance', () => {
    expect(metroFare(1.2, slabs)).toBe(10)
    expect(metroFare(6, slabs)).toBe(20)
    expect(metroFare(40, slabs)).toBe(35)
  })

  test('needs at least one slab', () => {
    expect(() => metroFare(3, [])).toThrow('slab')
  })
})

describe('splitPoolFare', () => {
  test('driver earns 25% over the meter, riders split it, rounded up to ₹5', () => {
    expect(splitPoolFare(96, 4)).toEqual({ perRider: 30, driverTotal: 120 })
  })

  test('a lone rider pays the meter', () => {
    expect(splitPoolFare(70, 1)).toEqual({ perRider: 70, driverTotal: 70 })
  })
})
