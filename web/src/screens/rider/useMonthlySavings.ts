import { useCallback, useEffect, useState } from 'react'
import type { BookingView } from '@onward/shared'
import { SAVINGS_KEY, parseLedger, recordSaving, totalForMonth, type SavingsLedger } from './savings'

function loadLedger(): SavingsLedger {
  try {
    return parseLedger(localStorage.getItem(SAVINGS_KEY))
  } catch {
    return parseLedger(null)
  }
}

function saveLedger(ledger: SavingsLedger): void {
  try {
    localStorage.setItem(SAVINGS_KEY, JSON.stringify(ledger))
  } catch {
    /* storage full or blocked: the total still shows for this session */
  }
}

export interface MonthlySavings {
  /** Rupees saved with Onward this calendar month. */
  total: number
  /** Counts a booking's saving if it has boarded and was not counted before. */
  record: (booking: BookingView) => void
}

/** Running "saved this month" total; the live booking is counted once it boards. */
export function useMonthlySavings(booking: BookingView | null): MonthlySavings {
  const [ledger, setLedger] = useState<SavingsLedger>(loadLedger)

  const record = useCallback((b: BookingView) => {
    // Re-read storage so another open tab can't make us count the same booking twice.
    const current = loadLedger()
    const next = recordSaving(current, b, new Date())
    if (next === current) return
    saveLedger(next)
    setLedger(next)
  }, [])

  useEffect(() => {
    if (booking) record(booking)
  }, [booking, record])

  return { total: totalForMonth(ledger, new Date()), record }
}
