import { useCallback, useEffect, useRef, useState } from 'react'
import type { FunctionCall } from '@google/genai'
import { PUNE_METRO, TOOL, findStation, matchStation, type BookingView, type ChatReply, type Lang, type PlaceCandidate, type PlaceResults, type TripDirection } from '@onward/shared'
import { api, type JourneyPlan } from '../../lib/api'
import { riderIdentity, saveRiderName } from '../../lib/identity'
import { useTopic } from '../../lib/live'
import { COPY } from './copy'
import { istTime } from './format'
import { useMonthlySavings } from './useMonthlySavings'

/** All rider state and actions; the chat, the voice session and the UI share it. */
export interface Msg {
  id: string
  role: 'user' | 'model' | 'note'
  text: string
  live?: boolean
}

export interface Trip {
  from: string | null
  to: string | null
}

/** Where the place search results came from, for the attribution line under the list. */
export type PlaceSource = Pick<PlaceResults, 'source' | 'attributions'>

const stationName = (id: string | null) => (id ? (findStation(PUNE_METRO, id)[0]?.station.name ?? id) : null)
const newId = () => crypto.randomUUID()
const BOOKING_KEY = 'onward.booking'
const MAX_CANDIDATES = 3
const MAX_LABEL = 120
const DEFAULT_DIRECTION: TripDirection = 'from_metro'

/** The station the auto meets: the exit (from the metro) or the boarding station (to the metro). */
export const autoStationId = (trip: Trip, direction: TripDirection): string | null => (direction === 'to_metro' ? trip.from : trip.to)

const asDirection = (v: unknown): TripDirection | null => (v === 'to_metro' || v === 'from_metro' ? v : null)

/** Fallback for older servers: Google-grounded places always come with a Maps link. */
const inferSource = (found: PlaceCandidate[]): PlaceSource => ({ source: found.some((c) => c.mapsUri) ? 'google-maps' : 'openstreetmap', attributions: [] })

export function useRider() {
  const [lang, setLang] = useState<Lang>('en')
  const [trip, setTrip] = useState<Trip>({ from: null, to: null })
  const [plan, setPlan] = useState<JourneyPlan | null>(null)
  const [messages, setMessages] = useState<Msg[]>([])
  const [candidates, setCandidates] = useState<PlaceCandidate[]>([])
  const [placeSource, setPlaceSource] = useState<PlaceSource | null>(null)
  const [direction, setDirectionState] = useState<TripDirection>(DEFAULT_DIRECTION)
  const [womenOnly, setWomenOnly] = useState(false)
  const [needsHelp, setNeedsHelp] = useState(false)
  const [booking, setBooking] = useState<BookingView | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState(() => riderIdentity().name)
  const t = COPY[lang]

  // Refs so voice tool calls (which outlive renders) always see the latest state.
  const tripRef = useRef(trip)
  tripRef.current = trip
  const candRef = useRef(candidates)
  candRef.current = candidates
  const langRef = useRef(lang)
  langRef.current = lang
  const directionRef = useRef(direction)
  directionRef.current = direction
  const womenOnlyRef = useRef(womenOnly)
  womenOnlyRef.current = womenOnly
  const needsHelpRef = useRef(needsHelp)
  needsHelpRef.current = needsHelp
  const savings = useMonthlySavings(booking)
  const recordSaving = savings.record

  const showCandidates = useCallback((found: PlaceCandidate[], meta: PlaceSource | null) => {
    setCandidates(found.slice(0, MAX_CANDIDATES))
    setPlaceSource(found.length ? meta : null)
  }, [])

  const push = useCallback((m: Omit<Msg, 'id'>) => setMessages((ms) => [...ms, { ...m, id: newId() }]), [])

  // Greeting, once per language switch while the chat is empty.
  useEffect(() => {
    setMessages((ms) => (ms.length === 0 || (ms.length === 1 && ms[0].role === 'model') ? [{ id: newId(), role: 'model', text: t.greeting }] : ms))
  }, [t.greeting])

  // Resume a booking after reload.
  useEffect(() => {
    const saved = localStorage.getItem(BOOKING_KEY)
    if (!saved) return
    api
      .booking(saved)
      .then((b) => {
        if (b.status === 'done' || b.status === 'cancelled') {
          // A ride that finished while the app was closed still counts towards the month.
          recordSaving(b)
          localStorage.removeItem(BOOKING_KEY)
          return
        }
        setDirectionState(b.direction)
        setTrip({ from: b.fromStationId, to: b.toStationId })
        setBooking(b)
      })
      .catch(() => localStorage.removeItem(BOOKING_KEY))
  }, [recordSaving])

  useTopic(booking ? `booking:${booking.id}` : null, (e) => {
    if (e.type === 'booking') setBooking(e.booking)
  })

  const loadPlan = useCallback(async (from: string, to: string) => {
    try {
      setPlan(await api.journey(from, to))
    } catch (err) {
      setPlan(null)
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const chooseTrip = useCallback(
    (next: Trip) => {
      setTrip(next)
      showCandidates([], null)
      setError(null)
      if (next.from && next.to) void loadPlan(next.from, next.to)
      else setPlan(null)
    },
    [loadPlan, showCandidates],
  )

  /** Switching direction changes which station the auto meets, so old search results go. */
  const setDirection = useCallback(
    (next: TripDirection) => {
      if (next === directionRef.current) return
      directionRef.current = next
      setDirectionState(next)
      showCandidates([], null)
    },
    [showCandidates],
  )

  const findDrop = useCallback(
    async (query: string) => {
      const stationId = autoStationId(tripRef.current, directionRef.current)
      if (!stationId) throw new Error(COPY[langRef.current].needTrip)
      const results = await api.places(stationId, query)
      const top = results.places.slice(0, MAX_CANDIDATES)
      showCandidates(top, { source: results.source, attributions: results.attributions })
      return top
    },
    [showCandidates],
  )

  const book = useCallback(
    async (drop: PlaceCandidate) => {
      const { from, to } = tripRef.current
      if (!from || !to) throw new Error(COPY[langRef.current].needTrip)
      setBusy(true)
      setError(null)
      try {
        const id = riderIdentity()
        const b = await api.book({
          riderId: id.id,
          riderName: name.trim() || 'Rider',
          fromStationId: from,
          toStationId: to,
          drop: { lat: drop.lat, lng: drop.lng, label: drop.label.slice(0, MAX_LABEL) },
          lang: langRef.current,
          direction: directionRef.current,
          womenOnly: womenOnlyRef.current,
          needsHelp: needsHelpRef.current,
        })
        localStorage.setItem(BOOKING_KEY, b.id)
        setBooking(b)
        showCandidates([], null)
        return b
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        setError(msg)
        throw err
      } finally {
        setBusy(false)
      }
    },
    [name, showCandidates],
  )

  const cancel = useCallback(async () => {
    if (!booking) return
    try {
      await api.cancel(booking.id, riderIdentity().id)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      return
    }
    localStorage.removeItem(BOOKING_KEY)
    setBooking(null)
  }, [booking])

  const rate = useCallback(
    async (rating: 1 | -1) => {
      if (!booking) return
      try {
        setBooking(await api.rate(booking.id, riderIdentity().id, rating))
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [booking],
  )

  /** Gemini heard the rider needs help boarding: turn the switch on before the booking goes out. */
  const askForHelp = useCallback(() => {
    needsHelpRef.current = true
    setNeedsHelp(true)
  }, [])

  const applyReply = useCallback(
    (reply: ChatReply) => {
      if (reply.trip) {
        const dir = asDirection(reply.trip.direction)
        if (dir) setDirection(dir)
        chooseTrip({ from: reply.trip.fromStationId, to: reply.trip.toStationId })
      }
      if (reply.candidates)
        showCandidates(reply.candidates, reply.placesSource ? { source: reply.placesSource, attributions: reply.attributions ?? [] } : inferSource(reply.candidates))
      push({ role: 'model', text: reply.reply })
      if (reply.notice) push({ role: 'note', text: reply.notice })
      const pick = reply.book ? (reply.candidates ?? candRef.current)[reply.book.option - 1] : undefined
      if (reply.book?.needsHelp) askForHelp()
      if (pick) void book(pick).catch(() => undefined)
    },
    [chooseTrip, setDirection, showCandidates, push, book, askForHelp],
  )

  /** Typed (or dictated) message through the server chat. */
  const sendChat = useCallback(
    async (text: string, history: Msg[]) => {
      setBusy(true)
      setError(null)
      try {
        const turns = [...history, { id: '', role: 'user' as const, text }]
          .filter((m): m is Msg & { role: 'user' | 'model' } => m.role !== 'note')
          .slice(-20)
          .map((m) => ({ role: m.role, text: m.text }))
        applyReply(await api.chat({ lang: langRef.current, context: { fromStationId: tripRef.current.from, toStationId: tripRef.current.to, direction: directionRef.current }, messages: turns }))
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setBusy(false)
      }
    },
    [applyReply],
  )

  /** Tools Gemini Live calls during a voice conversation. */
  const runTool = useCallback(
    async (call: FunctionCall): Promise<Record<string, unknown>> => {
      const args = (call.args ?? {}) as Record<string, unknown>
      if (call.name === TOOL.planTrip) {
        const from = matchStation(PUNE_METRO, String(args.from_station ?? ''))
        const to = matchStation(PUNE_METRO, String(args.to_station ?? ''))
        if (!from || !to) return { error: 'Station not found. Ask the rider to repeat it.' }
        if (!from.open || !to.open) return { error: `${!from.open ? from.name : to.name} is not open yet.` }
        const dir = asDirection(args.direction)
        if (dir) setDirection(dir)
        chooseTrip({ from: from.id, to: to.id })
        const p = await api.journey(from.id, to.id)
        return { from: from.name, to: to.name, direction: directionRef.current, minutes: p.journey.rideMinutes, changes: p.journey.transfers, metroFareRupees: p.metroFare, arrivesAt: p.arriveAt }
      }
      if (call.name === TOOL.findDrop) {
        const found = await findDrop(String(args.query ?? ''))
        return found.length ? { options: found.map((c, i) => ({ option: i + 1, place: c.label, area: c.detail, km: c.km })) } : { error: 'Nothing found nearby. Ask for a landmark, or suggest dropping a pin.' }
      }
      if (call.name === TOOL.bookRide) {
        const pick = candRef.current[Number(args.option) - 1]
        if (!pick) return { error: 'No such option.' }
        if (args.needs_help === true) askForHelp()
        const b = await book(pick)
        const base = { booked: true, ridersSoFar: b.poolSize, fareRupees: b.fare.perRider, pickupCode: b.pickupCode, savesRupees: b.savings.rupees, womenOnly: b.womenOnly, helpBoarding: b.needsHelp }
        return b.direction === 'to_metro' ? { ...base, autoPicksUpAt: istTime(b.meetAt), trainLeavesAt: istTime(b.trainAt) } : { ...base, metroArrives: istTime(b.trainAt) }
      }
      return { error: `Unknown tool ${call.name}` }
    },
    [chooseTrip, setDirection, findDrop, book, askForHelp],
  )

  const rename = useCallback((n: string) => setName(saveRiderName(n).name), [])

  return {
    lang,
    setLang,
    t,
    trip,
    tripNames: { from: stationName(trip.from), to: stationName(trip.to) },
    chooseTrip,
    plan,
    messages,
    setMessages,
    push,
    candidates,
    placeSource,
    findDrop,
    direction,
    setDirection,
    autoStationId: autoStationId(trip, direction),
    womenOnly,
    setWomenOnly,
    needsHelp,
    setNeedsHelp,
    savedThisMonth: savings.total,
    booking,
    book,
    cancel,
    rate,
    busy,
    error,
    setError,
    sendChat,
    runTool,
    name,
    rename,
  }
}

export type RiderModel = ReturnType<typeof useRider>
