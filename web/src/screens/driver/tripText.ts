import type { PoolView } from '@onward/shared'
import { formatIst } from '../board/serverTime'
import { stationById } from '../board/stations'
import type { DriverCopy, DriverLang } from './copy'

/** Station name in the driver's language, falling back to the id. */
export function stationNameFor(stationId: string, lang: DriverLang): string {
  const station = stationById(stationId)
  if (!station) return stationId
  return lang === 'mr' && station.nameMr ? station.nameMr : station.name
}

export const isReturnTrip = (pool: PoolView | null): boolean => pool?.direction === 'to_metro'

/** What "Listen" reads out for an offer. */
export function offerAnnouncement(t: DriverCopy, lang: DriverLang, pool: PoolView | null, stationId: string): string {
  const zone = pool?.label ?? ''
  const riders = pool?.riders.length ?? 0
  const total = pool?.driverTotal ?? 0
  const help = pool?.needsHelp ? ` ${t.helpRider}.` : ''
  if (pool && isReturnTrip(pool)) return t.returnAnnouncement(zone, formatIst(pool.meetAt), stationNameFor(stationId, lang), riders, total) + help
  return t.announcement(zone, riders, total) + help
}
