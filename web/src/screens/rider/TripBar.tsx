import { PUNE_METRO, type Lang, type TripDirection } from '@onward/shared'
import { Icon } from '../../components/Icon'
import type { JourneyPlan } from '../../lib/api'
import type { RiderCopy } from './copy'
import { stationLabel } from './format'
import type { Trip } from './useRider'

const lineOf = (id: string) => PUNE_METRO.lines.find((l) => l.id === id)
const DIRECTIONS: readonly TripDirection[] = ['from_metro', 'to_metro']

/* ---------- Direction switch ---------- */

interface DirectionSwitchProps {
  t: RiderCopy
  direction: TripDirection
  disabled: boolean
  onChange: (next: TripDirection) => void
}

/** Two-option switch: auto after the metro (to the office) or before it (going home). */
export function DirectionSwitch({ t, direction, disabled, onChange }: DirectionSwitchProps) {
  return (
    <div className="dirswitch" role="radiogroup" aria-label={t.directionLabel}>
      {DIRECTIONS.map((d) => (
        <button key={d} type="button" role="radio" aria-checked={d === direction} className={d === direction ? 'is-on' : ''} disabled={disabled} onClick={() => onChange(d)}>
          <Icon name={d === 'from_metro' ? 'train' : 'pin'} size={14} />
          {t.dir[d].option}
        </button>
      ))}
    </div>
  )
}

/* ---------- Trip bar ---------- */

interface TripBarProps {
  t: RiderCopy
  lang: Lang
  trip: Trip
  plan: JourneyPlan | null
  onOpen: () => void
}

export function TripBar({ t, lang, trip, plan, onOpen }: TripBarProps) {
  return (
    <button className="tripbar" onClick={onOpen}>
      <div className="tripbar__stations">
        <span className={trip.from ? '' : 'is-empty'}>
          <small>{t.from}</small>
          {trip.from ? stationLabel(trip.from, lang) : t.chooseStation}
        </span>
        <Icon name="arrow-right" size={16} />
        <span className={trip.to ? '' : 'is-empty'}>
          <small>{t.to}</small>
          {trip.to ? stationLabel(trip.to, lang) : t.chooseStation}
        </span>
      </div>
      {plan && (
        <div className="tripbar__plan">
          <span className="tripbar__legs">
            {plan.journey.legs.map((l, i) => (
              <i key={i} style={{ background: lineOf(l.lineId)?.color }} title={lineOf(l.lineId)?.name} />
            ))}
          </span>
          <span>
            {plan.journey.rideMinutes} {t.minutes}
          </span>
          {plan.journey.transfers > 0 && (
            <span>
              {t.change} {stationLabel(plan.journey.legs[0].toId, lang)}
            </span>
          )}
          <span>₹{plan.metroFare}</span>
          {plan.arriveAt && (
            <span className="mono">
              {t.nextTrain} {plan.arriveAt}
            </span>
          )}
        </div>
      )}
    </button>
  )
}
