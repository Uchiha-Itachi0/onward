import type { GoogleGenAI } from '@google/genai'
import type { Lang, OpsSummary, StationBrief, WalkUpOption } from '@onward/shared'
import type { PermitRead } from './permit'
import type { ReportClassification } from './reports'

/**
 * Gemini for the newer features. Each call asks for JSON against a schema, so the
 * server checks real fields, never free text. Callers keep a rule-based fallback.
 */

const LANG_NAME: Record<Lang, string> = { en: 'English', hi: 'Hindi', mr: 'Marathi' }

const RETRY_MS = 1200
/** Overloaded (503) or rate-limited (429): worth one more try before falling back to rules. */
const isBusy = (err: unknown) => [429, 503].includes((err as { status?: number }).status ?? 0)

async function json<T>(ai: GoogleGenAI, model: string, parts: object[], schema: object, systemInstruction?: string): Promise<T> {
  const ask = () =>
    ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts: parts as never }],
      config: { responseMimeType: 'application/json', responseJsonSchema: schema, ...(systemInstruction ? { systemInstruction } : {}) },
    })
  const res = await ask().catch(async (err: unknown) => {
    if (!isBusy(err)) throw err
    await new Promise((r) => setTimeout(r, RETRY_MS))
    return ask()
  })
  return JSON.parse(res.text ?? '') as T
}

/* ---------- Permit photo: Gemini reads the image ---------- */

const PERMIT_SCHEMA = {
  type: 'object',
  properties: {
    documentType: { type: 'string', enum: ['auto_permit', 'registration_certificate', 'number_plate', 'other'] },
    plate: { type: 'string', description: 'Vehicle registration number exactly as printed, e.g. MH 12 AB 1234. Empty if not visible.' },
    validUntil: { type: 'string', description: 'Expiry date as YYYY-MM-DD if printed, else empty.' },
    readable: { type: 'boolean' },
  },
  required: ['documentType', 'plate', 'validUntil', 'readable'],
}

export function readPermitPhoto(ai: GoogleGenAI, model: string, dataUrl: string): Promise<PermitRead> {
  const [, mimeType, data] = dataUrl.match(/^data:(image\/[a-z]+);base64,(.*)$/) ?? []
  return json<PermitRead>(
    ai,
    model,
    [
      { inlineData: { mimeType, data } },
      { text: 'This photo was taken by a Pune auto-rickshaw driver to prove their vehicle: an RTO auto permit, a registration certificate (RC) or the number plate itself. Read the document type, the registration number and the validity date. Do not guess characters you cannot see.' },
    ],
    PERMIT_SCHEMA,
  )
}

/* ---------- Rider report: Gemini turns words into a structured complaint ---------- */

const REPORT_SCHEMA = {
  type: 'object',
  properties: {
    category: { type: 'string', enum: ['overcharged', 'refused', 'rude', 'unsafe', 'late', 'other'] },
    summary: { type: 'string', description: 'One short line in English for the control room, no names.' },
    amountAsked: { type: 'integer', description: 'Rupees the driver demanded in total, if the rider said a number; 0 if not.' },
    severity: { type: 'string', enum: ['low', 'high'], description: 'high for safety issues or a refused ride.' },
  },
  required: ['category', 'summary', 'amountAsked', 'severity'],
}

export async function classifyReport(ai: GoogleGenAI, model: string, text: string, lang: Lang, fare: number): Promise<ReportClassification> {
  const r = await json<ReportClassification & { amountAsked: number }>(
    ai,
    model,
    [{ text: `A shared-auto rider in Pune reported a problem, in ${LANG_NAME[lang]} (they may mix languages). The fare shown to them was ₹${fare}.\nTheir words: """${text}"""` }],
    REPORT_SCHEMA,
    'You file complaints for Pune Metro’s last-mile auto service. Classify faithfully; never invent details the rider did not say.',
  )
  return { ...r, amountAsked: r.amountAsked > 0 ? r.amountAsked : null }
}

/* ---------- Walk-up rider at the stand screen ---------- */

const WALKUP_SCHEMA = {
  type: 'object',
  properties: {
    option: { type: 'integer', description: 'Number of the auto that goes where the rider wants, or 0 if none fits.' },
    reply: { type: 'string', description: 'One short sentence to say aloud to the rider.' },
  },
  required: ['option', 'reply'],
}

export function pickWalkUp(ai: GoogleGenAI, model: string, text: string, lang: Lang, options: WalkUpOption[]): Promise<{ option: number; reply: string }> {
  const list = options.map((o, i) => `${i + 1}. ${o.label} (bay ${o.bay}, ₹${o.perRider})`).join('\n')
  return json(
    ai,
    model,
    [{ text: `A rider without a phone walked up to the shared-auto stand screen at a Pune metro station and said: """${text}"""\nAutos at the bays with a free seat:\n${list}\nPick the auto that goes where they want (areas nearby count). Reply in ${LANG_NAME[lang]}: if you picked one, tell them the bay; if none fits, name the areas these autos go to.` }],
    WALKUP_SCHEMA,
  )
}

/* ---------- Daily brief for Maha Metro ---------- */

const BRIEF_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    headline: { type: 'string', description: 'One sentence with the most important number.' },
    points: { type: 'array', items: { type: 'string' }, description: '4 or 5 short findings, each with a number from the data.' },
    actions: { type: 'array', items: { type: 'string' }, description: '2 or 3 concrete next steps for Maha Metro or PMPML.' },
  },
  required: ['title', 'headline', 'points', 'actions'],
}

export async function writeBrief(ai: GoogleGenAI, model: string, s: OpsSummary, stationName: string): Promise<StationBrief> {
  const b = await json<Omit<StationBrief, 'source'>>(
    ai,
    model,
    [{ text: `Write a one-page daily brief for the Maha Metro station manager at ${stationName}, from the last 24 h of shared-auto data (JSON):\n${JSON.stringify({ ...s, hexes: undefined, hourly: undefined })}` }],
    BRIEF_SCHEMA,
    `You brief Pune transit managers. Title: "${stationName} · daily shared-auto brief". Headline: the single most useful finding, one sentence. Points: 4-5 short facts, each with a number from the data (riders, rides, riders per auto, rupees saved, busiest area and hour, walk-ups, help-boarding riders, reports, late trains). Actions: 2-3 concrete next steps for the station team or PMPML. Use only numbers in the data; write rupees as ₹. Plain words, no jargon. If realRiders is below riders, end the last action with a note that the data is partly simulated.`,
  )
  return { ...b, source: 'gemini' }
}
