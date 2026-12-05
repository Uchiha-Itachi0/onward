import { setWorkerUrl, type Map as MlMap, type StyleSpecification } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { LngLat } from '@onward/shared'

/**
 * Basemap shared by the dashboard maps: OpenStreetMap vector tiles via OpenFreeMap (no key),
 * restyled to the Onward palette. Shared by the dashboard map and the rider's drop map.
 */
export const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'

// Vite bundles MapLibre's worker into one file; point MapLibre at it (idempotent).
setWorkerUrl(workerUrl)

const PALETTE = {
  background: '#f4f5fa',
  water: '#cfe6f3',
  park: '#e4efe2',
  building: '#e8e9f2',
  road: '#ffffff',
  label: '#4b5072',
} as const

export type LoadState = 'loading' | 'ready' | 'offline'

/** Bounding box of a non-empty list of points. */
export function boundsOf(points: readonly LngLat[]): [LngLat, LngLat] {
  const lngs = points.map((p) => p[0])
  const lats = points.map((p) => p[1])
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ]
}

/** Recolours the positron basemap's layers to the Onward palette. */
export function tintBasemap(map: MlMap): void {
  const style = map.getStyle() as StyleSpecification
  style.layers.forEach((layer) => {
    const id = layer.id.toLowerCase()
    const set = (prop: Parameters<MlMap['setPaintProperty']>[1], value: string) => {
      try {
        map.setPaintProperty(layer.id, prop, value)
      } catch {
        /* layer lacks this property: leave as styled */
      }
    }
    if (layer.type === 'background') set('background-color', PALETTE.background)
    else if (layer.type === 'fill' && id.includes('water')) set('fill-color', PALETTE.water)
    else if (layer.type === 'fill' && (id.includes('park') || id.includes('wood') || id.includes('grass'))) set('fill-color', PALETTE.park)
    else if (layer.type === 'fill' && id.includes('building')) set('fill-color', PALETTE.building)
    else if (layer.type === 'line' && (id.includes('road') || id.includes('highway') || id.includes('street'))) set('line-color', PALETTE.road)
    else if (layer.type === 'symbol' && id.includes('label')) set('text-color', PALETTE.label)
  })
}

/** Builds a DOM element with a class and text content (never innerHTML: labels come from the API). */
export function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}
