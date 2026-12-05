import { useEffect, useRef } from 'react'
import { Map as MlMap, Marker, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { PUNE_METRO, type PlaceCandidate, type Station } from '@onward/shared'

/**
 * Real-street map around the station the auto meets (the exit, or the boarding station for
 * a ride home): shows the found places, and lets the rider tap to drop a pin when search
 * can't find their gate.
 */
setWorkerUrl(workerUrl)
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'
const ZOOM = 14.2

interface Props {
  station: Station
  candidates: PlaceCandidate[]
  selected: number | null
  pin: [number, number] | null
  onPin?: (lngLat: [number, number]) => void
  onSelect?: (index: number) => void
}

const el = (className: string, html: string) => {
  const d = document.createElement('div')
  d.className = className
  d.innerHTML = html
  return d
}

export function DropMap({ station, candidates, selected, pin, onPin, onSelect }: Props) {
  const holder = useRef<HTMLDivElement>(null)
  const map = useRef<MlMap | null>(null)
  const markers = useRef<Marker[]>([])
  const onPinRef = useRef(onPin)
  onPinRef.current = onPin
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect

  useEffect(() => {
    if (!holder.current) return
    const m = new MlMap({ container: holder.current, style: STYLE_URL, center: [station.lng, station.lat], zoom: ZOOM, cooperativeGestures: true, attributionControl: { compact: true } })
    map.current = m
    m.on('load', () => {
      PUNE_METRO.lines.forEach((line) => {
        m.addSource(`line-${line.id}`, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line.stations.map((s) => [s.lng, s.lat]) } } })
        m.addLayer({ id: `line-${line.id}`, type: 'line', source: `line-${line.id}`, paint: { 'line-color': line.color, 'line-width': 5, 'line-opacity': 0.9 }, layout: { 'line-cap': 'round' } })
      })
    })
    m.on('click', (e) => onPinRef.current?.([e.lngLat.lng, e.lngLat.lat]))
    new Marker({ element: el('dm-station', `<span>M</span><b>${station.name}</b>`), anchor: 'left', offset: [-14, 0] }).setLngLat([station.lng, station.lat]).addTo(m)
    return () => {
      m.remove()
      map.current = null
    }
  }, [station])

  useEffect(() => {
    const m = map.current
    if (!m) return
    markers.current.forEach((mk) => mk.remove())
    const next: Marker[] = candidates.map((c, i) => {
      const node = el(`dm-cand ${selected === i ? 'is-on' : ''}`, `<span>${i + 1}</span>`)
      node.addEventListener('click', (ev) => {
        ev.stopPropagation()
        onSelectRef.current?.(i)
      })
      return new Marker({ element: node, anchor: 'bottom' }).setLngLat([c.lng, c.lat]).addTo(m)
    })
    if (pin) next.push(new Marker({ element: el('dm-pin', '<i></i>'), anchor: 'bottom' }).setLngLat(pin).addTo(m))
    markers.current = next

    const pts: [number, number][] = [[station.lng, station.lat], ...candidates.map((c): [number, number] => [c.lng, c.lat]), ...(pin ? [pin] : [])]
    if (pts.length > 1) {
      const lngs = pts.map((p) => p[0])
      const lats = pts.map((p) => p[1])
      m.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 50, maxZoom: 15.5, duration: 400 })
    }
  }, [candidates, selected, pin, station])

  return <div ref={holder} className="dropmap" />
}
