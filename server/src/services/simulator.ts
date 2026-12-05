import { randomUUID } from 'node:crypto'
import { latLngToCell } from 'h3-js'
import { allStations, autoMeterFare, findStation, lngLatOf, roadKmEstimate, type LngLat, type Network } from '@onward/shared'
import type { Clock } from '../clock'
import type { Store } from '../store'
import { createBooking } from './bookings'
import { acceptOffer, checkInDriver } from './dispatch'

/**
 * Synthetic riders and drivers so every stand looks alive in a demo. Every synthetic row is
 * flagged `synthetic` and the dashboard counts real riders separately.
 */
const NAMES = ['Aditi', 'Rohan', 'Sneha', 'Imran', 'Kavya', 'Omkar', 'Neha', 'Yash', 'Farah', 'Tejas', 'Pooja', 'Arjun', 'Meera', 'Siddhi', 'Kunal', 'Riya', 'Aman', 'Isha', 'Dev', 'Tanvi', 'Varun', 'Sana', 'Nikhil', 'Gauri']
const DRIVERS = ['Santosh Pawar', 'Ganesh Jadhav', 'Rahul Shinde', 'Vitthal Kale', 'Anil More', 'Sunil Gaikwad', 'Prakash Bhosale', 'Mahesh Kadam', 'Dattatray Salunkhe', 'Ramesh Patil', 'Sachin Mane', 'Balu Thorat']
const MIN_QUEUE = 4
const AUTO_ACCEPT_MS = 4000
const RETURN_FROM_MINUTE = 16 * 60
const WOMEN_ONLY_SHARE = 0.12
/** About 1 in 25 riders asks for help boarding (wheelchair, walking aid, older rider). */
const NEEDS_HELP_SHARE = 0.04
/** Some riders in the history walked up at the stand screen instead of booking ahead. */
const WALK_UP_SHARE = 0.06

/** Real drop areas around Maan (Hinjewadi Phase 3) so the Pink Line terminus looks right. */
const MAAN_AREAS: { label: string; at: LngLat; weight: number }[] = [
  { label: 'Phase 3 North', at: [73.6872, 18.5915], weight: 5 },
  { label: 'Phase 3 East', at: [73.699, 18.5888], weight: 4 },
  { label: 'Phase 3 West', at: [73.6765, 18.5842], weight: 3 },
  { label: 'Maan Village', at: [73.7093, 18.5746], weight: 2 },
  { label: 'Maan Road South', at: [73.6935, 18.5688], weight: 2 },
]
const BEARINGS = ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west']

const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]
const jitter = ([lng, lat]: LngLat, km: number): LngLat => [lng + ((Math.random() - 0.5) * km) / 105, lat + ((Math.random() - 0.5) * km) / 111]

function areasFor(network: Network, stationId: string) {
  if (stationId === 'maan') return MAAN_AREAS
  const station = findStation(network, stationId)[0]?.station
  if (!station) return []
  return BEARINGS.slice(0, 5).map((dir, i) => {
    const angle = (i * Math.PI) / 4
    const km = 1.2 + i * 0.4
    const at: LngLat = [station.lng + (Math.sin(angle) * km) / 105, station.lat + (Math.cos(angle) * km) / 111]
    return { label: `${dir} of ${station.name}`, at, weight: 5 - i }
  })
}

const weighted = <T extends { weight: number }>(xs: T[]): T => {
  const total = xs.reduce((s, x) => s + x.weight, 0)
  let r = Math.random() * total
  return xs.find((x) => (r -= x.weight) < 0) ?? xs[0]
}

export interface SimDeps {
  network: Network
  store: Store
  clock: Clock
}

export function createSimulator(deps: SimDeps, stationIds: string[]) {
  const { network, store } = deps
  const stations = stationIds.filter((id) => findStation(network, id).some((s) => s.station.open))
  const origins = allStations(network).filter((s) => s.open)

  const bookRider = (stationId: string, atMinute?: number) => {
    const areas = areasFor(network, stationId)
    if (areas.length === 0) return null
    const area = weighted(areas)
    const from = pick(origins.filter((o) => o.id !== stationId))
    const [lng, lat] = jitter(area.at, 0.5)
    // Evenings, about half the riders head back to the metro from the office.
    const returnTrip = deps.clock.minuteOfDay() >= RETURN_FROM_MINUTE && Math.random() < 0.5
    try {
      return createBooking(
        deps,
        returnTrip
          ? { riderId: randomUUID(), riderName: pick(NAMES), fromStationId: stationId, toStationId: from.id, drop: { lat, lng, label: area.label }, lang: pick(['en', 'mr', 'hi'] as const), direction: 'to_metro', womenOnly: Math.random() < WOMEN_ONLY_SHARE, needsHelp: Math.random() < NEEDS_HELP_SHARE }
          : { riderId: randomUUID(), riderName: pick(NAMES), fromStationId: from.id, toStationId: stationId, drop: { lat, lng, label: area.label }, lang: pick(['en', 'mr', 'hi'] as const), womenOnly: Math.random() < WOMEN_ONLY_SHARE, needsHelp: Math.random() < NEEDS_HELP_SHARE },
        { synthetic: true, atMinute },
      )
    } catch {
      return null
    }
  }

  const ensureDrivers = (stationId: string) => {
    const queued = store.drivers.queue(stationId).length
    for (let i = queued; i < MIN_QUEUE; i++) {
      const n = Math.floor(Math.random() * 9000) + 1000
      const plate = `MH ${pick(['12', '14'])} ${pick(['QR', 'HK', 'TS', 'WD', 'LP', 'RB', 'GT'])} ${n}`
      try {
        checkInDriver(deps, { name: pick(DRIVERS), plate, stationId, lang: 'mr' }, true)
      } catch {
        /* plate collision: try next tick */
      }
    }
  }

  /**
   * Fill the last 24 hours with finished rides so the planning dashboard has a story on first
   * load. Rows are written directly (already departed) so they never touch upcoming trains.
   */
  const backfill = () => {
    const now = deps.clock.now()
    stations.forEach((stationId) => {
      if (store.bookings.since(stationId, now - 24 * 3_600_000).length > 40) return
      const areas = areasFor(network, stationId)
      const station = findStation(network, stationId)[0]?.station
      if (!station || areas.length === 0) return
      for (let h = 24; h >= 1; h--) {
        const at = now - h * 3_600_000
        const hour = Math.floor(((at + 330 * 60_000) % 86_400_000) / 3_600_000)
        if (hour < 6 || hour > 22) continue
        const riders = Math.round(Math.exp(-((hour - 9.3) ** 2) / 2.4) * 34 + Math.exp(-((hour - 18.5) ** 2) / 3.4) * 16 + 3)
        let left = riders
        while (left > 0) {
          const size = Math.min(left, 2 + Math.floor(Math.random() * 3))
          left -= size
          const area = weighted(areas)
          const arriveAt = at + Math.random() * 3_600_000
          const poolId = randomUUID()
          const meter = autoMeterFare(roadKmEstimate(lngLatOf(station), area.at))
          store.pools.insert({ id: poolId, stationId, arrivalTrainId: `history-${hour}`, arriveAt, cell: latLngToCell(area.at[1], area.at[0], 8), label: area.label, meterFare: meter, status: 'departed', bay: null, driverId: null, createdAt: arriveAt - 40 * 60_000, direction: 'from_metro', womenOnly: false, meetAt: null, lateMin: 0 })
          for (let i = 0; i < size; i++) {
            const [lng, lat] = jitter(area.at, 0.5)
            store.bookings.insert({
              id: randomUUID(), riderId: randomUUID(), riderName: pick(NAMES), synthetic: true,
              fromStationId: pick(origins.filter((o) => o.id !== stationId)).id, toStationId: stationId,
              dropLabel: area.label, dropLat: lat, dropLng: lng, dropCell: latLngToCell(lat, lng, 8), lang: pick(['en', 'mr', 'hi']),
              metroFare: 0, meterFare: meter, pickupCode: '00', arrivalTrainId: `history-${hour}`, arriveAt, poolId, status: 'done', createdAt: arriveAt - 40 * 60_000,
              direction: 'from_metro', womenOnly: false, meetAt: arriveAt, trainAt: arriveAt, lastMileKm: roadKmEstimate(lngLatOf(station), area.at),
              rating: syntheticRating(),
              needsHelp: Math.random() < NEEDS_HELP_SHARE,
              walkUp: Math.random() < WALK_UP_SHARE,
            })
          }
        }
      }
    })
  }

  /** One simulation step. Returns stations that changed. */
  const tick = (): Set<string> => {
    const touched = new Set<string>()
    stations.forEach((stationId) => {
      ensureDrivers(stationId)
      if (Math.random() < 0.35) {
        if (bookRider(stationId)) touched.add(stationId)
      }
      store.drivers
        .atStation(stationId)
        .filter((d) => d.synthetic && d.status === 'offered' && (d.offerExpiresAt ?? 0) - deps.clock.now() < 20_000 - AUTO_ACCEPT_MS)
        .forEach((d) => {
          try {
            acceptOffer(deps, d)
            touched.add(stationId)
          } catch {
            /* offer raced away */
          }
        })
    })
    return touched
  }

  return { backfill, tick, stations }
}

export const stationPoint = (network: Network, id: string): LngLat | null => {
  const s = findStation(network, id)[0]?.station
  return s ? lngLatOf(s) : null
}

/** About 6 in 10 simulated riders rate their ride, mostly thumbs up. */
function syntheticRating(): 1 | -1 | null {
  if (Math.random() > 0.6) return null
  return Math.random() < 0.93 ? 1 : -1
}
