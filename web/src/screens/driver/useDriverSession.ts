import { useCallback, useEffect, useRef, useState } from 'react'
import type { DriverCheckInInput, DriverView, PoolView, ServerEvent } from '@onward/shared'
import { api } from '../../lib/api'
import { loadDriver, saveDriver, type DriverIdentity } from '../../lib/identity'
import { useConnection, useTopic } from '../../lib/live'
import type { DriverLang } from './copy'

/** What the form is pre-filled with after leaving the line or a session expiring. */
export interface CheckInDraft {
  name: string
  plate: string
  stationId: string
}

export type DriverSession =
  | { phase: 'restoring'; identity: DriverIdentity }
  | { phase: 'restore-failed'; identity: DriverIdentity; message: string }
  | { phase: 'form'; draft: CheckInDraft | null }
  | { phase: 'live'; identity: DriverIdentity; driver: DriverView; pool: PoolView | null; lastRide: PoolView | null }

type LiveSession = Extract<DriverSession, { phase: 'live' }>
export type DriverAction = 'accept' | 'decline' | 'leave' | 'start'

export interface DriverSessionApi {
  session: DriverSession
  busy: boolean
  error: string | null
  checkIn: (input: DriverCheckInInput) => Promise<void>
  act: (action: DriverAction) => Promise<void>
  rejoin: (lang: DriverLang) => Promise<void>
  editDetails: () => void
  retryRestore: () => void
  clearError: () => void
  /** Replace the driver after a side call (e.g. the permit check). */
  setDriver: (driver: DriverView) => void
}

const HTTP_UNAUTHORIZED = 401
const messageOf = (err: unknown): string => (err instanceof Error ? err.message : 'Something went wrong. Try again.')

/** api.ts throws plain Errors; a 401 is recognised by status (if present) or its message. */
function isSessionExpired(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  const status = (err as Error & { status?: unknown }).status
  return status === HTTP_UNAUTHORIZED || /session expired/i.test(err.message)
}

const isOnRide = (pool: PoolView | null): pool is PoolView => pool !== null && (pool.status === 'assigned' || pool.status === 'boarding')

const draftOf = (driver: DriverView): CheckInDraft => ({ name: driver.name, plate: driver.plate, stationId: driver.stationId })

function withUpdate(prev: LiveSession, driver: DriverView, pool: PoolView | null): LiveSession {
  const inLine = driver.status === 'queued' || driver.status === 'offered'
  const lastRide = isOnRide(pool) ? pool : inLine ? null : prev.lastRide
  return { ...prev, driver, pool, lastRide }
}

function initialSession(): DriverSession {
  const identity = loadDriver()
  return identity ? { phase: 'restoring', identity } : { phase: 'form', draft: null }
}

/** The driver's whole session: check-in, restore on reload, live updates and actions. */
export function useDriverSession(): DriverSessionApi {
  const [session, setSession] = useState<DriverSession>(initialSession)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)
  const online = useConnection()

  const live = session.phase === 'live' ? session : null

  const apply = useCallback((driver: DriverView, pool: PoolView | null) => {
    setSession((prev) => (prev.phase === 'live' && prev.driver.id === driver.id ? withUpdate(prev, driver, pool) : prev))
  }, [])

  const expire = useCallback((err: unknown, draft: CheckInDraft | null) => {
    saveDriver(null)
    setError(messageOf(err))
    setSession({ phase: 'form', draft })
  }, [])

  // Restore a saved session on load (and on "Try again").
  const restoringId = session.phase === 'restoring' ? session.identity : null
  useEffect(() => {
    if (!restoringId) return
    let cancelled = false
    api
      .driver(restoringId.id, restoringId.token)
      .then(({ driver, pool }) => {
        if (!cancelled) setSession({ phase: 'live', identity: restoringId, driver, pool, lastRide: isOnRide(pool) ? pool : null })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (isSessionExpired(err)) expire(err, null)
        else setSession({ phase: 'restore-failed', identity: restoringId, message: messageOf(err) })
      })
    return () => {
      cancelled = true
    }
  }, [restoringId, expire])

  // The server sends no snapshot on subscribe, so refresh whenever the socket (re)connects.
  const liveIdentity = live?.identity ?? null
  useEffect(() => {
    if (!online || !liveIdentity) return
    let cancelled = false
    api
      .driver(liveIdentity.id, liveIdentity.token)
      .then(({ driver, pool }) => {
        if (!cancelled) apply(driver, pool)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (isSessionExpired(err)) expire(err, null)
        // Other failures are transient: the next push or reconnect resyncs the view.
      })
    return () => {
      cancelled = true
    }
  }, [online, liveIdentity, apply, expire])

  useTopic(live ? `driver:${live.identity.id}` : null, (e: ServerEvent) => {
    if (e.type === 'driver') apply(e.driver, e.pool)
  })

  /** Runs one request at a time; errors land in `error`, never in alerts. */
  const run = useCallback(async (task: () => Promise<void>) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError(null)
    try {
      await task()
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }, [])

  const startLive = useCallback((who: DriverIdentity, driver: DriverView) => {
    saveDriver(who)
    setSession({ phase: 'live', identity: who, driver, pool: null, lastRide: null })
  }, [])

  const checkIn = useCallback(
    (input: DriverCheckInInput) =>
      run(async () => {
        try {
          const { driver, token } = await api.checkIn(input)
          startLive({ id: driver.id, token }, driver)
        } catch (err) {
          setError(messageOf(err))
        }
      }),
    [run, startLive],
  )

  const act = useCallback(
    (action: DriverAction) =>
      run(async () => {
        if (!live) return
        const { identity: who, driver } = live
        try {
          const result = await api.driverAction(who.id, who.token, action)
          if (action === 'leave') {
            saveDriver(null)
            setSession({ phase: 'form', draft: draftOf(driver) })
            return
          }
          if (action === 'start') {
            // 'start' answers without the pool: fetch it so the sheet shows riders on board.
            const fresh = await api.driver(who.id, who.token)
            apply(fresh.driver, fresh.pool)
            return
          }
          if (result.driver) apply(result.driver, result.pool)
        } catch (err) {
          if (isSessionExpired(err)) return expire(err, draftOf(driver))
          setError(messageOf(err))
          // The offer may have expired or moved on: resync with the server.
          await api
            .driver(who.id, who.token)
            .then(({ driver: fresh, pool }) => apply(fresh, pool))
            .catch(() => undefined)
        }
      }),
    [run, live, apply, expire],
  )

  const rejoin = useCallback(
    (lang: DriverLang) =>
      run(async () => {
        if (!live) return
        const { driver } = live
        try {
          const result = await api.checkIn({ ...draftOf(driver), lang })
          startLive({ id: result.driver.id, token: result.token }, result.driver)
        } catch (err) {
          setError(messageOf(err))
        }
      }),
    [run, live, startLive],
  )

  const editDetails = useCallback(() => {
    setError(null)
    setSession((prev) => ({ phase: 'form', draft: prev.phase === 'live' ? draftOf(prev.driver) : null }))
  }, [])

  const retryRestore = useCallback(() => {
    setSession((prev) => (prev.phase === 'restore-failed' ? { phase: 'restoring', identity: prev.identity } : prev))
  }, [])

  const clearError = useCallback(() => setError(null), [])

  const setDriver = useCallback((driver: DriverView) => {
    setSession((prev) => (prev.phase === 'live' && prev.driver.id === driver.id ? { ...prev, driver } : prev))
  }, [])

  return { session, busy, error, checkIn, act, rejoin, editDetails, retryRestore, clearError, setDriver }
}
