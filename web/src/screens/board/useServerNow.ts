import { useEffect, useState } from 'react'
import { useNow } from '../../lib/route'

/** The server's current time (epoch ms), ticking locally between board updates. */
export function useServerNow(offsetMs: number | null, intervalMs = 1000): number {
  const now = useNow(intervalMs)
  return now.getTime() + (offsetMs ?? 0)
}

/** True only after `value` has stayed true for `delayMs`, so brief blips don't flash a badge. */
export function useSettled(value: boolean, delayMs: number): boolean {
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (!value) return
    const id = window.setTimeout(() => setSettled(true), delayMs)
    return () => {
      window.clearTimeout(id)
      setSettled(false)
    }
  }, [value, delayMs])
  return value && settled
}
