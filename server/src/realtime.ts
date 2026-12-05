import type { IncomingMessage, Server } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'
import { z } from 'zod'
import type { ServerEvent } from '@onward/shared'

/**
 * WebSocket hub. Clients subscribe to topics:
 *   station:<id>  exit board + queue for a station
 *   booking:<id>  one rider's booking
 *   driver:<id>   one driver's queue position and offers
 */
const SubscribeSchema = z.object({
  type: z.literal('subscribe'),
  topics: z.array(z.string().regex(/^(station|booking|driver):[a-z0-9-]{1,64}$/)).max(10),
})

const HEARTBEAT_MS = 25_000
const MAX_MESSAGE_BYTES = 2048

export interface Hub {
  publish(topic: string, event: ServerEvent): void
  hasSubscribers(topic: string): boolean
  close(): void
}

export function createHub(server: Server, onSubscribe: (topic: string, send: (e: ServerEvent) => void) => void): Hub {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_MESSAGE_BYTES })
  const topics = new Map<string, Set<WebSocket>>()
  const alive = new WeakMap<WebSocket, boolean>()

  const send = (ws: WebSocket, event: ServerEvent) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(event))
  }

  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    void req
    alive.set(ws, true)
    ws.on('pong', () => alive.set(ws, true))
    ws.on('message', (raw) => {
      let msg: unknown
      try {
        msg = JSON.parse(raw.toString())
      } catch {
        return
      }
      const parsed = SubscribeSchema.safeParse(msg)
      if (!parsed.success) return
      parsed.data.topics.forEach((topic) => {
        topics.set(topic, new Set([...(topics.get(topic) ?? []), ws]))
        onSubscribe(topic, (e) => send(ws, e))
      })
    })
    ws.on('close', () => topics.forEach((set) => set.delete(ws)))
  })

  const heartbeat = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (!alive.get(ws)) return ws.terminate()
      alive.set(ws, false)
      ws.ping()
    })
  }, HEARTBEAT_MS)

  return {
    publish: (topic, event) => topics.get(topic)?.forEach((ws) => send(ws, event)),
    hasSubscribers: (topic) => (topics.get(topic)?.size ?? 0) > 0,
    close: () => {
      clearInterval(heartbeat)
      wss.close()
    },
  }
}
