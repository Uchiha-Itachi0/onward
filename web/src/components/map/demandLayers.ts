import { Popup, type GeoJSONSource, type Map as MlMap } from 'maplibre-gl'
import type { LngLat, Network } from '@onward/shared'
import { emptyCollection, hexCollection, metroLines, metroStations, type DemandHex } from './demandData'

/** Source and layer ids for the planning map, drawn bottom → top in this order. */
const SRC = { hexes: 'demand-hexes', lines: 'metro-lines', stations: 'metro-stations', feeder: 'feeder-bus' } as const
const LAYER = {
  hexes: 'demand-hexes',
  hexEdges: 'demand-hexes-edge',
  lineCasing: 'metro-lines-casing',
  lines: 'metro-lines',
  stations: 'metro-stations',
  feeder: 'feeder-bus',
} as const

const HEX_OPACITY = 0.8
const LINE_WIDTH = 4.5
const CASING_WIDTH = 8.5
const FEEDER_COLOR = '#903373'
const FEEDER_WIDTH = 4.5
const CLOSED_STATION_OPACITY = 0.45

const ROUND_LINE = { 'line-cap': 'round', 'line-join': 'round' } as const

/** Adds every source and layer once, with empty demand data; refreshes only swap the data. */
export function initDemandLayers(map: MlMap, network: Network): void {
  map.addSource(SRC.hexes, { type: 'geojson', data: emptyCollection() })
  map.addSource(SRC.lines, { type: 'geojson', data: metroLines(network) })
  map.addSource(SRC.stations, { type: 'geojson', data: metroStations(network) })
  map.addSource(SRC.feeder, { type: 'geojson', data: emptyCollection() })

  map.addLayer({ id: LAYER.hexes, type: 'fill', source: SRC.hexes, paint: { 'fill-color': ['get', 'color'], 'fill-opacity': HEX_OPACITY } })
  map.addLayer({ id: LAYER.hexEdges, type: 'line', source: SRC.hexes, paint: { 'line-color': '#ffffff', 'line-width': 1.2, 'line-opacity': 0.9 } })
  map.addLayer({ id: LAYER.lineCasing, type: 'line', source: SRC.lines, paint: { 'line-color': '#ffffff', 'line-width': CASING_WIDTH }, layout: ROUND_LINE })
  map.addLayer({ id: LAYER.lines, type: 'line', source: SRC.lines, paint: { 'line-color': ['get', 'color'], 'line-width': LINE_WIDTH }, layout: ROUND_LINE })
  map.addLayer({
    id: LAYER.stations,
    type: 'circle',
    source: SRC.stations,
    paint: {
      'circle-radius': ['case', ['get', 'open'], 4.5, 3.5],
      'circle-color': '#ffffff',
      'circle-stroke-color': ['get', 'color'],
      'circle-stroke-width': 2.5,
      'circle-opacity': ['case', ['get', 'open'], 1, CLOSED_STATION_OPACITY],
      'circle-stroke-opacity': ['case', ['get', 'open'], 1, CLOSED_STATION_OPACITY],
    },
  })
  map.addLayer({
    id: LAYER.feeder,
    type: 'line',
    source: SRC.feeder,
    paint: { 'line-color': FEEDER_COLOR, 'line-width': FEEDER_WIDTH, 'line-dasharray': [1.2, 1.4] },
    layout: { 'line-cap': 'round' },
  })
  bindTooltips(map)
}

export function setHexes(map: MlMap, hexes: readonly DemandHex[]): void {
  map.getSource<GeoJSONSource>(SRC.hexes)?.setData(hexCollection(hexes))
}

/** Draws (or clears, with null) the proposed feeder-bus line. */
export function setFeeder(map: MlMap, coords: LngLat[] | null): void {
  const data = coords
    ? { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: coords } }
    : emptyCollection()
  map.getSource<GeoJSONSource>(SRC.feeder)?.setData(data)
}

export function setFeederVisible(map: MlMap, visible: boolean): void {
  if (map.getLayer(LAYER.feeder)) map.setLayoutProperty(LAYER.feeder, 'visibility', visible ? 'visible' : 'none')
}

function bindTooltips(map: MlMap): void {
  const popup = new Popup({ closeButton: false, closeOnClick: false, className: 'cm-tip', offset: 10 })
  const hide = () => {
    map.getCanvas().style.cursor = ''
    popup.remove()
  }
  map.on('mousemove', LAYER.hexes, (e) => {
    const riders = Number(e.features?.[0]?.properties?.riders ?? 0)
    map.getCanvas().style.cursor = 'pointer'
    popup.setLngLat(e.lngLat).setText(`~${riders} rider${riders === 1 ? '' : 's'}`).addTo(map)
  })
  map.on('mousemove', LAYER.stations, (e) => {
    const props = e.features?.[0]?.properties
    if (!props) return
    map.getCanvas().style.cursor = 'pointer'
    popup.setLngLat(e.lngLat).setText(props.open ? String(props.name) : `${props.name} (opening soon)`).addTo(map)
  })
  map.on('mouseleave', LAYER.hexes, hide)
  map.on('mouseleave', LAYER.stations, hide)
}
