import type { Store } from '../store'

/**
 * The control room marks a train late. Every auto pool waiting for that train at this
 * station moves its times by the change, so the dispatcher holds the auto: no rider is
 * left behind because the metro ran late. Setting 0 puts it back on time.
 */
export function setTrainDelay(store: Store, now: number, stationId: string, trainId: string, minutes: number): number {
  return store.transaction(() => {
    store.delays.set({ trainId, stationId, minutes, setAt: now })
    const pools = store.pools.forTrain(stationId, trainId).filter((p) => p.direction === 'from_metro')
    pools.forEach((pool) => {
      const shift = (minutes - pool.lateMin) * 60_000
      if (shift === 0) return
      store.pools.update(pool.id, { arriveAt: pool.arriveAt + shift, lateMin: minutes })
      store.bookings.inPool(pool.id).forEach((b) =>
        store.bookings.update(b.id, { arriveAt: b.arriveAt + shift, meetAt: b.meetAt === null ? null : b.meetAt + shift, trainAt: b.trainAt === null ? null : b.trainAt + shift }),
      )
    })
    return pools.length
  })
}
