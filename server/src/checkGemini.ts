/**
 * Pre-demo check: `npm run check:gemini` (from the project root).
 * Calls every Gemini feature Onward uses with the key in server/.env and prints PASS/FAIL.
 */
import { GoogleGenAI, Modality } from '@google/genai'
import { PUNE_METRO, findStation } from '@onward/shared'
import { loadConfig } from './config'
import { createGemini } from './services/gemini'
import { createPlaces } from './services/places'

interface Check {
  name: string
  run: () => Promise<string>
}

async function main() {
  const config = loadConfig()
  if (!config.GEMINI_API_KEY) {
    console.error('No GEMINI_API_KEY in server/.env. Get one at https://aistudio.google.com/apikey and add it.')
    process.exit(1)
  }
  const places = createPlaces(config.NOMINATIM_URL)
  const gemini = createGemini({ apiKey: config.GEMINI_API_KEY, liveModel: config.GEMINI_LIVE_MODEL, textModel: config.GEMINI_TEXT_MODEL, ttsModel: config.GEMINI_TTS_MODEL, network: PUNE_METRO, places })
  const maan = findStation(PUNE_METRO, 'maan')[0].station

  const checks: Check[] = [
    {
      name: `Live voice token (${config.GEMINI_LIVE_MODEL})`,
      run: async () => {
        const t = await gemini.liveToken({ lang: 'mr', fromStationId: 'vanaz', toStationId: 'maan', direction: 'from_metro' })
        return `token ${t.token.slice(0, 18)}…`
      },
    },
    {
      name: 'Live session connects with that token',
      run: async () => {
        const t = await gemini.liveToken({ lang: 'en', fromStationId: null, toStationId: null, direction: 'from_metro' })
        const ai = new GoogleGenAI({ apiKey: t.token, httpOptions: { apiVersion: 'v1beta' } })
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('no setupComplete within 15 s')), 15_000)
          ai.live
            .connect({
              model: t.model,
              config: { responseModalities: [Modality.AUDIO] },
              callbacks: {
                onmessage: (m) => {
                  if (m.setupComplete !== undefined) {
                    clearTimeout(timer)
                    resolve('setupComplete received')
                  }
                },
                onerror: (e) => reject(new Error(e.message)),
                onclose: (e) => reject(new Error(`closed: ${e.reason || e.code}`)),
              },
            })
            .then((s) => setTimeout(() => s.close(), 16_000))
            .catch(reject)
        })
      },
    },
    {
      name: `Chat with tools (${config.GEMINI_TEXT_MODEL})`,
      run: async () => {
        const r = await gemini.chat({ lang: 'en', context: { fromStationId: null, toStationId: null, direction: 'from_metro' }, messages: [{ role: 'user', text: 'I am going from Vanaz to Maan' }] })
        if (r.source !== 'gemini') throw new Error(`fell back to ${r.source}: ${r.notice ?? ''}`)
        return `trip=${r.trip ? `${r.trip.fromStationId}→${r.trip.toStationId}` : 'none'} reply="${r.reply.slice(0, 60)}"`
      },
    },
    {
      name: 'Grounding with Google Maps',
      run: async () => {
        const r = await gemini.findPlaces('Megapolis', maan)
        if (r.source !== 'google-maps') throw new Error('fell back to OpenStreetMap')
        return r.places.map((p) => `${p.label} (${p.km} km)`).join(', ')
      },
    },
    {
      name: `Speech (${config.GEMINI_TTS_MODEL})`,
      run: async () => `${(await gemini.speak('बे दोन, फेज तीन उत्तर. रिक्षा तयार आहे.', 'mr')).length} bytes of WAV`,
    },
  ]

  let failed = 0
  for (const c of checks) {
    try {
      console.info(`PASS  ${c.name}: ${await c.run()}`)
    } catch (err) {
      failed++
      console.error(`FAIL  ${c.name}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  console.info(failed ? `\n${failed} check(s) failed. See README → Gemini for fixes.` : '\nAll Gemini features work.')
  process.exit(failed ? 1 : 0)
}

void main()
