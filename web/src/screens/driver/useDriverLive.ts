import { useCallback, useEffect, useRef, useState } from 'react'
import { GoogleGenAI, type FunctionCall, type LiveServerMessage, type Session } from '@google/genai'
import { ApiError, api } from '../../lib/api'
import { createPlayer, startMic, type Mic, type Player } from '../rider/voice/audio'
import { decisionOf, upsertLine, type Speaker, type TranscriptLine, type VoiceDecision } from './liveTranscript'

/**
 * The driver's Gemini Live session: the server mints a one-use token already holding the
 * offer, the model reads it aloud, and the driver answers in their own words. The model's
 * accept_ride / skip_ride tool calls run here and end the session.
 */
export type TalkState = 'idle' | 'connecting' | 'live' | 'ended' | 'error' | 'unavailable'

export interface DriverAuth {
  id: string
  token: string
}

export interface DriverLiveOptions {
  auth: DriverAuth
  onDecision: (decision: VoiceDecision) => Promise<void> | void
  /** The server has no Gemini key (503): the caller falls back to browser speech. */
  onUnavailable: () => void
}

export interface DriverLive {
  state: TalkState
  error: string | null
  lines: readonly TranscriptLine[]
  start: () => Promise<void>
  stop: () => void
}

/** How long Gemini gets to say "okay, ride accepted" before the session closes. */
const CONFIRMATION_MS = 4000
const MIME = 'audio/pcm;rate=16000'
const HTTP_UNAVAILABLE = 503
const KICKOFF = 'Read me the offer.'
const DROPPED = 'Voice connection dropped. Tap Accept or Skip.'

const messageOf = (err: unknown): string => (err instanceof Error ? err.message : 'Could not start voice.')

export function useDriverLive({ auth, onDecision, onUnavailable }: DriverLiveOptions): DriverLive {
  const [state, setState] = useState<TalkState>('idle')
  const [error, setError] = useState<string | null>(null)
  const [lines, setLines] = useState<readonly TranscriptLine[]>([])
  const session = useRef<Session | null>(null)
  const mic = useRef<Mic | null>(null)
  const player = useRef<Player | null>(null)
  const decided = useRef(false)
  /** Bumped by stop and unmount so a start still awaiting the network gives up. */
  const attempt = useRef(0)
  const buffers = useRef<Record<Speaker, string>>({ driver: '', dispatch: '' })
  const opts = useRef({ auth, onDecision, onUnavailable })
  useEffect(() => {
    opts.current = { auth, onDecision, onUnavailable }
  }, [auth, onDecision, onUnavailable])

  const cleanup = useCallback(() => {
    const m = mic.current
    const p = player.current
    const s = session.current
    mic.current = null
    player.current = null
    session.current = null
    void m?.stop().catch(() => undefined)
    void p?.close().catch(() => undefined)
    try {
      s?.close()
    } catch {
      /* already closed */
    }
  }, [])

  const say = useCallback((who: Speaker, chunk: string, done: boolean) => {
    buffers.current = { ...buffers.current, [who]: buffers.current[who] + chunk }
    const text = buffers.current[who].trim()
    if (text) setLines((prev) => upsertLine(prev, who, text, done))
    if (done) buffers.current = { ...buffers.current, [who]: '' }
  }, [])

  const hangUpTimer = useRef<number | null>(null)
  const hangUp = useCallback(() => {
    if (hangUpTimer.current !== null) window.clearTimeout(hangUpTimer.current)
    hangUpTimer.current = null
    cleanup()
    setState('ended')
  }, [cleanup])

  const runTools = useCallback(
    async (s: Session, calls: readonly FunctionCall[]) => {
      const functionResponses = await Promise.all(
        calls.map(async (call) => {
          const decision = decisionOf(call.name)
          const base = { id: call.id, name: call.name ?? '' }
          if (!decision) return { ...base, response: { error: `Unknown tool ${call.name ?? ''}` } }
          if (decided.current) return { ...base, response: { output: 'Already answered.' } }
          decided.current = true
          try {
            await opts.current.onDecision(decision)
            return { ...base, response: { output: decision === 'accept' ? 'Ride accepted.' : 'Ride skipped.' } }
          } catch (err) {
            return { ...base, response: { error: messageOf(err) } }
          }
        }),
      )
      try {
        s.sendToolResponse({ functionResponses })
      } catch {
        /* session already closed */
      }
      // Let Gemini say its short confirmation, then hang up (on turnComplete, or after a few seconds).
      if (decided.current) hangUpTimer.current = window.setTimeout(hangUp, CONFIRMATION_MS)
    },
    [hangUp],
  )

  const onMessage = useCallback(
    (msg: LiveServerMessage) => {
      const content = msg.serverContent
      if (content?.interrupted) player.current?.interrupt()
      for (const part of content?.modelTurn?.parts ?? []) if (part.inlineData?.data) player.current?.play(part.inlineData.data)
      if (content?.inputTranscription?.text) say('driver', content.inputTranscription.text, false)
      if (content?.outputTranscription?.text) {
        if (buffers.current.driver) say('driver', '', true)
        say('dispatch', content.outputTranscription.text, false)
      }
      if (content?.turnComplete && buffers.current.dispatch) say('dispatch', '', true)
      if (content?.turnComplete && decided.current) hangUp()
      const calls = msg.toolCall?.functionCalls ?? []
      if (calls.length > 0 && session.current) void runTools(session.current, calls)
    },
    [say, runTools, hangUp],
  )

  const fail = useCallback(
    (message: string) => {
      cleanup()
      // Once the driver has answered, a dropped socket is expected, not an error.
      if (decided.current) return
      setError(message)
      setState('error')
    },
    [cleanup],
  )

  const start = useCallback(async () => {
    if (state === 'connecting' || state === 'live') return
    setError(null)
    setLines([])
    decided.current = false
    buffers.current = { driver: '', dispatch: '' }
    setState('connecting')
    const mine = ++attempt.current
    const abandoned = () => {
      if (mine === attempt.current) return false
      cleanup()
      return true
    }
    try {
      // Created inside the tap so the browser lets it play.
      player.current = await createPlayer()
      if (abandoned()) return
      const { id, token } = opts.current.auth
      const live = await api.driverLiveToken(id, token)
      if (abandoned()) return
      const ai = new GoogleGenAI({ apiKey: live.token, httpOptions: { apiVersion: 'v1beta' } })
      const s = await ai.live.connect({
        model: live.model,
        config: { sessionResumption: {} },
        callbacks: {
          onmessage: onMessage,
          onerror: () => fail(DROPPED),
          onclose: () => {
            setState((prev) => (prev === 'error' || prev === 'ended' || prev === 'unavailable' ? prev : 'idle'))
            cleanup()
          },
        },
      })
      session.current = s
      if (abandoned()) return
      s.sendRealtimeInput({ text: KICKOFF })
      mic.current = await startMic((chunk) => session.current?.sendRealtimeInput({ audio: { data: chunk, mimeType: MIME } }))
      if (abandoned()) return
      setState((prev) => (prev === 'connecting' ? 'live' : prev))
    } catch (err) {
      if (mine !== attempt.current) return
      if (err instanceof ApiError && err.status === HTTP_UNAVAILABLE) {
        cleanup()
        setState('unavailable')
        opts.current.onUnavailable()
        return
      }
      fail(messageOf(err))
    }
  }, [state, onMessage, fail, cleanup])

  const stop = useCallback(() => {
    attempt.current += 1
    try {
      session.current?.sendRealtimeInput({ audioStreamEnd: true })
    } catch {
      /* closed */
    }
    cleanup()
    setState((prev) => (prev === 'connecting' || prev === 'live' ? 'idle' : prev))
  }, [cleanup])

  useEffect(
    () => () => {
      attempt.current += 1
      cleanup()
    },
    [cleanup],
  )

  return { state, error, lines, start, stop }
}
