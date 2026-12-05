import { PUNE_METRO, findStation, type Lang } from '@onward/shared'

/** Pune Metro runs on India Standard Time, whatever the phone's own zone is. */
const METRO_TIME_ZONE = 'Asia/Kolkata'

/** "18:42" for an ISO timestamp, in IST. */
export const istTime = (iso: string): string => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: METRO_TIME_ZONE })

/** Station name in the rider's script where we have it (Devanagari for mr/hi). */
export function stationLabel(id: string, lang: Lang): string {
  const s = findStation(PUNE_METRO, id)[0]?.station
  if (!s) return id
  return lang !== 'en' && s.nameMr ? s.nameMr : s.name
}

/** Links from search results are external data: only plain web links get rendered. */
export function safeHttpUrl(uri: string | undefined): string | null {
  if (!uri) return null
  try {
    const url = new URL(uri)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}
