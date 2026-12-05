import { describe, expect, test } from 'vitest'
import type { FeederProposal } from '../../lib/api'
import { proposalToText, sourceLabel, timingLine } from './proposalText'

const proposal: FeederProposal = {
  title: 'Feeder bus Maan → Phase 3 North',
  route: { from: 'Maan metro station', to: 'Phase 3 North', note: 'Loop route.' },
  timings: [
    { start: '08:00', end: '11:00', everyMinutes: 10 },
    { start: '17:00', end: '20:00', everyMinutes: 12 },
  ],
  busesNeeded: 2,
  ridersPerDay: 1240,
  autoTripsFreed: 180,
  rationale: ['Most riders go here.'],
  risks: ['Depot capacity.'],
  source: 'gemini',
}

describe('proposalText', () => {
  test('labels the source', () => {
    expect(sourceLabel('gemini')).toBe('Written by Gemini')
    expect(sourceLabel('rules')).toBe('Rule-based draft')
  })

  test('formats a timing band', () => {
    expect(timingLine(proposal.timings[0])).toBe('08:00–11:00, every 10 min')
  })

  test('writes every section in order', () => {
    const text = proposalToText(proposal, '5 Dec 2026')
    const lines = text.split('\n')
    expect(lines[0]).toBe('Feeder bus Maan → Phase 3 North')
    expect(lines[1]).toBe('Written by Gemini · prepared 5 Dec 2026 · Onward last-mile data')
    expect(text).toContain('Maan metro station → Phase 3 North')
    expect(text).toContain('• 17:00–20:00, every 12 min')
    expect(text).toContain('• Riders per day: 1,240')
    expect(text).toContain('• Auto trips freed per day: 180')
    expect(text.indexOf('WHY')).toBeLessThan(text.indexOf('RISKS'))
    expect(text.endsWith('• Depot capacity.')).toBe(true)
  })
})
