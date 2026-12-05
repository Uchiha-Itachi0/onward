import { useEffect, useMemo, useState } from 'react'
import { useConnection } from '../../lib/live'
import { useRoute } from '../../lib/route'
import { returnPickups, type AnnounceLang } from './announcements'
import { BayGrid } from './BayGrid'
import { BoardControls } from './BoardControls'
import { BoardHeader } from './BoardHeader'
import { QueuePanel } from './QueuePanel'
import { Ticker } from './Ticker'
import { TrainPanel } from './TrainPanel'
import { WalkUpKiosk } from './WalkUpKiosk'
import { DEFAULT_STATION_ID, stationById } from './stations'
import { useServerNow, useSettled } from './useServerNow'
import { useStationBoard } from './useStationBoard'
import { useAnnouncements } from './useAnnouncements'
import './board.css'
import './board-panels.css'

/**
 * The screen at the auto stand, live from the server. Sized for a 1920×1080 display read
 * from 5–10 m away: three text sizes only, light text on Metro navy, English first with
 * Marathi underneath.
 */
const CANVAS = { w: 1920, h: 1080 }
/** Hide the reconnecting badge for brief blips (and the first connect). */
const RECONNECT_BADGE_DELAY_MS = 2500

function useFitScale(): number {
  const fit = () => Math.min(window.innerWidth / CANVAS.w, window.innerHeight / CANVAS.h)
  const [scale, setScale] = useState(fit)
  useEffect(() => {
    const onResize = () => setScale(fit())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return scale
}

export function ExitBoard() {
  const scale = useFitScale()
  const { params, embed } = useRoute()
  const stationId = params.get('station') ?? DEFAULT_STATION_ID
  const station = stationById(stationId)
  const { board, offsetMs, error } = useStationBoard(station ? stationId : null)
  const serverNow = useServerNow(offsetMs)
  const online = useConnection()
  const reconnecting = useSettled(!online, RECONNECT_BADGE_DELAY_MS)
  // Embedded boards (showcase frames) stay silent: no button, just a muted icon.
  const [soundOn, setSoundOn] = useState(false)
  const announcing = soundOn && !embed
  const [langs, setLangs] = useState<AnnounceLang[]>(['mr', 'en'])
  const { speaking, announce, stop } = useAnnouncements(board, announcing, langs)
  const returns = useMemo(() => (board ? returnPickups(board.pools) : []), [board])

  return (
    <div className="board-stage">
      <div className="board" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
        <BoardHeader
          station={station}
          stationId={stationId}
          serverNow={offsetMs === null ? null : serverNow}
          showSwitcher={!embed}
          reconnecting={reconnecting}
          announcing={announcing}
        />
        {board ? (
          <>
            <TrainPanel board={board} serverNow={serverNow} />
            <BayGrid board={board} />
            <QueuePanel queue={board.queue} returns={returns} stationId={stationId} />
            <Ticker board={board} />
            {!embed && <WalkUpKiosk stationId={stationId} />}
            {!embed && (
              <BoardControls
                board={board}
                serverNow={serverNow}
                autoOn={announcing}
                onAutoToggle={() => setSoundOn((on) => !on)}
                langs={langs}
                onLangsChange={setLangs}
                speaking={speaking !== null}
                announce={announce}
                stop={stop}
              />
            )}
          </>
        ) : (
          <BoardStatus stationKnown={station !== null} error={error} />
        )}
        {board && error && (
          <p className="b-error" role="status">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}

function BoardStatus({ stationKnown, error }: { stationKnown: boolean; error: string | null }) {
  const en = !stationKnown ? 'This station is not on the network.' : (error ?? 'Loading the live board…')
  const mr = !stationKnown ? 'हे स्टेशन नेटवर्कवर नाही.' : error ? 'बोर्ड लोड झाला नाही.' : 'लाइव्ह बोर्ड लोड होत आहे…'
  return (
    <div className="b-status" role={error || !stationKnown ? 'alert' : 'status'}>
      <span>{en}</span>
      <small lang="mr">{mr}</small>
    </div>
  )
}
