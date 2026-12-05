import type { OpsSummary, StationBrief } from '@onward/shared'

const hh = (h: number) => `${String(h).padStart(2, '0')}:00`

/** The brief without Gemini: the same numbers, plain sentences. */
export function ruleBrief(s: OpsSummary, stationName: string): StationBrief {
  const k = s.kpis
  const points = [
    `${k.riders} riders took ${k.rides} shared autos in the last 24 h, ${k.avgPool} riders per auto on average.`,
    `Riders saved ₹${k.rupeesSaved} together versus solo autos.`,
    s.topArea ? `Busiest drop area: ${s.topArea.label}, ${s.topArea.riders} riders, peaking around ${hh(s.topArea.peakHour)}.` : 'No clear busiest area yet.',
    `${k.helpRiders} riders needed help boarding; ${k.womenOnlyRides} women-only autos ran; ${k.walkUps} riders walked up at the stand.`,
    `${k.reportsCount} rider reports${s.reports[0] ? `, latest: ${s.reports[0].summary.toLowerCase()}` : ''}. ${s.delays.length} trains were marked late and autos waited for them.`,
  ]
  const actions = [
    s.topArea ? `Consider a PMPML feeder bus to ${s.topArea.label} around ${hh(s.topArea.peakHour)}.` : 'Keep collecting data before planning a bus.',
    k.reportsCount > 0 ? 'Review the rider reports with the auto stand union this week.' : 'No reports to act on.',
  ]
  return { title: `${stationName} station brief`, headline: `${k.riders} riders, ${k.rides} shared autos, ₹${k.rupeesSaved} saved in 24 h.`, points, actions, source: 'rules' }
}
