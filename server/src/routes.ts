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
  PermitPhotoSchema,
  ReportSchema,
  TrainDelaySchema,
  WalkUpSchema,
  type WalkUpReply,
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
import { judgePermit } from './services/permit'
import { fileReport, reportView } from './services/reports'
import { joinPool, walkUpOptions } from './services/walkup'
import { setTrainDelay } from './services/delays'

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
const IST_MS = 330 * minute
/** Today's date in Pune, YYYY-MM-DD. */
const istDate = (ms: number) => new Date(ms + IST_MS).toISOString().slice(0, 10)

export function createRoutes(deps: RouteDeps): Router {
  const { network, store, clock, gemini, notify } = deps
  const r = Router()
  r.use(limiter(240))

  r.get('/health', (_req, res) => ok(res, { status: 'ok', time: new Date(clock.now()).toISOString() }))

  r.get('/config', (_req, res) =>
    ok(res, { gemini: gemini.enabled, liveModel: gemini.liveModel, demoClock: deps.demoClock, minuteOfDay: clock.minuteOfDay(), now: new Date(clock.now()).toISOString() }),
  )

  /** Demo control on the exit board: skip the clock forward so trains and autos move on. */
  r.post('/demo/clock', limiter(30), (req, res) => {
    const { minutes } = parse(z.object({ minutes: z.number().int().min(1).max(120) }), req.body)
    const now = clock.advance(minutes * minute)
    store.pools.activeStations().forEach(notify)
    ok(res, { now: new Date(now).toISOString(), minuteOfDay: clock.minuteOfDay() })
  })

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

  /** Driver photographs their permit, RC or plate; Gemini reads it, plain rules judge it. */
  r.post('/drivers/:id/permit', limiter(6), async (req, res) => {
    const driver = authDriver(store, parse(idParam, req.params.id), driverToken(req))
    const { image } = parse(PermitPhotoSchema, req.body)
    const read = await gemini.readPermit(image)
    const check = judgePermit(read, driver.plate, istDate(clock.now()))
    if (check.checked) store.drivers.update(driver.id, { permitChecked: true, permitValidUntil: check.validUntil })
    notify(driver.stationId)
    const fresh = store.drivers.byId(driver.id)
    ok(res, { check, driver: fresh ? driverView(store, fresh) : null })
  })

  /** Rider describes a problem in their own words; Gemini files it as a structured report. */
  r.post('/bookings/:id/report', limiter(6), async (req, res) => {
    const input = parse(ReportSchema, req.body)
    const booking = store.bookings.byId(parse(idParam, req.params.id))
    if (!booking || booking.riderId !== input.riderId) throw new HttpError(404, 'Booking not found')
    const { result, source } = await gemini.classifyReport(input.text, input.lang, bookingView(store, booking).fare.perRider)
    const row = fileReport(store, clock.now(), booking, input, result, source)
    notify(row.stationId)
    ok(res, reportView(row), 201)
  })

  r.get('/board/:stationId/walkup', (req, res) => {
    const id = parse(stationParam, req.params.stationId)
    stationOrThrow(network, id)
    ok(res, walkUpOptions(store, id))
  })

  /** A rider without the app, at the stand screen: says (or taps) where they are going. */
  r.post('/board/:stationId/walkup', limiter(20), async (req, res) => {
    const id = parse(stationParam, req.params.stationId)
    stationOrThrow(network, id)
    const input = parse(WalkUpSchema, req.body)
    const copy = gemini.walkUpCopy[input.lang]
    const options = walkUpOptions(store, id)
    if (!options.length) return ok(res, { reply: copy.empty, seat: null, options, source: 'rules' } satisfies WalkUpReply)
    const chosen = input.poolId
      ? { pick: options.find((o) => o.poolId === input.poolId) ?? null, reply: null, source: 'rules' as const }
      : await gemini.walkUp(input.text ?? '', input.lang, options)
    if (!chosen.pick) {
      const areas = options.map((o) => o.label).join(', ')
      return ok(res, { reply: chosen.reply ?? copy.none(areas), seat: null, options, source: chosen.source } satisfies WalkUpReply)
    }
    const booking = joinPool(store, clock.now(), chosen.pick.poolId, input.lang)
    notify(id)
    const view = bookingView(store, booking)
    const seat = { bay: view.bay ?? chosen.pick.bay, label: view.dropLabel, plate: view.driver?.plate ?? null, perRider: view.fare.perRider, pickupCode: view.pickupCode, bookingId: view.id }
    // The facts (bay, fare, code) always come from the booking, never from the model's sentence.
    ok(res, { reply: copy.seat(seat.bay, seat.label, seat.perRider, seat.pickupCode), seat, options: walkUpOptions(store, id), source: chosen.source } satisfies WalkUpReply, 201)
  })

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

  /** Control room marks a train late (0 = on time): autos waiting for it hold at their bays. */
  r.post('/ops/:stationId/delay', limiter(20), (req, res) => {
    const id = parse(stationParam, req.params.stationId)
    stationOrThrow(network, id)
    const { trainId, minutes } = parse(TrainDelaySchema, req.body)
    const pools = setTrainDelay(store, clock.now(), id, trainId, minutes)
    notify(id)
    ok(res, { trainId, minutes, pools })
  })

  r.post('/ops/:stationId/brief', limiter(6), async (req, res) => {
    const id = parse(stationParam, req.params.stationId)
    const station = stationOrThrow(network, id)
    ok(res, await gemini.brief(buildOps(store, clock, id), station.name))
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
