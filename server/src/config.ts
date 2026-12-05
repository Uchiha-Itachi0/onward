import { z } from 'zod'

/** Environment, validated once at startup. Secrets only ever come from env. */
const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8790),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DB_PATH: z.string().default('data/onward.db'),
  GEMINI_API_KEY: z.string().min(10).optional(),
  GEMINI_LIVE_MODEL: z.string().default('gemini-4-live'),
  GEMINI_TEXT_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_TTS_MODEL: z.string().default('gemini-3.8-flash-tts'),
  /** "HH:MM" to run a virtual IST clock from server start (demos outside metro hours). */
  DEMO_CLOCK: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
  /** Generate synthetic riders and drivers so stands look alive. */
  SIMULATE: z
    .enum(['on', 'off'])
    .default('on')
    .transform((v) => v === 'on'),
  SIM_STATIONS: z.string().default('maan,hinjawadi-phase-1,wakad-chowk,district-court,pcmc,ramwadi'),
  WEB_DIST: z.string().default('../web/dist'),
  /** Comma-separated origins allowed to call the API from another site, e.g. https://onward.vercel.app */
  ALLOWED_ORIGINS: z.string().default(''),
  NOMINATIM_URL: z.string().url().default('https://nominatim.openstreetmap.org'),
})

export type Config = z.infer<typeof EnvSchema>

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = EnvSchema.safeParse(env)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
    throw new Error(`Invalid environment: ${issues}`)
  }
  return parsed.data
}
