import { useCallback, useEffect, useRef, useState } from 'react'
import type { BoardView } from '@onward/shared'
import { speakText } from '../../lib/speech'
import { bayAnnouncement, poolsNewlyAtBay, type Announcement } from './announcements'

/**
 * Spoken bay announcements. Every pool that newly gets a bay is queued once (Marathi, then
 * English) and played one at a time. Pools already on the board when sound is turned on
 * are treated as old news, so switching on never floods the platform.
 */
export interface Announcer {
  /** The announcement being read out right now, if any. */
  speaking: Announcement | null
}

export function useAnnouncements(board: BoardView | null, enabled: boolean): Announcer {
  const [speaking, setSpeaking] = useState<Announcement | null>(null)
  const seen = useRef<ReadonlySet<string>>(new Set())
  const queue = useRef<readonly Announcement[]>([])
  const playing = useRef(false)
  const current = useRef<AbortController | null>(null)

  const pump = useCallback(async () => {
    if (playing.current) return
    playing.current = true
    while (queue.current.length > 0) {
      const [next, ...rest] = queue.current
      queue.current = rest
      const ctrl = new AbortController()
      current.current = ctrl
      setSpeaking(next)
      await speakText(next.mr, 'mr', ctrl.signal)
      if (!ctrl.signal.aborted) await speakText(next.en, 'en', ctrl.signal)
    }
    current.current = null
    playing.current = false
    setSpeaking(null)
  }, [])

  useEffect(() => {
    if (!board) return
    const fresh = poolsNewlyAtBay(seen.current, board.pools)
    if (fresh.length === 0) return
    seen.current = new Set([...seen.current, ...fresh.map((p) => p.id)])
    if (!enabled) return
    queue.current = [...queue.current, ...fresh.map(bayAnnouncement)]
    void pump()
  }, [board, enabled, pump])

  useEffect(() => {
    if (enabled) return
    queue.current = []
    current.current?.abort()
  }, [enabled])

  useEffect(
    () => () => {
      queue.current = []
      current.current?.abort()
    },
    [],
  )

  return { speaking }
}
