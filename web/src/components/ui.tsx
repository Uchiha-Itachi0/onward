import { BRAND } from '../brand'
import './ui.css'

/* ---------- Logo: the metro line runs into a station and carries on as your onward ride ---------- */

interface LogoProps {
  size?: number
  tone?: 'dark' | 'light'
  withWord?: boolean
}

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true" className="logo__mark">
      <rect width="40" height="40" rx="12" fill="var(--navy)" />
      <path d="M5.5 27.5H15" stroke="var(--pink)" strokeWidth="4.6" strokeLinecap="round" />
      <path d="M23 27.5h1.5a6 6 0 0 0 6-6V12.5" stroke="var(--aqua-bright)" strokeWidth="4.6" strokeLinecap="round" fill="none" />
      <path d="M26 16l4.5-4.5L35 16" stroke="var(--aqua-bright)" strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="19" cy="27.5" r="4.6" fill="#fff" />
      <circle cx="19" cy="27.5" r="1.9" fill="var(--navy)" />
    </svg>
  )
}

export function Logo({ size = 32, tone = 'dark', withWord = true }: LogoProps) {
  return (
    <span className={`logo logo--${tone}`} style={{ fontSize: size }}>
      <LogoMark size={size} />
      {withWord && <span className="logo__word">{BRAND.name.toLowerCase()}</span>}
    </span>
  )
}

/* ---------- Commercial number plate (yellow in India) ---------- */

export function Plate({ plate, size = 'md' }: { plate: string; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  return (
    <span className={`plate plate--${size}`}>
      <span className="plate__ind" aria-hidden="true">
        IND
      </span>
      <span className="mono">{plate}</span>
    </span>
  )
}

/* ---------- Four seats of a shared auto ---------- */

interface SeatDotsProps {
  filled: number
  total?: number
  highlight?: number
  size?: number
}

export function SeatDots({ filled, total = 4, highlight, size = 14 }: SeatDotsProps) {
  return (
    <span className="seats" role="img" aria-label={`${filled} of ${total} seats filled`}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`seat ${i < filled ? 'seat--on' : ''} ${highlight === i ? 'seat--you' : ''}`}
          style={{ width: size, height: size, animationDelay: `${i * 70}ms` }}
        />
      ))}
    </span>
  )
}

/* ---------- Voice waveform ---------- */

const BAR_HEIGHTS = [0.35, 0.6, 0.9, 0.5, 0.75, 1, 0.65, 0.4, 0.85, 0.55, 0.95, 0.45, 0.7, 0.3, 0.6, 0.8, 0.5, 0.35, 0.65, 0.45]

export function Waveform({ live = false, bars = 20, color }: { live?: boolean; bars?: number; color?: string }) {
  return (
    <span className={`wave ${live ? 'wave--live' : ''}`} aria-hidden="true">
      {BAR_HEIGHTS.slice(0, bars).map((h, i) => (
        <span key={i} style={{ height: `${h * 100}%`, animationDelay: `${(i % 7) * 90}ms`, background: color }} />
      ))}
    </span>
  )
}

/* ---------- Deterministic QR-like code (visual only) ---------- */

const QR_SIZE = 21

const cellHash = (x: number, y: number, seed: number): number => {
  const h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663) ^ Math.imul(seed + 1, 83492791)
  return Math.abs(Math.imul(h ^ (h >>> 13), 1274126177) ^ (h >>> 16))
}

const isFinder =(x: number, y: number): boolean => {
  const inBox = (bx: number, by: number) => x >= bx && x < bx + 7 && y >= by && y < by + 7
  return inBox(0, 0) || inBox(QR_SIZE - 7, 0) || inBox(0, QR_SIZE - 7)
}

const finderOn = (x: number, y: number): boolean => {
  const lx = x < 7 ? x : x - (QR_SIZE - 7)
  const ly = y < 7 ? y : y - (QR_SIZE - 7)
  const ring = lx === 0 || lx === 6 || ly === 0 || ly === 6
  const core = lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4
  return ring || core
}

export function QrCode({ seed = 7, size = 120, fg = 'var(--night)' }: { seed?: number; size?: number; fg?: string }) {
  const cells = Array.from({ length: QR_SIZE * QR_SIZE }, (_, i) => {
    const x = i % QR_SIZE
    const y = Math.floor(i / QR_SIZE)
    const on = isFinder(x, y) ? finderOn(x, y) : cellHash(x, y, seed) % 100 < 47
    return on ? <rect key={i} x={x} y={y} width="1.02" height="1.02" /> : null
  })
  return (
    <svg viewBox={`-1 -1 ${QR_SIZE + 2} ${QR_SIZE + 2}`} width={size} height={size} fill={fg} role="img" aria-label="QR code">
      <rect x="-1" y="-1" width={QR_SIZE + 2} height={QR_SIZE + 2} fill="#fff" rx="1" />
      {cells}
    </svg>
  )
}

/* ---------- Demo-data stamp, always visible on data screens ---------- */

export function DemoStamp({ tone = 'light' }: { tone?: 'dark' | 'light' }) {
  return <span className={`demo-stamp demo-stamp--${tone}`}>Demo data</span>
}
