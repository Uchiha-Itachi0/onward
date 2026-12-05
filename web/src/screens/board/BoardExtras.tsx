import type { PoolView } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { formatIst } from './serverTime'
import { boardAreaLabel } from './stations'
import './board-extras.css'

/** Small additions to the exit board: the women-only and help tags, and return pickups. */

/** Rows that fit above the "Talk to the board" button. */
const RETURNS_MAX = 2

export function WomenTag({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`b-women ${compact ? 'b-women--compact' : ''}`}>
      Women only
      {!compact && <small lang="mr">फक्त महिला</small>}
    </span>
  )
}

/** A rider in this pool needs help boarding: front bay, room in the auto, longer at the bay. */
export function HelpTag({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`b-help ${compact ? 'b-help--compact' : ''}`}>
      Help boarding
      {!compact && <small lang="mr">मदत हवी</small>}
    </span>
  )
}

/** Return trips (home → metro): autos leave the stand to fetch riders, so no bay. */
export function ReturnPickups({ pools, stationId }: { pools: readonly PoolView[]; stationId: string }) {
  const shown = pools.slice(0, RETURNS_MAX)
  const more = pools.length - shown.length
  return (
    <section className="b-returns" aria-label="Return pickups">
      <div className="b-returns__title">
        Return pickups <small lang="mr">परतीचे पिकअप</small>
      </div>
      <ul className="b-returns__list">
        {shown.map((pool) => (
          <li key={pool.id} className="b-returns__item">
            <div className="b-returns__main">
              <span className="b-returns__area" title={pool.label}>
                {boardAreaLabel(pool.label, stationId)}
              </span>
              <span className="b-returns__meta">
                <Icon name="users" size={16} />
                {pool.riders.length} · by <span className="mono">{formatIst(pool.meetAt)}</span>
                {pool.womenOnly && <WomenTag compact />}
              </span>
            </div>
            {pool.driver ? <span className="b-returns__plate mono">{pool.driver.plate}</span> : <span className="b-returns__wait">Finding auto</span>}
          </li>
        ))}
        {more > 0 && <li className="b-returns__more">+{more} more</li>}
      </ul>
    </section>
  )
}
