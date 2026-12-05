import { useEffect, useState } from 'react'

export type RouteName = 'landing' | 'rider' | 'driver' | 'board' | 'ops' | 'trip'

export interface Route {
  name: RouteName
  /** Rendered inside a showcase frame: no device chrome of its own. */
  embed: boolean
  /** Query after the hash, e.g. #/board?station=maan */
  params: URLSearchParams
}

const KNOWN: readonly RouteName[] = ['rider', 'driver', 'board', 'ops', 'trip']

export function parseHash(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?')
  const name = (KNOWN as readonly string[]).includes(path) ? (path as RouteName) : 'landing'
  const params = new URLSearchParams(query)
  return { name, embed: params.has('embed'), params }
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash))
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

/** Replaces one query value in the hash route without adding history entries. */
export function setHashParam(key: string, value: string): void {
  const [path, query = ''] = window.location.hash.replace(/^#/, '').split('?')
  const params = new URLSearchParams(query)
  params.set(key, value)
  window.history.replaceState(null, '', `#${path}?${params.toString()}`)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** A clock that ticks every second — the board and passes count down live. */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}
