import type { DriverView, PoolView } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { ReturnPickups } from './BoardExtras'
import { firstName } from './stations'

/** Rows that fit above the "Talk to the board" button. */
const QUEUE_MAX = 5
/** Return pickups share the column, so the queue list gives up a few rows. */
const QUEUE_MAX_WITH_RETURNS = 2

type QueueTag = { kind: 'next' | 'offered' | 'waiting'; en: string }

function tagFor(driver: DriverView, isNext: boolean): QueueTag {
  if (driver.status === 'offered') return { kind: 'offered', en: 'Offered' }
  if (isNext) return { kind: 'next', en: 'Next' }
  return { kind: 'waiting', en: 'In line' }
}

interface QueuePanelProps {
  queue: DriverView[]
  returns: readonly PoolView[]
  stationId: string
}

export function QueuePanel({ queue, returns, stationId }: QueuePanelProps) {
  const shown = queue.slice(0, returns.length > 0 ? QUEUE_MAX_WITH_RETURNS : QUEUE_MAX)
  const more = queue.length - shown.length
  const nextId = queue.find((d) => d.status === 'queued')?.id ?? null

  return (
    <aside className="b-queue">
      <div className="b-section-title">
        Auto queue <small lang="mr">रिक्षा रांग</small>
      </div>
      <p className="b-queue__rule">
        <span>First in line gets the next ride</span>
        <small lang="mr">पहिली रिक्षा, पहिलं भाडं</small>
      </p>
      {shown.length === 0 ? (
        <p className="b-queue__empty">
          No autos in line
          <small lang="mr">रांगेत रिक्षा नाही</small>
        </p>
      ) : (
        <ol className="b-queue__list">
          {shown.map((driver, i) => {
            const tag = tagFor(driver, driver.id === nextId)
            return (
              <li key={driver.id} className={`b-queue__item b-queue__item--${tag.kind}`}>
                <span className="b-queue__pos mono">{driver.position ?? i + 1}</span>
                <div className="b-queue__who">
                  <span className="mono">{driver.plate}</span>
                  <small>{firstName(driver.name)}</small>
                </div>
                <span className={`b-queue__tag b-queue__tag--${tag.kind}`}>{tag.en}</span>
              </li>
            )
          })}
          {more > 0 && <li className="b-queue__more">+{more} more in line</li>}
        </ol>
      )}
      {returns.length > 0 && <ReturnPickups pools={returns} stationId={stationId} />}
      <div className="b-queue__join">
        <Icon name="qr" size={26} />
        <span>
          Drivers: scan the pole QR to join
          <small lang="mr">रांगेत येण्यासाठी पोलवरचा QR स्कॅन करा</small>
        </span>
      </div>
    </aside>
  )
}
