import type { PoolView } from '@onward/shared'

/** Pure helpers for the exit board's spoken announcements and return-pickup strip. */

export type AnnounceLang = 'mr' | 'hi' | 'en'
/** The order languages are read out in: Marathi, Hindi, then English. */
export const ANNOUNCE_ORDER: readonly AnnounceLang[] = ['mr', 'hi', 'en']

export interface Announcement {
  poolId: string
  mr: string
  hi: string
  en: string
}

/** Exit pools that hold a bay and have not been announced yet, in bay order. */
export function poolsNewlyAtBay(seen: ReadonlySet<string>, pools: readonly PoolView[]): PoolView[] {
  return pools
    .filter((p) => p.direction === 'from_metro' && p.bay !== null && p.status !== 'departed' && !seen.has(p.id))
    .toSorted((a, b) => (a.bay ?? 0) - (b.bay ?? 0))
}

/** Marathi first, then English: "Bay 2, Phase 3 North, autos are ready." */
export function bayAnnouncement(pool: PoolView): Announcement {
  const bay = pool.bay ?? 0
  const women = pool.womenOnly
  const help = pool.needsHelp
  return {
    poolId: pool.id,
    mr: `बे ${bay}, ${pool.label}, रिक्षा तयार आहे.${women ? ' फक्त महिला प्रवासी.' : ''}${help ? ' एका प्रवाशाला बसायला मदत हवी आहे.' : ''}`,
    hi: `बे ${bay}, ${pool.label}, ऑटो तैयार है.${women ? ' केवल महिला यात्री.' : ''}${help ? ' एक यात्री को चढ़ने में मदद चाहिए.' : ''}`,
    en: `Bay ${bay}, ${pool.label}, autos are ready.${women ? ' Women riders only.' : ''}${help ? ' One rider needs help boarding.' : ''}`,
  }
}

/** Every exit pool holding a bay right now, in bay order: what "Announce now" reads out. */
export function poolsAtBay(pools: readonly PoolView[]): PoolView[] {
  return poolsNewlyAtBay(new Set(), pools)
}

/** Said when no auto holds a bay yet, so "Announce now" always says something useful. */
export function generalAnnouncement(nextTrainAt: string | null): Announcement {
  const when = nextTrainAt ? ` Next metro at ${nextTrainAt}.` : ''
  return {
    poolId: 'general',
    mr: `शेअर रिक्षा इथे मिळेल. ॲप नसेल तर बोर्डशी बोला.${nextTrainAt ? ` पुढील मेट्रो ${nextTrainAt} ला.` : ''}`,
    hi: `शेयर ऑटो यहाँ मिलेगा. ऐप नहीं है तो बोर्ड से बात करें.${nextTrainAt ? ` अगली मेट्रो ${nextTrainAt} बजे.` : ''}`,
    en: `Shared autos leave from this stand. No app? Talk to the board.${when}`,
  }
}

/** Return trips (home → metro) that have not left yet, earliest pickup first. */
export function returnPickups(pools: readonly PoolView[]): PoolView[] {
  return pools.filter((p) => p.direction === 'to_metro' && p.status !== 'departed').toSorted((a, b) => Date.parse(a.meetAt) - Date.parse(b.meetAt))
}
