import type { BoardView, DriverView, PoolView } from '@onward/shared'
import { lineColor } from '../board/stations'
import type { DriverIdentity } from '../../lib/identity'
import type { DriverCopy } from './copy'
import { PermitCard } from './PermitCard'

const QUEUE_DOTS = 6
const DEMAND_ROWS = 4

interface QueueViewProps {
  t: DriverCopy
  driver: DriverView
  board: BoardView | null
  dim: boolean
  busy: boolean
  today: { rides: number; rupees: number }
  onLeave: () => void
  auth: DriverIdentity
  onDriver: (d: DriverView) => void
}

interface AreaDemand {
  label: string
  riders: number
}

/** Riders still waiting for an auto, summed by drop area. */
function demandByArea(pools: readonly PoolView[]): AreaDemand[] {
  const waiting = pools.filter((p) => p.driver === null)
  const totals = waiting.reduce<Record<string, number>>((acc, p) => ({ ...acc, [p.label]: (acc[p.label] ?? 0) + p.riders.length }), {})
  return Object.entries(totals)
    .map(([label, riders]) => ({ label, riders }))
    .filter((d) => d.riders > 0)
    .toSorted((a, b) => b.riders - a.riders)
    .slice(0, DEMAND_ROWS)
}

export function QueueView({ t, driver, board, dim, busy, today, onLeave, auth, onDriver }: QueueViewProps) {
  const position = driver.position
  const inLine = driver.status === 'queued' || driver.status === 'offered'
  return (
    <section className={`d-queue ${dim ? 'is-dim' : ''}`} aria-hidden={dim}>
      <div className="d-queue__label">{t.yourPlace}</div>
      <div className="d-queue__num" aria-live="polite">
        <span className="d-queue__hash">#</span>
        {position ?? '–'}
      </div>
      <div className="d-queue__ahead">{position !== null ? t.ahead(position - 1) : t.outOfQueue}</div>
      <QueueDots driver={driver} queue={board?.queue ?? []} />
      {today.rides > 0 && <div className="d-queue__today mono">{t.today(today.rides, today.rupees)}</div>}
      <NextTrain t={t} board={board} />
      <PermitCard t={t} driver={driver} auth={auth} onDriver={onDriver} />
      {inLine && (
        <button className="d-btn d-btn--ghost d-queue__leave" onClick={onLeave} disabled={busy}>
          {t.leave}
        </button>
      )}
    </section>
  )
}

function QueueDots({ driver, queue }: { driver: DriverView; queue: readonly DriverView[] }) {
  const mine = driver.position ?? 0
  // Slide the window so the driver's own dot is always visible, even far back in line.
  const offset = Math.max(0, mine - QUEUE_DOTS)
  return (
    <div className="d-queue__line" aria-hidden="true">
      {Array.from({ length: QUEUE_DOTS }, (_, i) => {
        const pos = offset + i + 1
        const cls = pos === mine ? 'is-you' : pos < mine ? 'is-ahead' : pos <= queue.length ? 'is-behind' : ''
        return <span key={pos} className={cls} />
      })}
    </div>
  )
}

function NextTrain({ t, board }: { t: DriverCopy; board: BoardView | null }) {
  if (!board) return <div className="d-train d-train--loading" />
  const next = board.nextTrains[0]
  const demand = demandByArea(board.pools)
  const max = Math.max(1, ...demand.map((d) => d.riders))
  return (
    <div className="d-train">
      <div className="d-train__head">
        <span className="d-line-dot" style={next ? { borderColor: lineColor(next.lineId) } : undefined} />
        <span>{next ? t.nextMetro : t.noTrains}</span>
        {next && (
          <>
            <strong className="mono">{next.at}</strong>
            <span className="d-train__eta mono" style={{ background: lineColor(next.lineId) }}>
              {t.minutes(next.minutes)}
            </span>
            {next.lateMin > 0 && <span className="d-late-chip mono">+{next.lateMin}</span>}
          </>
        )}
      </div>
      <div className="d-train__sub">{t.demand}</div>
      {demand.length === 0 ? (
        <p className="d-train__empty">{t.noDemand}</p>
      ) : (
        <ul className="d-demand">
          {demand.map(({ label, riders }) => (
            <li key={label}>
              <span>{label}</span>
              <span className="d-demand__bar">
                <span style={{ width: `${(riders / max) * 100}%` }} />
              </span>
              <span className="mono">{riders}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
