import { findStation, fromMinutes, nextTrain, type BoardView, type Network } from '@onward/shared'
import type { Clock } from '../clock'
import type { Store } from '../store'
import { driverView, poolView } from './views'

const NEXT_TRAINS = 3

/** Everything the exit-board screen at one station needs, in one payload. */
export function buildBoard(network: Network, store: Store, clock: Clock, stationId: string): BoardView {
  const now = clock.now()
  const minute = clock.minuteOfDay(now)

  const calls = findStation(network, stationId).flatMap(({ line, index }) =>
    (['up', 'down'] as const).flatMap((dir) => {
      // Trains arriving here in this direction must have come from a previous station.
      if ((dir === 'up' && index === 0) || (dir === 'down' && index === line.stations.length - 1)) return []
      const out = []
      let after = minute
      for (let i = 0; i < NEXT_TRAINS; i++) {
        const call = nextTrain(network, line, dir, index, after)
        if (!call) break
        out.push(call)
        after = call.atStation + 0.5
      }
      return out
    }),
  )

  const nextTrains = calls
    .sort((a, b) => a.atStation - b.atStation)
    .slice(0, NEXT_TRAINS)
    .map((c) => {
      const lateMin = store.delays.get(stationId, c.trainId)?.minutes ?? 0
      return {
        trainId: c.trainId,
        lineId: c.lineId,
        at: fromMinutes(c.atStation + lateMin),
        minutes: Math.max(0, Math.round(c.atStation + lateMin - minute)),
        prebooked: store.bookings.countForTrain(stationId, c.trainId),
        lateMin,
      }
    })

  return {
    stationId,
    now: new Date(now).toISOString(),
    nextTrains,
    pools: store.pools.active(stationId).map((p) => poolView(store, p)),
    queue: store.drivers.queue(stationId).map((d) => driverView(store, d)),
  }
}
