/**
 * Pooling rules — deliberately plain code, not the model.
 * Gemini turns speech into a zone; these functions decide who rides with whom
 * and which auto takes them, so the answer is the same every time.
 */

export const AUTO_CAPACITY = 4
/** An auto carrying a rider who needs help boarding (wheelchair, walking aid, older rider) takes one fewer, for room. */
export const HELP_CAPACITY = 3
export const poolCapacity = (needsHelp: boolean): number => (needsHelp ? HELP_CAPACITY : AUTO_CAPACITY)
/** Driver earns this much more than a solo trip for carrying a full pool. */
export const DRIVER_POOL_BONUS = 1.25
const FARE_ROUNDING = 5

export interface Rider {
  id: string
  trainId: string
  zoneId: string
}

export interface Pool {
  trainId: string
  zoneId: string
  riderIds: string[]
}

export interface QueuedAuto {
  plate: string
  position: number
}

export interface BayAssignment extends Pool {
  bay: number
  plate: string
}

export interface BayResult {
  assigned: BayAssignment[]
  waiting: Pool[]
  idle: QueuedAuto[]
}

export interface PoolFare {
  perRider: number
  driverTotal: number
}

const chunk = <T,>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size))

export function buildPools(riders: readonly Rider[], capacity: number = AUTO_CAPACITY): Pool[] {
  const groups = riders.reduce<ReadonlyMap<string, readonly Rider[]>>((acc, r) => {
    const key = `${r.trainId}|${r.zoneId}`
    return new Map(acc).set(key, [...(acc.get(key) ?? []), r])
  }, new Map())

  return [...groups.values()].flatMap((group) =>
    chunk(group, capacity).map((members) => ({
      trainId: members[0].trainId,
      zoneId: members[0].zoneId,
      riderIds: members.map((m) => m.id),
    })),
  )
}

export function fareForPool(soloFare: number, riderCount: number): PoolFare {
  if (riderCount < 1) throw new Error('A pool needs at least one rider')
  if (riderCount === 1) return { perRider: soloFare, driverTotal: soloFare }

  const perRider = Math.ceil((soloFare * DRIVER_POOL_BONUS) / riderCount / FARE_ROUNDING) * FARE_ROUNDING
  return { perRider, driverTotal: perRider * riderCount }
}

/** First auto in the stand's queue gets the fullest pool. No bidding, no arguments. */
export function assignBays(pools: readonly Pool[], queue: readonly QueuedAuto[]): BayResult {
  const byFullest = [...pools].sort((a, b) => b.riderIds.length - a.riderIds.length)
  const byQueue = [...queue].sort((a, b) => a.position - b.position)
  const matched = Math.min(byFullest.length, byQueue.length)

  return {
    assigned: byFullest.slice(0, matched).map((pool, i) => ({ ...pool, bay: i + 1, plate: byQueue[i].plate })),
    waiting: byFullest.slice(matched),
    idle: byQueue.slice(matched),
  }
}
