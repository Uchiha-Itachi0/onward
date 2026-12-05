import { PUNE_METRO, allStations, findStation, type Line, type Station } from '@onward/shared'

/** Network lookups shared by the exit board and the driver screen. */
const ALL_STATIONS: readonly Station[] = allStations(PUNE_METRO)

export const OPEN_STATIONS: readonly Station[] = ALL_STATIONS.filter((s) => s.open).toSorted((a, b) => a.name.localeCompare(b.name))

export const DEFAULT_STATION_ID = 'maan'
const FALLBACK_LINE_COLOR = '#f91c91'
const MINUTES_PER_HOP = 2.2

export const stationById = (id: string): Station | null => ALL_STATIONS.find((s) => s.id === id) ?? null

export const stationNameMr = (station: Station): string => station.nameMr ?? station.name

export const lineById = (id: string): Line | null => PUNE_METRO.lines.find((l) => l.id === id) ?? null

export const lineColor = (lineId: string): string => lineById(lineId)?.color ?? FALLBACK_LINE_COLOR

/** "Pink Line" → "Pink". */
export const lineShortName = (lineId: string): string => (lineById(lineId)?.name ?? lineId).replace(/\s*Line$/i, '')

/** Colour of the first line serving a station (for the station dot). */
export const stationColor = (stationId: string): string => findStation(PUNE_METRO, stationId)[0]?.line.color ?? FALLBACK_LINE_COLOR

const TRAIN_ID = /^(.+)-(up|down)-\d{4}$/

/** The station a train calls at just before this one, read from its id ("pink-down-0845"). */
export function previousStation(trainId: string, stationId: string): Station | null {
  const match = TRAIN_ID.exec(trainId)
  if (!match) return null
  const [, lineId, direction] = match
  const at = findStation(PUNE_METRO, stationId).find((f) => f.line.id === lineId)
  if (!at) return null
  const prevIndex = direction === 'up' ? at.index - 1 : at.index + 1
  return at.line.stations[prevIndex] ?? null
}

/** Rough number of stations a train still has to pass, from its minutes away. */
export const stationsAway = (minutes: number): number => Math.max(0, Math.ceil(minutes / MINUTES_PER_HOP))

export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? name

/**
 * Area names on a station's own board drop the station's name, which the header already
 * shows: "North-east of Hinjawadi Phase I" reads "North-east side" on that board.
 */
export function boardAreaLabel(label: string, stationId: string): string {
  const name = stationById(stationId)?.name
  if (!name) return label
  const suffix = ` of ${name}`
  return label.endsWith(suffix) ? `${label.slice(0, -suffix.length)} side` : label
}
