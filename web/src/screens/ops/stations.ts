import { PUNE_METRO, allStations, type Line, type Station } from '@onward/shared'

/** Station lookups for the dashboard. Objects come straight from PUNE_METRO, so they are stable. */

export const DEFAULT_STATION_ID = 'maan'

const STATIONS: readonly Station[] = allStations(PUNE_METRO)
const BY_ID: ReadonlyMap<string, Station> = new Map(STATIONS.map((s) => [s.id, s]))

export interface LineGroup {
  line: Line
  stations: readonly Station[]
}

/** Open stations grouped by line, in line order. Interchanges appear under each of their lines. */
export const OPEN_BY_LINE: readonly LineGroup[] = PUNE_METRO.lines.map((line) => ({
  line,
  stations: line.stations.filter((s) => s.open).map((s) => BY_ID.get(s.id) ?? s),
}))

const FALLBACK: Station = (() => {
  const station = BY_ID.get(DEFAULT_STATION_ID) ?? STATIONS[0]
  if (!station) throw new Error('Pune Metro network has no stations')
  return station
})()

/** The station for a `?station=` value: unknown or not-yet-open ids fall back to the default. */
export function resolveStation(id: string | null): Station {
  const station = id ? BY_ID.get(id) : undefined
  return station && station.open ? station : FALLBACK
}

export function linesOf(stationId: string): readonly Line[] {
  return PUNE_METRO.lines.filter((line) => line.stations.some((s) => s.id === stationId))
}

const normalise = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()

export function matchesQuery(station: Station, query: string): boolean {
  const q = normalise(query)
  if (!q) return true
  return normalise(station.name).includes(q) || (station.nameMr ?? '').includes(query.trim()) || station.id.includes(q.replace(/ /g, '-'))
}
