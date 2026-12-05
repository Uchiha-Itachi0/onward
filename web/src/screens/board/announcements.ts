import type { PoolView } from '@onward/shared'

/** Pure helpers for the exit board's spoken announcements and return-pickup strip. */

export interface Announcement {
  poolId: string
  mr: string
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
    en: `Bay ${bay}, ${pool.label}, autos are ready.${women ? ' Women riders only.' : ''}${help ? ' One rider needs help boarding.' : ''}`,
  }
}

/** Return trips (home → metro) that have not left yet, earliest pickup first. */
export function returnPickups(pools: readonly PoolView[]): PoolView[] {
  return pools.filter((p) => p.direction === 'to_metro' && p.status !== 'departed').toSorted((a, b) => Date.parse(a.meetAt) - Date.parse(b.meetAt))
}
