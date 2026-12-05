import type { DatabaseSync, SQLInputValue } from 'node:sqlite'

/** Row types mirror the SQLite schema in db.ts. */
export interface PoolRow {
  id: string
  stationId: string
  arrivalTrainId: string
  arriveAt: number
  cell: string
  label: string
  meterFare: number
  status: 'forming' | 'offered' | 'assigned' | 'boarding' | 'departed'
  bay: number | null
  driverId: string | null
  createdAt: number
  direction: 'from_metro' | 'to_metro'
  womenOnly: boolean
  /** to_metro: pickup time at the rider's place; from_metro: null (riders meet at the bay). */
  meetAt: number | null
  /** Minutes the train is running late. */
  lateMin: number
}

export interface BookingRow {
  id: string
  riderId: string
  riderName: string
  synthetic: boolean
  fromStationId: string
  toStationId: string
  dropLabel: string
  dropLat: number
  dropLng: number
  dropCell: string
  lang: string
  metroFare: number
  meterFare: number
  pickupCode: string
  arrivalTrainId: string
  arriveAt: number
  poolId: string
  status: 'pooling' | 'assigned' | 'boarding' | 'riding' | 'done' | 'cancelled'
  createdAt: number
  direction: 'from_metro' | 'to_metro'
  womenOnly: boolean
  meetAt: number | null
  trainAt: number | null
  lastMileKm: number
  rating: number | null
  needsHelp: boolean
  walkUp: boolean
}

export interface DriverRow {
  id: string
  token: string
  name: string
  plate: string
  stationId: string
  lang: string
  synthetic: boolean
  status: 'queued' | 'offered' | 'assigned' | 'away'
  queuedAt: number | null
  offerPoolId: string | null
  offerExpiresAt: number | null
  backAt: number | null
  permitChecked: boolean
  permitValidUntil: string | null
}

export interface ReportRow {
  id: string
  bookingId: string
  stationId: string
  plate: string | null
  category: string
  summary: string
  amountAsked: number | null
  severity: string
  text: string
  lang: string
  source: string
  synthetic: boolean
  createdAt: number
}

export interface DelayRow {
  trainId: string
  stationId: string
  minutes: number
  setAt: number
}

type Raw = Record<string, unknown>
/** The station whose auto stand serves a booking. */
const AT_HUB = "((direction = 'from_metro' AND to_station_id = ?) OR (direction = 'to_metro' AND from_station_id = ?))"
const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
const camel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())

function fromRow<T>(raw: Raw | undefined, bools: readonly string[] = []): T | null {
  if (!raw) return null
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [camel(k), bools.includes(camel(k)) ? Boolean(v) : v])) as T
}

const toParams = (obj: object): Record<string, SQLInputValue> =>
  Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [snake(k), typeof v === 'boolean' ? (v ? 1 : 0) : (v as SQLInputValue)]),
  )

/** Repository over SQLite. Every write goes through here; callers never build SQL. */
export function createStore(db: DatabaseSync) {
  const insert = (table: string, row: object) => {
    const params = toParams(row)
    const cols = Object.keys(params)
    db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map((c) => `:${c}`).join(',')})`).run(params)
  }
  const update = (table: string, id: string, patch: object) => {
    const params = toParams(patch)
    const cols = Object.keys(params)
    if (cols.length === 0) return
    db.prepare(`UPDATE ${table} SET ${cols.map((c) => `${c} = :${c}`).join(', ')} WHERE id = :id`).run({ ...params, id })
  }
  const all = <T>(sql: string, bools: readonly string[], ...args: SQLInputValue[]): T[] =>
    (db.prepare(sql).all(...args) as Raw[]).map((r) => fromRow<T>(r, bools) as T)
  const one = <T>(sql: string, bools: readonly string[], ...args: SQLInputValue[]): T | null =>
    fromRow<T>(db.prepare(sql).get(...args) as Raw | undefined, bools)

  const BOOK_BOOLS = ['synthetic', 'womenOnly', 'needsHelp', 'walkUp'] as const
  const POOL_BOOLS = ['womenOnly'] as const
  const DRIVER_BOOLS = ['synthetic', 'permitChecked'] as const
  const REPORT_BOOLS = ['synthetic'] as const

  return {
    transaction<T>(fn: () => T): T {
      db.exec('BEGIN')
      try {
        const result = fn()
        db.exec('COMMIT')
        return result
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
    },

    pools: {
      insert: (row: PoolRow) => insert('pools', row),
      update: (id: string, patch: Partial<PoolRow>) => update('pools', id, patch),
      byId: (id: string) => one<PoolRow>('SELECT * FROM pools WHERE id = ?', POOL_BOOLS, id),
      forming: (stationId: string, arrivalTrainId: string) =>
        all<PoolRow>("SELECT * FROM pools WHERE station_id = ? AND arrival_train_id = ? AND status IN ('forming','offered')", POOL_BOOLS, stationId, arrivalTrainId),
      active: (stationId: string) =>
        all<PoolRow>("SELECT * FROM pools WHERE station_id = ? AND status != 'departed' ORDER BY arrive_at, created_at", POOL_BOOLS, stationId),
      due: (beforeMs: number) => all<PoolRow>("SELECT * FROM pools WHERE status != 'departed' AND arrive_at <= ?", POOL_BOOLS, beforeMs),
      forTrain: (stationId: string, trainId: string) =>
        all<PoolRow>("SELECT * FROM pools WHERE station_id = ? AND arrival_train_id = ? AND status != 'departed'", POOL_BOOLS, stationId, trainId),
      activeStations: () => (db.prepare("SELECT DISTINCT station_id AS s FROM pools WHERE status != 'departed'").all() as { s: string }[]).map((r) => r.s),
    },

    bookings: {
      insert: (row: BookingRow) => insert('bookings', row),
      byId: (id: string) => one<BookingRow>('SELECT * FROM bookings WHERE id = ?', BOOK_BOOLS, id),
      inPool: (poolId: string) => all<BookingRow>('SELECT * FROM bookings WHERE pool_id = ? ORDER BY created_at', BOOK_BOOLS, poolId),
      setStatusForPool: (poolId: string, status: BookingRow['status']) =>
        db.prepare("UPDATE bookings SET status = ? WHERE pool_id = ? AND status != 'cancelled'").run(status, poolId),
      cancel: (id: string) => update('bookings', id, { status: 'cancelled' }),
      rate: (id: string, rating: 1 | -1) => update('bookings', id, { rating }),
      update: (id: string, patch: Partial<BookingRow>) => update('bookings', id, patch),
      /** Bookings whose auto is served by this station: exits (from_metro) and pickups heading to it (to_metro). */
      since: (stationId: string, sinceMs: number) =>
        all<BookingRow>(
          `SELECT * FROM bookings WHERE ${AT_HUB} AND created_at >= ? AND status != 'cancelled'`,
          BOOK_BOOLS,
          stationId,
          stationId,
          sinceMs,
        ),
      countForTrain: (stationId: string, trainId: string) =>
        (db.prepare(`SELECT COUNT(*) AS n FROM bookings WHERE ${AT_HUB} AND arrival_train_id = ? AND status != 'cancelled'`).get(stationId, stationId, trainId) as { n: number }).n,
    },

    drivers: {
      insert: (row: DriverRow) => insert('drivers', row),
      update: (id: string, patch: Partial<DriverRow>) => update('drivers', id, patch),
      byId: (id: string) => one<DriverRow>('SELECT * FROM drivers WHERE id = ?', DRIVER_BOOLS, id),
      byPlate: (plate: string) => one<DriverRow>('SELECT * FROM drivers WHERE plate = ?', DRIVER_BOOLS, plate),
      queue: (stationId: string) =>
        all<DriverRow>("SELECT * FROM drivers WHERE station_id = ? AND status IN ('queued','offered') ORDER BY queued_at", DRIVER_BOOLS, stationId),
      atStation: (stationId: string) => all<DriverRow>('SELECT * FROM drivers WHERE station_id = ?', DRIVER_BOOLS, stationId),
      offersExpiredBefore: (ms: number) =>
        all<DriverRow>("SELECT * FROM drivers WHERE status = 'offered' AND offer_expires_at <= ?", DRIVER_BOOLS, ms),
      returningBefore: (ms: number) => all<DriverRow>("SELECT * FROM drivers WHERE status = 'away' AND back_at IS NOT NULL AND back_at <= ?", DRIVER_BOOLS, ms),
    },

    reports: {
      insert: (row: ReportRow) => insert('reports', row),
      since: (stationId: string, sinceMs: number) =>
        all<ReportRow>('SELECT * FROM reports WHERE station_id = ? AND created_at >= ? ORDER BY created_at DESC', REPORT_BOOLS, stationId, sinceMs),
      forBooking: (bookingId: string) => all<ReportRow>('SELECT * FROM reports WHERE booking_id = ? ORDER BY created_at DESC', REPORT_BOOLS, bookingId),
    },

    delays: {
      set: (row: DelayRow) =>
        db
          .prepare('INSERT INTO train_delays (train_id, station_id, minutes, set_at) VALUES (?, ?, ?, ?) ON CONFLICT(train_id, station_id) DO UPDATE SET minutes = excluded.minutes, set_at = excluded.set_at')
          .run(row.trainId, row.stationId, row.minutes, row.setAt),
      get: (stationId: string, trainId: string) => one<DelayRow>('SELECT * FROM train_delays WHERE station_id = ? AND train_id = ?', [], stationId, trainId),
      since: (stationId: string, sinceMs: number) =>
        all<DelayRow>('SELECT * FROM train_delays WHERE station_id = ? AND set_at >= ? AND minutes > 0 ORDER BY set_at DESC', [], stationId, sinceMs),
    },
  }
}

export type Store = ReturnType<typeof createStore>
