import { Router, type Request } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import {
  ChatSchema,
  LangSchema,
  roadKmEstimate,
  CreateBookingSchema,
  DriverCheckInSchema,
  LiveTokenSchema,
  ResolvePlaceSchema,
  findStation,
  fromMinutes,
  planJourney,
  timeJourney,
  type Network,
} from '@onward/shared'
import type { Clock } from './clock'
import type { Store } from './store'
import type { Places } from './services/places'
import type { Gemini } from './services/gemini'
import { HttpError, ok, parse } from './http'
import { cancelBooking, createBooking, rateBooking, metroFareFor, stationOrThrow } from './services/bookings'
import { acceptOffer, authDriver, checkInDriver, declineOffer, leaveQueue, startRide } from './services/dispatch'
import { bookingView, driverView, poolView } from './services/views'
import { buildBoard } from './services/board'
import { buildOps } from './services/ops'

export interface RouteDeps {
  network: Network
  store: Store
  clock: Clock
  places: Places
  gemini: Gemini
  /** Push fresh views for a station to WebSocket subscribers. */
  notify: (stationId: string) => void
  demoClock: string | null
}

const stationParam = z.string().regex(/^[a-z0-9-]{1,64}$/)
const idParam = z.string().uuid()
const minute = 60_000

const limiter = (perMinute: number) =>
  rateLimit({ windowMs: minute, limit: perMinute, standardHeaders: 'draft-8', legacyHeaders: false, message: { success: false, data: null, error: 'Too many requests. Slow down a little.' } })

const driverToken = (req: Request) => req.header('x-driver-token') ?? undefined

export function createRoutes(deps: RouteDeps): Router {
  const { network, store, clock, gemini, notify } = deps
  const r = Router()
  r.use(limiter(240))

  r.get('/health', (_req, res) => ok(res, { status: 'ok', time: new Date(clock.now()).toISOString() }))

  r.get('/config', (_req, res) =>
    ok(res, { gemini: gemini.enabled, liveModel: gemini.liveModel, demoClock: deps.demoClock, minuteOfDay: clock.minuteOfDay(), now: new Date(clock.now()).toISOString() }),
  )

  r.get('/network', (_req, res) => ok(res, network))

  r.get('/journey', (req, res) => {
    const q = parse(z.object({ from: stationParam, to: stationParam }), req.query)
    stationOrThrow(network, q.from)
    stationOrThrow(network, q.to)
    let journey
    try {
      journey = planJourney(network, q.from, q.to)
    } catch (err) {
      throw new HttpError(400, err instanceof Error ? err.message : 'No route')
    }
    const timed = timeJourney(network, journey, clock.minuteOfDay())
    ok(res, {
      journey,
      metroFare: metroFareFor(network, q.from, q.to),
      boardAt: timed ? fromMinutes(timed.boardAt) : null,
      arriveAt: timed ? fromMinutes(timed.arriveAt) : null,
      arrivalTrainId: timed?.arrivalTrainId ?? null,
    })
  })

  r.get('/places', limiter(30), async (req, res) => {
    const q = parse(ResolvePlaceSchema, req.query)
    ok(res, await gemini.findPlaces(q.query, stationOrThrow(network, q.stationId)))
  })

  r.post('/voice/speak', limiter(40), async (req, res) => {
    const { text, lang } = parse(z.object({ text: z.string().trim().min(1).max(400), lang: LangSchema }), req.body)
    const wav = await gemini.speak(text, lang)
    res.setHeader('Content-Type', 'audio/wav')
    res.setHeader('Cache-Control', 'private, max-age=3600')
    res.send(wav)
  })

  r.post('/drivers/:id/live/token', limiter(10), async (req, res) => {
    const driver = authDriver(store, parse(idParam, req.params.id), driverToken(req))
    const pool = driver.offerPoolId ? store.pools.byId(driver.offerPoolId) : null
    if (!pool || driver.status !== 'offered') throw new HttpError(409, 'No ride offer to talk about')
    const view = poolView(store, pool)
    const station = stationOrThrow(network, pool.stationId)
    const km = Math.round(roadKmEstimate([station.lng, station.lat], [view.dropLng, view.dropLat]) * 10) / 10
    ok(res, await gemini.driverToken({ area: view.label, riders: view.riders.length, earnings: view.driverTotal, km, direction: pool.direction, station: station.name, needsHelp: view.needsHelp }, driver.lang === 'mr' ? 'mr' : 'en'))
  })

  r.post('/ops/:stationId/proposal', limiter(6), async (req, res) => {
    const id = parse(stationParam, req.params.stationId)
    const station = stationOrThrow(network, id)
    const p = await gemini.proposal(buildOps(store, clock, id), station.name)
    if (!p) throw new HttpError(404, `Not enough rides from ${station.name} yet to propose a route.`)
    ok(res, p)
  })

  r.post('/bookings', limiter(20), (req, res) => {
    const input = parse(CreateBookingSchema, req.body)
    const booking = createBooking({ network, store, clock }, input)
    notify(booking.toStationId)
    ok(res, bookingView(store, booking), 201)
  })

  r.get('/bookings/:id', (req, res) => {
    const booking = store.bookings.byId(parse(idParam, req.params.id))
    if (!booking) throw new HttpError(404, 'Booking not found')
    ok(res, bookingView(store, booking))
  })

  r.post('/bookings/:id/cancel', (req, res) => {
    const { riderId } = parse(z.object({ riderId: z.string().uuid() }), req.body)
    const booking = cancelBooking(store, parse(idParam, req.params.id), riderId)
    notify(booking.toStationId)
    ok(res, bookingView(store, booking))
  })

  r.post('/bookings/:id/rate', limiter(10), (req, res) => {
    const { riderId, rating } = parse(z.object({ riderId: z.string().uuid(), rating: z.union([z.literal(1), z.literal(-1)]) }), req.body)
    ok(res, bookingView(store, rateBooking(store, parse(idParam, req.params.id), riderId, rating)))
  })

  r.post('/drivers', limiter(10), (req, res) => {
    const input = parse(DriverCheckInSchema, req.body)
    const driver = checkInDriver({ network, store, clock }, input)
    notify(driver.stationId)
    ok(res, { driver: driverView(store, driver), token: driver.token }, 201)
  })

  r.get('/drivers/:id', (req, res) => {
    const driver = authDriver(store, parse(idParam, req.params.id), driverToken(req))
    const poolId = driver.offerPoolId
    const pool = poolId ? store.pools.byId(poolId) : null
    ok(res, { driver: driverView(store, driver), pool: pool ? poolView(store, pool) : null })
  })

  const driverAction = (action: 'accept' | 'decline' | 'leave' | 'start') =>
    r.post(`/drivers/:id/${action}`, (req, res) => {
      const driver = authDriver(store, parse(idParam, req.params.id), driverToken(req))
      const pool = action === 'accept' ? acceptOffer({ network, store, clock }, driver) : null
      if (action === 'decline') declineOffer({ network, store, clock }, driver)
      if (action === 'leave') leaveQueue(store, driver)
      if (action === 'start') startRide({ network, store, clock }, driver)
      notify(driver.stationId)
      const fresh = store.drivers.byId(driver.id)
      ok(res, { driver: fresh ? driverView(store, fresh) : null, pool: pool ? poolView(store, pool) : null })
    })
  driverAction('accept')
  driverAction('decline')
  driverAction('leave')
  driverAction('start')

  r.get('/board/:stationId', (req, res) => {
    const id = parse(stationParam, req.params.stationId)
    if (!findStation(network, id).length) throw new HttpError(404, 'Unknown station')
    ok(res, buildBoard(network, store, clock, id))
  })

  r.get('/ops/:stationId', (req, res) => {
    const id = parse(stationParam, req.params.stationId)
    if (!findStation(network, id).length) throw new HttpError(404, 'Unknown station')
    ok(res, buildOps(store, clock, id))
  })

  r.post('/ops/:stationId/ask', limiter(10), async (req, res) => {
    const id = parse(stationParam, req.params.stationId)
    const { question } = parse(z.object({ question: z.string().trim().min(3).max(300) }), req.body)
    const summary = buildOps(store, clock, id)
    ok(res, { answer: await gemini.askOps(question, summary, stationOrThrow(network, id).name) })
  })

  r.post('/live/token', limiter(6), async (req, res) => {
    ok(res, await gemini.liveToken(parse(LiveTokenSchema, req.body)))
  })

  r.post('/chat', limiter(30), async (req, res) => {
    const input = parse(ChatSchema, req.body)
    ok(res, await gemini.chat(input))
  })

  return r
}
