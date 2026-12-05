export type LngLat = [number, number]

const EARTH_KM = 6371

/** Great-circle distance in km. */
export function haversineKm([lng1, lat1]: LngLat, [lng2, lat2]: LngLat): number {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLng = (lng2 - lng1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_KM * Math.asin(Math.sqrt(a))
}

/** Roads in Pune are rarely straight: road distance ≈ 1.35 × straight line (used when no router is available). */
export const ROAD_FACTOR = 1.35
export const roadKmEstimate = (a: LngLat, b: LngLat): number => haversineKm(a, b) * ROAD_FACTOR

/** Average auto speed in Hinjewadi / city traffic. */
export const AUTO_KMPH = 18
export const autoMinutes = (km: number): number => Math.max(3, Math.round((km / AUTO_KMPH) * 60))
