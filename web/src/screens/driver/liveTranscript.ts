/** Live transcript lines for the driver's voice session. Pure, so it is easy to test. */

export type Speaker = 'driver' | 'dispatch'

export interface TranscriptLine {
  id: number
  who: Speaker
  text: string
  done: boolean
}

/** Grows the open line of the same speaker, or starts a new one. Never mutates `lines`. */
export function upsertLine(lines: readonly TranscriptLine[], who: Speaker, text: string, done: boolean): TranscriptLine[] {
  const last = lines.at(-1)
  if (last && last.who === who && !last.done) return [...lines.slice(0, -1), { ...last, text, done }]
  return [...lines, { id: (last?.id ?? 0) + 1, who, text, done }]
}

/** Gemini Live tool names, as declared by the server (geminiExtras DRIVER_TOOL). */
export const DRIVER_TOOLS = { accept: 'accept_ride', skip: 'skip_ride' } as const

export type VoiceDecision = 'accept' | 'decline'

export function decisionOf(toolName: string | undefined): VoiceDecision | null {
  if (toolName === DRIVER_TOOLS.accept) return 'accept'
  if (toolName === DRIVER_TOOLS.skip) return 'decline'
  return null
}
