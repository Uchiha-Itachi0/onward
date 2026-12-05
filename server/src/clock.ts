/**
 * Wall clock in India Standard Time. With DEMO_CLOCK set, time starts at that IST time when
 * the server boots and runs forward in real time, so demos work outside metro hours.
 */
const IST_OFFSET_MIN = 330

export interface Clock {
  /** Epoch milliseconds (virtual when a demo clock is set). */
  now(): number
  /** Minutes since midnight IST. */
  minuteOfDay(at?: number): number
  /** Epoch ms for a given IST minute-of-day on the current IST day. */
  atMinute(minute: number): number
  /** Demo only: jump the clock forward. Returns the new now. */
  advance(ms: number): number
}

export function createClock(demoClock?: string, real: () => number = Date.now): Clock {
  const bootReal = real()
  let offsetMs = demoClock ? demoOffset(demoClock, bootReal) : 0
  const now = () => real() + offsetMs

  const minuteOfDay = (at = now()) => {
    const istMs = at + IST_OFFSET_MIN * 60_000
    return Math.floor((istMs % 86_400_000) / 60_000)
  }

  const atMinute = (minute: number) => {
    const n = now()
    return n + (minute - minuteOfDay(n)) * 60_000 - (((n + IST_OFFSET_MIN * 60_000) % 60_000))
  }

  const advance = (ms: number) => {
    offsetMs += Math.max(0, ms)
    return now()
  }

  return { now, minuteOfDay, atMinute, advance }
}

function demoOffset(hhmm: string, realNow: number): number {
  const [h, m] = hhmm.split(':').map(Number)
  const istMs = realNow + IST_OFFSET_MIN * 60_000
  const dayStart = istMs - (istMs % 86_400_000)
  const targetIst = dayStart + (h * 60 + m) * 60_000
  return targetIst - istMs
}
