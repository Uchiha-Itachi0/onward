import { haversineKm, type LngLat, type PlaceCandidate } from '@onward/shared'
import { HttpError } from '../http'

/**
 * Turns "Wipro gate, Phase 2" into coordinates near the exit station.
 * OpenStreetMap Nominatim, bounded to a box around the station, cached, and throttled to
 * one request per second per its usage policy. Gemini (with Maps grounding) can call this
 * through the resolve_drop tool.
 */
export type { PlaceCandidate }

const BOX_DEG = 0.06
const MIN_GAP_MS = 1100
const CACHE_LIMIT = 500
const USER_AGENT = 'onward-hackathon-prototype/1.0'

export function createPlaces(baseUrl: string, fetchImpl: typeof fetch = fetch) {
  const cache = new Map<string, PlaceCandidate[]>()
  let lastCall = 0
  let chain: Promise<unknown> = Promise.resolve()

  const throttled = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(async () => {
      const wait = Math.max(0, lastCall + MIN_GAP_MS - Date.now())
      if (wait) await new Promise((r) => setTimeout(r, wait))
      lastCall = Date.now()
      return fn()
    })
    chain = run.catch(() => undefined)
    return run
  }

  async function search(query: string, near: LngLat, _stationName?: string): Promise<PlaceCandidate[]> {
    const key = `${near.join(',')}|${query.toLowerCase()}`
    const hit = cache.get(key)
    if (hit) return hit

    const [lng, lat] = near
    const url = new URL('/search', baseUrl)
    url.searchParams.set('q', query)
    url.searchParams.set('format', 'jsonv2')
    url.searchParams.set('limit', '5')
    url.searchParams.set('countrycodes', 'in')
    url.searchParams.set('bounded', '1')
    url.searchParams.set('viewbox', `${lng - BOX_DEG},${lat + BOX_DEG},${lng + BOX_DEG},${lat - BOX_DEG}`)

    const res = await throttled(() => fetchImpl(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } }))
    if (!res.ok) throw new HttpError(502, 'Place search is busy. Try again, or drop a pin on the map.')
    const raw = (await res.json()) as { name?: string; display_name: string; lat: string; lon: string }[]

    const results = raw
      .map((r) => {
        const point: LngLat = [Number(r.lon), Number(r.lat)]
        const parts = r.display_name.split(',').map((s) => s.trim())
        return { label: r.name || parts[0], detail: parts.slice(1, 3).join(', '), lat: point[1], lng: point[0], km: Math.round(haversineKm(near, point) * 10) / 10 }
      })
      .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng))
      .sort((a, b) => a.km - b.km)

    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string)
    cache.set(key, results)
    return results
  }

  return { search }
}

export type Places = ReturnType<typeof createPlaces>
