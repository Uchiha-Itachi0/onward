import { useEffect, useState } from 'react'
import { apiUrl } from '../lib/config'
import './wake.css'

/** If the API answers slowly (free hosting sleeps when idle), say so instead of looking broken. */
const SLOW_AFTER_MS = 2500

export function WakeBanner() {
  const [state, setState] = useState<'checking' | 'slow' | 'up' | 'down'>('checking')
  useEffect(() => {
    let done = false
    const slow = window.setTimeout(() => !done && setState('slow'), SLOW_AFTER_MS)
    const ping = async (tries: number): Promise<void> => {
      try {
        const res = await fetch(apiUrl('/health'), { cache: 'no-store' })
        if (!res.ok) throw new Error(String(res.status))
        done = true
        setState('up')
      } catch {
        if (tries <= 0) {
          done = true
          return setState('down')
        }
        await new Promise((r) => window.setTimeout(r, 4000))
        return ping(tries - 1)
      }
    }
    void ping(15)
    return () => {
      done = true
      window.clearTimeout(slow)
    }
  }, [])
  if (state === 'checking' || state === 'up') return null
  return (
    <div className={`wake wake--${state}`} role="status">
      {state === 'slow' ? (
        <>
          <span className="wake__spin" aria-hidden="true" />
          Waking the live server, up to a minute…
        </>
      ) : (
        <>
          Can’t reach the live server right now.
          <button onClick={() => location.reload()}>Try again</button>
        </>
      )}
    </div>
  )
}
