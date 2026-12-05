/**
 * Where the API lives. Empty in development (Vite proxies /api and /ws) and when the server
 * also serves the web app. On Vercel set VITE_API_URL to the Render backend, e.g.
 * https://onward-api.onrender.com
 */
const raw: string = import.meta.env.VITE_API_URL ?? ''
export const API_ORIGIN = raw.trim().replace(/\/+$/, '')

export const apiUrl = (path: string): string => `${API_ORIGIN}/api${path}`

export function wsUrl(): string {
  if (API_ORIGIN) return `${API_ORIGIN.replace(/^http/, 'ws')}/ws`
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
}
