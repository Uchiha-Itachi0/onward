import { randomBytes, randomUUID } from 'node:crypto'
import { autoMinutes, type DriverCheckInInput, type Network } from '@onward/shared'
import type { Clock } from '../clock'
import type { DriverRow, PoolRow, Store } from '../store'
import { HttpError } from '../http'
import { stationOrThrow } from './bookings'

/** Offer a pool to the first auto in line this long before the train arrives. */
export const OFFER_LEAD_MS = 6 * 60_000
export const OFFER_TTL_MS = 20_000
/** Riders get this long at the bay after the train arrives. */
export const BOARDING_MS = 3 * 60_000
/** Extra time at the bay when a rider needs help boarding. */
export const HELP_EXTRA_MS = 2 * 60_000
/** Unclaimed pools are dropped this long after arrival. */
export const ABANDON_MS = 12 * 60_000
export const BAY_COUNT = 6

export interface DispatchDeps {
  network: Network
  store: Store
  clock: Clock
}

/** Stations whose board/booking/driver views changed and need a push. */
export type Touched = Set<string>

export function checkInDriver(deps: DispatchDeps, input: DriverCheckInInput, synthetic = false): DriverRow {
  const { store, clock, network } = deps
  stationOrThrow(network, input.stationId)
  const plate = input.plate.replace(/\s+/g, ' ')
  const existing = store.drivers.byPlate(plate)
  const now = clock.now()
  if (existing) {
    if (existing.status === 'assigned' || existing.status === 'offered') throw new HttpError(409, 'This auto is on a ride. Finish it before joining a line.')
    const patch = { name: input.name, stationId: input.stationId, lang: input.lang, status: 'queued' as const, queuedAt: now, offerPoolId: null, offerExpiresAt: null, backAt: null }
    store.drivers.update(existing.id, patch)
    return { ...existing, ...patch }
  }
  const row: DriverRow = {
    id: randomUUID(),
    token: randomBytes(24).toString('base64url'),
    name: input.name,
    plate,
    stationId: input.stationId,
    lang: input.lang,
    synthetic,
    status: 'queued',
    queuedAt: now,
    offerPoolId: null,
    offerExpiresAt: null,
    backAt: null,
    // Simulated autos stand in for drivers who already did the photo check.
    permitChecked: synthetic && Math.random() < 0.8,
    permitValidUntil: null,
  }
  store.drivers.insert(row)
  return row
}

export function authDriver(store: Store, driverId: string, token: string | undefined): DriverRow {
  const driver = store.drivers.byId(driverId)
  if (!driver || !token || driver.token !== token) throw new HttpError(401, 'Driver session expired. Scan the stand QR again.')
  return driver
}

/** Bay 1 is nearest the exit: kept for riders who need help boarding, used by others only when it is the last one free. */
export const HELP_BAY = 1
const freeBay = (store: Store, stationId: string, needsHelp: boolean): number | null => {
  const taken = new Set(store.pools.active(stationId).map((p) => p.bay).filter((b): b is number => b !== null))
  const others = Array.from({ length: BAY_COUNT - 1 }, (_, i) => i + 2)
  const order = needsHelp ? [HELP_BAY, ...others] : [...others, HELP_BAY]
  return order.find((bay) => !taken.has(bay)) ?? null
}

const poolNeedsHelp = (store: Store, poolId: string): boolean => store.bookings.inPool(poolId).some((b) => b.needsHelp && b.status !== 'cancelled')

export function acceptOffer(deps: DispatchDeps, driver: DriverRow): PoolRow {
  const { store, clock } = deps
  if (driver.status !== 'offered' || !driver.offerPoolId) throw new HttpError(409, 'No ride offer to accept')
  if ((driver.offerExpiresAt ?? 0) < clock.now()) throw new HttpError(410, 'That offer expired')
  const pool = store.pools.byId(driver.offerPoolId)
  if (!pool || pool.status !== 'offered') throw new HttpError(409, 'That ride is no longer available')

  return store.transaction(() => {
    // Return-trip autos leave the stand to fetch riders, so only exit pools take a bay.
    const bay = pool.direction === 'from_metro' ? (freeBay(store, pool.stationId, poolNeedsHelp(store, pool.id)) ?? BAY_COUNT) : null
    store.pools.update(pool.id, { status: 'assigned', bay, driverId: driver.id })
    store.drivers.update(driver.id, { status: 'assigned', offerExpiresAt: null })
    store.bookings.setStatusForPool(pool.id, 'assigned')
    return { ...pool, status: 'assigned' as const, bay, driverId: driver.id }
  })
}

/** Pick-up confirmed by the driver for a return trip (or riders boarded at the bay). */
export function startRide(deps: DispatchDeps, driver: DriverRow): PoolRow {
  const { store } = deps
  const pool = store.pools.byId(driver.offerPoolId ?? '')
  if (!pool || pool.driverId !== driver.id || (pool.status !== 'assigned' && pool.status !== 'boarding')) throw new HttpError(409, 'No ride to start')
  return store.transaction(() => {
    store.pools.update(pool.id, { status: 'boarding' })
    store.bookings.setStatusForPool(pool.id, 'boarding')
    return { ...pool, status: 'boarding' as const }
  })
}

export function declineOffer(deps: DispatchDeps, driver: DriverRow): void {
  const { store, clock } = deps
  if (driver.status !== 'offered' || !driver.offerPoolId) throw new HttpError(409, 'No ride offer to decline')
  store.transaction(() => {
    store.pools.update(driver.offerPoolId as string, { status: 'forming' })
    // Skipping a ride sends the auto to the back of the line: fair to everyone behind.
    store.drivers.update(driver.id, { status: 'queued', queuedAt: clock.now(), offerPoolId: null, offerExpiresAt: null })
  })
}

export function leaveQueue(store: Store, driver: DriverRow): void {
  if (driver.status === 'assigned') throw new HttpError(409, 'Finish your ride first')
  if (driver.status === 'offered' && driver.offerPoolId) store.pools.update(driver.offerPoolId, { status: 'forming' })
  store.drivers.update(driver.id, { status: 'away', queuedAt: null, offerPoolId: null, offerExpiresAt: null, backAt: null })
}

/** One pass of the dispatcher. Returns the stations that changed. */
export function dispatchTick(deps: DispatchDeps): Touched {
  const { store, clock } = deps
  const now = clock.now()
  const touched: Touched = new Set()

  store.drivers.offersExpiredBefore(now).forEach((d) => {
    if (d.offerPoolId) store.pools.update(d.offerPoolId, { status: 'forming' })
    store.drivers.update(d.id, { status: 'queued', queuedAt: now, offerPoolId: null, offerExpiresAt: null })
    touched.add(d.stationId)
  })

  store.drivers.returningBefore(now).forEach((d) => {
    if (!d.synthetic) return
    store.drivers.update(d.id, { status: 'queued', queuedAt: now, backAt: null })
    touched.add(d.stationId)
  })

  store.pools.due(now + OFFER_LEAD_MS).forEach((pool) => {
    if (pool.status === 'forming' && pool.arriveAt + ABANDON_MS < now) {
      store.pools.update(pool.id, { status: 'departed' })
      store.bookings.setStatusForPool(pool.id, 'cancelled')
      touched.add(pool.stationId)
      return
    }
    if (pool.status === 'forming') {
      if (store.bookings.inPool(pool.id).every((b) => b.status === 'cancelled')) {
        store.pools.update(pool.id, { status: 'departed' })
        touched.add(pool.stationId)
        return
      }
      const next = store.drivers.queue(pool.stationId).find((d) => d.status === 'queued')
      if (next) {
        store.pools.update(pool.id, { status: 'offered' })
        store.drivers.update(next.id, { status: 'offered', offerPoolId: pool.id, offerExpiresAt: now + OFFER_TTL_MS })
        touched.add(pool.stationId)
      }
      return
    }
    if (pool.status === 'assigned' && pool.arriveAt <= now) {
      store.pools.update(pool.id, { status: 'boarding' })
      store.bookings.setStatusForPool(pool.id, 'boarding')
      touched.add(pool.stationId)
      return
    }
    if (pool.status === 'boarding' && pool.arriveAt + BOARDING_MS + (poolNeedsHelp(store, pool.id) ? HELP_EXTRA_MS : 0) <= now) {
      depart(deps, pool, now)
      touched.add(pool.stationId)
    }
  })
  return touched
}

function depart(deps: DispatchDeps, pool: PoolRow, now: number) {
  const { store } = deps
  const km = (pool.meterFare - 30) / 20 + 1.5
  store.pools.update(pool.id, { status: 'departed' })
  store.bookings.setStatusForPool(pool.id, 'riding')
  if (pool.driverId) store.drivers.update(pool.driverId, { status: 'away', queuedAt: null, offerPoolId: null, backAt: now + (autoMinutes(km) * 2 + 4) * 60_000 })
}
