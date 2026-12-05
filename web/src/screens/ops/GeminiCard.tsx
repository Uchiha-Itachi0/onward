import { useState, type FormEvent } from 'react'
import type { OpsSummary } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { formatCount, formatHour, formatHourRange } from './format'
import { ProposalPanel } from './ProposalPanel'
import { QUESTION_MAX, useAskOps, type AskState } from './useAskOps'
import './gemini.css'

interface GeminiCardProps {
  stationId: string
  stationName: string
  summary: OpsSummary | null
  showFeeder: boolean
  onToggleFeeder: () => void
}

/** A feeder bus would carry about half of the leg's riders; the rest still prefer door-to-door autos. */
const FEEDER_CAPTURE = 0.5

function autosFreed(summary: OpsSummary): number | null {
  const top = summary.topArea
  if (!top) return null
  const perAuto = summary.areas.find((a) => a.label === top.label)?.avgPool || summary.kpis.avgPool
  return perAuto > 0 ? Math.round((top.riders / perAuto) * FEEDER_CAPTURE) : null
}

function suggestions(summary: OpsSummary | null): string[] {
  const top = summary?.topArea
  return top
    ? [`Why is ${top.label} the busiest drop-off?`, `How many autos should wait at ${formatHour(top.peakHour)}?`, 'Where should e-bike docks go?']
    : ['Where do riders go after this station?', 'When is the peak hour here?', 'Where should e-bike docks go?']
}

export function GeminiCard({ stationId, stationName, summary, showFeeder, onToggleFeeder }: GeminiCardProps) {
  const { state, ask } = useAskOps(stationId)
  const [draft, setDraft] = useState('')
  const [proposalOpen, setProposalOpen] = useState(false)
  const top = summary?.topArea ?? null
  const freed = summary ? autosFreed(summary) : null
  const busy = state.status === 'loading'

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (busy || !draft.trim()) return
    ask(draft)
    setDraft('')
  }

  return (
    <article className="panel panel--gemini">
      <div className="gem__badge">
        <Icon name="sparkle" size={16} /> Gemini suggests
      </div>
      {top ? (
        <>
          <h2>
            Run a feeder bus{' '}
            <span>
              {stationName} → {top.label}
            </span>
          </h2>
          <ul className="gem__facts">
            <li>
              <strong className="mono">{formatCount(top.riders)}</strong> riders/day take shared autos on this leg
            </li>
            <li>
              <strong className="mono">{formatHourRange(top.peakHour)}</strong> busiest hour on this leg
            </li>
            {freed !== null && (
              <li>
                <strong className="mono">≈{formatCount(freed)}</strong> auto trips a day freed if the bus carries half
              </li>
            )}
          </ul>
          <div className="gem__actions">
            <button
              type="button"
              className="ops-btn ops-btn--pink"
              onClick={() => setProposalOpen(true)}
              aria-haspopup="dialog"
            >
              Draft proposal
            </button>
            <button type="button" className="ops-btn ops-btn--ghost" onClick={onToggleFeeder} aria-pressed={showFeeder}>
              {showFeeder ? 'Hide' : 'Show'} on map
            </button>
          </div>
        </>
      ) : (
        <h2>
          No feeder suggestion yet <span>{summary ? `No shared-auto rides from ${stationName} in the last 24 h` : 'Loading demand…'}</span>
        </h2>
      )}

      <div className="gem__ask">
        <div className="gem__chips">
          {suggestions(summary).map((q) => (
            <button type="button" key={q} disabled={busy} className={'question' in state && state.question === q ? 'is-on' : ''} onClick={() => ask(q)}>
              {q}
            </button>
          ))}
        </div>
        <AskResult state={state} />
        <form className="gem__form" onSubmit={submit}>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={QUESTION_MAX}
            placeholder={`Ask about ${stationName}, an area or an hour…`}
            aria-label="Ask Gemini about this station"
          />
          <button type="submit" disabled={busy || !draft.trim()} aria-label="Send question">
            <Icon name="send" size={18} />
          </button>
        </form>
      </div>
      {proposalOpen && <ProposalPanel stationId={stationId} stationName={stationName} onClose={() => setProposalOpen(false)} />}
    </article>
  )
}

function AskResult({ state }: { state: AskState }) {
  if (state.status === 'idle') return null
  return (
    <div className="gem__result" aria-live="polite">
      <p className="gem__q">{state.question}</p>
      {state.status === 'loading' && <p className="gem__answer gem__answer--loading">Gemini is reading today's numbers…</p>}
      {state.status === 'done' && <p className="gem__answer">{state.answer}</p>}
      {state.status === 'error' && (
        <p className="gem__answer gem__answer--error" role="alert">
          {state.error}
        </p>
      )}
    </div>
  )
}
