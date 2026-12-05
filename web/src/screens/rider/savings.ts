import type { BookingStatus, BookingView } from '@onward/shared'

/**
 * "Saved ₹N with Onward this month": a small ledger in localStorage, one entry per booking id,
 * so a booking's saving is added once, however many live updates or reloads follow.
 */
export const SAVINGS_KEY = 'onward.savings'

/** A ride counts once the rider has actually got into (or finished) the shared auto. */
const COUNTED_STATUSES: readonly BookingStatus[] = ['boarding', 'riding', 'done']
const MAX_ENTRIES = 200

export interface SavingEntry {
  rupees: number
  /** Calendar month the saving was first counted in, as YYYY-MM. */
  month: string
}

export type SavingsLedger = Readonly<Record<string, SavingEntry>>

export const EMPTY_LEDGER: SavingsLedger = {}

export const monthKey = (date: Date): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

const isEntry = (v: unknown): v is SavingEntry => {
  if (typeof v !== 'object' || v === null) return false
  const e = v as Record<string, unknown>
  return typeof e.rupees === 'number' && Number.isFinite(e.rupees) && e.rupees >= 0 && typeof e.month === 'string' && /^\d{4}-\d{2}$/.test(e.month)
}

/** Reads a stored ledger, dropping anything malformed. Never throws. */
export function parseLedger(raw: string | null): SavingsLedger {
  if (!raw) return EMPTY_LEDGER
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return EMPTY_LEDGER
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return EMPTY_LEDGER
  return Object.fromEntries(Object.entries(data).filter(([, v]) => isEntry(v))) as SavingsLedger
}

/**
 * Returns a ledger that includes this booking's saving, or the same ledger when there is
 * nothing new to count (not boarded yet, already counted, or no saving).
 */
export function recordSaving(ledger: SavingsLedger, booking: Pick<BookingView, 'id' | 'status' | 'savings'>, now: Date): SavingsLedger {
  if (!COUNTED_STATUSES.includes(booking.status)) return ledger
  if (ledger[booking.id]) return ledger
  const rupees = Math.max(0, Math.round(booking.savings?.rupees ?? 0))
  if (rupees === 0) return ledger
  const entries = Object.entries(ledger)
  // Keep the newest entries only, so the ledger cannot grow without bound.
  const kept = entries.length >= MAX_ENTRIES ? entries.slice(entries.length - MAX_ENTRIES + 1) : entries
  return { ...Object.fromEntries(kept), [booking.id]: { rupees, month: monthKey(now) } }
}

export function totalForMonth(ledger: SavingsLedger, now: Date): number {
  const month = monthKey(now)
  return Object.values(ledger).reduce((sum, e) => (e.month === month ? sum + e.rupees : sum), 0)
}
