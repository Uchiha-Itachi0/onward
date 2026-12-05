import { describe, expect, test, vi } from 'vitest'
import type { NextFunction, Request, Response } from 'express'
import { cors } from './http'

function run(allowed: string, origin: string | undefined, method = 'GET') {
  const headers: Record<string, string> = {}
  const res = { setHeader: (k: string, v: string) => (headers[k] = v), status: vi.fn().mockReturnThis(), end: vi.fn() } as unknown as Response
  const req = { method, header: (k: string) => (k === 'origin' ? origin : undefined) } as unknown as Request
  const next = vi.fn() as unknown as NextFunction
  cors(allowed)(req, res, next)
  return { headers, res, next }
}

describe('cors', () => {
  test('allows an exact origin', () => {
    expect(run('https://onward.vercel.app', 'https://onward.vercel.app').headers['Access-Control-Allow-Origin']).toBe('https://onward.vercel.app')
  })

  test('allows a wildcard subdomain over https only', () => {
    expect(run('*.vercel.app', 'https://onward-git-main.vercel.app').headers['Access-Control-Allow-Origin']).toBeDefined()
    expect(run('*.vercel.app', 'http://evil.vercel.app').headers['Access-Control-Allow-Origin']).toBeUndefined()
  })

  test('ignores other origins and rejects their preflight', () => {
    const { headers, res } = run('https://onward.vercel.app', 'https://evil.example', 'OPTIONS')
    expect(headers['Access-Control-Allow-Origin']).toBeUndefined()
    expect(res.status).toHaveBeenCalledWith(403)
  })
})
