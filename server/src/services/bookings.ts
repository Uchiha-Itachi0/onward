import { randomInt, randomUUID } from 'node:crypto'
import { gridDistance, latLngToCell } from 'h3-js'
import {
  autoMeterFare,
  autoMinutes,
  findStation,
  isNightHour,
  lngLatOf,
  metroFare,
  planJourney,
  poolCapacity,
  roadKmEstimate,
  timeJourney,
  CreateBookingSchema,
  type CreateBookingInput,
  type CreateBookingRequest,
  type Network,
} from '@onward/shared'
import type { Clock } from '../clock'
import type { BookingRow, PoolRow, Store } from '../store'
import { HttpError } from '../http'

/** Drop points must be a real last mile from the exit station. */
export const MAX_LAST_MILE_KM = 8
/** Return trips: minutes for the auto to reach the rider, and to get from the auto to the platform. */
export const DISPATCH_LEAD_MIN = 8
export const PLATFORM_BUFFER_MIN = 5
/** H3 resolution 8 cells are ~0.7 km²; riders in the same or a touching cell share an auto. */
export const POOL_H3_RES = 8
const NEIGHBOUR_RING = 1

export interface BookingDeps {
  network: Network
  store: Store
  clock: Clock
}

export function stationOrThrow(network: Network, stationId: string) {
  const hit = findStation(network, stationId)[0]
  if (!hit) throw new HttpError(404, `Unknown station: ${stationId}`)
  if (!hit.station.open) throw new HttpError(409, `${hit.station.name} is not open yet`)
  return hit.station
}

export function metroFareFor(network: Network, fromId: string, toId: string): number {
  const journey = planJourney(network, fromId, toId)
  const kmByOperator = journey.legs.reduce<Record<string, number>>((acc, leg) => {
    const op = network.lines.find((l) => l.id === leg.lineId)?.operator ?? 'default'
    return { ...acc, [op]: (acc[op] ?? 0) + leg.km }
  }, {})
  return Object.entries(kmByOperator).reduce((sum, [op, km]) => sum + metroFare(km, network.fares[op] ?? network.fares.default ?? []), 0)
}

export function createBooking(deps: BookingDeps, request: CreateBookingRequest, opts: { synthetic?: boolean; atMinute?: number } = {}): BookingRow {
  const { network, store, clock } = deps
  const input: CreateBookingInput = CreateBookingSchema.parse(request)
  const from = stationOrThrow(network, input.fromStationId)
  const dest = stationOrThrow(network, input.toStationId)
  const toMetro = input.direction === 'to_metro'
  // The auto serves the exit station (from_metro) or the boarding station (to_metro).
  const hub = toMetro ? from : dest

  let journey
  try {
    journey = planJourney(network, input.fromStationId, input.toStationId)
  } catch (err) {
    throw new HttpError(400, err instanceof Error ? err.message : 'No route')
  }

  const lastMileKm = Math.round(roadKmEstimate(lngLatOf(hub), [input.drop.lng, input.drop.lat]) * 10) / 10
  if (lastMileKm > MAX_LAST_MILE_KM)
    throw new HttpError(422, `That spot is ${lastMileKm.toFixed(1)} km from ${hub.name}. Pick somewhere within ${MAX_LAST_MILE_KM} km.`)
  const rideMin = autoMinutes(lastMileKm)

  const nowMinute = opts.atMinute ?? clock.minuteOfDay()
  // Going to the metro: the auto needs time to reach you, drive you, and you need time to reach the platform.
  const earliest = toMetro ? nowMinute + DISPATCH_LEAD_MIN + rideMin + PLATFORM_BUFFER_MIN : nowMinute
  const timed = timeJourney(network, journey, earliest)
  if (!timed) throw new HttpError(409, 'No more trains today. The metro runs 06:00–23:00.')

  const trainAt = clock.atMinute(toMetro ? timed.boardAt : timed.arriveAt)
  const meetAt = toMetro ? trainAt - (rideMin + PLATFORM_BUFFER_MIN) * 60_000 : trainAt
  // Dispatch clock: when the auto must be ready (leave the stand for a pickup, or be at the bay).
  const readyAt = toMetro ? meetAt - rideMin * 60_000 : trainAt
  const trainId = toMetro ? timed.boardTrainId : timed.arrivalTrainId

  const meter = autoMeterFare(lastMileKm, { night: isNightHour(Math.floor((toMetro ? timed.boardAt : timed.arriveAt) / 60)) })
  const cell = latLngToCell(input.drop.lat, input.drop.lng, POOL_H3_RES)
  const now = clock.now()

  return store.transaction(() => {
    const pool = findOrCreatePool(store, {
      stationId: hub.id,
      trainId,
      arriveAt: readyAt,
      meetAt: toMetro ? meetAt : null,
      cell,
      label: input.drop.label,
      meter,
      now,
      direction: input.direction,
      womenOnly: input.womenOnly,
      needsHelp: input.needsHelp,
    })
    const existing = store.bookings.inPool(pool.id).filter((b) => b.status !== 'cancelled')
    const row: BookingRow = {
      id: randomUUID(),
      riderId: input.riderId,
      riderName: input.riderName,
      synthetic: Boolean(opts.synthetic),
      fromStationId: from.id,
      toStationId: dest.id,
      dropLabel: input.drop.label,
      dropLat: input.drop.lat,
      dropLng: input.drop.lng,
      dropCell: cell,
      lang: input.lang,
      metroFare: metroFareFor(network, input.fromStationId, input.toStationId),
      meterFare: meter,
      pickupCode: existing[0]?.pickupCode ?? String(randomInt(10, 100)),
      arrivalTrainId: trainId,
      arriveAt: meetAt,
      poolId: pool.id,
      status: pool.status === 'assigned' ? 'assigned' : 'pooling',
      createdAt: now,
      direction: input.direction,
      womenOnly: input.womenOnly,
      meetAt,
      trainAt,
      lastMileKm,
      rating: null,
      needsHelp: input.needsHelp,
      walkUp: false,
    }
    store.bookings.insert(row)
    return row
  })
}

interface PoolKey {
  stationId: string
  trainId: string
  arriveAt: number
  meetAt: number | null
  cell: string
  label: string
  meter: number
  now: number
  direction: 'from_metro' | 'to_metro'
  womenOnly: boolean
  needsHelp: boolean
}

function findOrCreatePool(store: Store, key: PoolKey): PoolRow {
  const candidates = store.pools
    .forming(key.stationId, key.trainId)
    .filter((p) => p.direction === key.direction && p.womenOnly === key.womenOnly)
    .filter((p) => {
      // A rider who needs help takes the room of one seat: such a pool holds 3, not 4.
      const members = store.bookings.inPool(p.id).filter((b) => b.status !== 'cancelled')
      return members.length < poolCapacity(key.needsHelp || members.some((b) => b.needsHelp))
    })
    .filter((p) => safeGridDistance(p.cell, key.cell) <= NEIGHBOUR_RING)
    .sort((a, b) => safeGridDistance(a.cell, key.cell) - safeGridDistance(b.cell, key.cell))

  const match = candidates[0]
  if (match) {
    // The auto covers the longest leg, so the pool meter is the farthest rider's meter.
    if (key.meter > match.meterFare) store.pools.update(match.id, { meterFare: key.meter })
    return { ...match, meterFare: Math.max(match.meterFare, key.meter) }
  }

  const pool: PoolRow = {
    id: randomUUID(),
    stationId: key.stationId,
    arrivalTrainId: key.trainId,
    arriveAt: key.arriveAt,
    cell: key.cell,
    label: key.label,
    meterFare: key.meter,
    status: 'forming',
    bay: null,
    driverId: null,
    createdAt: key.now,
    direction: key.direction,
    womenOnly: key.womenOnly,
    meetAt: key.meetAt,
    lateMin: 0,
  }
  store.pools.insert(pool)
  return pool
}

const safeGridDistance = (a: string, b: string): number => {
  try {
    return gridDistance(a, b)
  } catch {
    return Number.POSITIVE_INFINITY
  }
}

export function cancelBooking(store: Store, bookingId: string, riderId: string): BookingRow {
  const booking = store.bookings.byId(bookingId)
  if (!booking || booking.riderId !== riderId) throw new HttpError(404, 'Booking not found')
  if (booking.status !== 'pooling' && booking.status !== 'assigned') throw new HttpError(409, 'This ride can no longer be cancelled')
  store.bookings.cancel(bookingId)
  return { ...booking, status: 'cancelled' }
}

/** Thumbs up or down from the rider, once the ride has started. Rating again replaces it. */
export function rateBooking(store: Store, bookingId: string, riderId: string, rating: 1 | -1): BookingRow {
  const booking = store.bookings.byId(bookingId)
  if (!booking || booking.riderId !== riderId) throw new HttpError(404, 'Booking not found')
  if (booking.status !== 'riding' && booking.status !== 'done') throw new HttpError(409, 'You can rate the ride once it has started')
  store.bookings.rate(bookingId, rating)
  return { ...booking, rating }
}
