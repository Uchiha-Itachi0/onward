import type { BookingView, Lang } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { Plate } from '../../components/ui'
import { useState } from 'react'
import { useNow } from '../../lib/route'
import type { RiderCopy } from './copy'
import { istTime, stationLabel } from './format'
import { ReportSheet } from './ReportSheet'

const SECONDS_PER_MINUTE = 60
const mmss = (s: number) => `${String(Math.floor(s / SECONDS_PER_MINUTE)).padStart(2, '0')}:${String(s % SECONDS_PER_MINUTE).padStart(2, '0')}`
const STEP_OF: Record<BookingView['status'], number> = { pooling: 0, assigned: 0, boarding: 1, riding: 2, done: 2, cancelled: 0 }

interface SeatPassProps {
  t: RiderCopy
  lang: Lang
  booking: BookingView
  serverOffsetMs: number
  savedThisMonth: number
  onCancel: () => void
  onRate: (rating: 1 | -1) => void
}

/** The live seat pass: bay or pickup, code, co-riders, fare, savings, countdown. */
export function SeatPass({ t, lang, booking, serverOffsetMs, savedThisMonth, onCancel, onRate }: SeatPassProps) {
  const now = useNow().getTime() + serverOffsetMs
  const secondsLeft = Math.max(0, Math.round((new Date(booking.meetAt).getTime() - now) / 1000))
  const toMetro = booking.direction === 'to_metro'
  const dir = t.dir[booking.direction]
  const step = STEP_OF[booking.status]
  const cancellable = booking.status === 'pooling' || booking.status === 'assigned'

  return (
    <div className={`pass pass--${booking.status}`}>
      <div className="pass__canopy">
        <span>{booking.status === 'pooling' ? t.held : t.status[booking.status]}</span>
        <span className="pass__canopy-end">
          {booking.womenOnly && <span className="pass__badge">{t.womenOnlyBadge}</span>}
          {booking.needsHelp && <span className="pass__badge pass__badge--help">{t.needsHelpBadge}</span>}
          {booking.driver?.permitChecked && <span className="pass__badge pass__badge--permit">✓ {t.permitChecked}</span>}
          <span className="pass__status">{t.status[booking.status]}</span>
        </span>
      </div>
      <div className="pass__main">
        {toMetro ? <AutoBlock t={t} driver={booking.driver} /> : <BayBlock t={t} bay={booking.bay} />}
        <div className="pass__code">
          <span className="pass__label">{t.pickupCode}</span>
          <span className="pass__code-num mono">{booking.pickupCode}</span>
        </div>
      </div>
      {booking.lateMin > 0 && booking.status !== 'riding' && booking.status !== 'done' && (
        <div className="pass__late" role="status">
          <Icon name="clock" size={16} />
          {t.late(booking.lateMin)}
        </div>
      )}
      <div className="pass__tear" aria-hidden="true" />
      {toMetro ? (
        <>
          <div className="pass__drop">
            <Icon name="pin" size={16} />
            {t.pickupAt(istTime(booking.meetAt), booking.dropLabel)}
          </div>
          <div className="pass__drop pass__drop--train">
            <Icon name="train" size={16} />
            {t.catchTrain(istTime(booking.trainAt), stationLabel(booking.fromStationId, lang))}
          </div>
        </>
      ) : (
        <div className="pass__drop">
          <Icon name="pin" size={16} />
          {booking.dropLabel}
        </div>
      )}
      {!toMetro && booking.driver && (
        <div className="pass__driver">
          <Plate plate={booking.driver.plate} size="sm" />
          <span>{booking.driver.name}</span>
        </div>
      )}
      <div className="pass__riders">
        <span className="pass__riders-text">{t.ridersInAuto(booking.poolSize)}</span>
        <span className="pass__fare mono">
          ₹{booking.fare.perRider} {t.each}
          {booking.fare.meter > booking.fare.perRider && <s>₹{booking.fare.meter}</s>}
        </span>
      </div>
      {booking.status !== 'cancelled' && (
        <div className="pass__pay">
          <strong>{t.payDriver()}</strong>
          <span>{t.payHow}</span>
        </div>
      )}
      <Savings t={t} savings={booking.savings} savedThisMonth={savedThisMonth} />
      {booking.status !== 'done' && booking.status !== 'cancelled' && <SafetyBar t={t} lang={lang} booking={booking} />}
      {booking.status !== 'riding' && booking.status !== 'done' && (
        <div className="pass__countdown">
          <Icon name={toMetro ? 'pin' : 'train'} size={18} />
          <span>{dir.countdown}</span>
          <strong className="mono">{secondsLeft > 0 ? mmss(secondsLeft) : '00:00'}</strong>
        </div>
      )}
      <ol className="pass__steps">
        {dir.steps.map((label, i) => (
          <li key={label} className={i <= step ? 'is-done' : ''}>
            <span className="pass__dot" />
            {label}
          </li>
        ))}
      </ol>
      {(booking.status === 'riding' || booking.status === 'done') && <RateRow t={t} rating={booking.rating} onRate={onRate} />}
      {booking.status !== 'cancelled' && booking.status !== 'pooling' && <ReportSheet t={t} lang={lang} booking={booking} />}
      {cancellable && (
        <button className="pass__cancel" onClick={onCancel}>
          {t.cancel}
        </button>
      )}
    </div>
  )
}

function BayBlock({ t, bay }: { t: RiderCopy; bay: number | null }) {
  return (
    <div className="pass__bay">
      <span className="pass__label">Bay</span>
      <span className="pass__bay-num">{bay ?? '–'}</span>
      {!bay && <span className="pass__label">{t.bayPending}</span>}
    </div>
  )
}

/** To-metro pickups have no bay: the auto comes to you, so show its plate instead. */
function AutoBlock({ t, driver }: { t: RiderCopy; driver: BookingView['driver'] }) {
  return (
    <div className="pass__auto">
      <span className="pass__label">{t.autoLabel}</span>
      {driver ? (
        <>
          <Plate plate={driver.plate} size="sm" />
          <span className="pass__auto-name">{driver.name}</span>
        </>
      ) : (
        <span className="pass__label">{t.autoPending}</span>
      )}
    </div>
  )
}

function Savings({ t, savings, savedThisMonth }: { t: RiderCopy; savings: BookingView['savings'] | undefined; savedThisMonth: number }) {
  const parts = [savings && savings.rupees > 0 ? t.saveVsSolo(savings.rupees) : null, savings && savings.minutesVsWalking > 0 ? t.fasterThanWalking(savings.minutesVsWalking) : null].filter(
    (p): p is string => p !== null,
  )
  if (parts.length === 0 && savedThisMonth <= 0) return null
  return (
    <div className="pass__save">
      {parts.length > 0 && <strong>{parts.join(' · ')}</strong>}
      {savedThisMonth > 0 && <span>{t.savedThisMonth(savedThisMonth)}</span>}
    </div>
  )
}

/** Share the trip with family (native share sheet, else copy) and a one-tap call to 112. */
function SafetyBar({ t, lang, booking }: { t: RiderCopy; lang: Lang; booking: BookingView }) {
  const [copied, setCopied] = useState(false)
  const toMetro = booking.direction === 'to_metro'
  const station = stationLabel(toMetro ? booking.fromStationId : booking.toStationId, lang)
  const text = t.shareText({
    plate: booking.driver?.plate ?? null,
    driver: booking.driver?.name ?? null,
    from: toMetro ? booking.dropLabel : station,
    to: toMetro ? station : booking.dropLabel,
    code: booking.pickupCode,
    at: istTime(booking.meetAt),
  })
  const link = `${window.location.origin}/#/trip?id=${booking.id}`
  const full = `${text} ${link}`
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Onward trip', text, url: link })
        return
      } catch {
        // Cancelled or unsupported: fall through to copying.
      }
    }
    try {
      await navigator.clipboard.writeText(full)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(full)}`, '_blank', 'noopener')
    }
  }
  const sos = () => {
    if (window.confirm(t.sosConfirm)) window.location.href = 'tel:112'
  }
  return (
    <div className="pass__safety">
      <button type="button" className="pass__safety-btn" onClick={() => void share()}>
        <Icon name="share" size={16} />
        {copied ? t.copied : t.shareTrip}
      </button>
      <button type="button" className="pass__safety-btn pass__safety-btn--sos" onClick={sos}>
        <Icon name="phone" size={16} />
        {t.sos}
      </button>
    </div>
  )
}

function RateRow({ t, rating, onRate }: { t: RiderCopy; rating: BookingView['rating']; onRate: (rating: 1 | -1) => void }) {
  if (rating !== null) return <p className="pass__rated">{t.rateThanks}</p>
  return (
    <div className="pass__rate">
      <span>{t.rateQ}</span>
      <button type="button" aria-label={t.rateUp} onClick={() => onRate(1)}>
        👍
      </button>
      <button type="button" aria-label={t.rateDown} onClick={() => onRate(-1)}>
        👎
      </button>
    </div>
  )
}
