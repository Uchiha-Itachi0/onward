import { Icon } from '../../components/Icon'
import { ScaledFrame } from '../../components/ScaledFrame'
import { KPIS, ZONES, zoneById, zoneDailyTotal } from '../../data/demo'
import { fareForPool } from '@onward/shared'

const FEEDER_ZONE = ZONES[0]
const fare = fareForPool(zoneById('p3n').soloFare, 4)
const dailyTrips = ZONES.reduce((sum, z) => sum + zoneDailyTotal(z.id), 0)

/* ---------- Problem ---------- */

const PROBLEM_STATS = [
  {
    big: '<30%',
    text: 'of the ridership Pune Metro was planned for. Commuters blame the trip to and from the station.',
    source: 'The Quint · Nativeplanet, 2026',
    href: 'https://www.nativeplanet.com/news/poor-last-mile-connectivity-hits-pune-metro-ridership-calls-for-better-feeder-buses-and-parking-019243.html',
  },
  {
    big: '~30%',
    text: 'of metro riders already use a feeder bus or auto to reach or leave the station.',
    source: 'Maha Metro survey, 2026',
    href: 'https://www.nativeplanet.com/news/pune-metro-commuters-demand-improved-feeder-services-as-usage-hits-30-survey-shows-017719.html',
  },
  {
    big: 'Nov 2026',
    text: 'The Pink Line opened to Maan. Hinjewadi’s offices start right where the metro ends.',
    source: 'Rail Journal',
    href: 'https://www.railjournal.com/regions/asia/pune-metro-line-3-opens-for-passenger-services/',
  },
]

export function Problem() {
  return (
    <section className="lp-section lp-problem">
      <div className="lp-problem__copy">
        <span className="eyebrow">The problem</span>
        <h2>
          The metro gets you to Maan. <span className="serif">The last 2 km</span> is still a gamble.
        </h2>
        <p>
          Wait for a bus. Haggle for a solo auto. Walk 2 km in the sun. Pune Metro already runs shared autos at
          some stations, but they work like a queue: you arrive, then you wait for the auto to fill.
        </p>
      </div>
      <div className="lp-problem__stats">
        {PROBLEM_STATS.map((stat) => (
          <a key={stat.big} className="lp-proof" href={stat.href} target="_blank" rel="noreferrer">
            <span className="lp-proof__big">{stat.big}</span>
            <span className="lp-proof__text">{stat.text}</span>
            <span className="lp-proof__src">
              {stat.source} <Icon name="arrow-up-right" size={12} />
            </span>
          </a>
        ))}
      </div>
    </section>
  )
}

/* ---------- How it works ---------- */

const STEPS = [
  { icon: 'mic', tag: 'Gemini', title: 'Say where you’re going', body: 'One question when you buy your ticket. Answer by voice in English, Marathi or Hindi.' },
  { icon: 'users', tag: 'Plain code', title: 'Pooled by train', body: 'Riders on the same metro, heading to the same area, share one auto at a fair split fare.' },
  { icon: 'qr', tag: 'No app', title: 'First auto in line', body: 'Drivers scan a QR on the stand pole. The first in line gets the fullest auto. No bidding.' },
  { icon: 'bus', tag: 'Uber H3 + Maps', title: 'Metro sees demand', body: 'Area-level trips show Maha Metro and PMPML where feeder buses should run, and when.' },
] as const

export function HowItWorks() {
  return (
    <section className="lp-section" id="how">
      <div className="lp-head">
        <span className="eyebrow">How it works</span>
        <h2>
          Four stops. <span className="serif">One ride.</span>
        </h2>
      </div>
      <ol className="lp-steps">
        {STEPS.map((step, i) => (
          <li key={step.title}>
            <div className="lp-steps__top">
              <span className="lp-steps__stop">
                <Icon name={step.icon} size={20} />
              </span>
              <span className="lp-steps__tag">{step.tag}</span>
            </div>
            <span className="lp-steps__n">0{i + 1}</span>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

/* ---------- Live dashboard ---------- */

export function LiveDashboard() {
  return (
    <section className="lp-section" id="dashboard">
      <div className="lp-head lp-head--split">
        <div>
          <span className="eyebrow">Planning dashboard</span>
          <h2>
            The dashboard is <span className="serif">live.</span> No login.
          </h2>
        </div>
        <div className="lp-head__side">
          <p>
            Where riders go after Maan, hour by hour, on real Hinjewadi streets. Gemini suggests a feeder bus to{' '}
            {FEEDER_ZONE.en}: {zoneDailyTotal(FEEDER_ZONE.id)} riders a day already share autos on that leg.
          </p>
          <a href="#/ops" className="lp-btn">
            Open full screen <Icon name="arrow-up-right" size={18} />
          </a>
        </div>
      </div>
      <div className="lp-browser">
        <div className="lp-browser__bar">
          <span className="lp-browser__dots">
            <i />
            <i />
            <i />
          </span>
          <span className="lp-browser__url">onward.app/dashboard</span>
          <span className="lp-browser__live">
            <i /> Live
          </span>
        </div>
        <ScaledFrame src="#/ops?embed" w={1440} h={1040} title="Planning dashboard" />
      </div>
    </section>
  )
}

/* ---------- Winners (dark) ---------- */

export function Winners() {
  return (
    <section className="lp-dark" id="impact">
      <div className="lp-dark__inner">
        <h2>
          Three winners. <span className="serif">Zero new apps.</span>
        </h2>
        <div className="lp-wins">
          <article>
            <span className="lp-wins__who">Riders</span>
            <span className="lp-wins__big">
              ₹{zoneById('p3n').soloFare} <i>→</i> ₹{fare.perRider}
            </span>
            <p>A held seat, a known price and no haggling. The auto is waiting before the train stops.</p>
            <span className="lp-wins__chip">Ticket assistant</span>
          </article>
          <article>
            <span className="lp-wins__who">Auto drivers</span>
            <span className="lp-wins__big">
              ₹{zoneById('p3n').soloFare} <i>→</i> ₹{fare.driverTotal}
            </span>
            <p>Full autos instead of empty waits. Join the line with a QR, hear the ride, say “yes”.</p>
            <span className="lp-wins__chip">Stand check-in</span>
          </article>
          <article>
            <span className="lp-wins__who">Maha Metro & PMPML</span>
            <span className="lp-wins__big">
              0 <i>→</i> {dailyTrips.toLocaleString('en-IN')}
            </span>
            <p>Last-mile trips mapped every day, for free. Today this takes a one-off survey.</p>
            <span className="lp-wins__chip">Planning dashboard</span>
          </article>
        </div>
        <a href="#/ops" className="lp-btn lp-btn--lg">
          See the numbers live <Icon name="arrow-right" size={20} />
        </a>
        <p className="lp-dark__note">Median wait at the exit in the demo: {Math.floor(KPIS.medianWaitSec / 60)}m {KPIS.medianWaitSec % 60}s.</p>
      </div>
    </section>
  )
}

/* ---------- Screens ---------- */

export function ScreensGallery() {
  return (
    <section className="lp-section" id="screens">
      <div className="lp-head">
        <span className="eyebrow">Every screen, live</span>
        <h2>
          At the stand, <span className="serif">and in your hand.</span>
        </h2>
      </div>
      <div className="lp-gallery">
        <figure className="lp-gallery__wide">
          <div className="lp-gallery__frame">
            <ScaledFrame src="#/board?embed" w={1920} h={1080} title="Exit board" />
          </div>
          <figcaption>
            <strong>Exit board.</strong> A big screen at the auto stand: next metro, which auto waits in which bay, and
            the queue rule everyone can see. English, with Marathi underneath.
            <a href="#/board">
              Open <Icon name="arrow-up-right" size={14} />
            </a>
          </figcaption>
        </figure>
        <figure className="lp-gallery__phone">
          <div className="lp-phone lp-phone--sm">
            <ScaledFrame src="#/driver?embed" w={366} h={800} title="Driver check-in" />
          </div>
          <figcaption>
            <strong>Driver check-in.</strong> Scan, see your place in line, accept by voice.
            <a href="#/driver">
              Open <Icon name="arrow-up-right" size={14} />
            </a>
          </figcaption>
        </figure>
      </div>
    </section>
  )
}

/* ---------- Built with ---------- */

const STACK = [
  { name: 'Gemini', what: 'Voice in English, Marathi, Hindi' },
  { name: 'Grounding with Google Maps', what: 'Landmarks to drop points' },
  { name: 'Gemini TTS', what: 'Spoken ride offers for drivers' },
  { name: 'Cloud Run', what: 'Hosting' },
  { name: 'Firestore', what: 'Live sync, rider ↔ stand' },
  { name: 'Uber H3', what: 'Demand hexagons' },
]

export function BuiltWith() {
  return (
    <section className="lp-section lp-stack">
      <span className="eyebrow">Built with</span>
      <ul>
        {STACK.map((item) => (
          <li key={item.name}>
            <strong>{item.name}</strong>
            <span>{item.what}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ---------- Final CTA ---------- */

export function FinalCta() {
  return (
    <section className="lp-final">
      <h2>
        Your auto, <span className="serif">before</span> your stop.
      </h2>
      <div className="lp-final__actions">
        <a href="#/ops" className="lp-btn lp-btn--lg">
          Open the dashboard <Icon name="arrow-right" size={20} />
        </a>
        <a href="#/rider" className="lp-btn lp-btn--ghost lp-btn--lg">
          Try the rider app
        </a>
      </div>
    </section>
  )
}
