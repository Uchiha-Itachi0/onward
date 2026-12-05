import { randomUUID } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import { PUNE_METRO, type CreateBookingRequest } from '@onward/shared'
import { createClock } from '../clock'
import { openDb } from '../db'
import { createStore } from '../store'
import { createBooking } from './bookings'
import { OFFER_LEAD_MS, acceptOffer, checkInDriver, dispatchTick } from './dispatch'
import { buildBoard } from './board'
import { buildOps } from './ops'
import { bookingView } from './views'
import { judgePermit } from './permit'
import { classifyByRules, fileReport } from './reports'
import { joinPool, matchByRules, walkUpOptions } from './walkup'
import { setTrainDelay } from './delays'
import { ruleBrief } from './brief'

function setup() {
  let real = Date.UTC(2026, 11, 5, 6, 0, 0)
  const clock = createClock('09:00', () => real)
  const store = createStore(openDb(':memory:'))
  const deps = { network: PUNE_METRO, store, clock }
  return { ...deps, deps, advance: (ms: number) => void (real += ms) }
}

const ride = (over: Partial<CreateBookingRequest> = {}): CreateBookingRequest => ({
  riderId: randomUUID(),
  riderName: 'Aditi',
  fromStationId: 'vanaz',
  toStationId: 'maan',
  drop: { lat: 18.5915, lng: 73.6872, label: 'Phase 3 North' },
  lang: 'en',
  ...over,
})

/** A booked rider whose auto has accepted and stands at a bay. */
function assignedRide() {
  const s = setup()
  const booking = createBooking(s.deps, ride())
  const driver = checkInDriver(s.deps, { name: 'Santosh Pawar', plate: 'MH 12 QR 4821', stationId: 'maan', lang: 'en' })
  s.advance(Math.max(0, booking.arriveAt - OFFER_LEAD_MS - s.clock.now()) + 1000)
  dispatchTick(s.deps)
  const pool = acceptOffer(s.deps, s.store.drivers.byId(driver.id)!)
  return { ...s, booking, driver, pool }
}

describe('permit check', () => {
  const read = { documentType: 'auto_permit' as const, plate: 'MH12 QR 4821', validUntil: '2027-03-31', readable: true }
  test('passes when the plate matches and the date is valid', () => {
    const check = judgePermit(read, 'MH 12 QR 4821', '2026-12-05')
    expect(check.checked).toBe(true)
    expect(check.validUntil).toBe('2027-03-31')
  })
  test('fails on another plate, an expired date, or an unreadable photo', () => {
    expect(judgePermit(read, 'MH 14 HK 0917', '2026-12-05').checked).toBe(false)
    expect(judgePermit({ ...read, validUntil: '2026-01-01' }, 'MH 12 QR 4821', '2026-12-05').reason).toMatch(/expired/)
    expect(judgePermit({ ...read, readable: false }, 'MH 12 QR 4821', '2026-12-05').checked).toBe(false)
    expect(judgePermit({ ...read, documentType: 'other' }, 'MH 12 QR 4821', '2026-12-05').checked).toBe(false)
  })
  test('riders see the badge once the driver is checked', () => {
    const { store, booking, driver } = assignedRide()
    expect(bookingView(store, store.bookings.byId(booking.id)!).driver?.permitChecked).toBe(false)
    store.drivers.update(driver.id, { permitChecked: true, permitValidUntil: '2027-03-31' })
    expect(bookingView(store, store.bookings.byId(booking.id)!).driver?.permitChecked).toBe(true)
  })
})

describe('spoken complaints', () => {
  test('rules read the category and the amount in English, Hindi and Marathi', () => {
    expect(classifyByRules('Driver asked 80 rupees instead of 35')).toMatchObject({ category: 'overcharged', amountAsked: 80 })
    expect(classifyByRules('ड्राइवर ने ज़्यादा पैसे माँगे')).toMatchObject({ category: 'overcharged' })
    expect(classifyByRules('रिक्षावाल्याने नकार दिला')).toMatchObject({ category: 'refused', severity: 'high' })
    expect(classifyByRules('He was driving drunk, I felt unsafe')).toMatchObject({ category: 'unsafe', severity: 'high' })
  })
  test('a report is filed with the plate and shows on the dashboard', () => {
    const { deps, store, clock, booking } = assignedRide()
    const row = fileReport(store, clock.now(), store.bookings.byId(booking.id)!, { riderId: booking.riderId, text: 'asked 80 rupees', lang: 'en' }, classifyByRules('asked 80 rupees'), 'rules')
    expect(row.plate).toBe('MH 12 QR 4821')
    const ops = buildOps(store, clock, 'maan')
    expect(ops.reports.map((r) => r.category)).toEqual(['overcharged'])
    expect(ops.kpis.reportsCount).toBe(1)
    expect(deps.network).toBeDefined()
  })
  test('only the rider can report, at most three times', () => {
    const { store, clock, booking } = assignedRide()
    const b = store.bookings.byId(booking.id)!
    const c = classifyByRules('late')
    expect(() => fileReport(store, clock.now(), b, { riderId: randomUUID(), text: 'late', lang: 'en' }, c, 'rules')).toThrow()
    for (let i = 0; i < 3; i++) fileReport(store, clock.now(), b, { riderId: b.riderId, text: 'late', lang: 'en' }, c, 'rules')
    expect(() => fileReport(store, clock.now(), b, { riderId: b.riderId, text: 'late', lang: 'en' }, c, 'rules')).toThrow(/already/)
  })
})

describe('talk to the board (walk-ups)', () => {
  test('autos at a bay with free seats are offered, and a walk-up joins with the same code', () => {
    const { store, clock, booking, pool } = assignedRide()
    const options = walkUpOptions(store, 'maan')
    expect(options).toHaveLength(1)
    expect(options[0]).toMatchObject({ poolId: pool.id, bay: pool.bay, seatsFree: 3 })
    expect(matchByRules('Phase 3 jaana hai', options)?.poolId).toBe(pool.id)
    expect(matchByRules('Airport', options)).toBeNull()
    const joined = joinPool(store, clock.now(), pool.id, 'mr')
    expect(joined.walkUp).toBe(true)
    expect(joined.pickupCode).toBe(booking.pickupCode)
    expect(walkUpOptions(store, 'maan')[0].seatsFree).toBe(2)
    expect(buildOps(store, clock, 'maan').kpis.walkUps).toBe(1)
  })
})

describe('late-train hold', () => {
  test('marking the train late moves the pool and the rider, and back again', () => {
    const { store, clock, booking, pool } = assignedRide()
    const before = store.bookings.byId(booking.id)!.arriveAt
    expect(setTrainDelay(store, clock.now(), 'maan', pool.arrivalTrainId, 5)).toBe(1)
    const late = bookingView(store, store.bookings.byId(booking.id)!)
    expect(late.lateMin).toBe(5)
    expect(store.bookings.byId(booking.id)!.arriveAt).toBe(before + 5 * 60_000)
    expect(buildBoard(PUNE_METRO, store, clock, 'maan').nextTrains.find((t) => t.trainId === pool.arrivalTrainId)?.lateMin).toBe(5)
    setTrainDelay(store, clock.now(), 'maan', pool.arrivalTrainId, 0)
    expect(store.bookings.byId(booking.id)!.arriveAt).toBe(before)
    expect(bookingView(store, store.bookings.byId(booking.id)!).lateMin).toBe(0)
  })
})

describe('daily brief', () => {
  test('the offline brief is built from the real numbers', () => {
    const { store, clock } = assignedRide()
    const brief = ruleBrief(buildOps(store, clock, 'maan'), 'Maan')
    expect(brief.source).toBe('rules')
    expect(brief.title).toMatch(/Maan/)
    expect(brief.points.length).toBeGreaterThan(0)
    expect(brief.actions.length).toBeGreaterThan(0)
  })
})
