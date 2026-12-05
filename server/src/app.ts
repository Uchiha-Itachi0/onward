import { existsSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { resolve } from 'node:path'
import express from 'express'
import { PUNE_METRO, type ServerEvent } from '@onward/shared'
import type { Config } from './config'
import { createClock } from './clock'
import { openDb } from './db'
import { createStore } from './store'
import { createHub, type Hub } from './realtime'
import { createRoutes } from './routes'
import { cors, errorHandler } from './http'
import { createPlaces } from './services/places'
import { createGemini } from './services/gemini'
import { dispatchTick } from './services/dispatch'
import { buildBoard } from './services/board'
import { bookingView, driverView, poolView } from './services/views'
import { createSimulator } from './services/simulator'

const TICK_MS = 1000
const SIM_EVERY_TICKS = 6

export interface App {
  server: Server
  hub: Hub
  stop(): void
}

export function createApp(config: Config): App {
  const network = PUNE_METRO
  const clock = createClock(config.DEMO_CLOCK)
  const store = createStore(openDb(config.DB_PATH))
  const places = createPlaces(config.NOMINATIM_URL)
  const gemini = createGemini({ apiKey: config.GEMINI_API_KEY, liveModel: config.GEMINI_LIVE_MODEL, textModel: config.GEMINI_TEXT_MODEL, ttsModel: config.GEMINI_TTS_MODEL, network, places })

  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  // A resized permit photo is the only large body; everything else stays small.
  app.use('/api/drivers/:id/permit', express.json({ limit: '1mb' }))
  app.use(express.json({ limit: '32kb' }))
  app.use(cors(config.ALLOWED_ORIGINS))
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('Permissions-Policy', 'microphone=(self), geolocation=(self)')
    next()
  })

  const server = createServer(app)

  /** Push the latest state for a station to everyone watching it. */
  const notify = (stationId: string) => {
    hub.publish(`station:${stationId}`, { type: 'board', stationId, board: buildBoard(network, store, clock, stationId) })
    store.pools.active(stationId).forEach((pool) => {
      store.bookings.inPool(pool.id).forEach((b) => {
        if (hub.hasSubscribers(`booking:${b.id}`)) hub.publish(`booking:${b.id}`, { type: 'booking', booking: bookingView(store, b) })
      })
    })
    store.drivers.atStation(stationId).forEach((d) => {
      if (!hub.hasSubscribers(`driver:${d.id}`)) return
      const pool = d.offerPoolId ? store.pools.byId(d.offerPoolId) : null
      hub.publish(`driver:${d.id}`, { type: 'driver', driver: driverView(store, d), pool: pool ? poolView(store, pool) : null })
    })
  }

  const hub = createHub(server, (topic, send) => {
    const [kind, id] = topic.split(':')
    const initial: ServerEvent | null =
      kind === 'station'
        ? { type: 'board', stationId: id, board: buildBoard(network, store, clock, id) }
        : kind === 'booking'
          ? (() => {
              const b = store.bookings.byId(id)
              return b ? { type: 'booking', booking: bookingView(store, b) } : null
            })()
          : kind === 'driver'
            ? (() => {
                const d = store.drivers.byId(id)
                if (!d) return null
                const pool = d.offerPoolId ? store.pools.byId(d.offerPoolId) : null
                return { type: 'driver', driver: driverView(store, d), pool: pool ? poolView(store, pool) : null }
              })()
            : null
    if (initial) send(initial)
  })

  app.use('/api', createRoutes({ network, store, clock, places, gemini, notify, demoClock: config.DEMO_CLOCK ?? null }))
  app.use('/api', (_req, res) => res.status(404).json({ success: false, data: null, error: 'Not found' }))

  const webDist = resolve(process.cwd(), config.WEB_DIST)
  if (existsSync(webDist)) {
    app.use(express.static(webDist, { index: 'index.html', maxAge: '1h' }))
    app.get(/^(?!\/api|\/ws).*/, (_req, res) => res.sendFile(resolve(webDist, 'index.html')))
  }
  app.use(errorHandler)

  const sim = config.SIMULATE ? createSimulator({ network, store, clock }, config.SIM_STATIONS.split(',').map((s) => s.trim())) : null
  sim?.backfill()

  let ticks = 0
  const timer = setInterval(() => {
    try {
      const touched = dispatchTick({ network, store, clock })
      if (sim && ++ticks % SIM_EVERY_TICKS === 0) sim.tick().forEach((s) => touched.add(s))
      if (sim) sim.stations.forEach((s) => touched.add(s))
      store.pools.activeStations().forEach((s) => touched.add(s))
      touched.forEach(notify)
    } catch (err) {
      console.error('[tick] failed', err)
    }
  }, TICK_MS)

  return {
    server,
    hub,
    stop: () => {
      clearInterval(timer)
      hub.close()
      server.close()
    },
  }
}
