/**
 * Shared by the voice assistant (Gemini Live, tools run in the browser) and the text chat
 * (generateContent, tools run on the server): tool names, the prompt, and a station matcher.
 */
import { allStations, type Network, type Station } from './network'
import type { Lang } from './api'

export const TOOL = {
  planTrip: 'plan_trip',
  findDrop: 'find_drop_point',
  bookRide: 'book_ride',
} as const

export const LIVE_LANGUAGE_CODE: Record<Lang, string> = { en: 'en-IN', hi: 'hi', mr: 'mr' }
const LANGUAGE_NAME: Record<Lang, string> = { en: 'English', hi: 'Hindi', mr: 'Marathi' }

export function assistantPrompt(network: Network, lang: Lang, context: { from?: string | null; to?: string | null; direction?: 'from_metro' | 'to_metro' | null } = {}): string {
  const stations = allStations(network)
    .filter((s) => s.open)
    .map((s) => s.name)
    .join(', ')
  const name = LANGUAGE_NAME[lang]
  const known = [
    context.from && `The rider boards at ${context.from}.`,
    context.to && `They get off at ${context.to}.`,
    context.direction && `The auto is ${context.direction === 'to_metro' ? 'TO the metro (pickup near the boarding station)' : 'FROM the metro (drop after the exit)'}.`,
  ]
    .filter(Boolean)
    .join(' ')
  return [
    'You are Onward, the voice of Pune Metro’s last-mile shared autos.',
    'Goal: book a shared auto for the last mile of a metro trip. Two kinds of trip:',
    '- FROM the metro (morning): the auto waits at the exit station and drops them at their office/college.',
    '- TO the metro (evening, going home): the auto picks them up at their office and drops them at the station in time for a train.',
    'Steps:',
    `1. Find the metro trip: the station they board at and the station they get off at, and whether the auto is from the metro or to the metro. Call ${TOOL.planTrip} with both station names and direction.`,
    `2. Ask for the place: where they are going after the exit (from metro), or where to pick them up (to metro). Call ${TOOL.findDrop} with that place, in English.`,
    `3. Read out the best match in a few words. When they agree, call ${TOOL.bookRide} with that option number.`,
    `If the rider mentions a wheelchair, walking aid, crutches, age, an injury or heavy bags, tell them the auto will wait at the bay nearest the exit with extra time, and pass needs_help true to ${TOOL.bookRide}.`,
    'Rules: one or two short sentences per reply. Never invent fares, bays or times; only repeat what tools return. If a station is not open yet, say so.',
    `Open stations: ${stations}.`,
    known,
    `RESPOND IN ${name}. YOU MUST RESPOND UNMISTAKABLY IN ${name}.`,
  ]
    .filter(Boolean)
    .join('\n')
}

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9ऀ-ॿ ]/g, ' ')
    .replace(/\b(station|metro|stop|the)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Finds a station by a spoken/typed name: exact, then contains, then word overlap. */
export function matchStation(network: Network, spoken: string): Station | null {
  const q = normalise(spoken)
  if (!q) return null
  const stations = allStations(network)
  const keyOf = (s: Station) => [normalise(s.name), normalise(s.id.replace(/-/g, ' ')), s.nameMr ? normalise(s.nameMr) : '']
  const exact = stations.find((s) => keyOf(s).includes(q))
  if (exact) return exact
  const contains = stations.find((s) => keyOf(s).some((k) => k && (k.includes(q) || q.includes(k))))
  if (contains) return contains
  const words = new Set(q.split(' ').filter((w) => w.length > 2))
  const scored = stations
    .map((s) => ({ s, score: normalise(s.name).split(' ').filter((w) => words.has(w)).length }))
    .sort((a, b) => b.score - a.score)
  return scored[0]?.score ? scored[0].s : null
}

/** Pulls "from X to Y" (or two station names) out of free text, for the no-AI fallback. */
export function extractTrip(network: Network, text: string): { from: Station | null; to: Station | null } {
  const m = text.match(/from\s+(.+?)\s+(?:to|till|until)\s+(.+)/i)
  if (m) return { from: matchStation(network, m[1]), to: matchStation(network, m[2]) }
  const toOnly = text.match(/(?:to|going to|get off at)\s+(.+)/i)
  if (toOnly) return { from: null, to: matchStation(network, toOnly[1]) }
  return { from: null, to: null }
}
