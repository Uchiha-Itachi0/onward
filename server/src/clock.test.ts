import { describe, expect, test } from 'vitest'
import { createClock } from './clock'

// 2026-12-05 19:00:00 UTC = 00:30 IST next day
const REAL = Date.UTC(2026, 11, 5, 19, 0, 0)

describe('clock', () => {
  test('reports IST minute of day', () => {
    const clock = createClock(undefined, () => REAL)
    expect(clock.minuteOfDay()).toBe(30)
  })

  test('a demo clock starts at the given IST time and runs forward', () => {
    let real = REAL
    const clock = createClock('09:30', () => real)
    expect(clock.minuteOfDay()).toBe(570)
    real += 5 * 60_000
    expect(clock.minuteOfDay()).toBe(575)
  })

  test('atMinute maps an IST minute back to epoch ms on the same day', () => {
    const clock = createClock('09:30', () => REAL)
    expect(clock.minuteOfDay(clock.atMinute(600))).toBe(600)
  })
})
