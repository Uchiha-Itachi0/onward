import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Waveform } from '../../components/ui'
import { speakWithGemini } from '../../lib/speech'
import type { DriverCopy, DriverLang } from './copy'
import type { VoiceDecision } from './liveTranscript'
import { useDriverLive, type DriverAuth } from './useDriverLive'
import { speak, useYesListener } from './voice'
import './driver-voice.css'

/**
 * Voice on the offer sheet: "Listen" reads the offer (Gemini TTS, browser voice as
 * fallback) and "Talk" opens a Gemini Live conversation. Without a Gemini key the server
 * answers 503 and Talk falls back to the browser's yes/no listener.
 */
const TRANSCRIPT_LINES = 4

interface OfferVoiceProps {
  t: DriverCopy
  lang: DriverLang
  auth: DriverAuth
  announcement: string
  expired: boolean
  busy: boolean
  onAccept: () => void | Promise<void>
  onDecline: () => void | Promise<void>
}

/** Plays one announcement at a time; stops it if the sheet closes. */
function useListen(lang: DriverLang) {
  const [playing, setPlaying] = useState(false)
  const current = useRef<AbortController | null>(null)
  useEffect(() => () => current.current?.abort(), [])
  const play = useCallback(
    async (text: string) => {
      if (current.current) return
      const ctrl = new AbortController()
      current.current = ctrl
      setPlaying(true)
      try {
        await speakWithGemini(text, lang, ctrl.signal)
      } catch {
        if (!ctrl.signal.aborted) speak(text, lang)
      } finally {
        current.current = null
        setPlaying(false)
      }
    },
    [lang],
  )
  return { playing, play }
}

export function OfferVoice({ t, lang, auth, announcement, expired, busy, onAccept, onDecline }: OfferVoiceProps) {
  const listen = useListen(lang)
  const yes = useYesListener(lang, () => void onAccept())
  const [liveMissing, setLiveMissing] = useState(false)
  const startYes = yes.start
  const onDecision = useCallback((d: VoiceDecision) => (d === 'accept' ? onAccept() : onDecline()), [onAccept, onDecline])
  const onUnavailable = useCallback(() => {
    setLiveMissing(true)
    startYes()
  }, [startYes])
  const talk = useDriverLive({ auth, onDecision, onUnavailable })
  const stopTalk = talk.stop

  useEffect(() => {
    if (expired) stopTalk()
  }, [expired, stopTalk])

  const talking = talk.state === 'live' || talk.state === 'connecting'

  return (
    <>
      <button className="d-listen" onClick={() => void listen.play(announcement)} disabled={listen.playing || talking}>
        {listen.playing ? <Waveform live bars={10} color="#fff" /> : <Icon name="speaker" size={20} />}
        {t.listen}
      </button>
      {liveMissing ? (
        <YesFallback t={t} yes={yes} busy={busy} expired={expired} />
      ) : (
        !expired && (
          <div className="d-talk">
            <button
              className={`d-talk__btn ${talking ? 'is-on' : ''}`}
              onClick={() => (talking ? stopTalk() : void talk.start())}
              disabled={busy || talk.state === 'connecting' || talk.state === 'ended'}
            >
              {talk.state === 'live' ? <Waveform live bars={14} /> : <Icon name="mic" size={18} />}
              {talk.state === 'connecting' ? t.talkConnecting : talk.state === 'live' ? t.talkEnd : talk.state === 'ended' ? t.talkEnded : t.talk}
            </button>
            {talk.lines.length > 0 && (
              <ol className="d-talk__lines" aria-live="polite" aria-label="Voice transcript">
                {talk.lines.slice(-TRANSCRIPT_LINES).map((line) => (
                  <li key={line.id} className={`d-talk__line d-talk__line--${line.who}`}>
                    <span>{line.who === 'driver' ? t.you : t.dispatch}</span>
                    {line.text}
                  </li>
                ))}
              </ol>
            )}
            {talk.state === 'error' && (
              <p className="d-voice__note" role="alert">
                {talk.error ?? t.talkError}
              </p>
            )}
          </div>
        )
      )}
    </>
  )
}

interface YesFallbackProps {
  t: DriverCopy
  yes: ReturnType<typeof useYesListener>
  busy: boolean
  expired: boolean
}

/** The original browser listener: say yes / ho to accept. */
function YesFallback({ t, yes, busy, expired }: YesFallbackProps) {
  if (!yes.supported) return expired ? null : <p className="d-voice__note" role="status">{t.micError}</p>
  return (
    <>
      {!expired && (
        <button className={`d-voice ${yes.state === 'listening' ? 'is-on' : ''}`} onClick={yes.start} disabled={busy || yes.state === 'listening'}>
          {yes.state === 'listening' ? <Waveform live bars={14} /> : <Icon name="mic" size={18} />}
          {yes.state === 'listening' ? t.listening : t.sayYes}
        </button>
      )}
      {yes.state === 'no-match' && <p className="d-voice__note" role="status">{t.heardNo}</p>}
      {yes.state === 'error' && <p className="d-voice__note" role="status">{t.micError}</p>}
    </>
  )
}
