import { useEffect, useMemo, useRef, useState } from 'react'
import { Map as MlMap, Marker } from 'maplibre-gl'
import { PUNE_METRO, findStation, lngLatOf, type Line, type LngLat, type OpsSummary, type Station } from '@onward/shared'
import { STYLE_URL, boundsOf, el, tintBasemap, type LoadState } from './mapBase'
import { DEMAND_RAMP, feederArc } from './demandData'
import { initDemandLayers, setFeeder, setFeederVisible, setHexes } from './demandLayers'
import './citymap.css'
import './demandmap.css'

/**
 * Planning map for any Pune Metro station: all three lines, drop-off demand on H3 hexes,
 * the busiest areas, and the proposed feeder bus. Built once; refreshes only swap data.
 */
interface DemandMapProps {
  /** Pass a stable object (e.g. from allStations); a new one re-centres the map. */
  station: Station
  /** Latest summary; ignored unless it belongs to `station`. */
  summary: OpsSummary | null
  showFeeder: boolean
  className?: string
}

const AREA_MARKERS = 5
const START_ZOOM = 13.4
const MAX_FIT_ZOOM = 14.6
const FIT_PADDING = { top: 64, bottom: 32, left: 48, right: 48 }

type AreaPoint = OpsSummary['areas'][number]
const areaLngLat = (a: AreaPoint): LngLat => [a.lng, a.lat]

function stationElement(station: Station, lines: readonly Line[]): HTMLElement {
  const root = el('div', 'cm-station')
  const dot = el('span', 'cm-station__dot', 'M')
  if (lines[0]) dot.style.borderColor = lines[0].color
  const label = el('span', 'cm-station__label', station.name)
  lines.forEach((line) => {
    const swatch = el('i', 'dm-line-dot')
    swatch.style.background = line.color
    swatch.title = line.name
    label.append(swatch)
  })
  root.append(dot, label)
  return root
}

function areaElement(area: AreaPoint, isTop: boolean): HTMLElement {
  const root = el('div', isTop ? 'cm-zone dm-zone--top' : 'cm-zone')
  root.append(el('strong', '', area.label), el('span', '', `${area.riders} riders`))
  return root
}

export function DemandMap({ station, summary, showFeeder, className = '' }: DemandMapProps) {
  const holder = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const stationMarker = useRef<Marker | null>(null)
  const areaMarkers = useRef<Marker[]>([])
  const fittedFor = useRef<string | null>(null)
  const [state, setState] = useState<LoadState>('loading')

  const lines = useMemo(() => findStation(PUNE_METRO, station.id).map((entry) => entry.line), [station])
  const current = summary && summary.stationId === station.id ? summary : null

  // Build the map once; the effects below move it between stations and refresh data.
  useEffect(() => {
    if (!holder.current) return
    const map = new MlMap({
      container: holder.current,
      style: STYLE_URL,
      center: lngLatOf(station),
      zoom: START_ZOOM,
      // Page scroll passes over the map; zoom needs Ctrl/⌘ + scroll, so demos never get stuck.
      cooperativeGestures: true,
      attributionControl: { compact: true },
      fadeDuration: 0,
    })
    mapRef.current = map
    map.on('error', () => setState((s) => (s === 'ready' ? s : 'offline')))
    map.on('load', () => {
      tintBasemap(map)
      initDemandLayers(map, PUNE_METRO)
      setState('ready')
    })
    return () => {
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // New station: move the marker, clear the old station's demand, centre until data arrives.
  useEffect(() => {
    const map = mapRef.current
    if (!map || state !== 'ready') return
    stationMarker.current?.remove()
    stationMarker.current = new Marker({ element: stationElement(station, lines), anchor: 'left', offset: [-14, 0] })
      .setLngLat(lngLatOf(station))
      .addTo(map)
    areaMarkers.current.forEach((m) => m.remove())
    areaMarkers.current = []
    setHexes(map, [])
    setFeeder(map, null)
    fittedFor.current = null
    map.jumpTo({ center: lngLatOf(station), zoom: START_ZOOM })
  }, [station, lines, state])

  // Fresh summary: redraw hexes, area labels and the feeder; frame it once per station.
  useEffect(() => {
    const map = mapRef.current
    if (!map || state !== 'ready' || !current) return
    setHexes(map, current.hexes)

    areaMarkers.current.forEach((m) => m.remove())
    areaMarkers.current = current.areas.slice(0, AREA_MARKERS).map((area) =>
      new Marker({ element: areaElement(area, area.label === current.topArea?.label), anchor: 'bottom', offset: [0, -8] })
        .setLngLat(areaLngLat(area))
        .addTo(map),
    )

    const top = current.areas.find((a) => a.label === current.topArea?.label)
    setFeeder(map, top ? feederArc(lngLatOf(station), areaLngLat(top)) : null)

    if (fittedFor.current !== station.id && current.areas.length > 0) {
      const points = [lngLatOf(station), ...current.areas.map(areaLngLat)]
      map.fitBounds(boundsOf(points), { padding: FIT_PADDING, maxZoom: MAX_FIT_ZOOM, duration: 600 })
      fittedFor.current = station.id
    }
  }, [current, station, state])

  useEffect(() => {
    const map = mapRef.current
    if (map && state === 'ready') setFeederVisible(map, showFeeder)
  }, [showFeeder, state])

  const isEmpty = current !== null && current.hexes.length === 0

  return (
    <div className={`citymap citymap--demand ${className}`}>
      <div ref={holder} className="citymap__canvas" />
      {state === 'loading' && <div className="citymap__veil">Loading map…</div>}
      {state === 'offline' && <div className="citymap__veil">Map needs an internet connection</div>}
      {state === 'ready' && !current && <div className="dm-chip">Loading demand for {station.name}…</div>}
      {state === 'ready' && isEmpty && <div className="dm-chip">No shared-auto drop-offs from {station.name} in the last 24 h</div>}
      {state === 'ready' && current && !isEmpty && <DemandLegend />}
    </div>
  )
}

function DemandLegend() {
  return (
    <div className="dm-legend" aria-hidden="true">
      <span>Fewer</span>
      <i className="dm-legend__ramp" style={{ background: `linear-gradient(90deg, ${DEMAND_RAMP.slice(1).join(', ')})` }} />
      <span>More drop-offs</span>
    </div>
  )
}
