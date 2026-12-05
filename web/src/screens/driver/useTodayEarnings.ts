import { useEffect, useState } from 'react'
import type { PoolView } from '@onward/shared'

const KEY = 'onward.driver.earnings'
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000

interface Ledger {
  day: string
  rides: Record<string, number>
}

const istDay = () => new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10)

function readLedger(): Ledger {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed = raw ? (JSON.parse(raw) as Ledger) : null
    if (parsed && parsed.day === istDay()) return parsed
  } catch {
    /* corrupted: start the day fresh */
  }
  return { day: istDay(), rides: {} }
}

/** Rides this driver accepted today (IST) and what they paid, kept on the phone. */
export function useTodayEarnings(ride: PoolView | null): { rides: number; rupees: number } {
  const [ledger, setLedger] = useState(readLedger)
  useEffect(() => {
    if (!ride || ride.driver === null || ledger.rides[ride.id] !== undefined) return
    const next = { ...readLedger() }
    next.rides = { ...next.rides, [ride.id]: ride.driverTotal }
    localStorage.setItem(KEY, JSON.stringify(next))
    setLedger(next)
  }, [ride, ledger])
  const amounts = Object.values(ledger.rides)
  return { rides: amounts.length, rupees: amounts.reduce((a, b) => a + b, 0) }
}
