import type { OpsSummary } from '@onward/shared'
import { AUTO_CAPACITY } from '@onward/shared'
import { formatCount } from './format'
import './kpis.css'

interface OpsKpisProps {
  kpis: OpsSummary['kpis'] | null
}

type Kpis = OpsSummary['kpis']

const PLACEHOLDER = '—'
const PERCENT = 100

/** Two rows: the headline numbers, then the service mix (return trips, women-only, real riders). */
export function OpsKpis({ kpis }: OpsKpisProps) {
  return (
    <div className="kpi-rows" aria-busy={kpis === null}>
      <section className="kpis" aria-label="Headline numbers, last 24 hours">
        <Kpi
          label="Riders saved · vs solo autos, last 24 h"
          value={kpis ? `₹${formatCount(kpis.rupeesSaved)}` : PLACEHOLDER}
          delta={kpis ? `Sharing instead of ${formatCount(kpis.riders)} solo meter rides` : 'Loading…'}
        />
        <Kpi
          label="Shared-auto rides · last 24 h"
          value={kpis ? formatCount(kpis.rides) : PLACEHOLDER}
          delta={kpis ? `${formatCount(kpis.autosDispatched)} autos dispatched${kpis.walkUps > 0 ? ` · ${formatCount(kpis.walkUps)} walk-ups without the app` : ''}` : 'Loading…'}
        />
        <Kpi label="Riders carried" value={kpis ? formatCount(kpis.riders) : PLACEHOLDER} delta={kpis && kpis.helpRiders > 0 ? `${formatCount(kpis.helpRiders)} needed help boarding` : 'Pre-booked, to and from the metro'} />
        <Kpi
          label="Riders per auto"
          value={kpis && kpis.rides > 0 ? kpis.avgPool.toFixed(1) : PLACEHOLDER}
          suffix={`/ ${AUTO_CAPACITY}`}
          delta="Average riders sharing each auto"
          good={kpis !== null && kpis.avgPool >= AUTO_CAPACITY / 2}
        />
      </section>
      <section className="kpis-minor" aria-label="Service mix, last 24 hours">
        <MinorKpi tone="aqua" label="Return trips" value={kpis ? formatCount(kpis.returnTrips) : PLACEHOLDER} note={shareOf(kpis, kpis?.returnTrips, 'home → metro')} />
        <MinorKpi
          tone="purple"
          label="Women-only rides"
          value={kpis ? formatCount(kpis.womenOnlyRides) : PLACEHOLDER}
          note={shareOf(kpis, kpis?.womenOnlyRides, 'shared with women only')}
        />
        <MinorKpi tone="navy" label="Real riders" value={kpis ? formatCount(kpis.realRiders) : PLACEHOLDER} note={realNote(kpis)} />
        <MinorKpi tone="pink" label="Rider rating" value={kpis ? ratingValue(kpis) : PLACEHOLDER} note={ratingNote(kpis)} />
      </section>
    </div>
  )
}

function shareOf(kpis: Kpis | null, part: number | undefined, what: string): string {
  if (!kpis || part === undefined || kpis.riders === 0) return what
  return `${Math.round((part / kpis.riders) * PERCENT)}% of riders · ${what}`
}

function ratingValue(kpis: Kpis): string {
  const n = kpis.ratingsUp + kpis.ratingsDown
  return n === 0 ? '–' : `${Math.round((kpis.ratingsUp / n) * PERCENT)}%`
}

function ratingNote(kpis: Kpis | null): string {
  const n = kpis ? kpis.ratingsUp + kpis.ratingsDown : 0
  return n === 0 ? 'Thumbs up after the ride' : `thumbs up · ${formatCount(n)} ratings`
}

function realNote(kpis: Kpis | null): string {
  if (!kpis || kpis.riders === 0) return 'Booked through the rider app'
  if (kpis.realRiders === kpis.riders) return 'All booked through the rider app'
  return `${Math.round((kpis.realRiders / kpis.riders) * PERCENT)}% of riders · the rest are simulated`
}

interface KpiProps {
  label: string
  value: string
  suffix?: string
  delta: string
  good?: boolean
}

function Kpi({ label, value, suffix, delta, good }: KpiProps) {
  return (
    <div className="kpi">
      <span className="kpi__label">{label}</span>
      <span className="kpi__value">
        {value}
        {suffix && <small>{suffix}</small>}
      </span>
      <span className={`kpi__delta ${good ? 'is-good' : ''}`}>{delta}</span>
    </div>
  )
}

interface MinorKpiProps {
  tone: 'aqua' | 'purple' | 'navy' | 'pink'
  label: string
  value: string
  note: string
}

function MinorKpi({ tone, label, value, note }: MinorKpiProps) {
  return (
    <div className={`kpi-minor kpi-minor--${tone}`}>
      <span className="kpi-minor__value">{value}</span>
      <span className="kpi-minor__text">
        <strong>{label}</strong>
        <small>{note}</small>
      </span>
    </div>
  )
}
