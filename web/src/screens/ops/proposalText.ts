import type { FeederProposal } from '../../lib/api'
import { formatCount } from './format'

/** Plain-text version of a feeder-bus proposal, for pasting into email or a memo. */

export const sourceLabel = (source: FeederProposal['source']): string => (source === 'gemini' ? 'Written by Gemini' : 'Rule-based draft')

export const timingLine = (t: FeederProposal['timings'][number]): string => `${t.start}–${t.end}, every ${t.everyMinutes} min`

export function proposalToText(p: FeederProposal, preparedOn: string): string {
  const bullets = (items: readonly string[]) => items.map((item) => `• ${item}`)
  return [
    p.title,
    `${sourceLabel(p.source)} · prepared ${preparedOn} · Onward last-mile data`,
    '',
    'ROUTE',
    `${p.route.from} → ${p.route.to}`,
    p.route.note,
    '',
    'TIMINGS',
    ...p.timings.map((t) => `• ${timingLine(t)}`),
    '',
    'NUMBERS',
    `• Buses needed: ${formatCount(p.busesNeeded)}`,
    `• Riders per day: ${formatCount(p.ridersPerDay)}`,
    `• Auto trips freed per day: ${formatCount(p.autoTripsFreed)}`,
    '',
    'WHY',
    ...bullets(p.rationale),
    '',
    'RISKS',
    ...bullets(p.risks),
  ].join('\n')
}
