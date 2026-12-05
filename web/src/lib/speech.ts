import type { Lang } from '@onward/shared'
import { api } from './api'

/**
 * Speech output shared by the driver screen and the exit board: Gemini TTS first (a WAV
 * from the server), the browser's own speechSynthesis when that fails. Every call
 * resolves when the audio has finished, or straight away if it is aborted.
 */
const BROWSER_RATE = 0.95
/** Safety net: some browsers never fire `end` on speechSynthesis. */
const BROWSER_SPEECH_MAX_MS = 20_000
const BCP47: Record<Lang, string> = { en: 'en-IN', mr: 'mr-IN', hi: 'hi-IN' }

export const canBrowserSpeak = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window

function pickVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices()
  if (lang === 'en') return voices.find((v) => v.lang === 'en-IN') ?? voices.find((v) => v.lang.startsWith('en'))
  // Marathi voices are rare; Hindi shares the script and reads Marathi passably.
  return voices.find((v) => v.lang.startsWith(lang)) ?? voices.find((v) => v.lang.startsWith('hi'))
}

/** Plays an audio URL to the end. Rejects if the browser refuses to play it. */
function playUrl(url: string, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const audio = new Audio(url)
    const finish = () => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }
    const onAbort = () => {
      audio.pause()
      finish()
    }
    if (signal?.aborted) return resolve()
    signal?.addEventListener('abort', onAbort)
    audio.onended = finish
    audio.onerror = () => {
      signal?.removeEventListener('abort', onAbort)
      reject(new Error('Could not play the announcement.'))
    }
    audio.play().catch((err: unknown) => {
      signal?.removeEventListener('abort', onAbort)
      reject(err instanceof Error ? err : new Error('Audio playback was blocked.'))
    })
  })
}

/** Gemini TTS. Throws (ApiError 503 without a key, or a playback error) so callers can fall back. */
export async function speakWithGemini(text: string, lang: Lang, signal?: AbortSignal): Promise<void> {
  const url = await api.speak(text, lang)
  try {
    if (!signal?.aborted) await playUrl(url, signal)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Browser speech. Never rejects; resolves immediately where speechSynthesis is missing. */
export function speakWithBrowser(text: string, lang: Lang, signal?: AbortSignal): Promise<void> {
  if (!canBrowserSpeak() || signal?.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text)
    const voice = pickVoice(lang)
    if (voice) utterance.voice = voice
    utterance.lang = voice?.lang ?? BCP47[lang]
    utterance.rate = BROWSER_RATE
    const timer = window.setTimeout(() => done(), BROWSER_SPEECH_MAX_MS)
    const onAbort = () => {
      window.speechSynthesis.cancel()
      done()
    }
    function done() {
      window.clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }
    signal?.addEventListener('abort', onAbort)
    utterance.onend = done
    utterance.onerror = done
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
  })
}

/** Gemini voice, falling back to the browser's voice on any error. */
export async function speakText(text: string, lang: Lang, signal?: AbortSignal): Promise<void> {
  try {
    await speakWithGemini(text, lang, signal)
  } catch {
    await speakWithBrowser(text, lang, signal)
  }
}
