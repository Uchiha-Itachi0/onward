import { randomUUID } from 'node:crypto'
import type { Lang, ReportCategory, RiderReport } from '@onward/shared'
import type { BookingRow, ReportRow, Store } from '../store'
import { HttpError } from '../http'

export interface ReportClassification {
  category: ReportCategory
  summary: string
  amountAsked: number | null
  severity: 'low' | 'high'
}

/** Words riders use, in English, Hindi and Marathi (Devanagari and typed in Latin letters). */
const KEYWORDS: [ReportCategory, RegExp][] = [
  ['unsafe', /unsafe|drunk|harass|touch|scared|afraid|rash|speed|accident|असुरक्षित|डर|भीती|छेड|नशे|दारू/i],
  ['overcharged', /extra|more money|overcharg|asked for|demanded|₹|rs\.?|rupees|पैसे|ज़्यादा|जास्त|रुपये|रुपए|paise|jaast/i],
  ['refused', /refus|denied|won'?t go|did not go|didn'?t go|not going|नहीं गया|मना|नकार|नाही म्हण|nahi aaya|nahi gaya/i],
  ['rude', /rude|shout|abus|insult|बदतमीज़|गाली|उद्धट|शिवी|ओरड/i],
  ['late', /late|wait(ed)?|delay|never came|no auto|did not come|didn'?t come|देर|उशीर|आला नाही|नहीं आया/i],
]

const SUMMARY: Record<ReportCategory, string> = {
  overcharged: 'Driver asked for more than the shown fare',
  refused: 'Driver refused the ride',
  rude: 'Driver was rude',
  unsafe: 'Rider felt unsafe',
  late: 'Auto was late or did not come',
  other: 'Other problem',
}

/** Rule-based reading used without a Gemini key (or when Gemini fails). */
export function classifyByRules(text: string): ReportClassification {
  const category = KEYWORDS.find(([, re]) => re.test(text))?.[0] ?? 'other'
  const amount = text.match(/(?:₹|rs\.?\s*|rupees\s*)?(\d{2,4})(?:\s*(?:rs|rupees|₹|रुपये|रुपए))?/i)
  const amountAsked = category === 'overcharged' && amount ? Number(amount[1]) : null
  return { category, summary: SUMMARY[category], amountAsked, severity: category === 'unsafe' || category === 'refused' ? 'high' : 'low' }
}

export function fileReport(
  store: Store,
  now: number,
  booking: BookingRow,
  input: { riderId: string; text: string; lang: Lang },
  classification: ReportClassification,
  source: 'gemini' | 'rules',
): ReportRow {
  if (booking.riderId !== input.riderId) throw new HttpError(404, 'Booking not found')
  if (booking.status === 'cancelled') throw new HttpError(409, 'This ride was cancelled')
  if (store.reports.forBooking(booking.id).length >= 3) throw new HttpError(429, 'You have already reported this ride. The control room has it.')
  const pool = store.pools.byId(booking.poolId)
  const driver = pool?.driverId ? store.drivers.byId(pool.driverId) : null
  const stationId = booking.direction === 'to_metro' ? booking.fromStationId : booking.toStationId
  const row: ReportRow = {
    id: randomUUID(),
    bookingId: booking.id,
    stationId,
    plate: driver?.plate ?? null,
    category: classification.category,
    summary: classification.summary.slice(0, 160),
    amountAsked: classification.amountAsked,
    severity: classification.severity,
    text: input.text,
    lang: input.lang,
    source,
    synthetic: booking.synthetic,
    createdAt: now,
  }
  store.reports.insert(row)
  return row
}

export const reportView = (r: ReportRow): RiderReport => ({
  id: r.id,
  at: new Date(r.createdAt).toISOString(),
  category: r.category as ReportCategory,
  summary: r.summary,
  amountAsked: r.amountAsked,
  plate: r.plate,
  severity: r.severity === 'high' ? 'high' : 'low',
  source: r.source === 'gemini' ? 'gemini' : 'rules',
})
