import { useCallback, useEffect, useRef, useState } from 'react'
import type { DriverLang } from './copy'

/**
 * Browser speech: read an offer aloud (speechSynthesis) and accept it by saying yes
 * (Web Speech recognition). Both degrade quietly where the browser lacks them.
 */
const SPEECH_RATE = 0.95
const RECOGNITION_ALTERNATIVES = 3
const YES_WORDS = new Set(['yes', 'yeah', 'yep', 'haan', 'haa', 'han', 'ho', 'hoy', 'हो', 'होय', 'हां', 'हाँ'])

export const canSpeak = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window

export function speak(text: string, lang: DriverLang): void {
  if (!canSpeak()) return
  const utterance = new SpeechSynthesisUtterance(text)
  const voices = window.speechSynthesis.getVoices()
  const voice =
    lang === 'mr'
      ? (voices.find((v) => v.lang.startsWith('mr')) ?? voices.find((v) => v.lang.startsWith('hi')))
      : (voices.find((v) => v.lang === 'en-IN') ?? voices.find((v) => v.lang.startsWith('en')))
  if (voice) utterance.voice = voice
  utterance.lang = voice?.lang ?? (lang === 'mr' ? 'hi-IN' : 'en-IN')
  utterance.rate = SPEECH_RATE
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(utterance)
}

/* Minimal typing for the Web Speech API, which TypeScript's DOM lib does not ship. */
interface RecognitionAlternative {
  transcript: string
}
interface RecognitionEvent {
  results: ArrayLike<ArrayLike<RecognitionAlternative>>
}
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  onresult: ((e: RecognitionEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  abort: () => void
}
type RecognitionCtor = new () => Recognition

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** True if any recognised alternative contains a yes word in English, Hindi or Marathi. */
export function heardYes(transcripts: readonly string[]): boolean {
  return transcripts.some((t) =>
    t
      .toLowerCase()
      .split(/[\s,.!?।]+/)
      .some((word) => YES_WORDS.has(word)),
  )
}

export type ListenState = 'idle' | 'listening' | 'no-match' | 'error'

export interface YesListener {
  supported: boolean
  state: ListenState
  start: () => void
}

export function useYesListener(lang: DriverLang, onYes: () => void): YesListener {
  const [state, setState] = useState<ListenState>('idle')
  const [supported] = useState(() => recognitionCtor() !== null)
  const recRef = useRef<Recognition | null>(null)
  const onYesRef = useRef(onYes)
  useEffect(() => {
    onYesRef.current = onYes
  }, [onYes])

  useEffect(() => () => recRef.current?.abort(), [])

  const start = useCallback(() => {
    const Ctor = recognitionCtor()
    if (!Ctor) return
    recRef.current?.abort()
    const rec = new Ctor()
    rec.lang = lang === 'mr' ? 'mr-IN' : 'en-IN'
    rec.interimResults = false
    rec.continuous = false
    rec.maxAlternatives = RECOGNITION_ALTERNATIVES
    rec.onresult = (e) => {
      const transcripts = Array.from(e.results).flatMap((result) => Array.from(result).map((alt) => alt.transcript))
      if (heardYes(transcripts)) {
        setState('idle')
        onYesRef.current()
      } else {
        setState('no-match')
      }
    }
    rec.onerror = (e) => setState(e.error === 'no-speech' ? 'no-match' : 'error')
    rec.onend = () => setState((s) => (s === 'listening' ? 'no-match' : s))
    recRef.current = rec
    try {
      rec.start()
      setState('listening')
    } catch {
      setState('error')
    }
  }, [lang])

  return { supported, state, start }
}
