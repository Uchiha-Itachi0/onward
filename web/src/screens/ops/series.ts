import type { OpsSummary } from '@onward/shared'

/** Chart series: top 3 areas + Other areas, on the validated palette slots --series-1..4. */

export type HourBucket = OpsSummary['hourly'][number]

export interface Series {
  id: string
  label: string
  color: string
}

export const OTHER_AREAS = 'Other areas'
const NAMED_SLOTS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)'] as const
const OTHER_COLOR = 'var(--series-4)'

/** Series from the labels the API actually sent, busiest first; extras fold into "Other areas". */
export function seriesOf(hourly: readonly HourBucket[]): Series[] {
  const totals = hourly.reduce<Record<string, number>>(
    (acc, b) => Object.entries(b.byArea).reduce((inner, [label, n]) => ({ ...inner, [label]: (inner[label] ?? 0) + n }), acc),
    {},
  )
  const named = Object.keys(totals)
    .filter((label) => label !== OTHER_AREAS)
    .sort((a, b) => totals[b] - totals[a])
    .slice(0, NAMED_SLOTS.length)
  const hasOther = Object.keys(totals).length > named.length
  return [
    ...named.map((label, i) => ({ id: label, label, color: NAMED_SLOTS[i] })),
    ...(hasOther ? [{ id: OTHER_AREAS, label: OTHER_AREAS, color: OTHER_COLOR }] : []),
  ]
}

export const colorOfArea = (series: readonly Series[], label: string): string =>
  series.find((s) => s.id === label)?.color ?? OTHER_COLOR
