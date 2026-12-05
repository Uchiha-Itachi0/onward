import { useCallback, useEffect, useState } from 'react'
import type { BoardView, OpsSummary, RiderReport, StationBrief } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { api } from '../../lib/api'
import { formatClock } from './format'
import './control.css'

const CATEGORY: Record<RiderReport['category'], string> = {
  overcharged: 'Overcharged',
  refused: 'Refused ride',
  rude: 'Rude',
  unsafe: 'Unsafe',
  late: 'Late',
  other: 'Other',
}
const SourceTag = ({ source }: { source: 'gemini' | 'rules' }) => (
  <span className={`cr-src cr-src--${source}`}>{source === 'gemini' ? 'Gemini' : 'Rules (offline)'}</span>
)

/** Control-room tools: mark a train late, read rider reports, get the day's brief. */
export function ControlRoom({ stationId, stationName, summary }: { stationId: string; stationName: string; summary: OpsSummary | null }) {
  return (
    <section className="cr-grid">
      <DelayCard stationId={stationId} />
      <ReportsPanel summary={summary} />
      <BriefPanel stationId={stationId} stationName={stationName} />
    </section>
  )
}

/** Mark an arriving train late: every auto waiting for it holds, riders and drivers are told. */
function DelayCard({ stationId }: { stationId: string }) {
  const [board, setBoard] = useState<BoardView | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const load = useCallback(() => {
    api.board(stationId).then(setBoard).catch(() => undefined)
  }, [stationId])
  useEffect(() => {
    load()
    const id = window.setInterval(load, 10_000)
    return () => window.clearInterval(id)
  }, [load])

  const set = async (trainId: string, minutes: number) => {
    setBusy(trainId)
    try {
      const r = await api.delay(stationId, trainId, minutes)
      setNote(minutes === 0 ? `${trainId} back on time.` : `${trainId} +${minutes} min · ${r.pools} ${r.pools === 1 ? 'auto' : 'autos'} holding, riders and drivers told.`)
      load()
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not update.')
    } finally {
      setBusy(null)
    }
  }

  const trains = board?.nextTrains.slice(0, 3) ?? []
  return (
    <article className="panel cr-panel">
      <div className="panel__head">
        <h2>Late-train hold</h2>
        <span className="panel__note">Autos wait automatically</span>
      </div>
      {trains.length === 0 ? (
        <p className="ops-empty">No trains due.</p>
      ) : (
        <ul className="cr-trains">
          {trains.map((t) => (
            <li key={t.trainId}>
              <span className="mono cr-trains__at">{t.at}</span>
              <span className="cr-trains__info">
                {t.prebooked} pre-booked
                {t.lateMin > 0 && <b className="cr-late">+{t.lateMin} late</b>}
              </span>
              <span className="cr-trains__btns">
                {[3, 5].map((m) => (
                  <button key={m} disabled={busy !== null} onClick={() => void set(t.trainId, (t.lateMin || 0) + m)}>
                    +{m}
                  </button>
                ))}
                {t.lateMin > 0 && (
                  <button className="is-ok" disabled={busy !== null} onClick={() => void set(t.trainId, 0)}>
                    On time
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="cr-note">{note}</p>}
    </article>
  )
}

/** Spoken complaints, filed by Gemini as structured reports: the evidence the RTO needs. */
function ReportsPanel({ summary }: { summary: OpsSummary | null }) {
  const reports = summary?.reports ?? []
  const over = reports.filter((r) => r.category === 'overcharged').length
  return (
    <article className="panel cr-panel">
      <div className="panel__head">
        <h2>Rider reports</h2>
        <span className="panel__note">
          {reports.length} today · {over} overcharging · for the RTO
        </span>
      </div>
      {reports.length === 0 ? (
        <p className="ops-empty">No reports today.</p>
      ) : (
        <ul className="cr-reports">
          {reports.slice(0, 5).map((r) => (
            <li key={r.id} className={`sev-${r.severity}`}>
              <div className="cr-reports__top">
                <b>{CATEGORY[r.category]}</b>
                {r.amountAsked !== null && <span className="mono">asked ₹{r.amountAsked}</span>}
                {r.plate && <span className="mono cr-plate">{r.plate}</span>}
                <span className="cr-reports__at">{formatClock(r.at)}</span>
              </div>
              <p>{r.summary}</p>
              <SourceTag source={r.source} />
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

/** One click: Gemini writes the station's daily brief for Maha Metro from the live numbers. */
function BriefPanel({ stationId, stationName }: { stationId: string; stationName: string }) {
  const [brief, setBrief] = useState<StationBrief | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => setBrief(null), [stationId])
  const write = async () => {
    setBusy(true)
    setError(null)
    try {
      setBrief(await api.brief(stationId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not write the brief.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <article className="panel cr-panel cr-brief">
      <div className="panel__head">
        <h2>Daily brief for Maha Metro</h2>
        {brief && <SourceTag source={brief.source} />}
      </div>
      {!brief ? (
        <div className="cr-brief__empty">
          <p>A one-page summary of today at {stationName}: riders, autos, reports, delays and what to do next.</p>
          <button className="ops-btn ops-btn--pink" disabled={busy} onClick={() => void write()}>
            <Icon name="sparkle" size={14} /> {busy ? 'Writing…' : 'Write today’s brief'}
          </button>
          {error && <p className="cr-note">{error}</p>}
        </div>
      ) : (
        <div className="cr-brief__body">
          <h3>{brief.title}</h3>
          <p className="cr-brief__headline">{brief.headline}</p>
          <ul>
            {brief.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <h4>Next steps</h4>
          <ol>
            {brief.actions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ol>
          <button className="cr-link" onClick={() => void write()} disabled={busy}>
            {busy ? 'Rewriting…' : 'Rewrite'}
          </button>
        </div>
      )}
    </article>
  )
}
