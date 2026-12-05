import type { CSSProperties } from 'react'
import type { BoardView } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { formatCountdown, secondsUntil } from './serverTime'
import { lineColor, lineShortName, previousStation, stationById, stationsAway } from './stations'

type NextTrain = BoardView['nextTrains'][number]

interface TrainPanelProps {
  board: BoardView
  serverNow: number
}

/** Track positions (percent) for the train icon: two stops out, one stop out, at the platform. */
const TRACK_STOPS = [0, 42, 84]
const TRACK_HERE = 91
const TRACK_STEP = 42
const TRACK_MIN = 4
const TRACK_MAX_AWAY = 2

const trainLeft = (away: number, arrived: boolean): number =>
  arrived ? TRACK_HERE : Math.max(TRACK_MIN, TRACK_HERE - Math.min(Math.max(away, 1), TRACK_MAX_AWAY) * TRACK_STEP)

function LinePill({ lineId }: { lineId: string }) {
  return (
    <span className="b-line-pill" style={{ background: lineColor(lineId) }}>
      {lineShortName(lineId)} Line
    </span>
  )
}

export function TrainPanel({ board, serverNow }: TrainPanelProps) {
  const [next, ...later] = board.nextTrains
  return (
    <aside className="b-train" style={{ '--line': next ? lineColor(next.lineId) : undefined } as CSSProperties}>
      <div className="b-section-title">
        Next metro <small lang="mr">पुढील मेट्रो</small>
      </div>
      {next ? <NextTrainBlock board={board} train={next} serverNow={serverNow} /> : <NoTrains />}
      {later.length > 0 && (
        <ul className="b-later">
          {later.map((train) => (
            <li key={train.trainId}>
              <i className="b-later__dot" style={{ background: lineColor(train.lineId) }} />
              <span className="mono">{train.at}</span>
              <span className="b-later__min mono">{train.minutes} min</span>
              {train.lateMin > 0 && <span className="b-late mono">+{train.lateMin} late</span>}
              <span>{train.prebooked} pre-booked</span>
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}

function NoTrains() {
  return (
    <div className="b-train__none">
      No more trains today
      <small lang="mr">आज आणखी मेट्रो नाही</small>
    </div>
  )
}

function NextTrainBlock({ board, train, serverNow }: { board: BoardView; train: NextTrain; serverNow: number }) {
  const seconds = secondsUntil(train.at, serverNow)
  const arrived = seconds <= 0
  const away = stationsAway(Math.max(0, seconds) / 60)
  const from = previousStation(train.trainId, board.stationId)
  const here = stationById(board.stationId)
  const autosReady = board.pools.filter((p) => p.arrivalTrainId === train.trainId && p.bay !== null).length

  return (
    <>
      <div className="b-train__line">
        <LinePill lineId={train.lineId} />
        <span className="b-train__time mono">{train.at}</span>
        {train.lateMin > 0 && (
          <span className="b-late b-late--big">
            {train.lateMin} min late · autos holding
            <small lang="mr">{train.lateMin} मिनिटं उशिरा · रिक्षा थांबून आहेत</small>
          </span>
        )}
      </div>
      <div className={`b-train__count ${arrived ? 'is-here' : ''}`}>{arrived ? 'Arriving' : <span className="mono">{formatCountdown(seconds)}</span>}</div>
      <div className="b-track" aria-hidden="true">
        <span className="b-track__line" />
        {TRACK_STOPS.map((left) => (
          <span key={left} className="b-track__stop" style={{ left: `${left}%` }} />
        ))}
        <span className="b-track__train" style={{ left: `${trainLeft(away, arrived)}%` }}>
          <Icon name="train" size={28} />
        </span>
        <span className="b-track__here">{here?.name.charAt(0) ?? 'M'}</span>
      </div>
      <div className="b-train__from">
        <span>{from ? `from ${from.name}` : ''}</span>
        <span>{arrived ? 'At the platform' : away <= 1 ? 'Next stop' : `${away} stations away`}</span>
      </div>
      <div className="b-train__booked">
        <strong className="mono">{train.prebooked}</strong>
        <div>
          <span>riders pre-booked</span>
          <small>
            {autosReady} shared {autosReady === 1 ? 'auto' : 'autos'} ready at the bays
          </small>
        </div>
      </div>
    </>
  )
}
