import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../../components/Icon'
import type { FeederProposal } from '../../lib/api'
import { formatCount } from './format'
import { proposalToText, sourceLabel } from './proposalText'
import { useProposal } from './useProposal'
import './proposal.css'

/**
 * The feeder-bus proposal as a document: drafted by Gemini (or by rules without a key),
 * copied as plain text or printed to PDF. Rendered in a portal on <body> so the print
 * stylesheet can hide everything else.
 */
const COPIED_RESET_MS = 2500

type CopyState = 'idle' | 'copied' | 'failed'

interface ProposalPanelProps {
  stationId: string
  stationName: string
  onClose: () => void
}

const preparedOn = (): string => new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

export function ProposalPanel({ stationId, stationName, onClose }: ProposalPanelProps) {
  const { state, retry } = useProposal(stationId)
  const dialog = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  // Focus once on open (the dashboard re-renders on every refresh) and close on Escape.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialog.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      opener?.focus()
    }
  }, [])

  return createPortal(
    <div className="proposal-portal" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="proposal" role="dialog" aria-modal="true" aria-label={`Feeder-bus proposal for ${stationName}`} tabIndex={-1} ref={dialog}>
        <button type="button" className="proposal__close" onClick={onClose} aria-label="Close proposal">
          <Icon name="x" size={20} />
        </button>
        {state.status === 'loading' && <ProposalLoading stationName={stationName} />}
        {state.status === 'error' && (
          <div className="proposal__state" role="alert">
            <p className="proposal__error">{state.error}</p>
            <button type="button" className="ops-btn ops-btn--pink" onClick={retry}>
              Try again
            </button>
          </div>
        )}
        {state.status === 'done' && <ProposalDocument proposal={state.proposal} />}
      </div>
    </div>,
    document.body,
  )
}

function ProposalLoading({ stationName }: { stationName: string }) {
  return (
    <div className="proposal__state" role="status">
      <span className="proposal__spinner" aria-hidden="true" />
      <p>Drafting a feeder-bus proposal from {stationName}'s last-mile numbers…</p>
    </div>
  )
}

function ProposalDocument({ proposal }: { proposal: FeederProposal }) {
  const [copy, setCopy] = useState<CopyState>('idle')
  const date = preparedOn()

  useEffect(() => {
    if (copy === 'idle') return
    const timer = window.setTimeout(() => setCopy('idle'), COPIED_RESET_MS)
    return () => window.clearTimeout(timer)
  }, [copy])

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(proposalToText(proposal, date))
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
  }

  return (
    <article className="proposal__doc">
      <header className="proposal__head">
        <span className={`proposal__source proposal__source--${proposal.source}`}>
          {proposal.source === 'gemini' && <Icon name="sparkle" size={14} />}
          {sourceLabel(proposal.source)}
        </span>
        <p className="proposal__meta">Proposal for PMPML &amp; Maha Metro · prepared {date}</p>
        <h2>{proposal.title}</h2>
      </header>

      <section className="proposal__route">
        <Icon name="bus" size={22} />
        <div>
          <strong>
            {proposal.route.from} <span aria-hidden="true">→</span> {proposal.route.to}
          </strong>
          <p>{proposal.route.note}</p>
        </div>
      </section>

      <dl className="proposal__numbers">
        <div>
          <dt>Buses needed</dt>
          <dd className="mono">{formatCount(proposal.busesNeeded)}</dd>
        </div>
        <div>
          <dt>Riders / day</dt>
          <dd className="mono">{formatCount(proposal.ridersPerDay)}</dd>
        </div>
        <div>
          <dt>Auto trips freed / day</dt>
          <dd className="mono">{formatCount(proposal.autoTripsFreed)}</dd>
        </div>
      </dl>

      <section>
        <h3>Timings</h3>
        <table className="proposal__table">
          <thead>
            <tr>
              <th scope="col">Start</th>
              <th scope="col">End</th>
              <th scope="col">Every</th>
            </tr>
          </thead>
          <tbody>
            {proposal.timings.map((t, i) => (
              <tr key={`${t.start}-${i}`}>
                <td className="mono">{t.start}</td>
                <td className="mono">{t.end}</td>
                <td className="mono">{t.everyMinutes} min</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="proposal__lists">
        <section>
          <h3>Why</h3>
          <ul>
            {proposal.rationale.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </section>
        <section>
          <h3>Risks</h3>
          <ul className="proposal__risks">
            {proposal.risks.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </section>
      </div>

      <footer className="proposal__actions">
        <button type="button" className="ops-btn ops-btn--ink" onClick={() => void copyText()}>
          {copy === 'copied' ? 'Copied' : 'Copy as text'}
        </button>
        <button type="button" className="ops-btn ops-btn--pink" onClick={() => window.print()}>
          Print / Save PDF
        </button>
        {copy === 'failed' && (
          <span className="proposal__copy-error" role="alert">
            Copy was blocked by the browser. Select the text and copy it.
          </span>
        )}
        {copy === 'copied' && (
          <span className="proposal__copied" role="status">
            <Icon name="check" size={14} /> On your clipboard
          </span>
        )}
      </footer>
    </article>
  )
}
