import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Logo, Waveform } from '../../components/ui'
import { api, type ServerConfig } from '../../lib/api'
import { COPY, LANGS } from './copy'
import { useRider } from './useRider'
import { useLiveVoice } from './voice/useLiveVoice'
import { useDictation } from './voice/useDictation'
import { MetroPicker } from './metro/MetroPicker'
import { DirectionSwitch, TripBar } from './TripBar'
import { DropChooser } from './DropChooser'
import { SeatPass } from './SeatPass'
import './rider.css'
import './trip.css'

/**
 * Rider app: pick a metro trip (map or voice) and its direction, say where you're going after
 * the exit (or where to be picked up for the ride home), hold a seat in a shared auto, then
 * follow it live.
 */
export function RiderApp() {
  const r = useRider()
  const { t } = r
  const dir = t.dir[r.direction]
  const [config, setConfig] = useState<ServerConfig | null>(null)
  const [offset, setOffset] = useState(0)
  const [picker, setPicker] = useState(false)
  const [draft, setDraft] = useState('')
  const [interim, setInterim] = useState('')
  const [pinMode, setPinMode] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    api
      .config()
      .then((c) => {
        setConfig(c)
        setOffset(new Date(c.now).getTime() - Date.now())
      })
      .catch((err: unknown) => r.setError(err instanceof Error ? err.message : String(err)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Voice transcripts stream in; keep one bubble per turn and update it in place.
  const upsertLive = useCallback(
    (role: 'user' | 'model', text: string, done: boolean) =>
      r.setMessages((ms) => {
        const last = ms[ms.length - 1]
        if (last?.live && last.role === role) return [...ms.slice(0, -1), { ...last, text, live: !done }]
        return [...ms, { id: crypto.randomUUID(), role, text, live: !done }]
      }),
    [r],
  )

  const voice = useLiveVoice({
    onUserText: (text, done) => upsertLive('user', text, done),
    onModelText: (text, done) => upsertLive('model', text, done),
    runTool: r.runTool,
  })

  const send = useCallback(
    (text: string) => {
      const clean = text.trim()
      if (!clean) return
      r.push({ role: 'user', text: clean })
      setDraft('')
      setInterim('')
      if (voice.state === 'listening' && voice.sendText(clean)) return
      void r.sendChat(clean, r.messages)
    },
    [r, voice],
  )

  const dictation = useDictation(send, setInterim)
  const liveOn = voice.state === 'listening' || voice.state === 'connecting'

  const onMic = () => {
    if (config?.gemini) {
      if (liveOn) void voice.stop()
      else void voice.start(r.lang, { fromStationId: r.trip.from, toStationId: r.trip.to, direction: r.direction })
      return
    }
    if (dictation.listening) dictation.stop()
    else dictation.start(r.lang)
  }

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [r.messages, r.candidates, r.booking])

  const showDrop = !r.booking && r.trip.from && r.trip.to && (r.candidates.length > 0 || pinMode)
  const listeningNow = voice.state === 'listening' || dictation.listening
  const statusText = voice.state === 'connecting' ? t.connecting : listeningNow ? interim || t.listening : null
  const err = r.error ?? voice.error ?? dictation.error

  return (
    <div className="rider">
      <header className="rider__head">
        <Logo size={30} tone="light" withWord={false} />
        <div className="rider__title">
          <strong>Onward</strong>
          <span>
            {t.assistant}
            {config && <em className={config.gemini ? 'is-ai' : ''}>{config.gemini ? 'Gemini' : 'offline mode'}</em>}
          </span>
        </div>
        {r.savedThisMonth > 0 && (
          <span className="saved-chip" title={t.savedThisMonth(r.savedThisMonth)}>
            {t.savedChip(r.savedThisMonth)}
          </span>
        )}
        <div className="lang-switch" role="tablist" aria-label="Language">
          {LANGS.map((l) => (
            <button key={l} role="tab" aria-selected={l === r.lang} className={l === r.lang ? 'is-on' : ''} onClick={() => r.setLang(l)}>
              {COPY[l].langLabel}
            </button>
          ))}
        </div>
      </header>

      <DirectionSwitch t={t} direction={r.direction} disabled={r.booking !== null} onChange={r.setDirection} />
      <TripBar t={t} lang={r.lang} trip={r.trip} plan={r.plan} onOpen={() => setPicker(true)} />

      <div className="rider__chat" ref={scroller}>
        {r.messages.map((m) => (
          <div key={m.id} className={`msg msg--${m.role === 'user' ? 'me' : m.role === 'note' ? 'note' : 'bot'} ${m.live ? 'is-live' : ''}`}>
            <p>{m.text}</p>
          </div>
        ))}
        {r.busy && (
          <div className="msg msg--bot msg--thinking">
            <span className="dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
        )}
        {showDrop && (
          <div className="msg msg--card">
            <DropChooser
              key={`${r.direction}:${r.candidates.map((c) => c.label).join('|')}`}
              t={t}
              stationId={r.autoStationId}
              direction={r.direction}
              candidates={r.candidates}
              placeSource={r.placeSource}
              busy={r.busy}
              name={r.name}
              womenOnly={r.womenOnly}
              onWomenOnly={r.setWomenOnly}
              needsHelp={r.needsHelp}
              onNeedsHelp={r.setNeedsHelp}
              onRename={r.rename}
              onBook={(c) => void r.book(c).catch(() => undefined)}
            />
          </div>
        )}
        {r.booking && (
          <div className="msg msg--card">
            <SeatPass t={t} lang={r.lang} booking={r.booking} serverOffsetMs={offset} savedThisMonth={r.savedThisMonth} onCancel={() => void r.cancel()} onRate={(v) => void r.rate(v)} />
          </div>
        )}
        {!r.booking && r.trip.from && r.trip.to && !showDrop && !r.busy && (
          <button className="quick" onClick={() => setPinMode(true)}>
            <Icon name="pin" size={14} /> {dir.dropPin}
          </button>
        )}
        {err && <div className="msg msg--error">{err}</div>}
      </div>

      <footer className={`composer ${listeningNow ? 'composer--rec' : ''}`}>
        {statusText ? (
          <div className="composer__rec">
            <span className="rec-dot" />
            <Waveform live bars={14} />
            <span className="composer__rec-text">{statusText}</span>
          </div>
        ) : (
          <form
            className="composer__field"
            onSubmit={(e) => {
              e.preventDefault()
              send(draft)
            }}
          >
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t.typeHere} aria-label={t.typeHere} maxLength={500} />
            {draft && (
              <button type="submit" className="composer__send" aria-label="Send">
                <Icon name="send" size={18} />
              </button>
            )}
          </form>
        )}
        <button className={`mic ${listeningNow ? 'mic--rec' : ''} ${voice.state === 'connecting' ? 'mic--busy' : ''}`} onClick={onMic} aria-label={liveOn || dictation.listening ? t.stopVoice : t.voiceHint}>
          <Icon name={liveOn || dictation.listening ? 'stop' : 'mic'} size={26} />
        </button>
      </footer>

      {picker && (
        <MetroPicker
          t={t}
          lang={r.lang}
          trip={r.trip}
          onClose={() => setPicker(false)}
          onDone={(trip) => {
            setPicker(false)
            r.chooseTrip(trip)
            r.push({ role: 'model', text: dir.ask })
          }}
        />
      )}
    </div>
  )
}
