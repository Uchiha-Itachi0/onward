import { useState } from 'react'
import { Logo, Plate } from '../../components/ui'
import { useRoute } from '../../lib/route'
import { DEFAULT_STATION_ID, OPEN_STATIONS } from '../board/stations'
import { useStationBoard } from '../board/useStationBoard'
import { CheckInForm } from './CheckInForm'
import { DRIVER_COPY, type DriverCopy, type DriverLang } from './copy'
import { OfferSheet } from './OfferSheet'
import { QueueView } from './QueueView'
import { AssignedSheet, AwaySheet } from './RideSheets'
import { useTodayEarnings } from './useTodayEarnings'
import { useDriverSession, type CheckInDraft, type DriverSessionApi } from './useDriverSession'
import './driver.css'
import './driver-checkin.css'
import './driver-sheets.css'

/**
 * The driver never installs anything: scanning the QR on the stand pole opens this page.
 * Big type, thumb-sized buttons, English or Marathi. Everything shown comes from the API.
 */
const emptyDraft = (stationId: string): CheckInDraft => ({ name: '', plate: '', stationId })

export function DriverApp() {
  const [lang, setLang] = useState<DriverLang>('en')
  const { params } = useRoute()
  const fromQr = params.get('station')
  const defaultStation = fromQr && OPEN_STATIONS.some((s) => s.id === fromQr) ? fromQr : DEFAULT_STATION_ID
  const s = useDriverSession()
  const t = DRIVER_COPY[lang]
  const live = s.session.phase === 'live' ? s.session : null

  return (
    <div className="driver" lang={lang}>
      <div className="driver__top">
        <Logo size={28} tone="dark" />
        <div className="d-lang" role="tablist" aria-label="Language">
          {(['en', 'mr'] as const).map((l) => (
            <button key={l} role="tab" aria-selected={l === lang} className={l === lang ? 'is-on' : ''} onClick={() => setLang(l)}>
              {DRIVER_COPY[l].label}
            </button>
          ))}
        </div>
      </div>
      {live && (
        <div className="driver__plate">
          <Plate plate={live.driver.plate} size="sm" />
          <span>{live.driver.name}</span>
        </div>
      )}
      <DriverBody s={s} t={t} lang={lang} onLang={setLang} defaultStation={defaultStation} />
      {live && s.error && <ErrorToast message={s.error} label={t.dismiss} onDismiss={s.clearError} />}
    </div>
  )
}

interface DriverBodyProps {
  s: DriverSessionApi
  t: DriverCopy
  lang: DriverLang
  onLang: (lang: DriverLang) => void
  defaultStation: string
}

function DriverBody({ s, t, lang, onLang, defaultStation }: DriverBodyProps) {
  const { session } = s
  switch (session.phase) {
    case 'restoring':
      return <p className="d-status" role="status">{t.restoring}</p>
    case 'restore-failed':
      return (
        <section className="d-status">
          <p className="d-error" role="alert">
            {session.message}
          </p>
          <button className="d-btn d-btn--pink" onClick={s.retryRestore}>
            {t.retry}
          </button>
          <button className="d-btn d-btn--ghost" onClick={s.editDetails}>
            {t.checkInAgain}
          </button>
        </section>
      )
    case 'form':
      return (
        <CheckInForm
          key={session.draft ? `${session.draft.plate}-${session.draft.stationId}` : 'new'}
          t={t}
          lang={lang}
          onLang={onLang}
          draft={session.draft ?? emptyDraft(defaultStation)}
          busy={s.busy}
          error={s.error}
          onSubmit={(input) => void s.checkIn(input)}
        />
      )
    case 'live':
      return <LiveDriver s={s} session={session} t={t} lang={lang} />
  }
}

type LiveSession = Extract<DriverSessionApi['session'], { phase: 'live' }>

function LiveDriver({ s, session, t, lang }: { s: DriverSessionApi; session: LiveSession; t: DriverCopy; lang: DriverLang }) {
  const { driver, pool, lastRide } = session
  const { board, offsetMs } = useStationBoard(driver.stationId)
  const offer = driver.status === 'offered' ? driver.offer : null
  const assignedPool = driver.status === 'assigned' ? (pool ?? lastRide) : null
  const today = useTodayEarnings(pool ?? lastRide)

  return (
    <>
      <QueueView t={t} driver={driver} board={board} dim={driver.status !== 'queued'} busy={s.busy} today={today} onLeave={() => void s.act('leave')} auth={session.identity} onDriver={s.setDriver} />
      {offer && (
        <OfferSheet
          key={`${offer.poolId}-${offer.expiresAt}`}
          t={t}
          lang={lang}
          offer={offer}
          pool={pool && pool.id === offer.poolId ? pool : null}
          stationId={driver.stationId}
          auth={session.identity}
          offsetMs={offsetMs}
          busy={s.busy}
          onAccept={() => s.act('accept')}
          onDecline={() => s.act('decline')}
        />
      )}
      {assignedPool && <AssignedSheet t={t} lang={lang} pool={assignedPool} busy={s.busy} onStart={() => void s.act('start')} />}
      {driver.status === 'away' && <AwaySheet t={t} lastRide={lastRide} busy={s.busy} onRejoin={() => void s.rejoin(lang)} onEdit={s.editDetails} />}
    </>
  )
}

function ErrorToast({ message, label, onDismiss }: { message: string; label: string; onDismiss: () => void }) {
  return (
    <div className="d-toast" role="alert">
      <span>{message}</span>
      <button onClick={onDismiss}>{label}</button>
    </div>
  )
}
