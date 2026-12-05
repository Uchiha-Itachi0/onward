import { latLngToCell } from 'h3-js'
import { splitPoolFare, type OpsSummary } from '@onward/shared'
import type { Clock } from '../clock'
import type { BookingRow, Store } from '../store'
import { reportView } from './reports'

/** Planning dashboard aggregates for one destination station over the last 24 hours. */
export const OPS_WINDOW_MS = 24 * 3_600_000
export const OPS_H3_RES = 9
const TOP_AREAS = 3

export type { OpsSummary }

const IST_MS = 330 * 60_000
const istHour = (ms: number) => Math.floor(((ms + IST_MS) % 86_400_000) / 3_600_000)

export function buildOps(store: Store, clock: Clock, stationId: string): OpsSummary {
  const now = clock.now()
  const rows = store.bookings.since(stationId, now - OPS_WINDOW_MS)
  const reports = store.reports.since(stationId, now - OPS_WINDOW_MS)

  const byArea = groupBy(rows, (b) => b.dropLabel)
  const areas = [...byArea.entries()]
    .map(([label, list]) => ({
      label,
      riders: list.length,
      avgPool: round1(avg(poolSizes(list))),
      share: rows.length ? Math.round((list.length / rows.length) * 100) : 0,
      lat: avg(list.map((b) => b.dropLat)),
      lng: avg(list.map((b) => b.dropLng)),
    }))
    .sort((a, b) => b.riders - a.riders)

  const top = new Set(areas.slice(0, TOP_AREAS).map((a) => a.label))
  const areaKey = (b: BookingRow) => (top.has(b.dropLabel) ? b.dropLabel : 'Other areas')
  const hourly = Array.from({ length: 24 }, (_, hour) => {
    const inHour = rows.filter((b) => istHour(b.arriveAt) === hour)
    const counts = inHour.reduce<Record<string, number>>((acc, b) => ({ ...acc, [areaKey(b)]: (acc[areaKey(b)] ?? 0) + 1 }), {})
    return { hour, byArea: counts }
  })

  const hexCounts = rows.reduce<Record<string, number>>((acc, b) => {
    const cell = latLngToCell(b.dropLat, b.dropLng, OPS_H3_RES)
    return { ...acc, [cell]: (acc[cell] ?? 0) + 1 }
  }, {})

  const pools = new Set(rows.map((b) => b.poolId))
  const topArea = areas[0]
    ? (() => {
        const list = byArea.get(areas[0].label) ?? []
        const perHour = groupBy(list, (b) => istHour(b.arriveAt))
        const peak = [...perHour.entries()].sort((a, b) => b[1].length - a[1].length)[0]
        return { label: areas[0].label, riders: areas[0].riders, peakHour: peak ? peak[0] : 9 }
      })()
    : null

  return {
    stationId,
    generatedAt: new Date(now).toISOString(),
    kpis: {
      rides: pools.size,
      riders: rows.length,
      avgPool: round1(avg(poolSizes(rows))),
      autosDispatched: pools.size,
      realRiders: rows.filter((b) => !b.synthetic).length,
      rupeesSaved: rupeesSaved(rows),
      returnTrips: rows.filter((b) => b.direction === 'to_metro').length,
      womenOnlyRides: new Set(rows.filter((b) => b.womenOnly).map((b) => b.poolId)).size,
      helpRiders: rows.filter((b) => b.needsHelp).length,
      walkUps: rows.filter((b) => b.walkUp).length,
      reportsCount: reports.length,
      ratingsUp: rows.filter((b) => b.rating === 1).length,
      ratingsDown: rows.filter((b) => b.rating === -1).length,
    },
    hourly,
    areas,
    hexes: Object.entries(hexCounts).map(([cell, riders]) => ({ cell, riders })),
    topArea,
    reports: reports.slice(0, 8).map(reportView),
    delays: store.delays.since(stationId, now - OPS_WINDOW_MS).map((d) => ({ trainId: d.trainId, lateMin: d.minutes, at: new Date(d.setAt).toISOString() })),
  }
}

function groupBy<T, K>(list: T[], key: (t: T) => K): Map<K, T[]> {
  return list.reduce((map, item) => map.set(key(item), [...(map.get(key(item)) ?? []), item]), new Map<K, T[]>())
}
/** Riders' total saving versus each taking a solo auto on the meter. */
function rupeesSaved(rows: BookingRow[]): number {
  return [...groupBy(rows, (b) => b.poolId).values()].reduce((sum, members) => {
    const meter = Math.max(...members.map((m) => m.meterFare))
    const per = splitPoolFare(meter, members.length).perRider
    return sum + members.reduce((s, m) => s + Math.max(0, m.meterFare - per), 0)
  }, 0)
}
const poolSizes = (rows: BookingRow[]) => [...groupBy(rows, (b) => b.poolId).values()].map((l) => l.length)
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const round1 = (n: number) => Math.round(n * 10) / 10
