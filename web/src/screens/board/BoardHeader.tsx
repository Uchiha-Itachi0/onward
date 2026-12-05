import type { Station } from '@onward/shared'
import { Icon } from '../../components/Icon'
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
  /** Automatic announcements are on: shown as a small badge. */
  announcing: boolean
}

export function BoardHeader({ station, stationId, serverNow, showSwitcher, reconnecting, announcing }: BoardHeaderProps) {
  return (
    <header className="b-head">
      <Logo size={64} tone="dark" />
      <div className="b-head__where">
        <span className="b-head__name">
          <i className="b-line-dot" style={{ borderColor: stationColor(stationId) }} /> {station?.name ?? 'Unknown station'}
        </span>
        <small>
          Shared auto stand · <span lang="mr">{station ? `${stationNameMr(station)} · शेअर रिक्षा स्टँड` : 'अज्ञात स्टेशन'}</span>
        </small>
      </div>
      <div className="b-head__side">
        {reconnecting && (
          <span className="b-reconnect" role="status">
            Reconnecting… <small lang="mr">पुन्हा जोडत आहे</small>
          </span>
        )}
        {announcing && (
          <span className="b-head__on" title="Announcements on">
            <Icon name="speaker" size={22} /> Announcements on
          </span>
        )}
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
