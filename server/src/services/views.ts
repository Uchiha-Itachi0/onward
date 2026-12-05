import { autoMinutes, poolCapacity, splitPoolFare, type BookingView, type DriverView, type PoolView } from '@onward/shared'
import type { BookingRow, DriverRow, PoolRow, Store } from '../store'

const iso = (ms: number) => new Date(ms).toISOString()
const WALK_KMPH = 4.8

/** What sharing saves one rider: rupees versus a solo auto, minutes versus walking. */
export function savingsFor(soloMeter: number, perRider: number, km: number): { rupees: number; minutesVsWalking: number } {
  const walkMin = (km / WALK_KMPH) * 60
  return { rupees: Math.max(0, soloMeter - perRider), minutesVsWalking: Math.max(0, Math.round(walkMin - autoMinutes(km))) }
}

export function poolView(store: Store, pool: PoolRow): PoolView {
  const members = store.bookings.inPool(pool.id).filter((b) => b.status !== 'cancelled')
  const fare = splitPoolFare(pool.meterFare, Math.max(1, members.length))
  const driver = pool.driverId ? store.drivers.byId(pool.driverId) : null
  const needsHelp = members.some((m) => m.needsHelp)
  return {
    id: pool.id,
    stationId: pool.stationId,
    arrivalTrainId: pool.arrivalTrainId,
    arriveAt: iso(pool.arriveAt),
    cell: pool.cell,
    label: pool.label,
    riders: members.map((m) => ({ name: m.riderName, synthetic: m.synthetic, needsHelp: m.needsHelp })),
    meterFare: pool.meterFare,
    perRider: fare.perRider,
    driverTotal: fare.driverTotal,
    status: pool.status,
    bay: pool.bay,
    driver: driver && pool.status !== 'offered' ? { id: driver.id, name: driver.name, plate: driver.plate, permitChecked: driver.permitChecked } : null,
    direction: pool.direction,
    womenOnly: pool.womenOnly,
    needsHelp,
    capacity: poolCapacity(needsHelp),
    lateMin: pool.lateMin,
    meetAt: iso(pool.meetAt ?? pool.arriveAt),
    pickupCode: members[0]?.pickupCode ?? '--',
    dropLat: members.length ? members.reduce((s, m) => s + m.dropLat, 0) / members.length : 0,
    dropLng: members.length ? members.reduce((s, m) => s + m.dropLng, 0) / members.length : 0,
  }
}

export function bookingView(store: Store, booking: BookingRow): BookingView {
  const pool = store.pools.byId(booking.poolId)
  if (!pool) throw new Error(`Pool ${booking.poolId} missing`)
  const view = poolView(store, pool)
  return {
    id: booking.id,
    riderName: booking.riderName,
    fromStationId: booking.fromStationId,
    toStationId: booking.toStationId,
    dropLabel: booking.dropLabel,
    dropLat: booking.dropLat,
    dropLng: booking.dropLng,
    status: booking.status,
    pickupCode: booking.pickupCode,
    arrivalTrainId: booking.arrivalTrainId,
    arriveAt: iso(booking.arriveAt),
    poolId: booking.poolId,
    poolSize: view.riders.length,
    fare: { meter: booking.meterFare, perRider: view.perRider, metro: booking.metroFare },
    bay: view.bay,
    driver: view.driver ? { name: view.driver.name, plate: view.driver.plate, permitChecked: view.driver.permitChecked } : null,
    direction: booking.direction,
    womenOnly: booking.womenOnly,
    needsHelp: booking.needsHelp,
    lateMin: view.lateMin,
    walkUp: booking.walkUp,
    meetAt: iso(booking.meetAt ?? booking.arriveAt),
    trainAt: iso(booking.trainAt ?? booking.arriveAt),
    lastMileKm: booking.lastMileKm,
    savings: savingsFor(booking.meterFare, view.perRider, booking.lastMileKm),
    rating: booking.rating === 1 || booking.rating === -1 ? booking.rating : null,
  }
}

export function driverView(store: Store, driver: DriverRow): DriverView {
  const queue = store.drivers.queue(driver.stationId)
  const pos = queue.findIndex((d) => d.id === driver.id)
  return {
    id: driver.id,
    name: driver.name,
    plate: driver.plate,
    stationId: driver.stationId,
    position: pos >= 0 ? pos + 1 : null,
    status: driver.status,
    offer:
      driver.status === 'offered' && driver.offerPoolId && driver.offerExpiresAt
        ? { poolId: driver.offerPoolId, expiresAt: iso(driver.offerExpiresAt) }
        : null,
    lang: driver.lang === 'mr' ? 'mr' : 'en',
    queuedAt: driver.queuedAt ? iso(driver.queuedAt) : null,
    permitChecked: driver.permitChecked,
  }
}
