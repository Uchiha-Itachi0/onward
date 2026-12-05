/**
 * Fares.
 * Auto: Pune RTA tariff in force from 1 Sep 2026 — ₹30 for the first 1.5 km, ₹20 per km after,
 * +25% from midnight to 5 am. Source: punekarnews.in/?p=243708 (Sep 2026).
 * Metro: distance slabs supplied by the network data (operator specific).
 */
import { fareForPool, type PoolFare } from './pooling'

export const AUTO_TARIFF = {
  baseFare: 30,
  baseKm: 1.5,
  perKm: 20,
  nightMultiplier: 1.25,
} as const

export interface FareSlab {
  upToKm: number
  fare: number
}

export function autoMeterFare(distanceKm: number, opts: { night?: boolean } = {}): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) throw new Error('distance must be a non-negative number')
  const extraKm = Math.max(0, distanceKm - AUTO_TARIFF.baseKm)
  const day = AUTO_TARIFF.baseFare + extraKm * AUTO_TARIFF.perKm
  return Math.round(opts.night ? day * AUTO_TARIFF.nightMultiplier : day)
}

export function metroFare(distanceKm: number, slabs: readonly FareSlab[]): number {
  if (slabs.length === 0) throw new Error('at least one fare slab is required')
  const slab = [...slabs].sort((a, b) => a.upToKm - b.upToKm).find((s) => distanceKm <= s.upToKm)
  return (slab ?? slabs[slabs.length - 1]).fare
}

/** Shared-auto split: the driver earns more than a solo trip, each rider pays far less. */
export function splitPoolFare(meterFare: number, riders: number): PoolFare {
  return fareForPool(meterFare, riders)
}

export const isNightHour = (hour: number): boolean => hour >= 0 && hour < 5
