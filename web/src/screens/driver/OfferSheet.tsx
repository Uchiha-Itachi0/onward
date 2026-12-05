import { useState, type CSSProperties } from 'react'
import { AUTO_CAPACITY, autoMinutes, roadKmEstimate, type DriverView, type PoolView } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { SeatDots } from '../../components/ui'
import { useNow } from '../../lib/route'
import { formatIst } from '../board/serverTime'
import { stationById } from '../board/stations'
import type { DriverCopy, DriverLang } from './copy'
import { OfferVoice } from './OfferVoice'
import { isReturnTrip, offerAnnouncement, stationNameFor } from './tripText'
import type { DriverAuth } from './useDriverLive'

/** Server-side offer lifetime (dispatch OFFER_TTL_MS); caps the countdown if clocks disagree. */
const OFFER_TTL_MS = 20_000
const COUNTDOWN_TICK_MS = 250
const MS_PER_SECOND = 1000

interface OfferSheetProps {
  t: DriverCopy
  lang: DriverLang
  offer: NonNullable<DriverView['offer']>
  pool: PoolView | null
  stationId: string
  auth: DriverAuth
  /** Server clock minus device clock; null until known. */
  offsetMs: number | null
  busy: boolean
  onAccept: () => void | Promise<void>
  onDecline: () => void | Promise<void>
}

/** Road distance and time from the station to the pool's average drop point. */
function tripOf(pool: PoolView, stationId: string): { km: string; min: number } | null {
  const station = stationById(stationId)
  if (!station || (pool.dropLat === 0 && pool.dropLng === 0)) return null
  const km = roadKmEstimate([station.lng, station.lat], [pool.dropLng, pool.dropLat])
  return { km: km.toFixed(1), min: autoMinutes(km) }
}

/** Milliseconds left on the offer, measured against the server's clock. Remount per offer. */
function useOfferRemaining(expiresAt: string, offsetMs: number | null): number {
  const [seenAt] = useState(() => Date.now())
  const now = useNow(COUNTDOWN_TICK_MS).getTime()
  const serverDeadline = offsetMs === null ? seenAt + OFFER_TTL_MS : Date.parse(expiresAt) - offsetMs
  const deadline = Math.min(serverDeadline, seenAt + OFFER_TTL_MS)
  return Math.max(0, deadline - now)
}

export function OfferSheet({ t, lang, offer, pool, stationId, auth, offsetMs, busy, onAccept, onDecline }: OfferSheetProps) {
  const remaining = useOfferRemaining(offer.expiresAt, offsetMs)
  const expired = remaining <= 0
  const accept = async () => {
    if (!expired && !busy) await onAccept()
  }
  const decline = async () => {
    if (!expired && !busy) await onDecline()
  }
  const riders = pool?.riders.length ?? 0
  const trip = pool ? tripOf(pool, stationId) : null
  const zone = pool?.label ?? '…'
  const isReturn = pool !== null && isReturnTrip(pool)

  return (
    <section className="d-sheet d-sheet--offer" role="dialog" aria-label={t.newRide}>
      <div className="d-offer__head">
        <span className="d-offer__title">
          {isReturn ? t.returnTrip : t.newRide}
          {pool?.womenOnly && <span className="d-women">{t.womenRiders}</span>}
          {pool?.needsHelp && <span className="d-help">{t.helpRider}</span>}
        </span>
        {pool && pool.lateMin > 0 && <span className="d-late">{t.late(pool.lateMin)}</span>}
        <span className="d-ring" style={{ '--p': remaining / OFFER_TTL_MS } as CSSProperties} role="timer" aria-label={`${Math.ceil(remaining / MS_PER_SECOND)} s`}>
          <span className="mono">{expired ? 0 : Math.ceil(remaining / MS_PER_SECOND)}</span>
        </span>
      </div>
      <div className="d-offer__main">
        {pool && isReturn ? (
          <div className="d-offer__bay d-offer__bay--train">
            <Icon name="pin" size={22} />
            <span>{t.pickupBy}</span>
            <strong className="mono">{formatIst(pool.meetAt)}</strong>
          </div>
        ) : pool?.bay != null ? (
          <div className="d-offer__bay">
            <span>{t.bay}</span>
            <strong>{pool.bay}</strong>
          </div>
        ) : (
          <div className="d-offer__bay d-offer__bay--train">
            <Icon name="train" size={22} />
            <span>{t.metro}</span>
            <strong className="mono">{pool ? formatIst(pool.arriveAt) : '--:--'}</strong>
          </div>
        )}
        <div>
          {pool && isReturn ? (
            <>
              <div className="d-offer__zone d-offer__zone--return">{t.pickupAt(zone, formatIst(pool.meetAt))}</div>
              <div className="d-offer__drop">{t.dropAt(stationNameFor(stationId, lang))}</div>
            </>
          ) : (
            <div className="d-offer__zone">{zone}</div>
          )}
          {trip && <div className="d-offer__meta mono">{t.trip(trip.km, trip.min)}</div>}
        </div>
      </div>
      <div className="d-offer__stats">
        <div>
          <SeatDots filled={Math.min(riders, pool?.capacity ?? AUTO_CAPACITY)} total={pool?.capacity ?? AUTO_CAPACITY} size={18} />
          <span>{t.riders(riders)}</span>
        </div>
        <div>
          <strong className="mono">₹{pool?.driverTotal ?? '–'}</strong>
          <span>
            {t.total}
            {pool && riders > 1 ? ` · ${t.perRider(pool.perRider)}` : ''}
          </span>
        </div>
      </div>
      <OfferVoice
        t={t}
        lang={lang}
        auth={auth}
        announcement={offerAnnouncement(t, lang, pool, stationId)}
        expired={expired}
        busy={busy}
        onAccept={accept}
        onDecline={decline}
      />
      <div className="d-actions">
        <button className="d-btn d-btn--ghost" onClick={() => void decline()} disabled={busy || expired}>
          <Icon name="x" size={22} />
          {t.decline}
        </button>
        <button className="d-btn d-btn--go" onClick={() => void accept()} disabled={busy || expired}>
          <Icon name="check" size={24} stroke={3} />
          {expired ? t.expired : t.accept}
        </button>
      </div>
    </section>
  )
}
