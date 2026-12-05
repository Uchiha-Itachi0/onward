/**
 * Timetable model: trains leave each terminus every `headway` minutes between first and last
 * train, and take HOP_MINUTES per station. Good enough to know which train a rider is on and
 * when it reaches their stop; swap for the operator's GTFS feed when available.
 */
import { HOP_MINUTES, TRANSFER_MINUTES, type Direction, type Frequency, type Journey, type Line, type Network } from './network'

const PEAK_WINDOWS: readonly [number, number][] = [
  [8 * 60, 11 * 60],
  [16 * 60, 20 * 60],
]

export const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}
export const fromMinutes = (mins: number): string => {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export const frequencyOf = (network: Network, line: Line): Frequency => line.frequency ?? network.frequency

export const headwayAt = (freq: Frequency, minuteOfDay: number): number =>
  PEAK_WINDOWS.some(([a, b]) => minuteOfDay >= a && minuteOfDay < b) ? freq.peakMinutes : freq.offPeakMinutes

export interface TrainCall {
  trainId: string
  lineId: string
  direction: Direction
  departsTerminus: number
  atStation: number
}

/** Next train calling at a station (minutes since midnight), or null after the last train. */
export function nextTrain(network: Network, line: Line, direction: Direction, stationIndex: number, afterMinute: number): TrainCall | null {
  const freq = frequencyOf(network, line)
  const first = toMinutes(freq.firstTrain)
  const last = toMinutes(freq.lastTrain)
  const hops = direction === 'up' ? stationIndex : line.stations.length - 1 - stationIndex
  const offset = hops * HOP_MINUTES

  for (let dep = first; dep <= last; dep += headwayAt(freq, dep)) {
    const at = dep + offset
    if (at >= afterMinute) {
      return { trainId: `${line.id}-${direction}-${fromMinutes(dep).replace(':', '')}`, lineId: line.id, direction, departsTerminus: dep, atStation: at }
    }
  }
  return null
}

export interface TimedJourney {
  boardAt: number
  arriveAt: number
  /** The train you board first (used to pool riders heading to the station). */
  boardTrainId: string
  /** The train that reaches your destination (used to pool riders at the exit). */
  arrivalTrainId: string
}

/** Chains the legs of a journey through the timetable: board, ride, change, ride. */
export function timeJourney(network: Network, journey: Journey, afterMinute: number): TimedJourney | null {
  let clock = afterMinute
  let boardAt: number | null = null
  let boardTrainId = ''
  let arrivalTrainId = ''
  for (const leg of journey.legs) {
    const line = network.lines.find((l) => l.id === leg.lineId)
    if (!line) return null
    const fromIndex = line.stations.findIndex((s) => s.id === leg.fromId)
    const train = nextTrain(network, line, leg.direction, fromIndex, clock)
    if (!train) return null
    if (boardAt === null) {
      boardAt = train.atStation
      boardTrainId = train.trainId
    }
    clock = train.atStation + leg.stops * HOP_MINUTES
    arrivalTrainId = train.trainId
    clock += TRANSFER_MINUTES
  }
  if (boardAt === null) return null
  return { boardAt, arriveAt: Math.round(clock - TRANSFER_MINUTES), boardTrainId, arrivalTrainId }
}
