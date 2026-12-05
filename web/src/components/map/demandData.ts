import { cellToBoundary } from 'h3-js'
import { lngLatOf, type LngLat, type Network } from '@onward/shared'

/**
 * Pure GeoJSON builders for the planning map: demand hexes from the API, the metro network,
 * and the proposed feeder-bus arc. No map instance here, so these stay easy to test.
 */

/** Aqua Line ramp, light → dark (sequential, one hue), so the pink metro line stays readable on top. */
export const DEMAND_RAMP = ['#e2f3fb', '#b3def2', '#7cc6e8', '#3aa6d6', '#007cb0', '#005478'] as const
/** The lightest swatch vanishes on the tinted basemap, so even a single rider starts one step in. */
const RAMP_FLOOR_INDEX = 1
const FEEDER_ARC_POINTS = 32
/** How far the feeder arc bows out, as a share of its straight length. */
const FEEDER_ARC_BOW = 0.18

interface Feature<G, P> {
  type: 'Feature'
  properties: P
  geometry: G
}
export interface Collection<G, P> {
  type: 'FeatureCollection'
  features: Feature<G, P>[]
}
type Polygon = { type: 'Polygon'; coordinates: LngLat[][] }
type LineString = { type: 'LineString'; coordinates: LngLat[] }
type Point = { type: 'Point'; coordinates: LngLat }

export interface DemandHex {
  cell: string
  riders: number
}

export type HexCollection = Collection<Polygon, { id: string; riders: number; color: string }>
export type LineCollection = Collection<LineString, { id: string; color: string }>
export type StationCollection = Collection<Point, { id: string; name: string; color: string; open: boolean }>

export const emptyCollection = <G, P>(): Collection<G, P> => ({ type: 'FeatureCollection', features: [] })

export function rampColor(riders: number, max: number): string {
  if (max <= 0) return DEMAND_RAMP[RAMP_FLOOR_INDEX]
  const steps = DEMAND_RAMP.length - RAMP_FLOOR_INDEX
  const step = Math.min(steps - 1, Math.floor((riders / max) * steps))
  return DEMAND_RAMP[RAMP_FLOOR_INDEX + step]
}

/** H3 cells (any resolution) → filled polygons coloured on the sequential aqua ramp. */
export function hexCollection(hexes: readonly DemandHex[]): HexCollection {
  const max = hexes.reduce((m, h) => Math.max(m, h.riders), 0)
  const features = hexes.flatMap((h) => {
    try {
      const ring = cellToBoundary(h.cell, true) as LngLat[]
      return [
        {
          type: 'Feature' as const,
          properties: { id: h.cell, riders: h.riders, color: rampColor(h.riders, max) },
          geometry: { type: 'Polygon' as const, coordinates: [[...ring, ring[0]]] },
        },
      ]
    } catch {
      return [] // not a valid H3 index: skip the cell rather than break the map
    }
  })
  return { type: 'FeatureCollection', features }
}

export function metroLines(network: Network): LineCollection {
  return {
    type: 'FeatureCollection',
    features: network.lines.map((line) => ({
      type: 'Feature',
      properties: { id: line.id, color: line.color },
      geometry: { type: 'LineString', coordinates: line.stations.map(lngLatOf) },
    })),
  }
}

export function metroStations(network: Network): StationCollection {
  return {
    type: 'FeatureCollection',
    features: network.lines.flatMap((line) =>
      line.stations.map((s) => ({
        type: 'Feature' as const,
        properties: { id: `${line.id}:${s.id}`, name: s.name, color: line.color, open: s.open },
        geometry: { type: 'Point' as const, coordinates: lngLatOf(s) },
      })),
    ),
  }
}

/** A gentle arc from the station to the area, so it reads as a proposal rather than a road route. */
export function feederArc(from: LngLat, to: LngLat): LngLat[] {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  const control: LngLat = [(from[0] + to[0]) / 2 - dy * FEEDER_ARC_BOW, (from[1] + to[1]) / 2 + dx * FEEDER_ARC_BOW]
  return Array.from({ length: FEEDER_ARC_POINTS + 1 }, (_, i) => {
    const t = i / FEEDER_ARC_POINTS
    const a = (1 - t) * (1 - t)
    const b = 2 * (1 - t) * t
    const c = t * t
    return [a * from[0] + b * control[0] + c * to[0], a * from[1] + b * control[1] + c * to[1]] as LngLat
  })
}
