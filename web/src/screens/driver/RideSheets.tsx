import type { PoolView } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { formatIst } from '../board/serverTime'
import { firstName } from '../board/stations'
import type { DriverCopy, DriverLang } from './copy'
import { isReturnTrip, stationNameFor } from './tripText'

const RIDER_STAGGER_MS = 90

interface AssignedSheetProps {
  t: DriverCopy
  lang: DriverLang
  pool: PoolView
  busy: boolean
  /** Return trips: the driver confirms the riders are in the auto. */
  onStart: () => void
}

/** After accepting: where to go, the code riders will show, who is coming and the pay. */
export function AssignedSheet({ t, lang, pool, busy, onStart }: AssignedSheetProps) {
  const stationName = stationNameFor(pool.stationId, lang)
  const boarding = pool.status === 'boarding'
  const isReturn = isReturnTrip(pool)
  const title = isReturn ? t.driveTo(pool.label, formatIst(pool.meetAt)) : t.goTo(pool.bay)
  return (
    <section className="d-sheet d-sheet--done" role="dialog" aria-label={title}>
      <div className="d-done__check">
        <Icon name={isReturn ? 'pin' : 'check'} size={40} stroke={3} />
      </div>
      <h2>{title}</h2>
      <p>{isReturn ? t.dropAt(stationName) : `${stationName} · ${pool.label}`}</p>
      {pool.womenOnly && <span className="d-women d-women--dark">{t.womenRiders}</span>}
      {pool.needsHelp && <span className="d-help d-help--dark">{t.helpRider}</span>}
      {pool.lateMin > 0 && <span className="d-late d-late--dark">{t.late(pool.lateMin)}</span>}
      <div className="d-done__code">
        <span>{t.pickupCode}</span>
        <strong className="mono">{pool.pickupCode}</strong>
        <small>{t.codeHint}</small>
      </div>
      <ul className="d-done__riders">
        {pool.riders.map((rider, i) => (
          <li key={`${rider.name}-${i}`} style={{ animationDelay: `${i * RIDER_STAGGER_MS}ms` }}>
            <span className="d-done__avatar">{rider.name.charAt(0)}</span>
            {firstName(rider.name)}
            <span className="mono">₹{pool.perRider}</span>
          </li>
        ))}
      </ul>
      <div className="d-done__earn">
        <span>{t.earnings}</span>
        <strong className="mono">₹{pool.driverTotal}</strong>
      </div>
      {isReturn ? (
        <ReturnFooter t={t} stationName={stationName} boarding={boarding} busy={busy} onStart={onStart} />
      ) : (
        <div className={`d-done__train mono ${boarding ? 'is-boarding' : ''}`} role="status">
          <Icon name={boarding ? 'users' : 'train'} size={16} />
          {boarding ? t.boardingNow : t.train(formatIst(pool.arriveAt))}
        </div>
      )}
    </section>
  )
}

interface ReturnFooterProps {
  t: DriverCopy
  stationName: string
  boarding: boolean
  busy: boolean
  onStart: () => void
}

function ReturnFooter({ t, stationName, boarding, busy, onStart }: ReturnFooterProps) {
  if (boarding) {
    return (
      <div className="d-done__train is-boarding" role="status">
        <Icon name="users" size={16} />
        {t.onBoard(stationName)}
      </div>
    )
  }
  return (
    <button className="d-btn d-btn--go d-pickedup" onClick={onStart} disabled={busy}>
      <Icon name="users" size={26} />
      {t.pickedUp}
    </button>
  )
}

interface AwaySheetProps {
  t: DriverCopy
  lastRide: PoolView | null
  busy: boolean
  onRejoin: () => void
  onEdit: () => void
}

/** Out of line: after a ride departs (server sets 'away') or on reload while away. */
export function AwaySheet({ t, lastRide, busy, onRejoin, onEdit }: AwaySheetProps) {
  return (
    <section className="d-sheet d-sheet--done d-sheet--away" role="dialog" aria-label={lastRide ? t.rideDone : t.outOfLine}>
      <div className="d-done__check">
        <Icon name={lastRide ? 'check' : 'clock'} size={40} stroke={3} />
      </div>
      <h2>{lastRide ? t.rideDone : t.outOfLine}</h2>
      <p>{lastRide ? t.rideDoneSub(lastRide.driverTotal) : t.outOfLineSub}</p>
      <div className="d-away__actions">
        <button className="d-btn d-btn--pink" onClick={onRejoin} disabled={busy}>
          <Icon name="arrow-right" size={22} />
          {t.rejoin}
        </button>
        <button className="d-btn d-btn--ghost" onClick={onEdit} disabled={busy}>
          {t.changeDetails}
        </button>
      </div>
    </section>
  )
}
