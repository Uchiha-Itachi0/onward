import { Behavior, Modality, Type, type GoogleGenAI, type LiveConnectConfig } from '@google/genai'
import { LIVE_LANGUAGE_CODE, haversineKm, type Lang, type OpsSummary, type PlaceCandidate, type PlaceResults, type Station } from '@onward/shared'

/**
 * Gemini features beyond the rider chat:
 *  - place search grounded in Google Maps,
 *  - speech (TTS) for driver offers and platform announcements,
 *  - the driver's voice session (accept a ride by talking),
 *  - a PMPML feeder-bus proposal written from real demand data.
 */
const MAX_PLACE_KM = 8
const TTS_CACHE_LIMIT = 120
const PCM_RATE = 24_000

/* ---------- Grounding with Google Maps ---------- */

const LINE = /^\s*(?:\d+[.)]\s*)?(.+?)\s*\|\s*(.*?)\s*\|\s*(-?\d+(?:\.\d+)?)\s*\|\s*(-?\d+(?:\.\d+)?)\s*$/

export async function mapsPlaces(ai: GoogleGenAI, model: string, query: string, station: Station): Promise<PlaceResults | null> {
  const prompt = [
    `Using Google Maps, find up to 3 real places that match "${query}" within 6 km of ${station.name} metro station in Pune, India (${station.lat}, ${station.lng}).`,
    'Reply with ONLY one line per place, nothing else, in this exact format:',
    'name | short area | latitude | longitude',
    'Use each place’s own coordinates from Google Maps, with 5 decimals.',
  ].join('\n')
  const res = await ai.models.generateContent({
    model,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    config: { tools: [{ googleMaps: {} }], toolConfig: { retrievalConfig: { latLng: { latitude: station.lat, longitude: station.lng } } } },
  })
  const chunks = res.candidates?.[0]?.groundingMetadata?.groundingChunks ?? []
  const attributions = chunks.flatMap((c) => (c.maps?.uri ? [{ title: c.maps.title ?? 'Google Maps', uri: c.maps.uri }] : []))
  const places: PlaceCandidate[] = (res.text ?? '')
    .split('\n')
    .map((line) => line.match(LINE))
    .flatMap((m) => {
      if (!m) return []
      const lat = Number(m[3])
      const lng = Number(m[4])
      const km = Math.round(haversineKm([station.lng, station.lat], [lng, lat]) * 10) / 10
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || km > MAX_PLACE_KM) return []
      const source = attributions.find((a) => a.title && m[1].toLowerCase().includes(a.title.toLowerCase().slice(0, 12)))
      return [{ label: m[1].slice(0, 120), detail: m[2].slice(0, 120), lat, lng, km, mapsUri: source?.uri }]
    })
    .slice(0, 3)
  return places.length ? { places, source: 'google-maps', attributions } : null
}

/* ---------- Speech ---------- */

/** Wraps raw 16-bit mono PCM in a WAV header so any <audio> element can play it. */
export function pcmToWav(pcm: Buffer, sampleRate = PCM_RATE): Buffer {
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

export function createSpeaker(ai: GoogleGenAI, model: string) {
  const cache = new Map<string, Buffer>()
  return async function speak(text: string, lang: Lang): Promise<Buffer> {
    const key = `${lang}|${text}`
    const hit = cache.get(key)
    if (hit) return hit
    const style = lang === 'mr' ? 'Say clearly in Marathi, like a friendly station announcer' : lang === 'hi' ? 'Say clearly in Hindi, like a friendly station announcer' : 'Say clearly in Indian English, like a friendly station announcer'
    const res = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts: [{ text: `${style}: ${text}` }] }],
      config: { responseModalities: [Modality.AUDIO], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } },
    })
    const data = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data
    if (!data) throw new Error('Gemini returned no audio')
    const wav = pcmToWav(Buffer.from(data, 'base64'))
    if (cache.size >= TTS_CACHE_LIMIT) cache.delete(cache.keys().next().value as string)
    cache.set(key, wav)
    return wav
  }
}

/* ---------- Driver voice session ---------- */

export const DRIVER_TOOL = { accept: 'accept_ride', skip: 'skip_ride' } as const

export interface OfferForVoice {
  area: string
  riders: number
  earnings: number
  km: number
  direction: 'from_metro' | 'to_metro'
  station: string
  /** A rider needs help boarding: the driver should wait and help. */
  needsHelp?: boolean
}

export function driverLiveConfig(offer: OfferForVoice, lang: 'en' | 'mr'): LiveConnectConfig {
  const language = lang === 'mr' ? 'Marathi' : 'English'
  const job =
    offer.direction === 'to_metro'
      ? `pick up ${offer.riders} riders near ${offer.area} and drop them at ${offer.station} metro station`
      : `take ${offer.riders} riders from ${offer.station} metro station to ${offer.area}`
  return {
    responseModalities: [Modality.AUDIO],
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } }, languageCode: LIVE_LANGUAGE_CODE[lang] },
    systemInstruction: {
      parts: [
        {
          text: [
            'You are the Onward dispatch voice for Pune auto-rickshaw drivers. Be brief, warm and respectful (use "dada").',
            `New shared ride: ${job}, about ${offer.km} km, the driver earns ₹${offer.earnings} in total.`,
            offer.needsHelp ? 'One rider needs help boarding (wheelchair, walking aid or an older rider). Mention it, and that they get two extra minutes at the bay.' : '',
            'As soon as the session starts, read this offer in one or two short sentences and ask if they will take it.',
            `If the driver agrees in any words (yes, ho, haan, gheto, chalega, okay), call ${DRIVER_TOOL.accept}. If they refuse, call ${DRIVER_TOOL.skip}. If unclear, ask once more.`,
            `RESPOND IN ${language}. YOU MUST RESPOND UNMISTAKABLY IN ${language}.`,
          ]
            .filter(Boolean)
            .join('\n'),
        },
      ],
    },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    tools: [
      {
        functionDeclarations: [
          { name: DRIVER_TOOL.accept, description: 'The driver accepts the ride offer.', behavior: Behavior.BLOCKING, parameters: { type: Type.OBJECT, properties: {} } },
          { name: DRIVER_TOOL.skip, description: 'The driver skips this ride offer.', behavior: Behavior.BLOCKING, parameters: { type: Type.OBJECT, properties: {} } },
        ],
      },
    ],
  }
}

/* ---------- Feeder-bus proposal ---------- */

export interface FeederProposal {
  title: string
  route: { from: string; to: string; note: string }
  timings: { start: string; end: string; everyMinutes: number }[]
  busesNeeded: number
  ridersPerDay: number
  autoTripsFreed: number
  rationale: string[]
  risks: string[]
  source: 'gemini' | 'rules'
}

const PROPOSAL_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    route: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' }, note: { type: 'string' } }, required: ['from', 'to', 'note'] },
    timings: { type: 'array', items: { type: 'object', properties: { start: { type: 'string' }, end: { type: 'string' }, everyMinutes: { type: 'integer' } }, required: ['start', 'end', 'everyMinutes'] } },
    busesNeeded: { type: 'integer' },
    ridersPerDay: { type: 'integer' },
    autoTripsFreed: { type: 'integer' },
    rationale: { type: 'array', items: { type: 'string' } },
    risks: { type: 'array', items: { type: 'string' } },
  },
  required: ['title', 'route', 'timings', 'busesNeeded', 'ridersPerDay', 'autoTripsFreed', 'rationale', 'risks'],
}

const pad = (h: number) => `${String(h).padStart(2, '0')}:00`

export function ruleProposal(s: OpsSummary, stationName: string): FeederProposal | null {
  if (!s.topArea) return null
  const perAuto = s.kpis.avgPool || 1
  const peak = s.topArea.peakHour
  return {
    title: `Feeder bus ${stationName} → ${s.topArea.label}`,
    route: { from: `${stationName} metro station`, to: s.topArea.label, note: 'Loop route, stop at the metro exit used by the auto stand.' },
    timings: [{ start: pad(Math.max(6, peak - 1)), end: pad(Math.min(23, peak + 2)), everyMinutes: 10 }],
    busesNeeded: 2,
    ridersPerDay: s.topArea.riders,
    autoTripsFreed: Math.round(s.topArea.riders / perAuto / 2),
    rationale: [`${s.topArea.riders} riders a day already share autos on this leg.`, `Demand peaks around ${pad(peak)}.`, `Autos average ${perAuto} riders, so a bus moves the bulk of the peak more cheaply.`],
    risks: ['Data includes simulated riders in this demo.', 'Needs PMPML depot capacity at peak.'],
    source: 'rules',
  }
}

export async function geminiProposal(ai: GoogleGenAI, model: string, s: OpsSummary, stationName: string): Promise<FeederProposal | null> {
  const fallback = ruleProposal(s, stationName)
  if (!fallback) return null
  const res = await ai.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Draft a short feeder-bus proposal for PMPML (Pune's city bus operator) and Maha Metro, from these last-mile numbers for ${stationName} metro station (last 24 h, JSON):\n${JSON.stringify({ ...s, hexes: undefined })}\nUse only these numbers. Times in 24 h HH:MM. Keep rationale and risks to 3 short points each.`,
          },
        ],
      },
    ],
    config: { responseMimeType: 'application/json', responseJsonSchema: PROPOSAL_SCHEMA },
  })
  try {
    const parsed = JSON.parse(res.text ?? '') as Omit<FeederProposal, 'source'>
    return { ...parsed, source: 'gemini' }
  } catch {
    return fallback
  }
}
