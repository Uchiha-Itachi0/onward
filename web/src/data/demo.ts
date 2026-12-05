/**
 * Demo data for the prototype. Rider counts, fares and queue are made up and the UI says so.
 * Station and line coordinates come from OpenStreetMap; road routes from OSRM (see routes.json).
 */
import type { QueuedAuto, Rider } from '@onward/shared'
import ROUTES_JSON from './routes.json'

export type Lang = 'en' | 'mr' | 'hi'
export type LngLat = [number, number]

export interface Zone {
  id: string
  en: string
  mr: string
  hi: string
  soloFare: number
  lngLat: LngLat
}

export interface Train {
  id: string
  arrives: string
  minutesAway: number
  from: string
}

export interface Driver extends QueuedAuto {
  name: string
  waitingMin: number
}

export interface RoadRoute {
  distanceM: number
  durationS: number
  coords: LngLat[]
}

export const STATION = { en: 'Maan', mr: 'माण', hi: 'माण', exit: 'B', lngLat: [73.68802, 18.57921] as LngLat } as const

/** Pink Line (Line 3) stations near Hinjewadi, from OpenStreetMap. */
export const LINE3: readonly { name: string; lngLat: LngLat }[] = [
  { name: 'Maan', lngLat: [73.68802, 18.57921] },
  { name: 'Maan MIDC Circle', lngLat: [73.69482, 18.58402] },
  { name: 'Maan Bus Depot', lngLat: [73.7029, 18.5881] },
  { name: 'Hinjawadi Phase 1', lngLat: [73.74677, 18.59091] },
  { name: 'Wakad Chowk', lngLat: [73.75756, 18.5903] },
  { name: 'Mahalunge', lngLat: [73.76154, 18.57971] },
  { name: 'Balewadi', lngLat: [73.76606, 18.57503] },
]

export const ZONES: readonly Zone[] = [
  { id: 'p3n', en: 'Phase 3 North', mr: 'फेज ३ उत्तर', hi: 'फेज़ 3 नॉर्थ', soloFare: 96, lngLat: [73.6872, 18.5915] },
  { id: 'p3e', en: 'Phase 3 East', mr: 'फेज ३ पूर्व', hi: 'फेज़ 3 ईस्ट', soloFare: 82, lngLat: [73.699, 18.5888] },
  { id: 'p3w', en: 'Phase 3 West', mr: 'फेज ३ पश्चिम', hi: 'फेज़ 3 वेस्ट', soloFare: 72, lngLat: [73.6765, 18.5842] },
  { id: 'mgn', en: 'Maan Village', mr: 'माण गाव', hi: 'माण गाँव', soloFare: 88, lngLat: [73.7093, 18.5746] },
  { id: 'mrd', en: 'Maan Road South', mr: 'माण रोड दक्षिण', hi: 'माण रोड साउथ', soloFare: 60, lngLat: [73.6935, 18.5688] },
  { id: 'mrj', en: 'Marunji', mr: 'मारुंजी', hi: 'मारुंजी', soloFare: 165, lngLat: [73.7156, 18.6117] },
]

export const ROUTES = ROUTES_JSON as unknown as Record<string, RoadRoute>

export const zoneById = (id: string): Zone => {
  const zone = ZONES.find((z) => z.id === id)
  if (!zone) throw new Error(`Unknown zone ${id}`)
  return zone
}

export const routeTo = (zoneId: string): RoadRoute => {
  const route = ROUTES[zoneId]
  if (!route) throw new Error(`No route for zone ${zoneId}`)
  return route
}

/** Auto-rickshaw minutes for a road route; Hinjewadi traffic averages roughly 18 km/h. */
const AUTO_KMPH = 18
export const autoMinutes = (route: RoadRoute): number => Math.max(3, Math.round((route.distanceM / 1000 / AUTO_KMPH) * 60))

export const TRAINS: readonly Train[] = [
  { id: 't1', arrives: '11:42', minutesAway: 3, from: 'District Court' },
  { id: 't2', arrives: '11:50', minutesAway: 11, from: 'District Court' },
  { id: 't3', arrives: '11:58', minutesAway: 19, from: 'District Court' },
]

const R = (id: string, trainId: string, zoneId: string): Rider => ({ id, trainId, zoneId })

export const RIDERS: readonly Rider[] = [
  R('Tejas', 't1', 'p3e'), R('Pooja', 't1', 'p3e'), R('Arjun', 't1', 'p3e'), R('Meera', 't1', 'p3e'),
  R('Aditi', 't1', 'p3n'), R('Rohan', 't1', 'p3n'), R('Sneha', 't1', 'p3n'), R('Imran', 't1', 'p3n'),
  R('Kavya', 't1', 'p3n'), R('Omkar', 't1', 'p3n'),
  R('Neha', 't1', 'p3w'), R('Yash', 't1', 'p3w'), R('Farah', 't1', 'p3w'),
  R('Siddhi', 't1', 'mrj'), R('Kunal', 't1', 'mrj'),
  R('Riya', 't2', 'mgn'), R('Aman', 't2', 'mgn'), R('Isha', 't2', 'p3n'), R('Dev', 't2', 'mrd'),
  R('Tanvi', 't3', 'p3n'), R('Varun', 't3', 'p3w'),
]

export const QUEUE: readonly Driver[] = [
  { plate: 'MH 12 QR 4821', position: 1, name: 'Santosh Pawar', waitingMin: 18 },
  { plate: 'MH 14 HK 0917', position: 2, name: 'Ganesh Jadhav', waitingMin: 14 },
  { plate: 'MH 12 TS 3306', position: 3, name: 'Rahul Shinde', waitingMin: 11 },
  { plate: 'MH 12 WD 7752', position: 4, name: 'Vitthal Kale', waitingMin: 7 },
  { plate: 'MH 14 LP 2290', position: 5, name: 'Anil More', waitingMin: 5 },
  { plate: 'MH 12 RB 6043', position: 6, name: 'Sunil Gaikwad', waitingMin: 2 },
  { plate: 'MH 14 GT 1185', position: 7, name: 'Prakash Bhosale', waitingMin: 1 },
]

/** The rider and the driver the demo follows. They meet at Bay 2. */
export const DEMO_RIDER = { name: 'Aditi', trainId: 't1', zoneId: 'p3n', pickupCode: '42' } as const
export const DEMO_DRIVER = QUEUE[1]

/* ---------- Planning dashboard ---------- */

export interface HourBucket {
  hour: number
  byZone: Record<string, number>
}

const shape = (peak: number, hour: number, centre: number, width: number): number =>
  Math.round(peak * Math.exp(-((hour - centre) ** 2) / (2 * width ** 2)))

/** Pre-booked riders per hour leaving Maan, by zone (morning peak + evening return). */
export const HOURLY: readonly HourBucket[] = Array.from({ length: 17 }, (_, i) => {
  const hour = 6 + i
  const morning = (peak: number) => shape(peak, hour, 9.25, 1.1)
  const evening = (peak: number) => shape(peak, hour, 18.5, 1.3)
  return {
    hour,
    byZone: {
      p3n: morning(132) + evening(28) + 6,
      p3e: morning(96) + evening(22) + 4,
      p3w: morning(70) + evening(40) + 5,
      mgn: morning(30) + evening(44) + 3,
      mrd: morning(26) + evening(30) + 2,
      mrj: morning(22) + evening(12) + 2,
    },
  }
})

export const zoneDailyTotal = (zoneId: string): number =>
  HOURLY.reduce((sum, h) => sum + (h.byZone[zoneId] ?? 0), 0)

export interface ZoneStat {
  zone: Zone
  daily: number
  avgPool: number
  waitSec: number
  trend: number[]
}

const STAT_EXTRAS: Record<string, Pick<ZoneStat, 'avgPool' | 'waitSec' | 'trend'>> = {
  p3n: { avgPool: 3.8, waitSec: 96, trend: [210, 260, 300, 340, 390, 430, 470] },
  p3e: { avgPool: 3.6, waitSec: 104, trend: [150, 190, 220, 250, 280, 300, 330] },
  p3w: { avgPool: 3.4, waitSec: 118, trend: [180, 200, 230, 240, 260, 280, 290] },
  mgn: { avgPool: 2.9, waitSec: 170, trend: [90, 110, 120, 150, 160, 170, 180] },
  mrd: { avgPool: 2.6, waitSec: 140, trend: [60, 70, 80, 84, 90, 96, 104] },
  mrj: { avgPool: 2.2, waitSec: 260, trend: [40, 52, 50, 61, 66, 70, 78] },
}

export const ZONE_STATS: readonly ZoneStat[] = ZONES.map((zone) => ({
  zone,
  daily: zoneDailyTotal(zone.id),
  ...STAT_EXTRAS[zone.id],
})).sort((a, b) => b.daily - a.daily)

export const KPIS = {
  prebooked: 1284,
  prebookedDelta: 18,
  medianWaitSec: 160,
  seatsFilled: 3.6,
  autosDispatched: 341,
  autosDelta: 9,
} as const
