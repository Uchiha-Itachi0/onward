import { randomUUID } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import { PUNE_METRO, type CreateBookingRequest } from '@onward/shared'
import { createClock } from '../clock'
import { openDb } from '../db'
import { createStore } from '../store'
import { HttpError } from '../http'
import { cancelBooking, createBooking, rateBooking } from './bookings'
import { BOARDING_MS, HELP_BAY, HELP_EXTRA_MS, OFFER_LEAD_MS, acceptOffer, checkInDriver, declineOffer, dispatchTick } from './dispatch'
import { buildBoard } from './board'
import { bookingView, poolView } from './views'

function setup(demoClock = '09:00') {
  let real = Date.UTC(2026, 11, 5, 6, 0, 0)
  const clock = createClock(demoClock, () => real)
  const store = createStore(openDb(':memory:'))
  const deps = { network: PUNE_METRO, store, clock }
  const advance = (ms: number) => {
    real += ms
  }
  return { ...deps, deps, advance }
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

describe('help boarding', () => {
  const nearby = (name: string, over: Partial<CreateBookingRequest> = {}) => ride({ riderName: name, drop: { lat: 18.5908, lng: 73.6876, label: 'Phase 3 North' }, ...over })

  test('a pool with a rider who needs help takes 3, not 4', () => {
    const { deps, store } = setup()
    const first = createBooking(deps, nearby('Asha', { needsHelp: true }))
    createBooking(deps, nearby('Rohan'))
    createBooking(deps, nearby('Meera'))
    const fourth = createBooking(deps, nearby('Kunal'))
    expect(fourth.poolId).not.toBe(first.poolId)
    const view = poolView(store, store.pools.byId(first.poolId)!)
    expect(view.needsHelp).toBe(true)
    expect(view.capacity).toBe(3)
    expect(view.riders.filter((r) => r.needsHelp).map((r) => r.name)).toEqual(['Asha'])
    expect(bookingView(store, first).needsHelp).toBe(true)
  })

  test('a rider who needs help joins a pool only if it has room for 3', () => {
    const { deps } = setup()
    const a = createBooking(deps, nearby('Rohan'))
    createBooking(deps, nearby('Meera'))
    createBooking(deps, nearby('Kunal'))
    const helped = createBooking(deps, nearby('Asha', { needsHelp: true }))
    expect(helped.poolId).not.toBe(a.poolId)
  })

  test('gets the bay nearest the exit and two extra minutes to board', () => {
    const { deps, store, advance, clock } = setup()
    const booking = createBooking(deps, ride({ needsHelp: true }))
    const driver = checkInDriver(deps, { name: 'Santosh Pawar', plate: 'MH 12 QR 4821', stationId: 'maan', lang: 'en' })
    advance(Math.max(0, booking.arriveAt - OFFER_LEAD_MS - clock.now()) + 1000)
    dispatchTick(deps)
    const pool = acceptOffer(deps, store.drivers.byId(driver.id)!)
    expect(pool.bay).toBe(HELP_BAY)

    advance(booking.arriveAt - clock.now() + 1000)
    dispatchTick(deps)
    advance(BOARDING_MS + 1000)
    dispatchTick(deps)
    expect(store.bookings.byId(booking.id)?.status).toBe('boarding')
    advance(HELP_EXTRA_MS)
    dispatchTick(deps)
    expect(store.bookings.byId(booking.id)?.status).toBe('riding')
  })
})

describe('booking → pool → dispatch', () => {
  test('two riders on the same train to nearby drops share one pool and one pickup code', () => {
    const { deps } = setup()
    const a = createBooking(deps, ride())
    const b = createBooking(deps, ride({ riderName: 'Rohan', drop: { lat: 18.5905, lng: 73.688, label: 'Phase 3 North gate' } }))
    expect(b.poolId).toBe(a.poolId)
    expect(b.pickupCode).toBe(a.pickupCode)
    expect(bookingView(deps.store, b).poolSize).toBe(2)
  })

  test('a far-away drop starts a new pool', () => {
    const { deps } = setup()
    const a = createBooking(deps, ride())
    const far = createBooking(deps, ride({ drop: { lat: 18.6117, lng: 73.7156, label: 'Marunji' } }))
    expect(far.poolId).not.toBe(a.poolId)
  })

  test('the first auto in line gets the offer, then the bay; riders board and leave', () => {
    const { deps, store, advance, clock } = setup()
    const booking = createBooking(deps, ride())
    const first = checkInDriver(deps, { name: 'Santosh Pawar', plate: 'MH 12 QR 4821', stationId: 'maan', lang: 'en' })
    advance(1000)
    checkInDriver(deps, { name: 'Ganesh Jadhav', plate: 'MH 14 HK 0917', stationId: 'maan', lang: 'en' })

    advance(Math.max(0, booking.arriveAt - OFFER_LEAD_MS - clock.now()) + 1000)
    dispatchTick(deps)
    const offered = store.drivers.byId(first.id)
    expect(offered?.status).toBe('offered')

    const pool = acceptOffer(deps, offered!)
    // Bay 1, nearest the exit, is kept for riders who need help boarding.
    expect(pool.bay).toBe(2)
    expect(store.bookings.byId(booking.id)?.status).toBe('assigned')
    expect(buildBoard(PUNE_METRO, store, clock, 'maan').pools[0].driver?.plate).toBe('MH 12 QR 4821')

    advance(booking.arriveAt - clock.now() + 1000)
    dispatchTick(deps)
    expect(store.bookings.byId(booking.id)?.status).toBe('boarding')

    advance(BOARDING_MS + 1000)
    dispatchTick(deps)
    expect(store.bookings.byId(booking.id)?.status).toBe('riding')
    expect(store.drivers.byId(first.id)?.status).toBe('away')
  })

  test('declining sends the auto to the back of the line and the next auto is offered', () => {
    const { deps, store, advance, clock } = setup()
    const booking = createBooking(deps, ride())
    const a = checkInDriver(deps, { name: 'Santosh Pawar', plate: 'MH 12 QR 4821', stationId: 'maan', lang: 'en' })
    advance(1000)
    const b = checkInDriver(deps, { name: 'Ganesh Jadhav', plate: 'MH 14 HK 0917', stationId: 'maan', lang: 'en' })
    advance(Math.max(0, booking.arriveAt - OFFER_LEAD_MS - clock.now()) + 1000)
    dispatchTick(deps)
    declineOffer(deps, store.drivers.byId(a.id)!)
    dispatchTick(deps)
    expect(store.drivers.byId(b.id)?.status).toBe('offered')
    expect(store.drivers.queue('maan').map((d) => d.id)).toEqual([b.id, a.id])
  })

  test('rejects drops too far from the exit station and closed stations', () => {
    const { deps } = setup()
    expect(() => createBooking(deps, ride({ drop: { lat: 18.52, lng: 73.86, label: 'Far away' } }))).toThrow(HttpError)
    expect(() => createBooking(deps, ride({ toStationId: 'baner-gaon' }))).toThrow('not open')
  })

  test('says the metro is closed late at night', () => {
    const { deps } = setup('23:55')
    expect(() => createBooking(deps, ride())).toThrow('No more trains')
  })

  test('women-only riders are never pooled with mixed pools', () => {
    const { deps } = setup()
    const mixed = createBooking(deps, ride())
    const women = createBooking(deps, ride({ riderName: 'Sneha', womenOnly: true }))
    const women2 = createBooking(deps, ride({ riderName: 'Kavya', womenOnly: true }))
    expect(women.poolId).not.toBe(mixed.poolId)
    expect(women2.poolId).toBe(women.poolId)
  })

  test('a return trip picks a train with time to reach the station, and meets the rider before it', () => {
    const { deps, clock } = setup('17:30')
    const r = createBooking(deps, ride({ fromStationId: 'maan', toStationId: 'vanaz', direction: 'to_metro' }))
    expect(r.direction).toBe('to_metro')
    expect(r.meetAt!).toBeGreaterThan(clock.now())
    expect(r.trainAt!).toBeGreaterThan(r.meetAt!)
    expect(r.arrivalTrainId).toMatch(/^pink-up-/)
    const back = createBooking(deps, ride({ riderName: 'Rohan', fromStationId: 'maan', toStationId: 'vanaz', direction: 'to_metro' }))
    expect(back.poolId).toBe(r.poolId)
    expect(createBooking(deps, ride({ riderName: 'Omkar' })).poolId).not.toBe(r.poolId)
  })

  test('savings compare a solo auto and walking', () => {
    const { deps, store } = setup()
    const a = createBooking(deps, ride())
    createBooking(deps, ride({ riderName: 'Rohan' }))
    const view = bookingView(store, store.bookings.byId(a.id)!)
    expect(view.savings.rupees).toBeGreaterThanOrEqual(0)
    expect(view.savings.minutesVsWalking).toBeGreaterThan(0)
    expect(view.fare.perRider).toBeLessThanOrEqual(view.fare.meter)
  })

  test('only the rider who booked can cancel', () => {
    const { deps, store } = setup()
    const b = createBooking(deps, ride())
    expect(() => cancelBooking(store, b.id, randomUUID())).toThrow('not found')
    expect(cancelBooking(store, b.id, b.riderId).status).toBe('cancelled')
  })

  test('riders rate only their own ride, only once it has started, and it reaches the dashboard', async () => {
    const { buildOps } = await import('./ops')
    const { deps, store, clock } = setup()
    const b = createBooking(deps, ride())
    expect(() => rateBooking(store, b.id, b.riderId, 1)).toThrow('once it has started')
    store.bookings.setStatusForPool(b.poolId, 'done')
    expect(() => rateBooking(store, b.id, randomUUID(), 1)).toThrow('not found')
    expect(rateBooking(store, b.id, b.riderId, -1).rating).toBe(-1)
    expect(bookingView(store, store.bookings.byId(b.id)!).rating).toBe(-1)
    expect(rateBooking(store, b.id, b.riderId, 1).rating).toBe(1)
    expect(buildOps(store, clock, 'maan').kpis).toMatchObject({ ratingsUp: 1, ratingsDown: 0 })
  })
})

describe('dashboard counts by the stand that serves the ride', () => {
  test('a return trip from Maan counts at Maan, not at the rider’s home station', async () => {
    const { buildOps } = await import('./ops')
    const { deps, store, clock } = setup('17:30')
    createBooking(deps, ride({ fromStationId: 'maan', toStationId: 'vanaz', direction: 'to_metro', womenOnly: true }))
    const maan = buildOps(store, clock, 'maan')
    expect(maan.kpis.returnTrips).toBe(1)
    expect(maan.kpis.womenOnlyRides).toBe(1)
    expect(buildOps(store, clock, 'vanaz').kpis.riders).toBe(0)
  })
})
