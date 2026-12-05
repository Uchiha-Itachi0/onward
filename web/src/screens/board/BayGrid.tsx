import { type BoardView, type PoolView } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { Plate, SeatDots } from '../../components/ui'
import { HelpTag, WomenTag } from './BoardExtras'
import { formatIst } from './serverTime'
import { boardAreaLabel } from './stations'

const BAY_COUNT = 6
const FILLING_MAX = 3

type BayState = 'waiting' | 'boarding'

const STATE_LABEL: Record<BayState, { en: string; mr: string; icon: 'clock' | 'users' }> = {
  waiting: { en: 'Metro due', mr: 'मेट्रोची वाट', icon: 'clock' },
  boarding: { en: 'Board now', mr: 'बसा', icon: 'users' },
}

const bayStateOf = (pool: PoolView): BayState => (pool.status === 'boarding' ? 'boarding' : 'waiting')

/** Exit pools still gathering riders. Return trips never take a bay and are listed by the queue. */
const isFilling = (pool: PoolView): boolean =>
  pool.direction === 'from_metro' && pool.bay === null && (pool.status === 'forming' || pool.status === 'offered')

export function BayGrid({ board }: { board: BoardView }) {
  const byBay = new Map(board.pools.filter((p) => p.bay !== null).map((p) => [p.bay as number, p]))
  const filling = board.pools.filter(isFilling)
  const nextAt = board.nextTrains[0]?.at ?? null

  return (
    <section className="b-bays">
      <div className="b-section-title">
        Bays <small lang="mr">बे · तुमची रिक्षा इथे थांबते</small>
      </div>
      <div className="b-bays__grid">
        {Array.from({ length: BAY_COUNT }, (_, i) => {
          const pool = byBay.get(i + 1)
          return pool ? <BayCard key={pool.id} n={i + 1} pool={pool} stationId={board.stationId} /> : <EmptyBay key={`empty-${i}`} n={i + 1} nextAt={nextAt} />
        })}
      </div>
      <FillingNow pools={filling} stationId={board.stationId} />
    </section>
  )
}

function BayCard({ n, pool, stationId }: { n: number; pool: PoolView; stationId: string }) {
  const state = bayStateOf(pool)
  const riders = pool.riders.length
  const free = Math.max(0, pool.capacity - riders)
  const label = STATE_LABEL[state]
  return (
    <article className={`b-bay b-bay--${state}`}>
      <div className="b-bay__num">{n}</div>
      <div className="b-bay__info">
        <div className="b-bay__zone" title={pool.label}>
          {boardAreaLabel(pool.label, stationId)}
        </div>
        <div className="b-bay__zone-mr" lang="mr">
          मेट्रो {formatIst(pool.arriveAt)} · {riders} प्रवासी
        </div>
        <div className="b-bay__row">
          <SeatDots filled={Math.min(riders, pool.capacity)} total={pool.capacity} size={24} />
          {free > 0 && !pool.womenOnly && !pool.needsHelp && <span className="b-bay__free">+{free} walk-up</span>}
          {pool.womenOnly && <WomenTag compact />}
          {pool.needsHelp && <HelpTag compact />}
        </div>
      </div>
      <div className="b-bay__foot">
        {pool.driver ? <Plate plate={pool.driver.plate} size="lg" /> : <span />}
        <span className={`b-pill b-pill--${state}`}>
          <Icon name={label.icon} size={18} stroke={2.5} />
          {label.en}
          <small lang="mr">{label.mr}</small>
        </span>
      </div>
    </article>
  )
}

function EmptyBay({ n, nextAt }: { n: number; nextAt: string | null }) {
  return (
    <article className="b-bay b-bay--empty">
      <div className="b-bay__num">{n}</div>
      <div className="b-bay__info">
        <div className="b-bay__zone">Free bay</div>
        <div className="b-bay__zone-mr">{nextAt ? `Next metro ${nextAt}` : 'मोकळा बे'}</div>
      </div>
    </article>
  )
}

function FillingNow({ pools, stationId }: { pools: PoolView[]; stationId: string }) {
  const shown = pools.slice(0, FILLING_MAX)
  const more = pools.length - shown.length
  return (
    <div className="b-filling">
      <div className="b-filling__title">
        Filling now
        <small lang="mr">भरत आहे</small>
      </div>
      {shown.length === 0 ? (
        <span className="b-filling__empty">No riders waiting yet</span>
      ) : (
        <ul className="b-filling__list">
          {shown.map((pool) => (
            <li key={pool.id}>
              <span className="b-filling__top">
                <span className="b-filling__area" title={pool.label}>
                  {boardAreaLabel(pool.label, stationId)}
                </span>
                {pool.womenOnly && <WomenTag compact />}
                {pool.needsHelp && <HelpTag compact />}
              </span>
              <span className="b-filling__meta">
                <SeatDots filled={Math.min(pool.riders.length, pool.capacity)} total={pool.capacity} size={14} />
                <span className="mono">metro {formatIst(pool.arriveAt)}</span>
              </span>
            </li>
          ))}
          {more > 0 && <li className="b-filling__more">+{more}</li>}
        </ul>
      )}
    </div>
  )
}
