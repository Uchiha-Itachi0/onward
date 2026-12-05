import { describe, expect, test } from 'vitest'
import { pcmToWav, ruleProposal } from './geminiExtras'
import type { OpsSummary } from '@onward/shared'

describe('pcmToWav', () => {
  test('writes a valid 44-byte RIFF/WAVE header for 24 kHz mono PCM', () => {
    const wav = pcmToWav(Buffer.alloc(480))
    expect(wav.subarray(0, 4).toString()).toBe('RIFF')
    expect(wav.subarray(8, 12).toString()).toBe('WAVE')
    expect(wav.readUInt32LE(24)).toBe(24_000)
    expect(wav.length).toBe(44 + 480)
  })
})

describe('ruleProposal', () => {
  const summary = (topRiders: number | null): OpsSummary => ({
    stationId: 'maan',
    generatedAt: new Date().toISOString(),
    kpis: { rides: 10, riders: 30, avgPool: 3, autosDispatched: 10, realRiders: 2, rupeesSaved: 400, returnTrips: 4, womenOnlyRides: 1, helpRiders: 1, walkUps: 0, reportsCount: 0, ratingsUp: 0, ratingsDown: 0 },
    hourly: [],
    areas: [],
    hexes: [],
    topArea: topRiders === null ? null : { label: 'Phase 3 North', riders: topRiders, peakHour: 9 },
    reports: [],
    delays: [],
  })

  test('builds a feeder route around the busiest area and its peak', () => {
    const p = ruleProposal(summary(60), 'Maan')
    expect(p?.route.to).toBe('Phase 3 North')
    expect(p?.timings[0]).toMatchObject({ start: '08:00', end: '11:00' })
    expect(p?.autoTripsFreed).toBe(10)
  })

  test('returns null when there is no demand yet', () => {
    expect(ruleProposal(summary(null), 'Maan')).toBeNull()
  })
})
