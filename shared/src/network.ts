/**
 * Metro network model and journey planner (works for any line set; Pune data lives in ./data).
 * A station that appears on two lines — same id, or a marked interchange within walking
 * distance (District Court / Civil Court) — becomes a transfer.
 */
import { haversineKm, type LngLat } from './geo'
import type { FareSlab } from './fares'

export type LineId = string
export type Direction = 'up' | 'down' // up = towards the last station in the list

export interface Station {
  id: string
  name: string
  nameMr: string | null
  lat: number
  lng: number
  interchange: string[]
  open: boolean
}

export interface Frequency {
  peakMinutes: number
  offPeakMinutes: number
  firstTrain: string
  lastTrain: string
}

export interface Line {
  id: LineId
  name: string
  color: string
  operator: string
  termini: [string, string]
  stations: Station[]
  /** Overrides the network frequency (the Pink Line runs its own timetable). */
  frequency?: Frequency
}

export interface Network {
  lines: Line[]
  fares: Record<string, FareSlab[]>
  frequency: Frequency
}

export interface Leg {
  lineId: LineId
  direction: Direction
  fromId: string
  toId: string
  stops: number
  km: number
}

export interface Journey {
  legs: Leg[]
  km: number
  rideMinutes: number
  transfers: number
}

export const HOP_MINUTES = 2.2
export const TRANSFER_MINUTES = 6
const TRANSFER_RADIUS_KM = 0.45

const nodeKey = (lineId: string, index: number) => `${lineId}#${index}`
export const lngLatOf = (s: Station): LngLat => [s.lng, s.lat]

export function findStation(network: Network, stationId: string): { line: Line; index: number; station: Station }[] {
  return network.lines.flatMap((line) =>
    line.stations.flatMap((station, index) => (station.id === stationId ? [{ line, index, station }] : [])),
  )
}

export function allStations(network: Network): Station[] {
  const seen = new Map<string, Station>()
  network.lines.forEach((l) => l.stations.forEach((s) => seen.set(s.id, seen.get(s.id) ?? s)))
  return [...seen.values()]
}

interface Edge {
  to: string
  minutes: number
  kind: 'ride' | 'transfer'
}

function buildGraph(network: Network): Map<string, Edge[]> {
  const graph = new Map<string, Edge[]>()
  const add = (from: string, edge: Edge) => graph.set(from, [...(graph.get(from) ?? []), edge])

  network.lines.forEach((line) =>
    line.stations.forEach((_, i) => {
      if (i > 0) add(nodeKey(line.id, i), { to: nodeKey(line.id, i - 1), minutes: HOP_MINUTES, kind: 'ride' })
      if (i < line.stations.length - 1) add(nodeKey(line.id, i), { to: nodeKey(line.id, i + 1), minutes: HOP_MINUTES, kind: 'ride' })
    }),
  )

  const nodes = network.lines.flatMap((line) => line.stations.map((station, index) => ({ line, station, index })))
  nodes.forEach((a) =>
    nodes.forEach((b) => {
      if (a.line.id === b.line.id) return
      // You can't change trains at a station that hasn't opened yet.
      if (!a.station.open || !b.station.open) return
      const sameId = a.station.id === b.station.id
      const marked = a.station.interchange.includes(b.line.id) && b.station.interchange.includes(a.line.id)
      const near = haversineKm(lngLatOf(a.station), lngLatOf(b.station)) <= TRANSFER_RADIUS_KM
      if (sameId || (marked && near)) add(nodeKey(a.line.id, a.index), { to: nodeKey(b.line.id, b.index), minutes: TRANSFER_MINUTES, kind: 'transfer' })
    }),
  )
  return graph
}

const graphCache = new WeakMap<Network, Map<string, Edge[]>>()
const graphFor = (network: Network) => {
  const cached = graphCache.get(network)
  if (cached) return cached
  const built = buildGraph(network)
  graphCache.set(network, built)
  return built
}

/** Fewest-minutes route between two stations (Dijkstra over line × station nodes). */
export function planJourney(network: Network, fromId: string, toId: string): Journey {
  const starts = findStation(network, fromId)
  const ends = new Set(findStation(network, toId).map((e) => nodeKey(e.line.id, e.index)))
  if (starts.length === 0) throw new Error(`Unknown station: ${fromId}`)
  if (ends.size === 0) throw new Error(`Unknown station: ${toId}`)
  if (fromId === toId) throw new Error('Origin and destination are the same station')

  const graph = graphFor(network)
  const dist = new Map<string, number>(starts.map((s) => [nodeKey(s.line.id, s.index), 0]))
  const prev = new Map<string, string>()
  const open = new Set(dist.keys())

  while (open.size > 0) {
    const current = [...open].reduce((best, k) => ((dist.get(k) ?? Infinity) < (dist.get(best) ?? Infinity) ? k : best))
    open.delete(current)
    if (ends.has(current)) return toJourney(network, current, prev)
    ;(graph.get(current) ?? []).forEach((edge) => {
      const next = (dist.get(current) ?? Infinity) + edge.minutes
      if (next < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, next)
        prev.set(edge.to, current)
        open.add(edge.to)
      }
    })
  }
  throw new Error(`No route from ${fromId} to ${toId}`)
}

function toJourney(network: Network, endKey: string, prev: Map<string, string>): Journey {
  const path: string[] = []
  for (let k: string | undefined = endKey; k; k = prev.get(k)) path.unshift(k)
  const parsed = path.map((k) => {
    const [lineId, idx] = k.split('#')
    const line = network.lines.find((l) => l.id === lineId)
    if (!line) throw new Error(`Bad node ${k}`)
    return { line, index: Number(idx) }
  })

  const legs: Leg[] = []
  let start = 0
  for (let i = 1; i <= parsed.length; i++) {
    const changed = i === parsed.length || parsed[i].line.id !== parsed[start].line.id
    if (!changed) continue
    const a = parsed[start]
    const b = parsed[i - 1]
    if (a.index !== b.index) {
      const lo = Math.min(a.index, b.index)
      const hi = Math.max(a.index, b.index)
      const km = a.line.stations
        .slice(lo, hi + 1)
        .reduce((sum, s, j, arr) => (j === 0 ? 0 : sum + haversineKm(lngLatOf(arr[j - 1]), lngLatOf(s))), 0)
      legs.push({
        lineId: a.line.id,
        direction: b.index > a.index ? 'up' : 'down',
        fromId: a.line.stations[a.index].id,
        toId: b.line.stations[b.index].id,
        stops: hi - lo,
        km: Math.round(km * 10) / 10,
      })
    }
    start = i
  }

  const km = Math.round(legs.reduce((s, l) => s + l.km, 0) * 10) / 10
  const transfers = Math.max(0, legs.length - 1)
  const rideMinutes = Math.round(legs.reduce((s, l) => s + l.stops * HOP_MINUTES, 0) + transfers * TRANSFER_MINUTES)
  return { legs, km, rideMinutes, transfers }
}
