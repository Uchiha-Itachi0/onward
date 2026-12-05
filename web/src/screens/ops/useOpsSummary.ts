import { useEffect, useState } from 'react'
import type { OpsSummary } from '@onward/shared'
import { api } from '../../lib/api'

export const OPS_REFRESH_MS = 15_000

export interface OpsFeed {
  /** Latest summary for the requested station, or null until the first one arrives. */
  summary: OpsSummary | null
  /** User-safe message from the last failed fetch; cleared by the next success. */
  error: string | null
}

const message = (err: unknown): string => (err instanceof Error ? err.message : 'Could not load the dashboard.')

interface FeedState extends OpsFeed {
  stationId: string
}

/** Loads the ops summary for a station and refreshes it every 15 s while the tab is visible. */
export function useOpsSummary(stationId: string): OpsFeed {
  const [feed, setFeed] = useState<FeedState>({ stationId, summary: null, error: null })

  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const summary = await api.ops(stationId)
        if (alive) setFeed({ stationId, summary, error: null })
      } catch (err) {
        if (alive) setFeed((prev) => ({ stationId, summary: prev.stationId === stationId ? prev.summary : null, error: message(err) }))
      }
    }
    void load()
    const timer = window.setInterval(() => {
      if (!document.hidden) void load()
    }, OPS_REFRESH_MS)
    const onVisible = () => {
      if (!document.hidden) void load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [stationId])

  // Never show one station's numbers under another station's name while the new one loads.
  return feed.stationId === stationId ? { summary: feed.summary, error: feed.error } : { summary: null, error: null }
}
