import { useCallback, useEffect, useRef, useState } from 'react'
import { GoogleGenAI, type FunctionCall, type LiveServerMessage, type Session } from '@google/genai'
import type { Lang, TripDirection } from '@onward/shared'
import { api } from '../../../lib/api'
import { createPlayer, startMic, type Mic, type Player } from './audio'

/**
 * Gemini Live voice session. The server mints a one-use token with the prompt and tools
 * locked in, so our API key never reaches the browser. Tools run here, in the page.
 */
export type VoiceState = 'idle' | 'connecting' | 'listening' | 'error'

export interface VoiceHandlers {
  onUserText(text: string, turnDone: boolean): void
  onModelText(text: string, turnDone: boolean): void
  runTool(call: FunctionCall): Promise<Record<string, unknown>>
}

/** What the server bakes into the voice prompt: the trip so far and its direction. */
export interface VoiceContext {
  fromStationId: string | null
  toStationId: string | null
  direction: TripDirection
}

const MIME = 'audio/pcm;rate=16000'

export function useLiveVoice(handlers: VoiceHandlers) {
  const [state, setState] = useState<VoiceState>('idle')
  const [error, setError] = useState<string | null>(null)
  const session = useRef<Session | null>(null)
  const mic = useRef<Mic | null>(null)
  const player = useRef<Player | null>(null)
  const h = useRef(handlers)
  h.current = handlers
  const userBuf = useRef('')
  const modelBuf = useRef('')

  const cleanup = useCallback(async () => {
    const m = mic.current
    const p = player.current
    const s = session.current
    mic.current = null
    player.current = null
    session.current = null
    await m?.stop().catch(() => undefined)
    await p?.close().catch(() => undefined)
    try {
      s?.close()
    } catch {
      /* already closed */
    }
  }, [])

  const onMessage = useCallback((msg: LiveServerMessage) => {
    const content = msg.serverContent
    if (content?.interrupted) player.current?.interrupt()
    for (const part of content?.modelTurn?.parts ?? []) if (part.inlineData?.data) player.current?.play(part.inlineData.data)

    if (content?.inputTranscription?.text) {
      userBuf.current += content.inputTranscription.text
      h.current.onUserText(userBuf.current.trim(), false)
    }
    if (content?.outputTranscription?.text) {
      if (userBuf.current) {
        h.current.onUserText(userBuf.current.trim(), true)
        userBuf.current = ''
      }
      modelBuf.current += content.outputTranscription.text
      h.current.onModelText(modelBuf.current.trim(), false)
    }
    if (content?.turnComplete) {
      if (modelBuf.current) h.current.onModelText(modelBuf.current.trim(), true)
      modelBuf.current = ''
    }

    const calls = msg.toolCall?.functionCalls ?? []
    if (calls.length && session.current) {
      const s = session.current
      void Promise.all(
        calls.map(async (call) => {
          try {
            return { id: call.id, name: call.name ?? '', response: { output: await h.current.runTool(call) } }
          } catch (err) {
            return { id: call.id, name: call.name ?? '', response: { error: err instanceof Error ? err.message : String(err) } }
          }
        }),
      ).then((functionResponses) => s.sendToolResponse({ functionResponses }))
    }
  }, [])

  const start = useCallback(
    async (lang: Lang, ctx: VoiceContext) => {
      if (state === 'connecting' || state === 'listening') return
      setError(null)
      setState('connecting')
      try {
        player.current = await createPlayer()
        const { token, model } = await api.liveToken({ lang, ...ctx })
        const ai = new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: 'v1beta' } })
        session.current = await ai.live.connect({
          model,
          config: { sessionResumption: {} },
          callbacks: {
            onmessage: onMessage,
            onerror: () => {
              setError('Voice connection dropped. Tap the mic to reconnect.')
              setState('error')
              void cleanup()
            },
            onclose: () => {
              setState((s) => (s === 'error' ? s : 'idle'))
              void cleanup()
            },
          },
        })
        const s = session.current
        mic.current = await startMic((chunk) => s.sendRealtimeInput({ audio: { data: chunk, mimeType: MIME } }))
        setState('listening')
      } catch (err) {
        await cleanup()
        setError(err instanceof Error ? err.message : 'Could not start voice.')
        setState('error')
      }
    },
    [state, onMessage, cleanup],
  )

  const stop = useCallback(async () => {
    try {
      session.current?.sendRealtimeInput({ audioStreamEnd: true })
    } catch {
      /* closed */
    }
    await cleanup()
    setState('idle')
  }, [cleanup])

  /** Typed text goes into the same live conversation while voice is on. */
  const sendText = useCallback((text: string) => {
    if (!session.current) return false
    session.current.sendRealtimeInput({ text })
    return true
  }, [])

  useEffect(() => () => void cleanup(), [cleanup])

  return { state, error, start, stop, sendText, level: () => mic.current?.level() ?? 0 }
}
