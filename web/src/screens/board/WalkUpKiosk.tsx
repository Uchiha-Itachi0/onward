import { useCallback, useEffect, useState } from 'react'
import type { Lang, WalkUpOption, WalkUpReply } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { api } from '../../lib/api'
import { speakText } from '../../lib/speech'
import { useDictation } from '../rider/voice/useDictation'
import './walkup.css'

const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'mr', label: 'मराठी' },
  { id: 'hi', label: 'हिंदी' },
]
const PROMPT: Record<Lang, { title: string; sub: string; speak: string; listening: string; type: string; go: string }> = {
  en: { title: 'No app? Talk to the board', sub: 'Say where you are going, or tap your area.', speak: 'Tap and speak', listening: 'Listening…', type: 'Or type here', go: 'Go' },
  mr: { title: 'ॲप नाही? बोर्डशी बोला', sub: 'कुठे जायचं ते सांगा, किंवा तुमचा भाग निवडा.', speak: 'दाबा आणि बोला', listening: 'ऐकत आहे…', type: 'किंवा इथे लिहा', go: 'जा' },
  hi: { title: 'ऐप नहीं? बोर्ड से बात करें', sub: 'बताइए कहाँ जाना है, या अपना इलाका चुनिए।', speak: 'दबाकर बोलिए', listening: 'सुन रहे हैं…', type: 'या यहाँ लिखिए', go: 'चलें' },
}
const CLOSE_AFTER_SEAT_MS = 25_000

/**
 * The stand screen as a kiosk for riders without a smartphone. They speak (Web Speech) or
 * tap an area; Gemini matches what they said to an auto that already has a free seat, and the
 * board answers out loud with the bay, fare and pickup code.
 */
export function WalkUpKiosk({ stationId }: { stationId: string }) {
  const [open, setOpen] = useState(false)
  const [lang, setLang] = useState<Lang>('en')
  const [options, setOptions] = useState<WalkUpOption[]>([])
  const [heard, setHeard] = useState('')
  const [typed, setTyped] = useState('')
  const [reply, setReply] = useState<WalkUpReply | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const p = PROMPT[lang]

  const refresh = useCallback(() => {
    api.walkUpOptions(stationId).then(setOptions).catch(() => setOptions([]))
  }, [stationId])

  useEffect(() => {
    if (open) refresh()
  }, [open, refresh])

  useEffect(() => {
    if (!reply?.seat) return
    const id = window.setTimeout(() => setOpen(false), CLOSE_AFTER_SEAT_MS)
    return () => window.clearTimeout(id)
  }, [reply])

  const ask = useCallback(
    async (body: { text?: string; poolId?: string }) => {
      setBusy(true)
      setError(null)
      try {
        const r = await api.walkUp(stationId, { ...body, lang })
        setReply(r)
        setOptions(r.options)
        void speakText(r.reply, lang).catch(() => undefined)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong.')
      } finally {
        setBusy(false)
      }
    },
    [stationId, lang],
  )

  const dictation = useDictation(
    useCallback(
      (text: string) => {
        setHeard(text)
        void ask({ text })
      },
      [ask],
    ),
    setHeard,
  )

  const reset = () => {
    setReply(null)
    setHeard('')
    setTyped('')
    setError(null)
  }

  if (!open) {
    return (
      <button
        className="wk-launch"
        onClick={() => {
          reset()
          setOpen(true)
        }}
      >
        <Icon name="mic" size={30} />
        <span>
          No app? Talk to the board
          <small lang="mr">ॲप नाही? बोर्डशी बोला</small>
        </span>
      </button>
    )
  }

  return (
    <div className="wk" role="dialog" aria-label={p.title}>
      <div className="wk__card">
        <button className="wk__close" aria-label="Close" onClick={() => setOpen(false)}>
          <Icon name="x" size={32} />
        </button>
        <div className="wk__langs" role="tablist">
          {LANGS.map((l) => (
            <button key={l.id} role="tab" aria-selected={l.id === lang} className={l.id === lang ? 'is-on' : ''} onClick={() => setLang(l.id)}>
              {l.label}
            </button>
          ))}
        </div>
        <h2>{p.title}</h2>

        {reply?.seat ? (
          <div className="wk__seat">
            <div className="wk__bay">
              <span>Bay</span>
              <strong>{reply.seat.bay}</strong>
            </div>
            <div className="wk__seat-info">
              <p className="wk__reply">{reply.reply}</p>
              <dl>
                <div>
                  <dt>Going to</dt>
                  <dd>{reply.seat.label}</dd>
                </div>
                <div>
                  <dt>Fare</dt>
                  <dd className="mono">₹{reply.seat.perRider}</dd>
                </div>
                <div>
                  <dt>Code</dt>
                  <dd className="mono">{reply.seat.pickupCode}</dd>
                </div>
                {reply.seat.plate && (
                  <div>
                    <dt>Auto</dt>
                    <dd className="mono">{reply.seat.plate}</dd>
                  </div>
                )}
              </dl>
              <button className="wk__again" onClick={reset}>
                Next rider
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="wk__sub">{p.sub}</p>
            <div className="wk__ask">
              <button className={`wk__mic ${dictation.listening ? 'is-on' : ''}`} disabled={busy || !dictation.supported} onClick={() => (dictation.listening ? dictation.stop() : dictation.start(lang))}>
                <Icon name="mic" size={56} />
                <span>{dictation.listening ? p.listening : p.speak}</span>
              </button>
              <form
                className="wk__type"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (typed.trim().length >= 2) {
                    setHeard(typed.trim())
                    void ask({ text: typed.trim() })
                  }
                }}
              >
                <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={p.type} aria-label={p.type} />
                <button type="submit" disabled={busy}>
                  {p.go}
                </button>
              </form>
            </div>
            {heard && <p className="wk__heard">“{heard}”</p>}
            {busy && <p className="wk__thinking">Finding you a seat…</p>}
            {reply && !reply.seat && <p className="wk__reply wk__reply--none">{reply.reply}</p>}
            {(error ?? dictation.error) && <p className="wk__err">{error ?? dictation.error}</p>}
            <div className="wk__chips">
              {options.map((o) => (
                <button key={o.poolId} disabled={busy} onClick={() => void ask({ poolId: o.poolId })}>
                  <strong>{o.label}</strong>
                  <span>
                    Bay {o.bay} · ₹{o.perRider} · {o.seatsFree} {o.seatsFree === 1 ? 'seat' : 'seats'}
                  </span>
                </button>
              ))}
              {options.length === 0 && <p className="wk__none">No autos with free seats right now. Next one after the train.</p>}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
