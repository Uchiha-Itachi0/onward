import { useCallback, useRef, useState } from 'react'
import type { Lang } from '@onward/shared'

/**
 * Browser speech-to-text (Web Speech API) for when the server has no Gemini key.
 * The transcript is sent through the normal chat, so the flow is the same, just without
 * the spoken replies.
 */
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}

type RecognitionCtor = new () => Recognition
const Ctor = (): RecognitionCtor | null => {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const LOCALE: Record<Lang, string> = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' }

export function useDictation(onFinal: (text: string) => void, onInterim: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rec = useRef<Recognition | null>(null)
  const supported = Ctor() !== null

  const start = useCallback(
    (lang: Lang) => {
      const C = Ctor()
      if (!C) {
        setError('Voice typing is not supported in this browser. Try Chrome, or type instead.')
        return
      }
      setError(null)
      const r = new C()
      r.lang = LOCALE[lang]
      r.interimResults = true
      r.continuous = false
      r.onresult = (e) => {
        const last = e.results[e.results.length - 1]
        const text = last[0].transcript
        if (last.isFinal) onFinal(text)
        else onInterim(text)
      }
      r.onerror = (e) => setError(e.error === 'not-allowed' ? 'Microphone permission was denied.' : 'Did not catch that. Try again.')
      r.onend = () => setListening(false)
      rec.current = r
      r.start()
      setListening(true)
    },
    [onFinal, onInterim],
  )

  const stop = useCallback(() => {
    rec.current?.stop()
    setListening(false)
  }, [])

  return { supported, listening, error, start, stop }
}
