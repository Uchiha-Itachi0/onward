import { useEffect, useState } from 'react'
import type { BookingView } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { Logo, Plate } from '../../components/ui'
import { api } from '../../lib/api'
import { useTopic } from '../../lib/live'
import { useRoute } from '../../lib/route'
import { istTime, stationLabel } from '../rider/format'
import './trip.css'

const HEADLINE: Record<BookingView['status'], string> = {
  pooling: 'Seat held, finding co-riders',
  assigned: 'Auto assigned',
  boarding: 'Boarding the auto now',
  riding: 'On the way',
  done: 'Arrived',
  cancelled: 'Ride cancelled',
}
const STEPS = ['Booked', 'Assigned', 'In the auto', 'Arrived'] as const
const STEP_OF: Record<BookingView['status'], number> = { pooling: 0, assigned: 1, boarding: 1, riding: 2, done: 3, cancelled: 0 }

/** Read-only, live view of one ride for the family member the rider shared it with. */
export function TripWatch() {
  const { params } = useRoute()
  const id = params.get('id')
  const [booking, setBooking] = useState<BookingView | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return setError('This link is missing the trip id.')
    api
      .booking(id)
      .then(setBooking)
      .catch(() => setError('We could not find this trip. The link may be old.'))
  }, [id])
  useTopic(booking ? `booking:${booking.id}` : null, (e) => {
    if (e.type === 'booking') setBooking(e.booking)
  })

  return (
    <main className="watch">
      <header className="watch__head">
        <Logo size={28} tone="dark" />
        <span className="watch__live">
          <span className="watch__dot" /> Live trip
        </span>
      </header>
      {error && <p className="watch__msg">{error}</p>}
      {!error && !booking && <div className="watch__card watch__card--loading" aria-busy="true" />}
      {booking && <TripCard b={booking} />}
      <p className="watch__foot">
        Shared from Onward, shared autos from Pune Metro. In an emergency call <a href="tel:112">112</a>.
      </p>
    </main>
  )
}

function TripCard({ b }: { b: BookingView }) {
  const toMetro = b.direction === 'to_metro'
  const station = stationLabel(toMetro ? b.fromStationId : b.toStationId, 'en')
  const from = toMetro ? b.dropLabel : `${station} metro`
  const to = toMetro ? `${station} metro` : b.dropLabel
  const step = STEP_OF[b.status]
  return (
    <section className={`watch__card watch__card--${b.status}`}>
      <p className="watch__who">{b.riderName.split(' ')[0]}'s ride</p>
      <h1>{HEADLINE[b.status]}</h1>
      <div className="watch__route">
        <span>
          <Icon name={toMetro ? 'pin' : 'train'} size={16} /> {from}
        </span>
        <Icon name="arrow-right" size={16} />
        <span>
          <Icon name={toMetro ? 'train' : 'pin'} size={16} /> {to}
        </span>
      </div>
      <dl className="watch__facts">
        <div>
          <dt>{toMetro ? 'Pickup' : 'Metro arrives'}</dt>
          <dd className="mono">{istTime(b.meetAt)}</dd>
        </div>
        <div>
          <dt>Sharing with</dt>
          <dd>{b.poolSize > 1 ? `${b.poolSize - 1} other ${b.poolSize === 2 ? 'rider' : 'riders'}` : 'No one yet'}</dd>
        </div>
        {b.needsHelp && (
          <div>
            <dt>Boarding</dt>
            <dd>Help boarding · front bay, 2 extra minutes</dd>
          </div>
        )}
        {b.womenOnly && (
          <div>
            <dt>Pool</dt>
            <dd>Women only</dd>
          </div>
        )}
      </dl>
      <div className="watch__auto">
        {b.driver ? (
          <>
            <Plate plate={b.driver.plate} size="md" />
            <span>Driver {b.driver.name}</span>
          </>
        ) : b.status === 'done' || b.status === 'cancelled' ? null : (
          <span className="watch__pending">The auto's number appears here once a driver accepts.</span>
        )}
      </div>
      {b.status !== 'cancelled' && (
        <ol className="watch__steps">
          {STEPS.map((label, i) => (
            <li key={label} className={i <= step ? 'is-done' : ''}>
              <span />
              {label}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
