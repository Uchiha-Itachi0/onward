/**
 * The server can run a demo clock that is hours away from this device's clock, so every
 * time on screen is the server's time: device time + an offset learned from BoardView.now.
 * All times are shown in India Standard Time.
 */
const IST_OFFSET_MS = 330 * 60_000
const SECONDS_PER_DAY = 86_400
const HALF_DAY_SECONDS = SECONDS_PER_DAY / 2

export const pad2 = (n: number): string => String(n).padStart(2, '0')

/** How far the server clock is ahead of this device, measured when a board arrives. */
export const offsetFromServerNow = (serverNowIso: string): number => Date.parse(serverNowIso) - Date.now()

export interface ClockParts {
  h: number
  m: number
  s: number
}

export function istParts(epochMs: number): ClockParts {
  const d = new Date(epochMs + IST_OFFSET_MS)
  return { h: d.getUTCHours(), m: d.getUTCMinutes(), s: d.getUTCSeconds() }
}

/** "HH:MM" in IST for an epoch time or ISO string. */
export function formatIst(at: number | string): string {
  const ms = typeof at === 'string' ? Date.parse(at) : at
  if (!Number.isFinite(ms)) return '--:--'
  const { h, m } = istParts(ms)
  return `${pad2(h)}:${pad2(m)}`
}

/** Seconds from the server's now until an "HH:MM" IST time, wrapping around midnight. */
export function secondsUntil(hhmm: string, serverNowMs: number): number {
  const [h, m] = hhmm.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0
  const now = istParts(serverNowMs)
  const diff = h * 3600 + m * 60 - (now.h * 3600 + now.m * 60 + now.s)
  if (diff < -HALF_DAY_SECONDS) return diff + SECONDS_PER_DAY
  if (diff > HALF_DAY_SECONDS) return diff - SECONDS_PER_DAY
  return diff
}

/** "MM:SS" for a countdown in seconds. */
export const formatCountdown = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds))
  return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`
}
