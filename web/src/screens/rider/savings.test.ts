import { describe, expect, test } from 'vitest'
import { EMPTY_LEDGER, monthKey, parseLedger, recordSaving, totalForMonth } from './savings'

const DEC = new Date(2026, 11, 5, 9, 30)
const JAN = new Date(2027, 0, 2, 9, 30)
const booking = (id: string, status: 'pooling' | 'boarding' | 'riding' | 'done', rupees: number) => ({ id, status, savings: { rupees, minutesVsWalking: 12 } })

describe('savings ledger', () => {
  test('does not count a ride before the rider boards', () => {
    expect(recordSaving(EMPTY_LEDGER, booking('a', 'pooling', 40), DEC)).toBe(EMPTY_LEDGER)
  })

  test('counts a booking once it is boarding, keyed by id', () => {
    const ledger = recordSaving(EMPTY_LEDGER, booking('a', 'boarding', 40), DEC)
    expect(ledger).toEqual({ a: { rupees: 40, month: '2026-12' } })
    expect(EMPTY_LEDGER).toEqual({})
  })

  test('never double-counts the same booking as its status moves on', () => {
    const boarded = recordSaving(EMPTY_LEDGER, booking('a', 'boarding', 40), DEC)
    const riding = recordSaving(boarded, booking('a', 'riding', 40), DEC)
    const done = recordSaving(riding, booking('a', 'done', 55), DEC)
    expect(done).toBe(boarded)
    expect(totalForMonth(done, DEC)).toBe(40)
  })

  test('sums only the current month', () => {
    const dec = recordSaving(EMPTY_LEDGER, booking('a', 'done', 40), DEC)
    const both = recordSaving(dec, booking('b', 'done', 25), JAN)
    expect(totalForMonth(both, DEC)).toBe(40)
    expect(totalForMonth(both, JAN)).toBe(25)
  })

  test('skips bookings with no saving', () => {
    expect(recordSaving(EMPTY_LEDGER, booking('a', 'done', 0), DEC)).toBe(EMPTY_LEDGER)
  })

  test('parses stored data and drops malformed entries', () => {
    const raw = JSON.stringify({ a: { rupees: 30, month: '2026-12' }, b: { rupees: 'x', month: '2026-12' }, c: null })
    expect(parseLedger(raw)).toEqual({ a: { rupees: 30, month: '2026-12' } })
    expect(parseLedger('not json')).toEqual({})
    expect(parseLedger(null)).toEqual({})
    expect(parseLedger('[1,2]')).toEqual({})
  })

  test('formats month keys with a padded month', () => {
    expect(monthKey(new Date(2026, 0, 31))).toBe('2026-01')
  })
})
