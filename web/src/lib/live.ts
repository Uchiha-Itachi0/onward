import { useEffect, useRef, useState } from 'react'
import type { ServerEvent } from '@onward/shared'
import { wsUrl } from './config'

/**
 * Live updates over one shared WebSocket with auto-reconnect.
 * useTopic('station:maan', handler) subscribes while the component is mounted.
 */
type Handler = (e: ServerEvent) => void
const RETRY_MS = [500, 1000, 2000, 4000, 8000]

let socket: WebSocket | null = null
let attempt = 0
const listeners = new Map<string, Set<Handler>>()
const statusListeners = new Set<(up: boolean) => void>()

function topicOf(e: ServerEvent): string[] {
  switch (e.type) {
    case 'board':
      return [`station:${e.stationId}`]
    case 'booking':
      return [`booking:${e.booking.id}`]
    case 'driver':
      return [`driver:${e.driver.id}`]
    default:
      return []
  }
}

function connect() {
  if (socket && socket.readyState <= WebSocket.OPEN) return
  const url = wsUrl()
  socket = new WebSocket(url)
  socket.onopen = () => {
    attempt = 0
    statusListeners.forEach((l) => l(true))
    if (listeners.size) socket?.send(JSON.stringify({ type: 'subscribe', topics: [...listeners.keys()] }))
  }
  socket.onmessage = (msg) => {
    let event: ServerEvent
    try {
      event = JSON.parse(String(msg.data)) as ServerEvent
    } catch {
      return
    }
    topicOf(event).forEach((t) => listeners.get(t)?.forEach((h) => h(event)))
  }
  socket.onclose = () => {
    statusListeners.forEach((l) => l(false))
    socket = null
    if (listeners.size === 0) return
    setTimeout(connect, RETRY_MS[Math.min(attempt++, RETRY_MS.length - 1)])
  }
}

function subscribe(topic: string, handler: Handler): () => void {
  const set = listeners.get(topic) ?? new Set<Handler>()
  set.add(handler)
  listeners.set(topic, set)
  connect()
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'subscribe', topics: [topic] }))
  return () => {
    set.delete(handler)
    if (set.size === 0) listeners.delete(topic)
  }
}

export function useTopic(topic: string | null, handler: Handler): void {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => {
    if (!topic) return
    return subscribe(topic, (e) => ref.current(e))
  }, [topic])
}

export function useConnection(): boolean {
  const [up, setUp] = useState(socket?.readyState === WebSocket.OPEN)
  useEffect(() => {
    statusListeners.add(setUp)
    return () => {
      statusListeners.delete(setUp)
    }
  }, [])
  return up
}
