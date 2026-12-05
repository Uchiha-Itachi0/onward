import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

/**
 * SQLite via Node's built-in driver (no native build step). On Cloud Run the disk is
 * per-instance, so point DB_PATH at a mounted volume or swap the store for Firestore.
 */
export function openDb(path: string): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS pools (
      id TEXT PRIMARY KEY,
      station_id TEXT NOT NULL,
      arrival_train_id TEXT NOT NULL,
      arrive_at INTEGER NOT NULL,
      cell TEXT NOT NULL,
      label TEXT NOT NULL,
      meter_fare INTEGER NOT NULL,
      status TEXT NOT NULL,
      bay INTEGER,
      driver_id TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS pools_station ON pools(station_id, status, arrive_at);

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      rider_id TEXT NOT NULL,
      rider_name TEXT NOT NULL,
      synthetic INTEGER NOT NULL DEFAULT 0,
      from_station_id TEXT NOT NULL,
      to_station_id TEXT NOT NULL,
      drop_label TEXT NOT NULL,
      drop_lat REAL NOT NULL,
      drop_lng REAL NOT NULL,
      drop_cell TEXT NOT NULL,
      lang TEXT NOT NULL,
      metro_fare INTEGER NOT NULL,
      meter_fare INTEGER NOT NULL,
      pickup_code TEXT NOT NULL,
      arrival_train_id TEXT NOT NULL,
      arrive_at INTEGER NOT NULL,
      pool_id TEXT NOT NULL REFERENCES pools(id),
      status TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS bookings_pool ON bookings(pool_id);
    CREATE INDEX IF NOT EXISTS bookings_station ON bookings(to_station_id, created_at);

    CREATE TABLE IF NOT EXISTS drivers (
      id TEXT PRIMARY KEY,
      token TEXT NOT NULL,
      name TEXT NOT NULL,
      plate TEXT NOT NULL,
      station_id TEXT NOT NULL,
      lang TEXT NOT NULL,
      synthetic INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      queued_at INTEGER,
      offer_pool_id TEXT,
      offer_expires_at INTEGER,
      back_at INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS drivers_plate ON drivers(plate);

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL REFERENCES bookings(id),
      station_id TEXT NOT NULL,
      plate TEXT,
      category TEXT NOT NULL,
      summary TEXT NOT NULL,
      amount_asked INTEGER,
      severity TEXT NOT NULL,
      text TEXT NOT NULL,
      lang TEXT NOT NULL,
      source TEXT NOT NULL,
      synthetic INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS reports_station ON reports(station_id, created_at);

    CREATE TABLE IF NOT EXISTS train_delays (
      train_id TEXT NOT NULL,
      station_id TEXT NOT NULL,
      minutes INTEGER NOT NULL,
      set_at INTEGER NOT NULL,
      PRIMARY KEY (train_id, station_id)
    );
    CREATE INDEX IF NOT EXISTS drivers_queue ON drivers(station_id, status, queued_at);
  `)
  migrate(db)
  return db
}

/** Additive migrations: new columns get defaults, so old databases keep working. */
const COLUMNS: [table: string, column: string, definition: string][] = [
  ['pools', 'direction', "TEXT NOT NULL DEFAULT 'from_metro'"],
  ['pools', 'women_only', 'INTEGER NOT NULL DEFAULT 0'],
  ['pools', 'meet_at', 'INTEGER'],
  ['bookings', 'direction', "TEXT NOT NULL DEFAULT 'from_metro'"],
  ['bookings', 'women_only', 'INTEGER NOT NULL DEFAULT 0'],
  ['bookings', 'meet_at', 'INTEGER'],
  ['bookings', 'train_at', 'INTEGER'],
  ['bookings', 'last_mile_km', 'REAL NOT NULL DEFAULT 0'],
  /** Rider's thumbs after the ride: 1 up, -1 down, null not rated. */
  ['bookings', 'rating', 'INTEGER'],
  /** Rider needs help boarding (self-declared). */
  ['bookings', 'needs_help', 'INTEGER NOT NULL DEFAULT 0'],
  /** Booked at the stand screen by a rider without the app. */
  ['bookings', 'walk_up', 'INTEGER NOT NULL DEFAULT 0'],
  /** Minutes the pool's train is running late (the auto waits). */
  ['pools', 'late_min', 'INTEGER NOT NULL DEFAULT 0'],
  /** Gemini read the permit photo and it matched the plate. */
  ['drivers', 'permit_checked', 'INTEGER NOT NULL DEFAULT 0'],
  ['drivers', 'permit_valid_until', 'TEXT'],
]

function migrate(db: DatabaseSync): void {
  COLUMNS.forEach(([table, column, definition]) => {
    const existing = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
    if (!existing.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  })
}
