import type { PoolView } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { formatIst } from './serverTime'
import './board-extras.css'

/** Small additions to the exit board: the sound toggle, the women-only tag and return pickups. */

const RETURNS_MAX = 3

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

function MutedIcon() {
  return (
    <svg viewBox="0 0 24 24" width={26} height={26} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5h4l5-4v13l-5-4H4zM17 9.5l5 5M22 9.5l-5 5" />
    </svg>
  )
}

interface SoundToggleProps {
  embed: boolean
  enabled: boolean
  speaking: boolean
  onToggle: () => void
}

/** Browsers only play sound after a click, so announcements start with this button. */
export function SoundToggle({ embed, enabled, speaking, onToggle }: SoundToggleProps) {
  if (embed) {
    return (
      <span className="b-sound b-sound--muted" role="img" aria-label="Announcements muted" title="Announcements muted">
        <MutedIcon />
      </span>
    )
  }
  return (
    <button type="button" className={`b-sound ${enabled ? 'is-on' : ''} ${speaking ? 'is-speaking' : ''}`} onClick={onToggle} aria-pressed={enabled}>
      {enabled ? <Icon name="speaker" size={24} /> : <MutedIcon />}
      <span>
        {enabled ? 'Announcements on' : 'Turn on announcements'}
        <small lang="mr">{enabled ? 'घोषणा सुरू' : 'घोषणा सुरू करा'}</small>
      </span>
    </button>
  )
}

/** Return trips (home → metro): autos leave the stand to fetch riders, so no bay. */
export function ReturnPickups({ pools }: { pools: readonly PoolView[] }) {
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
              <span className="b-returns__area">{pool.label}</span>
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
