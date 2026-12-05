import type { NextFunction, Request, Response } from 'express'
import { ZodError, type ZodType } from 'zod'

/** An error that is safe to show to the user, with an HTTP status. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

/**
 * CORS for a frontend hosted elsewhere (Vercel). Exact-origin allow list; also allows Vercel
 * preview URLs of the same project when "*.vercel.app"-style entries are given.
 */
export function cors(allowed: string) {
  const rules = allowed
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean)
  const ok = (origin: string) =>
    rules.some((r) => (r.startsWith('*.') ? origin.endsWith(r.slice(1)) && origin.startsWith('https://') : origin === r))
  return (req: Request, res: Response, next: NextFunction) => {
    const origin = req.header('origin')
    if (origin && ok(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Vary', 'Origin')
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-driver-token')
      res.setHeader('Access-Control-Max-Age', '600')
    }
    if (req.method === 'OPTIONS') {
      res.status(origin && ok(origin) ? 204 : 403).end()
      return
    }
    next()
  }
}

export interface ApiResponse<T> {
  success: boolean
  data: T | null
  error: string | null
}

export const ok = <T>(res: Response, data: T, status = 200) => res.status(status).json({ success: true, data, error: null } satisfies ApiResponse<T>)

const FIELD_NAMES: Record<string, string> = { name: 'Name', plate: 'Number plate', riderName: 'Your name', stationId: 'Station', query: 'Search', question: 'Question' }

/** Turns zod's "name: Too small: expected string to have >=2 characters" into plain English. */
function friendly(path: string, message: string): string {
  const field = FIELD_NAMES[path] ?? 'That value'
  if (/too small/i.test(message)) return `${field} is too short.`
  if (/too big/i.test(message)) return `${field} is too long.`
  if (/required|received undefined/i.test(message)) return `${field} is required.`
  if (/^[A-Z]/.test(message) && !/expected|invalid/i.test(message)) return message
  return `${field} doesn't look right.`
}

export function parse<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success) {
    const first = result.error.issues[0]
    throw new HttpError(400, first ? friendly(first.path.join('.'), first.message) : 'Please check your details and try again.')
  }
  return result.data
}

/** Last middleware: user-friendly message out, full detail in the server log. */
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction) {
  void next
  if (err instanceof HttpError) {
    res.status(err.status).json({ success: false, data: null, error: err.message } satisfies ApiResponse<null>)
    return
  }
  if (err instanceof ZodError) {
    res.status(400).json({ success: false, data: null, error: 'Invalid input' } satisfies ApiResponse<null>)
    return
  }
  console.error(`[api] ${req.method} ${req.originalUrl}`, err)
  res.status(500).json({ success: false, data: null, error: 'Something went wrong. Please try again.' } satisfies ApiResponse<null>)
}
