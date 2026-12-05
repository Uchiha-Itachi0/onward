import { useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Logo } from '../../components/ui'
import { DemandMap } from '../../components/map/DemandMap'
import { setHashParam, useRoute } from '../../lib/route'
import { AreasTable } from './AreasTable'
import { ControlRoom } from './ControlRoom'
import { GeminiCard } from './GeminiCard'
import { HourlyChart, SeriesLegend } from './OpsCharts'
import { seriesOf } from './series'
import { OpsKpis } from './OpsKpis'
import { StationPicker } from './StationPicker'
import { formatClock } from './format'
import { resolveStation } from './stations'
import { OPS_REFRESH_MS, useOpsSummary } from './useOpsSummary'
import './ops.css'
import './dashboard.css'

const NAV = ['Overview', 'Stations', 'Feeder planner', 'Auto stands', 'Privacy']
const STATION_PARAM = 'station'

export function OpsDashboard() {
  const { params, embed } = useRoute()
  const station = resolveStation(params.get(STATION_PARAM))
  const { summary, error } = useOpsSummary(station.id)
  const [showFeeder, setShowFeeder] = useState(true)
  const series = useMemo(() => (summary ? seriesOf(summary.hourly) : []), [summary])
  const hasSimulated = summary !== null && summary.kpis.realRiders < summary.kpis.riders

  return (
    <div className="ops">
      <aside className="ops-nav">
        <Logo size={34} tone="dark" />
        <nav>
          {NAV.map((item, i) => (
            <a key={item} href={`#/ops?${STATION_PARAM}=${station.id}`} className={i === 0 ? 'is-on' : ''}>
              {item}
            </a>
          ))}
        </nav>
        <div className="ops-nav__privacy">
          <Icon name="pin" size={16} />
          <span>Area-level only. No home or office addresses are stored, and riders opt in.</span>
        </div>
        {!embed && (
          <a className="ops-nav__back" href="#/">
            ← Onward home
          </a>
        )}
      </aside>

      <main className="ops-main">
        <header className="ops-head">
          <div>
            <p className="ops-head__eyebrow">Last-mile demand · for Metro &amp; feeder planning</p>
            <h1>
              Where riders go after <em>{station.name}</em>
            </h1>
          </div>
          <div className="ops-head__tools">
            <StationPicker value={station} onChange={(id) => setHashParam(STATION_PARAM, id)} />
            <LiveStatus generatedAt={summary?.generatedAt ?? null} error={error} />
          </div>
        </header>

        {hasSimulated && (
          <p className="ops-note">
            <Icon name="users" size={16} /> Includes simulated riders: the server simulates demand so the dashboard has something to plan with.
          </p>
        )}

        <OpsKpis kpis={summary?.kpis ?? null} />

        <section className="ops-grid">
          <article className="panel panel--map">
            <div className="panel__head">
              <h2>Where riders get off the auto</h2>
              <span className="panel__note">H3 hexagons · last 24 h · OpenStreetMap</span>
              <label className="toggle">
                <input type="checkbox" checked={showFeeder} onChange={(e) => setShowFeeder(e.target.checked)} disabled={!summary?.topArea} />
                <span />
                Proposed feeder bus
              </label>
            </div>
            <DemandMap station={station} summary={summary} showFeeder={showFeeder} className="ops-map" />
          </article>

          <GeminiCard
            stationId={station.id}
            stationName={station.name}
            summary={summary}
            showFeeder={showFeeder}
            onToggleFeeder={() => setShowFeeder((v) => !v)}
          />

          <article className="panel panel--hourly">
            <div className="panel__head">
              <h2>Pre-booked riders by hour</h2>
              <SeriesLegend series={series} />
            </div>
            {summary ? <HourlyChart hourly={summary.hourly} series={series} /> : <p className="ops-empty">Loading…</p>}
          </article>

          <article className="panel panel--table">
            <div className="panel__head">
              <h2>Drop-off areas</h2>
              <span className="panel__note">Last 24 h</span>
            </div>
            <AreasTable areas={summary?.areas ?? null} series={series} />
          </article>
        </section>

        <ControlRoom stationId={station.id} stationName={station.name} summary={summary} />
      </main>
    </div>
  )
}

interface LiveStatusProps {
  generatedAt: string | null
  error: string | null
}

function LiveStatus({ generatedAt, error }: LiveStatusProps) {
  if (error) {
    return (
      <span className="ops-live is-error" role="status" title={`Retrying every ${OPS_REFRESH_MS / 1000} s`}>
        <i /> {generatedAt ? `Stale since ${formatClock(generatedAt)} · ${error}` : error}
      </span>
    )
  }
  return (
    <span className="ops-live" role="status" title={`Refreshes every ${OPS_REFRESH_MS / 1000} s`}>
      <i /> {generatedAt ? `Live · updated ${formatClock(generatedAt)}` : 'Connecting…'}
    </span>
  )
}
