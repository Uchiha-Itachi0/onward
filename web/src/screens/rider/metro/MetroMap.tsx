import { useMemo } from 'react'
import { PUNE_METRO, type Station } from '@onward/shared'

/**
 * The whole Pune Metro network, drawn from real station coordinates (equirectangular
 * projection is accurate at city scale). Tap a station to choose it.
 */
const W = 1000
const H = 640
const PAD = 40
const LABEL_ALWAYS = new Set(['maan', 'district-court', 'pcmc', 'swargate', 'vanaz', 'ramwadi', 'hinjawadi-phase-1'])

interface Props {
  from: string | null
  to: string | null
  onPick: (station: Station) => void
  highlight?: string[]
}

export function MetroMap({ from, to, onPick, highlight = [] }: Props) {
  const project = useMemo(() => {
    const pts = PUNE_METRO.lines.flatMap((l) => l.stations)
    const lngs = pts.map((s) => s.lng)
    const lats = pts.map((s) => s.lat)
    const [minLng, maxLng, minLat, maxLat] = [Math.min(...lngs), Math.max(...lngs), Math.min(...lats), Math.max(...lats)]
    const kx = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180)
    const sx = (W - PAD * 2) / ((maxLng - minLng) * kx)
    const sy = (H - PAD * 2) / (maxLat - minLat)
    const s = Math.min(sx, sy)
    const offX = (W - (maxLng - minLng) * kx * s) / 2
    const offY = (H - (maxLat - minLat) * s) / 2
    return (st: Station) => ({ x: offX + (st.lng - minLng) * kx * s, y: offY + (maxLat - st.lat) * s })
  }, [])

  const hot = new Set([from, to, ...highlight].filter(Boolean))
  const seen = new Set<string>()

  return (
    <svg className="metro-map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Pune Metro network map">
      <defs>
        <pattern id="mm-dots" width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="1.3" fill="var(--mist-3)" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="url(#mm-dots)" />
      {PUNE_METRO.lines.map((line) => (
        <g key={line.id}>
          <polyline points={line.stations.map((s) => Object.values(project(s)).join(',')).join(' ')} fill="none" stroke="#fff" strokeWidth="24" strokeLinejoin="round" strokeLinecap="round" />
          <polyline points={line.stations.map((s) => Object.values(project(s)).join(',')).join(' ')} fill="none" stroke={line.color} strokeWidth="14" strokeLinejoin="round" strokeLinecap="round" />
        </g>
      ))}
      {PUNE_METRO.lines.flatMap((line) =>
        line.stations.map((st) => {
          if (seen.has(st.id)) return null
          seen.add(st.id)
          const p = project(st)
          const isFrom = st.id === from
          const isTo = st.id === to
          const interchange = st.interchange.length > 0
          const showLabel = LABEL_ALWAYS.has(st.id) || hot.has(st.id)
          return (
            <g
              key={st.id}
              className={`mm-st ${st.open ? '' : 'is-closed'} ${isFrom ? 'is-from' : ''} ${isTo ? 'is-to' : ''}`}
              transform={`translate(${p.x} ${p.y})`}
              onClick={() => st.open && onPick(st)}
              role="button"
              aria-label={`${st.name}${st.open ? '' : ' (not open yet)'}`}
              tabIndex={st.open ? 0 : -1}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && st.open && onPick(st)}
            >
              <circle r="28" fill="transparent" />
              {(isFrom || isTo) && <circle r="26" className="mm-halo" />}
              <circle r={interchange ? 14 : 9} fill="#fff" stroke={interchange ? 'var(--navy)' : line.color} strokeWidth={interchange ? 6 : 5} strokeDasharray={st.open ? undefined : '3 3'} />
              {(isFrom || isTo) && (
                <text y="-36" textAnchor="middle" className="mm-tag">
                  {isFrom ? 'FROM' : 'TO'}
                </text>
              )}
              {showLabel && (
                <text x={p.x > W * 0.78 ? -20 : 20} y="8" textAnchor={p.x > W * 0.78 ? 'end' : 'start'} className="mm-label">
                  {st.name}
                </text>
              )}
            </g>
          )
        }),
      )}
    </svg>
  )
}
