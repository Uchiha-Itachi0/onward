import { randomInt, randomUUID } from 'node:crypto'
import { latLngToCell } from 'h3-js'
import { splitPoolFare, type Lang, type WalkUpOption } from '@onward/shared'
import type { BookingRow, Store } from '../store'
import { HttpError } from '../http'
import { poolView } from './views'
import { POOL_H3_RES } from './bookings'

/** Autos standing at a bay with a free seat: what a rider walking up can take right now. */
export function walkUpOptions(store: Store, stationId: string): WalkUpOption[] {
  return store.pools
    .active(stationId)
    .filter((p) => p.direction === 'from_metro' && p.bay !== null && !p.womenOnly && (p.status === 'assigned' || p.status === 'boarding'))
    .map((p) => poolView(store, p))
    .filter((v) => v.riders.length < v.capacity)
    .map((v) => ({ poolId: v.id, label: v.label, bay: v.bay as number, seatsFree: v.capacity - v.riders.length, perRider: splitPoolFare(v.meterFare, v.riders.length + 1).perRider }))
}

const STOP = new Set(['phase', 'gate', 'road', 'the', 'near', 'chowk'])
const words = (s: string): string[] =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9ऀ-ॿ ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w))

/** Rule-based match: the option whose area name shares the most words with what the rider said. */
export function matchByRules(text: string, options: WalkUpOption[]): WalkUpOption | null {
  const said = new Set(words(text))
  const digits: string[] = text.match(/\d+/g) ?? []
  const scored = options
    .map((o) => {
      const own = words(o.label)
      const hits = own.filter((w) => said.has(w)).length
      const number = (o.label.match(/\d+/g) ?? []).some((d) => digits.includes(d)) ? 1 : 0
      return { o, score: hits * 2 + number }
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
  return scored[0]?.o ?? null
}

/** Seats a walk-up rider in an auto already at a bay. Same pickup code as the others. */
export function joinPool(store: Store, now: number, poolId: string, lang: Lang): BookingRow {
  return store.transaction(() => {
    const pool = store.pools.byId(poolId)
    if (!pool || pool.bay === null || (pool.status !== 'assigned' && pool.status !== 'boarding')) throw new HttpError(409, 'That auto has just left. Pick another.')
    const view = poolView(store, pool)
    if (view.riders.length >= view.capacity) throw new HttpError(409, 'That auto is full now. Pick another.')
    const members = store.bookings.inPool(pool.id).filter((b) => b.status !== 'cancelled')
    const first = members[0]
    const row: BookingRow = {
      id: randomUUID(),
      riderId: randomUUID(),
      riderName: 'Walk-up',
      synthetic: false,
      fromStationId: pool.stationId,
      toStationId: pool.stationId,
      dropLabel: pool.label,
      dropLat: view.dropLat,
      dropLng: view.dropLng,
      dropCell: latLngToCell(view.dropLat, view.dropLng, POOL_H3_RES),
      lang,
      metroFare: 0,
      meterFare: pool.meterFare,
      pickupCode: first?.pickupCode ?? String(randomInt(10, 100)),
      arrivalTrainId: pool.arrivalTrainId,
      arriveAt: pool.arriveAt,
      poolId: pool.id,
      status: pool.status === 'boarding' ? 'boarding' : 'assigned',
      createdAt: now,
      direction: 'from_metro',
      womenOnly: false,
      meetAt: pool.arriveAt,
      trainAt: pool.arriveAt,
      lastMileKm: first?.lastMileKm ?? 0,
      rating: null,
      needsHelp: false,
      walkUp: true,
    }
    store.bookings.insert(row)
    return row
  })
}

export const WALKUP_COPY: Record<Lang, { seat: (bay: number, label: string, fare: number, code: string) => string; none: (areas: string) => string; empty: string }> = {
  en: {
    seat: (bay, label, fare, code) => `Bay ${bay}, the auto to ${label}. ₹${fare}. Your pickup code is ${code}.`,
    none: (areas) => `Autos are going to ${areas}. Say or tap one of these.`,
    empty: 'No auto has a free seat right now. The next ones come with the next train.',
  },
  hi: {
    seat: (bay, label, fare, code) => `बे ${bay}, ${label} वाला ऑटो. ₹${fare}. आपका कोड ${code} है.`,
    none: (areas) => `ऑटो इन जगहों पर जा रहे हैं: ${areas}. इनमें से कोई बोलिए या चुनिए.`,
    empty: 'अभी किसी ऑटो में जगह नहीं है. अगली ट्रेन के साथ नए ऑटो आएँगे.',
  },
  mr: {
    seat: (bay, label, fare, code) => `बे ${bay}, ${label} कडे जाणारी रिक्षा. ₹${fare}. तुमचा कोड ${code} आहे.`,
    none: (areas) => `रिक्षा इथे जात आहेत: ${areas}. यापैकी एक सांगा किंवा निवडा.`,
    empty: 'आत्ता कोणत्याही रिक्षात जागा नाही. पुढच्या मेट्रोबरोबर नवीन रिक्षा येतील.',
  },
}
