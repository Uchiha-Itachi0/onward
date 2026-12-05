import { useCallback, useEffect, useRef, useState } from 'react'
import type { BoardView } from '@onward/shared'
import { speakText } from '../../lib/speech'
import { ANNOUNCE_ORDER, bayAnnouncement, poolsNewlyAtBay, type AnnounceLang, type Announcement } from './announcements'

/**
 * Spoken bay announcements. Every pool that newly gets a bay is queued once and read in the
 * chosen languages (Marathi, Hindi, English, in that order), one at a time. Pools already on
 * the board when sound is turned on are treated as old news, so switching on never floods
 * the platform. `announce` reads anything out on demand, even with automatic sound off.
 */
export interface Announcer {
  /** The announcement being read out right now, if any. */
  speaking: Announcement | null
  /** Read these out now, after anything already playing. */
  announce: (items: readonly Announcement[]) => void
  /** Stop speaking and drop the queue. */
  stop: () => void
}

export function useAnnouncements(board: BoardView | null, enabled: boolean, langs: readonly AnnounceLang[]): Announcer {
  const [speaking, setSpeaking] = useState<Announcement | null>(null)
  const seen = useRef<ReadonlySet<string>>(new Set())
  const queue = useRef<readonly Announcement[]>([])
  const playing = useRef(false)
  const current = useRef<AbortController | null>(null)
  const langsRef = useRef(langs)
  langsRef.current = langs

  const pump = useCallback(async () => {
    if (playing.current) return
    playing.current = true
    while (queue.current.length > 0) {
      const [next, ...rest] = queue.current
      queue.current = rest
      const ctrl = new AbortController()
      current.current = ctrl
      setSpeaking(next)
      for (const lang of ANNOUNCE_ORDER.filter((l) => langsRef.current.includes(l))) {
        if (ctrl.signal.aborted) break
        await speakText(next[lang], lang, ctrl.signal)
      }
    }
    current.current = null
    playing.current = false
    setSpeaking(null)
  }, [])

  const announce = useCallback(
    (items: readonly Announcement[]) => {
      if (items.length === 0) return
      queue.current = [...queue.current, ...items]
      void pump()
    },
    [pump],
  )

  const stop = useCallback(() => {
    queue.current = []
    current.current?.abort()
  }, [])

  useEffect(() => {
    if (!board) return
    const fresh = poolsNewlyAtBay(seen.current, board.pools)
    if (fresh.length === 0) return
    seen.current = new Set([...seen.current, ...fresh.map((p) => p.id)])
    if (enabled) announce(fresh.map(bayAnnouncement))
  }, [board, enabled, announce])

  useEffect(() => {
    if (!enabled) stop()
  }, [enabled, stop])

  useEffect(() => stop, [stop])

  return { speaking, announce, stop }
}
