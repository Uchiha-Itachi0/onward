import { useState } from 'react'
import type { BookingView, Lang } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { api } from '../../lib/api'
import { riderIdentity } from '../../lib/identity'
import { useDictation } from './voice/useDictation'
import type { RiderCopy } from './copy'

const CATEGORY_LABEL: Record<string, string> = {
  overcharged: 'Overcharged',
  refused: 'Refused ride',
  rude: 'Rude behaviour',
  unsafe: 'Unsafe',
  late: 'Late',
  other: 'Other',
}

/**
 * The rider says what went wrong in their own words (any language). Gemini turns it into a
 * structured report (category, amount asked, severity) that lands on the station dashboard.
 */
export function ReportSheet({ t, lang, booking }: { t: RiderCopy; lang: Lang; booking: BookingView }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [state, setState] = useState<{ phase: 'idle' | 'sending' } | { phase: 'done'; category: string } | { phase: 'error'; message: string }>({ phase: 'idle' })
  const dictation = useDictation((heard) => setText((prev) => (prev ? `${prev} ${heard}` : heard)), () => undefined)

  if (!open) {
    return (
      <button type="button" className="pass__report-link" onClick={() => setOpen(true)}>
        <Icon name="flag" size={14} />
        {t.report}
      </button>
    )
  }

  const send = async () => {
    setState({ phase: 'sending' })
    try {
      const report = await api.report(booking.id, riderIdentity().id, text.trim(), lang)
      setState({ phase: 'done', category: CATEGORY_LABEL[report.category] ?? report.category })
    } catch (err) {
      setState({ phase: 'error', message: err instanceof Error ? err.message : 'Could not send.' })
    }
  }

  return (
    <div className="pass__report" role="dialog" aria-label={t.reportTitle}>
      <strong>{t.reportTitle}</strong>
      {state.phase === 'done' ? (
        <>
          <p className="pass__report-done">{t.reportDone(state.category)}</p>
          <button type="button" className="pass__report-close" onClick={() => setOpen(false)}>
            {t.reportClose}
          </button>
        </>
      ) : (
        <>
          <p>{t.reportHint}</p>
          <div className="pass__report-row">
            <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={t.reportPh} rows={3} maxLength={600} />
            {dictation.supported && (
              <button type="button" className={`pass__report-mic ${dictation.listening ? 'is-on' : ''}`} aria-label="Speak" onClick={() => (dictation.listening ? dictation.stop() : dictation.start(lang))}>
                <Icon name="mic" size={18} />
              </button>
            )}
          </div>
          {state.phase === 'error' && <p className="pass__report-err">{state.message}</p>}
          <button type="button" className="pass__report-send" disabled={text.trim().length < 3 || state.phase === 'sending'} onClick={() => void send()}>
            {state.phase === 'sending' ? t.reportSending : t.reportSend}
          </button>
        </>
      )}
    </div>
  )
}
