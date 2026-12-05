/**
 * Pune Metro network as of Dec 2026 (see research/pune-metro-network.md for sources and caveats).
 * Purple + Aqua are run by Maha Metro; the Pink Line (Line 3) by PITCMRL / Puneri Metro,
 * with its own fares and timetable.
 */
import raw from './pune-network.json'
import type { FareSlab } from '../fares'
import type { Frequency, Line, Network, Station } from '../network'

interface RawLine {
  id: string
  name: string
  color: string
  termini: [string, string]
  stations: Station[]
}

interface RawData {
  lines: RawLine[]
  fares: { slabs: FareSlab[]; pinkLine: { slabs: FareSlab[] } }
  frequency: Frequency & { pinkLine: Frequency }
}

const data = raw as unknown as RawData
const OPERATOR: Record<string, string> = { purple: 'mahametro', aqua: 'mahametro', pink: 'pitcmrl' }
const pick = ({ peakMinutes, offPeakMinutes, firstTrain, lastTrain }: Frequency): Frequency => ({ peakMinutes, offPeakMinutes, firstTrain, lastTrain })

export const PUNE_METRO: Network = {
  lines: data.lines.map<Line>((l) => ({
    id: l.id,
    name: l.name,
    color: l.color,
    operator: OPERATOR[l.id] ?? 'mahametro',
    termini: l.termini,
    stations: l.stations,
    frequency: l.id === 'pink' ? pick(data.frequency.pinkLine) : undefined,
  })),
  fares: { mahametro: data.fares.slabs, pitcmrl: data.fares.pinkLine.slabs },
  frequency: pick(data.frequency),
}

export const OPERATOR_NAMES: Record<string, string> = { mahametro: 'Maha Metro', pitcmrl: 'Puneri Metro (PITCMRL)' }
