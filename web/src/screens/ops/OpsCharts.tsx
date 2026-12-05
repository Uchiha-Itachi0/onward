import { useState } from 'react'
import { formatHour } from './format'
import { OTHER_AREAS, type HourBucket, type Series } from './series'

const FIRST_HOUR = 6
const LAST_HOUR = 23
const LABEL_EVERY_HOURS = 3

const valueOf = (bucket: HourBucket, s: Series, series: readonly Series[]): number =>
  s.id === OTHER_AREAS
    ? Object.entries(bucket.byArea).reduce((n, [label, v]) => (series.some((x) => x.id === label && x.id !== OTHER_AREAS) ? n : n + v), 0)
    : (bucket.byArea[s.id] ?? 0)
const totalOf = (bucket: HourBucket): number => Object.values(bucket.byArea).reduce((n, v) => n + v, 0)

/** Rounds an axis maximum up to 1, 2 or 5 × a power of ten. */
function niceMax(value: number): number {
  if (value <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 5, 10].find((m) => m * power >= value) ?? 10
  return step * power
}

/* ---------- Hourly stacked bars ---------- */

const CH = { w: 720, h: 260, left: 40, bottom: 28, top: 12, gap: 2 }

interface HourlyChartProps {
  hourly: readonly HourBucket[]
  series: readonly Series[]
}

export function HourlyChart({ hourly, series }: HourlyChartProps) {
  const [hover, setHover] = useState<number | null>(null)
  const hours = hourly.filter((b) => b.hour >= FIRST_HOUR && b.hour <= LAST_HOUR)
  const peak = Math.max(0, ...hours.map(totalOf))
  if (peak === 0) return <p className="ops-empty">No pre-booked rides in the last 24 h yet. Bars appear as riders book.</p>

  const max = niceMax(peak)
  const plotH = CH.h - CH.top - CH.bottom
  const slot = (CH.w - CH.left) / hours.length
  const barW = slot * 0.62
  const y = (v: number) => (v / max) * plotH
  const ticks = [0, max / 2, max]

  return (
    <div className="hourly">
      <svg viewBox={`0 0 ${CH.w} ${CH.h}`} role="img" aria-label="Pre-booked riders per hour by drop-off area">
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={CH.left} x2={CH.w} y1={CH.top + plotH - y(tick)} y2={CH.top + plotH - y(tick)} className="grid" />
            <text x={CH.left - 8} y={CH.top + plotH - y(tick) + 4} className="axis" textAnchor="end">
              {Number.isInteger(tick) ? tick : tick.toFixed(1)}
            </text>
          </g>
        ))}
        {hours.map((bucket, i) => {
          const x = CH.left + i * slot + (slot - barW) / 2
          const values = series.map((s) => valueOf(bucket, s, series))
          const lastNonZero = values.reduce((last, v, si) => (v > 0 ? si : last), -1)
          const stacks = values.map((v, si) => ({ v, base: values.slice(0, si).reduce((a, b) => a + b, 0), s: series[si], si }))
          return (
            <g key={bucket.hour} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className={hover !== null && hover !== i ? 'dim' : ''}>
              <rect x={CH.left + i * slot} y={CH.top} width={slot} height={plotH} fill="transparent" />
              {stacks
                .filter((st) => st.v > 0)
                .map(({ v, base, s, si }) => {
                  const isTop = si === lastNonZero
                  const h = Math.max(0, y(v) - (isTop ? 0 : CH.gap))
                  const top = CH.top + plotH - y(base) - y(v)
                  return isTop ? (
                    <path key={s.id} d={roundedTop(x, top, barW, h, 4)} fill={s.color} />
                  ) : (
                    <rect key={s.id} x={x} y={top} width={barW} height={h} fill={s.color} />
                  )
                })}
              {bucket.hour % LABEL_EVERY_HOURS === 0 && (
                <text x={x + barW / 2} y={CH.h - 8} className="axis" textAnchor="middle">
                  {formatHour(bucket.hour)}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      {hover !== null && hours[hover] && (
        <HourTooltip bucket={hours[hover]} series={series} leftPct={((CH.left + (hover + 0.5) * slot) / CH.w) * 100} />
      )}
    </div>
  )
}

function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`
}

interface HourTooltipProps {
  bucket: HourBucket
  series: readonly Series[]
  leftPct: number
}

function HourTooltip({ bucket, series, leftPct }: HourTooltipProps) {
  return (
    <div className="tip" style={{ left: `${leftPct}%` }}>
      <div className="tip__title mono">
        {formatHour(bucket.hour)}–{formatHour(bucket.hour + 1)}
      </div>
      {[...series].reverse().map((s) => (
        <div className="tip__row" key={s.id}>
          <span className="tip__swatch" style={{ background: s.color }} />
          <span>{s.label}</span>
          <strong className="mono">{valueOf(bucket, s, series)}</strong>
        </div>
      ))}
      <div className="tip__row tip__total">
        <span />
        <span>Total</span>
        <strong className="mono">{totalOf(bucket)}</strong>
      </div>
    </div>
  )
}

export function SeriesLegend({ series }: { series: readonly Series[] }) {
  return (
    <ul className="legend">
      {series.map((s) => (
        <li key={s.id}>
          <i style={{ background: s.color }} />
          {s.label}
        </li>
      ))}
    </ul>
  )
}
