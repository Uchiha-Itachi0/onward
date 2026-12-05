/**
 * API contract shared by server and web. Inputs are validated with zod on the server;
 * the same schemas type the client.
 */
import { z } from 'zod'

export const LangSchema = z.enum(['en', 'mr', 'hi'])
export type Lang = z.infer<typeof LangSchema>

const stationId = z.string().min(1).max(64).regex(/^[a-z0-9-]+$/)
const lat = z.number().min(18.3).max(18.8)
const lng = z.number().min(73.5).max(74.1)

export const DirectionSchema = z.enum(['from_metro', 'to_metro'])
export type TripDirection = z.infer<typeof DirectionSchema>

export const CreateBookingSchema = z.object({
  riderId: z.string().uuid(),
  riderName: z.string().trim().min(1).max(40),
  fromStationId: stationId,
  toStationId: stationId,
  /** from_metro: drop point after the exit station. to_metro: pickup point, ride to fromStationId to catch a train. */
  drop: z.object({ lat, lng, label: z.string().trim().min(1).max(120) }),
  lang: LangSchema,
  direction: DirectionSchema.default('from_metro'),
  /** Rider asks to share only with other women riders (self-declared). */
  womenOnly: z.boolean().default(false),
  /** Rider needs help boarding: wheelchair, walking aid, older rider, heavy bags. Self-declared. */
  needsHelp: z.boolean().default(false),
})
export type CreateBookingInput = z.infer<typeof CreateBookingSchema>
/** What clients send: direction, womenOnly and needsHelp may be left out. */
export type CreateBookingRequest = z.input<typeof CreateBookingSchema>

export const DriverCheckInSchema = z.object({
  name: z.string().trim().min(2).max(40),
  plate: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^MH ?\d{2} ?[A-Z]{1,3} ?\d{3,4}$/, 'Use a Maharashtra plate like MH 12 AB 1234'),
  stationId,
  lang: z.enum(['en', 'mr']).default('en'),
})
export type DriverCheckInInput = z.infer<typeof DriverCheckInSchema>

export const ResolvePlaceSchema = z.object({
  stationId,
  query: z.string().trim().min(2).max(120),
})

export const ChatSchema = z.object({
  lang: LangSchema,
  context: z.object({ fromStationId: stationId.nullable(), toStationId: stationId.nullable(), direction: DirectionSchema.default('from_metro') }),
  messages: z
    .array(z.object({ role: z.enum(['user', 'model']), text: z.string().max(2000) }))
    .min(1)
    .max(30),
})
export type ChatInput = z.infer<typeof ChatSchema>
export type ChatRequest = z.input<typeof ChatSchema>

export type BookingStatus = 'pooling' | 'assigned' | 'boarding' | 'riding' | 'done' | 'cancelled'
export type OfferStatus = 'offered' | 'accepted' | 'declined' | 'expired'

export interface BookingView {
  id: string
  riderName: string
  fromStationId: string
  toStationId: string
  dropLabel: string
  dropLat: number
  dropLng: number
  status: BookingStatus
  pickupCode: string
  arrivalTrainId: string
  arriveAt: string
  poolId: string
  poolSize: number
  fare: { meter: number; perRider: number; metro: number }
  bay: number | null
  driver: { name: string; plate: string; permitChecked: boolean } | null
  direction: TripDirection
  womenOnly: boolean
  needsHelp: boolean
  /** Minutes the train is running late; the auto waits that much longer. */
  lateMin: number
  /** Booked at the stand screen, not in the app. */
  walkUp: boolean
  /** to_metro: when the auto picks you up. from_metro: same as arriveAt. */
  meetAt: string
  /** to_metro: when your train leaves the station. from_metro: when it reaches the exit. */
  trainAt: string
  lastMileKm: number
  /** Versus a solo auto on the meter, and versus walking the last mile. */
  savings: { rupees: number; minutesVsWalking: number }
  /** Rider's thumbs after the ride. */
  rating: 1 | -1 | null
}

export interface PoolView {
  id: string
  stationId: string
  arrivalTrainId: string
  arriveAt: string
  cell: string
  label: string
  riders: { name: string; synthetic: boolean; needsHelp: boolean }[]
  meterFare: number
  perRider: number
  driverTotal: number
  status: 'forming' | 'offered' | 'assigned' | 'boarding' | 'departed'
  bay: number | null
  driver: { id: string; name: string; plate: string; permitChecked: boolean } | null
  pickupCode: string
  dropLat: number
  dropLng: number
  direction: TripDirection
  womenOnly: boolean
  /** A rider in this pool needs help boarding: front bay, room for 3, longer at the bay. */
  needsHelp: boolean
  /** Seats this auto takes: 4, or 3 when a rider needs help. */
  capacity: number
  /** Minutes the train is running late; the auto waits. */
  lateMin: number
  meetAt: string
}

export interface DriverView {
  id: string
  name: string
  plate: string
  stationId: string
  position: number | null
  status: 'queued' | 'offered' | 'assigned' | 'away'
  offer: { poolId: string; expiresAt: string } | null
  lang: 'en' | 'mr'
  queuedAt: string | null
  /** Gemini read the driver's permit photo and it matched the plate. */
  permitChecked: boolean
}

export interface BoardView {
  stationId: string
  now: string
  nextTrains: { trainId: string; lineId: string; at: string; minutes: number; prebooked: number; lateMin: number }[]
  pools: PoolView[]
  queue: DriverView[]
}

export type ServerEvent =
  | { type: 'board'; stationId: string; board: BoardView }
  | { type: 'booking'; booking: BookingView }
  | { type: 'driver'; driver: DriverView; pool: PoolView | null }
  | { type: 'ops'; stationId: string }

export const LiveTokenSchema = z.object({
  lang: LangSchema,
  fromStationId: stationId.nullable(),
  toStationId: stationId.nullable(),
  direction: DirectionSchema.default('from_metro'),
})

export interface PlaceCandidate {
  label: string
  detail: string
  lat: number
  lng: number
  km: number
  /** Google Maps link for this place when found through Gemini + Maps grounding. */
  mapsUri?: string
}

export interface PlaceResults {
  places: PlaceCandidate[]
  source: 'google-maps' | 'openstreetmap'
  /** Google Maps sources that must be shown with grounded results. */
  attributions: { title: string; uri: string }[]
}

export interface ChatReply {
  reply: string
  source: 'gemini' | 'offline'
  notice?: string
  trip?: { fromStationId: string; toStationId: string; direction: TripDirection }
  candidates?: PlaceCandidate[]
  /** Where candidates came from, with the Google Maps sources that must be shown. */
  placesSource?: PlaceResults['source']
  attributions?: PlaceResults['attributions']
  book?: { option: number; needsHelp?: boolean }
}

export interface OpsSummary {
  stationId: string
  generatedAt: string
  kpis: { rides: number; riders: number; avgPool: number; autosDispatched: number; realRiders: number; rupeesSaved: number; returnTrips: number; womenOnlyRides: number; helpRiders: number; walkUps: number; reportsCount: number; ratingsUp: number; ratingsDown: number }
  hourly: { hour: number; byArea: Record<string, number> }[]
  areas: { label: string; riders: number; avgPool: number; share: number; lat: number; lng: number }[]
  hexes: { cell: string; riders: number }[]
  topArea: { label: string; riders: number; peakHour: number } | null
  /** Rider reports in the last 24 h, newest first. */
  reports: RiderReport[]
  /** Trains marked late today at this station. */
  delays: { trainId: string; lateMin: number; at: string }[]
}

/* ---------- Rider reports (spoken complaints) ---------- */

export const ReportCategorySchema = z.enum(['overcharged', 'refused', 'rude', 'unsafe', 'late', 'other'])
export type ReportCategory = z.infer<typeof ReportCategorySchema>

export const ReportSchema = z.object({
  riderId: z.string().uuid(),
  text: z.string().trim().min(3).max(600),
  lang: LangSchema,
})

export interface RiderReport {
  id: string
  at: string
  category: ReportCategory
  /** One line in English for the control room. */
  summary: string
  /** Rupees the driver asked for above the shown fare, if the rider said. */
  amountAsked: number | null
  plate: string | null
  severity: 'low' | 'high'
  source: 'gemini' | 'rules'
}

/* ---------- Permit photo check ---------- */

export const PermitPhotoSchema = z.object({
  /** JPEG or PNG as a data URL, resized on the phone. */
  image: z.string().regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/).max(900_000),
})

export interface PermitCheck {
  checked: boolean
  documentType: 'auto_permit' | 'registration_certificate' | 'number_plate' | 'other'
  plateRead: string | null
  validUntil: string | null
  /** Why it did or did not pass, in plain words. */
  reason: string
}

/* ---------- Walk-up riders at the stand screen ---------- */

/** Either what the rider said, or the auto they tapped on the screen. */
export const WalkUpSchema = z
  .object({
    text: z.string().trim().min(2).max(300).optional(),
    poolId: z.string().uuid().optional(),
    lang: LangSchema,
  })
  .refine((v) => v.text || v.poolId, 'Say where you are going, or tap an auto.')

export interface WalkUpOption {
  poolId: string
  label: string
  bay: number
  seatsFree: number
  perRider: number
}

export interface WalkUpReply {
  /** Spoken back to the rider, in their language. */
  reply: string
  seat: { bay: number; label: string; plate: string | null; perRider: number; pickupCode: string; bookingId: string } | null
  options: WalkUpOption[]
  source: 'gemini' | 'rules'
}

/* ---------- Train delays from the control room ---------- */

export const TrainDelaySchema = z.object({
  trainId: z.string().trim().min(1).max(64),
  minutes: z.number().int().min(0).max(30),
})

/* ---------- Daily brief for Maha Metro ---------- */

export interface StationBrief {
  title: string
  headline: string
  points: string[]
  actions: string[]
  source: 'gemini' | 'rules'
}
