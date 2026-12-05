/**
 * Typed client for the Onward API. Every call resolves to data or throws an Error whose
 * message is safe to show (the server writes user-friendly messages).
 */
import type {
  BoardView,
  BookingView,
  ChatRequest,
  ChatReply,
  CreateBookingRequest,
  DriverCheckInInput,
  DriverView,
  Journey,
  OpsSummary,
  PlaceResults,
  PermitCheck,
  PoolView,
  RiderReport,
  StationBrief,
  WalkUpOption,
  WalkUpReply,
} from '@onward/shared'
import { apiUrl } from './config'

interface Envelope<T> {
  success: boolean
  data: T | null
  error: string | null
}

/** An API failure: message is safe to show, status is the HTTP code (0 = no connection). */
export class ApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(apiUrl(path), { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) } })
  } catch {
    throw new ApiError('No connection to the Onward server.', 0)
  }
  let body: Envelope<T> | null = null
  try {
    body = (await res.json()) as Envelope<T>
  } catch {
    throw new ApiError(`Server error (${res.status}).`, res.status)
  }
  if (!res.ok || !body.success || body.data === null) throw new ApiError(body.error ?? `Request failed (${res.status}).`, res.status)
  return body.data
}

const post = <T>(path: string, body: unknown, headers?: Record<string, string>) => call<T>(path, { method: 'POST', body: JSON.stringify(body), headers })

export interface JourneyPlan {
  journey: Journey
  metroFare: number
  boardAt: string | null
  arriveAt: string | null
  arrivalTrainId: string | null
}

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

export interface ServerConfig {
  gemini: boolean
  liveModel: string
  demoClock: string | null
  minuteOfDay: number
  now: string
}

export interface DriverSession {
  driver: DriverView
  token: string
}

const driverHeaders = (token: string) => ({ 'x-driver-token': token })

export const api = {
  config: () => call<ServerConfig>('/config'),
  journey: (from: string, to: string) => call<JourneyPlan>(`/journey?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  places: (stationId: string, query: string) => call<PlaceResults>(`/places?stationId=${encodeURIComponent(stationId)}&query=${encodeURIComponent(query)}`),
  /** Gemini speech as a playable object URL. Caller revokes it. Throws ApiError(503) without a Gemini key. */
  speak: async (text: string, lang: string): Promise<string> => {
    let res: Response
    try {
      res = await fetch(apiUrl('/voice/speak'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang }) })
    } catch {
      throw new ApiError('No connection to the Onward server.', 0)
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as Envelope<null> | null
      throw new ApiError(body?.error ?? `Speech failed (${res.status}).`, res.status)
    }
    return URL.createObjectURL(await res.blob())
  },
  driverLiveToken: (id: string, token: string) => post<{ token: string; model: string }>(`/drivers/${id}/live/token`, {}, driverHeaders(token)),
  proposal: (stationId: string) => post<FeederProposal>(`/ops/${stationId}/proposal`, {}),
  chat: (input: ChatRequest) => post<ChatReply>('/chat', input),
  liveToken: (body: { lang: string; fromStationId: string | null; toStationId: string | null; direction?: 'from_metro' | 'to_metro' }) => post<{ token: string; model: string }>('/live/token', body),
  book: (input: CreateBookingRequest) => post<BookingView>('/bookings', input),
  booking: (id: string) => call<BookingView>(`/bookings/${id}`),
  cancel: (id: string, riderId: string) => post<BookingView>(`/bookings/${id}/cancel`, { riderId }),
  rate: (id: string, riderId: string, rating: 1 | -1) => post<BookingView>(`/bookings/${id}/rate`, { riderId, rating }),
  checkIn: (input: DriverCheckInInput) => post<DriverSession>('/drivers', input),
  driver: (id: string, token: string) => call<{ driver: DriverView; pool: PoolView | null }>(`/drivers/${id}`, { headers: driverHeaders(token) }),
  driverAction: (id: string, token: string, action: 'accept' | 'decline' | 'leave' | 'start') =>
    post<{ driver: DriverView | null; pool: PoolView | null }>(`/drivers/${id}/${action}`, {}, driverHeaders(token)),
  board: (stationId: string) => call<BoardView>(`/board/${stationId}`),
  ops: (stationId: string) => call<OpsSummary>(`/ops/${stationId}`),
  permit: (id: string, token: string, image: string) => post<{ check: PermitCheck; driver: DriverView | null }>(`/drivers/${id}/permit`, { image }, driverHeaders(token)),
  report: (id: string, riderId: string, text: string, lang: string) => post<RiderReport>(`/bookings/${id}/report`, { riderId, text, lang }),
  walkUpOptions: (stationId: string) => call<WalkUpOption[]>(`/board/${stationId}/walkup`),
  walkUp: (stationId: string, body: { text?: string; poolId?: string; lang: string }) => post<WalkUpReply>(`/board/${stationId}/walkup`, body),
  delay: (stationId: string, trainId: string, minutes: number) => post<{ trainId: string; minutes: number; pools: number }>(`/ops/${stationId}/delay`, { trainId, minutes }),
  /** Demo: skip the server clock forward. */
  advanceClock: (minutes: number) => post<{ now: string; minuteOfDay: number }>('/demo/clock', { minutes }),
  brief: (stationId: string) => post<StationBrief>(`/ops/${stationId}/brief`, {}),
  askOps: (stationId: string, question: string) => post<{ answer: string }>(`/ops/${stationId}/ask`, { question }),
}
