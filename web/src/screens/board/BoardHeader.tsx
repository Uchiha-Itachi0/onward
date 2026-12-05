import type { ReactNode } from 'react'
import type { Station } from '@onward/shared'
import { Logo } from '../../components/ui'
import { setHashParam } from '../../lib/route'
import { istParts, pad2 } from './serverTime'
import { OPEN_STATIONS, stationColor, stationNameMr } from './stations'

interface BoardHeaderProps {
  station: Station | null
  stationId: string
  /** Server time in epoch ms, or null before the first board arrives. */
  serverNow: number | null
  showSwitcher: boolean
  reconnecting: boolean
  /** Announcement control (button, or a muted icon when embedded). */
  sound: ReactNode
}

export function BoardHeader({ station, stationId, serverNow, showSwitcher, reconnecting, sound }: BoardHeaderProps) {
  return (
    <header className="b-head">
      <Logo size={64} tone="dark" />
      <div className="b-head__where">
        <span>
          <i className="b-line-dot" style={{ borderColor: stationColor(stationId) }} /> {station?.name ?? 'Unknown station'} · Shared auto stand
        </span>
        <small lang="mr">{station ? `${stationNameMr(station)} · शेअर रिक्षा स्टँड` : 'अज्ञात स्टेशन'}</small>
      </div>
      <div className="b-head__side">
        {reconnecting && (
          <span className="b-reconnect" role="status">
            Reconnecting… <small lang="mr">पुन्हा जोडत आहे</small>
          </span>
        )}
        {sound}
        {showSwitcher && <StationSwitcher stationId={stationId} />}
      </div>
      <BoardClock serverNow={serverNow} />
    </header>
  )
}

function BoardClock({ serverNow }: { serverNow: number | null }) {
  if (serverNow === null) return <div className="b-head__clock mono">--:--</div>
  const { h, m, s } = istParts(serverNow)
  return (
    <div className="b-head__clock mono">
      {pad2(h)}:{pad2(m)}
      <span>:{pad2(s)}</span>
    </div>
  )
}

function StationSwitcher({ stationId }: { stationId: string }) {
  return (
    <label className="b-switch">
      <span className="b-switch__label">Station</span>
      <select value={stationId} onChange={(e) => setHashParam('station', e.target.value)} aria-label="Show the board for another station">
        {!OPEN_STATIONS.some((s) => s.id === stationId) && <option value={stationId}>{stationId}</option>}
        {OPEN_STATIONS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </label>
  )
}
