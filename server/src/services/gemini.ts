import { Behavior, GoogleGenAI, Modality, Type, type Content, type FunctionDeclaration, type LiveConnectConfig, type Part } from '@google/genai'
import {
  LIVE_LANGUAGE_CODE,
  TOOL,
  assistantPrompt,
  extractTrip,
  findStation,
  matchStation,
  planJourney,
  type ChatInput,
  type ChatReply,
  type Lang,
  type Network,
} from '@onward/shared'
import { HttpError } from '../http'
import type { OpsSummary } from './ops'
import type { Places } from './places'
import { createSpeaker, driverLiveConfig, geminiProposal, mapsPlaces, ruleProposal, type FeederProposal, type OfferForVoice } from './geminiExtras'
import type { PlaceResults, Station, StationBrief, WalkUpOption } from '@onward/shared'
import { classifyReport as geminiClassify, pickWalkUp as geminiWalkUp, readPermitPhoto, writeBrief } from './geminiMore'
import { classifyByRules, type ReportClassification } from './reports'
import { matchByRules, WALKUP_COPY } from './walkup'
import { ruleBrief } from './brief'
import type { PermitRead } from './permit'

/**
 * Gemini, server side:
 *  - mints short-lived Live tokens so the browser talks to Gemini Live without our API key,
 *  - runs typed chat with function calling (generateContent),
 *  - answers planning questions on the dashboard.
 * Without GEMINI_API_KEY every feature falls back to plain rules, clearly labelled "offline".
 */
const TOKEN_TTL_MS = 30 * 60_000
const NEW_SESSION_WINDOW_MS = 60_000
const MAX_TOOL_ROUNDS = 4

const TOOLS: FunctionDeclaration[] = [
  {
    name: TOOL.planTrip,
    description: 'Plan the metro trip between two Pune Metro stations. Call this once you know where the rider boards and gets off.',
    behavior: Behavior.BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        from_station: { type: Type.STRING, description: 'Station where the rider boards, e.g. "Vanaz".' },
        to_station: { type: Type.STRING, description: 'Station where the rider gets off, e.g. "Maan".' },
        direction: { type: Type.STRING, enum: ['from_metro', 'to_metro'], description: 'from_metro: auto after the exit station. to_metro: auto from their office to the boarding station.' },
      },
      required: ['from_station', 'to_station'],
    },
  },
  {
    name: TOOL.findDrop,
    description: 'Find the place the rider wants to reach after leaving their exit station (office, gate, college, landmark).',
    behavior: Behavior.BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: { query: { type: Type.STRING, description: 'The place, in English, e.g. "Wipro gate Phase 2".' } },
      required: ['query'],
    },
  },
  {
    name: TOOL.bookRide,
    description: 'Hold a seat in a shared auto to the chosen drop point. Only call after the rider agrees.',
    behavior: Behavior.BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        option: { type: Type.INTEGER, description: 'Option number from find_drop_point, starting at 1.' },
        needs_help: {
          type: Type.BOOLEAN,
          description: 'True if the rider uses a wheelchair or walking aid, is elderly, is injured, or has heavy luggage and wants help boarding.',
        },
      },
      required: ['option'],
    },
  },
]

export interface GeminiDeps {
  apiKey?: string
  liveModel: string
  textModel: string
  ttsModel: string
  network: Network
  places: Places
}

export interface LiveTokenRequest {
  lang: Lang
  fromStationId: string | null
  toStationId: string | null
  direction: 'from_metro' | 'to_metro'
}

export function createGemini(deps: GeminiDeps) {
  const { apiKey, network, places } = deps
  const ai = apiKey ? new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } }) : null
  const speaker = ai ? createSpeaker(ai, deps.ttsModel) : null

  /** Google Maps (through Gemini) first; OpenStreetMap when there's no key or Maps finds nothing. */
  async function findPlaces(query: string, station: Station): Promise<PlaceResults> {
    if (ai) {
      try {
        const grounded = await mapsPlaces(ai, deps.textModel, query, station)
        if (grounded) return grounded
      } catch (err) {
        console.error('[gemini] maps grounding failed, using OpenStreetMap', err)
      }
    }
    return { places: await places.search(query, [station.lng, station.lat], station.name), source: 'openstreetmap', attributions: [] }
  }

  async function speak(text: string, lang: Lang): Promise<Buffer> {
    if (!speaker) throw new HttpError(503, 'Gemini voice needs an API key on the server.')
    try {
      return await speaker(text, lang)
    } catch (err) {
      console.error('[gemini] tts failed', err)
      throw new HttpError(502, 'Could not generate speech right now.')
    }
  }

  async function driverToken(offer: OfferForVoice, lang: 'en' | 'mr') {
    if (!ai) throw new HttpError(503, 'Voice needs a Gemini API key on the server.')
    const now = Date.now()
    try {
      const token = await ai.authTokens.create({
        config: {
          uses: 1,
          expireTime: new Date(now + TOKEN_TTL_MS).toISOString(),
          newSessionExpireTime: new Date(now + NEW_SESSION_WINDOW_MS).toISOString(),
          liveConnectConstraints: { model: deps.liveModel, config: driverLiveConfig(offer, lang) },
          lockAdditionalFields: [],
        },
      })
      if (!token.name) throw new Error('authTokens.create returned no token name')
      return { token: token.name, model: deps.liveModel }
    } catch (err) {
      console.error('[gemini] driver token failed', err)
      throw new HttpError(502, 'Could not start voice. Use the buttons instead.')
    }
  }

  async function proposal(summary: OpsSummary, stationName: string): Promise<FeederProposal | null> {
    if (!ai) return ruleProposal(summary, stationName)
    try {
      return await geminiProposal(ai, deps.textModel, summary, stationName)
    } catch (err) {
      console.error('[gemini] proposal failed', err)
      return ruleProposal(summary, stationName)
    }
  }

  const nameOf = (id: string | null) => (id ? (findStation(network, id)[0]?.station.name ?? null) : null)

  function liveConfig(req: LiveTokenRequest): LiveConnectConfig {
    const code = LIVE_LANGUAGE_CODE[req.lang]
    return {
      responseModalities: [Modality.AUDIO],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } }, languageCode: code },
      systemInstruction: { parts: [{ text: assistantPrompt(network, req.lang, { from: nameOf(req.fromStationId), to: nameOf(req.toStationId), direction: req.direction }) }] },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      tools: [{ functionDeclarations: TOOLS }],
      contextWindowCompression: { slidingWindow: {} },
    }
  }

  async function liveToken(req: LiveTokenRequest) {
    if (!ai) throw new HttpError(503, 'Live voice needs a Gemini API key on the server.')
    const now = Date.now()
    try {
      const token = await ai.authTokens.create({
        config: {
          uses: 1,
          expireTime: new Date(now + TOKEN_TTL_MS).toISOString(),
          newSessionExpireTime: new Date(now + NEW_SESSION_WINDOW_MS).toISOString(),
          liveConnectConstraints: { model: deps.liveModel, config: liveConfig(req) },
          lockAdditionalFields: [],
        },
      })
      if (!token.name) throw new Error('authTokens.create returned no token name')
      return { token: token.name, model: deps.liveModel, expiresAt: token.expireTime ?? null }
    } catch (err) {
      console.error('[gemini] live token failed', err)
      throw new HttpError(502, 'Could not start a voice session. Try typing instead.')
    }
  }

  /** Runs a tool server-side for the text chat. book_ride is confirmed in the browser instead. */
  async function runTool(name: string, args: Record<string, unknown>, state: ChatReply, ctx: ChatInput['context']) {
    if (name === TOOL.planTrip) {
      const from = matchStation(network, String(args.from_station ?? ''))
      const to = matchStation(network, String(args.to_station ?? ''))
      if (!from || !to) return { error: 'Station not found. Ask the rider to repeat the station name.' }
      if (!from.open || !to.open) return { error: `${!from.open ? from.name : to.name} is not open yet.` }
      const j = planJourney(network, from.id, to.id)
      const direction = args.direction === 'to_metro' ? 'to_metro' : (state.trip?.direction ?? 'from_metro')
      state.trip = { fromStationId: from.id, toStationId: to.id, direction }
      return { from: from.name, to: to.name, minutes: j.rideMinutes, changes: j.transfers, lines: j.legs.map((l) => l.lineId) }
    }
    if (name === TOOL.findDrop) {
      const trip = state.trip ?? (ctx.fromStationId && ctx.toStationId ? { fromStationId: ctx.fromStationId, toStationId: ctx.toStationId, direction: ctx.direction } : null)
      // Return trips search near the boarding station (the pickup); otherwise near the exit.
      const stationId = trip ? (trip.direction === 'to_metro' ? trip.fromStationId : trip.toStationId) : ctx.toStationId
      if (!stationId) return { error: 'Plan the metro trip first so we know the exit station.' }
      const station = findStation(network, stationId)[0]?.station
      if (!station) return { error: 'Unknown exit station' }
      const results = await findPlaces(String(args.query ?? ''), station)
      const found = results.places.slice(0, 3)
      state.candidates = found
      state.placesSource = results.source
      state.attributions = results.attributions
      return found.length ? { options: found.map((c, i) => ({ option: i + 1, place: c.label, area: c.detail, km: c.km })) } : { error: 'Nothing found nearby. Ask for a landmark or let them drop a pin.' }
    }
    if (name === TOOL.bookRide) {
      const option = Number(args.option)
      state.book = args.needs_help === true ? { option, needsHelp: true } : { option }
      return { status: 'The rider will confirm on screen. Tell them to tap Hold my seat.' }
    }
    return { error: `Unknown tool ${name}` }
  }

  async function chat(input: ChatInput): Promise<ChatReply> {
    if (!ai) return offlineChat(input)
    const state: ChatReply = { reply: '', source: 'gemini' }
    const contents: Content[] = input.messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] }))
    const systemInstruction = assistantPrompt(network, input.lang, { from: nameOf(input.context.fromStationId), to: nameOf(input.context.toStationId), direction: input.context.direction })

    try {
      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const res = await ai.models.generateContent({ model: deps.textModel, contents, config: { systemInstruction, tools: [{ functionDeclarations: TOOLS }] } })
        const calls = res.functionCalls ?? []
        if (calls.length === 0) {
          state.reply = res.text?.trim() || '…'
          return state
        }
        const modelContent = res.candidates?.[0]?.content
        if (modelContent) contents.push(modelContent)
        const responses: Part[] = await Promise.all(
          calls.map(async (c) => ({
            functionResponse: { id: c.id, name: c.name ?? '', response: await runTool(c.name ?? '', (c.args ?? {}) as Record<string, unknown>, state, input.context) },
          })),
        )
        contents.push({ role: 'user', parts: responses })
      }
      state.reply = state.reply || 'Here is what I found.'
      return state
    } catch (err) {
      console.error('[gemini] chat failed', err)
      return { ...(await offlineChat(input)), notice: 'Gemini is unreachable right now, so I used the simple assistant.' }
    }
  }

  /** Rule-based assistant used without an API key (or when Gemini is down). */
  async function offlineChat(input: ChatInput): Promise<ChatReply> {
    const text = input.messages.filter((m) => m.role === 'user').at(-1)?.text ?? ''
    const trip = extractTrip(network, text)
    const state: ChatReply = { reply: '', source: 'offline' }
    if (trip.from && trip.to) {
      await runTool(TOOL.planTrip, { from_station: trip.from.name, to_station: trip.to.name, direction: input.context.direction }, state, input.context)
      state.reply = OFFLINE[input.lang].trip(trip.from.name, trip.to.name)
      return state
    }
    if (!input.context.toStationId || !input.context.fromStationId) {
      state.reply = OFFLINE[input.lang].askTrip
      return state
    }
    await runTool(TOOL.findDrop, { query: text }, state, input.context)
    state.reply = state.candidates?.length ? OFFLINE[input.lang].found(state.candidates[0].label) : OFFLINE[input.lang].none
    return state
  }

  async function askOps(question: string, summary: OpsSummary, stationName: string): Promise<string> {
    const fallback = opsFallback(summary, stationName)
    if (!ai) return fallback
    try {
      const res = await ai.models.generateContent({
        model: deps.textModel,
        contents: [{ role: 'user', parts: [{ text: `Question from a Maha Metro / PMPML planner: ${question}\n\nLast 24 h of last-mile data for ${stationName} (JSON):\n${JSON.stringify({ ...summary, hexes: undefined })}` }] }],
        config: { systemInstruction: 'You advise Pune transit planners. Answer in at most 3 sentences, cite the numbers you use, and say plainly when the data cannot answer the question. Riders here are partly simulated demo data.' },
      })
      return res.text?.trim() || fallback
    } catch (err) {
      console.error('[gemini] ops ask failed', err)
      return fallback
    }
  }

  /** Reading a photo needs Gemini: there is no honest offline version. */
  async function readPermit(dataUrl: string): Promise<PermitRead> {
    if (!ai) throw new HttpError(503, 'The permit check needs Gemini, which is not set up on this server.')
    try {
      return await readPermitPhoto(ai, deps.textModel, dataUrl)
    } catch (err) {
      console.error('[gemini] permit read failed', err)
      throw new HttpError(502, 'Could not read the photo right now. Try again.')
    }
  }

  async function classifyReport(text: string, lang: Lang, fare: number): Promise<{ result: ReportClassification; source: 'gemini' | 'rules' }> {
    if (ai) {
      try {
        return { result: await geminiClassify(ai, deps.textModel, text, lang, fare), source: 'gemini' }
      } catch (err) {
        console.error('[gemini] report failed', err)
      }
    }
    return { result: classifyByRules(text), source: 'rules' }
  }

  async function walkUp(text: string, lang: Lang, options: WalkUpOption[]): Promise<{ pick: WalkUpOption | null; reply: string | null; source: 'gemini' | 'rules' }> {
    if (ai && options.length) {
      try {
        const r = await geminiWalkUp(ai, deps.textModel, text, lang, options)
        return { pick: options[r.option - 1] ?? null, reply: r.reply || null, source: 'gemini' }
      } catch (err) {
        console.error('[gemini] walk-up failed', err)
      }
    }
    return { pick: matchByRules(text, options), reply: null, source: 'rules' }
  }

  async function brief(summary: OpsSummary, stationName: string): Promise<StationBrief> {
    if (ai) {
      try {
        return await writeBrief(ai, deps.textModel, summary, stationName)
      } catch (err) {
        console.error('[gemini] brief failed', err)
      }
    }
    return ruleBrief(summary, stationName)
  }

  return { enabled: Boolean(ai), liveModel: deps.liveModel, liveToken, chat, askOps, findPlaces, speak, driverToken, proposal, readPermit, classifyReport, walkUp, brief, walkUpCopy: WALKUP_COPY }
}

export type Gemini = ReturnType<typeof createGemini>

const OFFLINE: Record<Lang, { askTrip: string; trip: (a: string, b: string) => string; found: (p: string) => string; none: string }> = {
  en: {
    askTrip: 'Tell me your trip, like “from Vanaz to Maan”.',
    trip: (a, b) => `${a} to ${b}. Where are you going after ${b}?`,
    found: (p) => `I found ${p}. Pick the right one below.`,
    none: 'I could not find that nearby. Try a landmark, or drop a pin on the map.',
  },
  hi: {
    askTrip: 'अपनी यात्रा बताइए, जैसे “वनाज़ से माण”.',
    trip: (a, b) => `${a} से ${b}. ${b} के बाद कहाँ जाना है?`,
    found: (p) => `${p} मिला. नीचे सही जगह चुनें.`,
    none: 'पास में नहीं मिला. कोई लैंडमार्क बताइए या मैप पर पिन लगाइए.',
  },
  mr: {
    askTrip: 'तुमचा प्रवास सांगा, उदा. “वनाझ ते माण”.',
    trip: (a, b) => `${a} ते ${b}. ${b} नंतर कुठे जायचंय?`,
    found: (p) => `${p} सापडलं. खाली योग्य ठिकाण निवडा.`,
    none: 'जवळपास सापडलं नाही. एखादी खूण सांगा किंवा नकाशावर पिन लावा.',
  },
}

function opsFallback(s: OpsSummary, stationName: string): string {
  if (!s.topArea) return `No rides to ${stationName} in the last 24 hours yet.`
  const perAuto = s.kpis.avgPool || 1
  return `${s.topArea.label} is the busiest drop area from ${stationName}: ${s.topArea.riders} riders in 24 h, peaking around ${String(s.topArea.peakHour).padStart(2, '0')}:00. Autos carry ${perAuto} riders on average, so a feeder bus on that leg at peak would free about ${Math.round(s.topArea.riders / perAuto / 2)} auto trips a day.`
}
