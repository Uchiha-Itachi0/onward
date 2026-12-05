/** Display helpers for the planning dashboard. */

const HOURS_PER_DAY = 24
const LOCALE = 'en-IN'

/** 9 → "9:00", 24 → "0:00". */
export const formatHour = (hour: number): string => `${hour % HOURS_PER_DAY}:00`

export const formatHourRange = (hour: number): string => `${formatHour(hour)}–${formatHour(hour + 1)}`

export const formatCount = (n: number): string => Math.round(n).toLocaleString(LOCALE)

/** ISO timestamp → "hh:mm:ss" in the viewer's clock (24 h). */
export function formatClock(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '--:--:--'
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
}
