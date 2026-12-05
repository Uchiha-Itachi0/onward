import type { MouseEvent } from 'react'
import { Icon } from '../../components/Icon'
import { Logo } from '../../components/ui'
import { ScaledFrame } from '../../components/ScaledFrame'
import { BuiltWith, FinalCta, HowItWorks, LiveDashboard, Problem, ScreensGallery, Winners } from './LandingSections'
import './landing.css'

const NAV = [
  { label: 'How it works', href: '#how' },
  { label: 'Dashboard', href: '#dashboard' },
  { label: 'Impact', href: '#impact' },
  { label: 'Screens', href: '#screens' },
]

export const APP_LINKS = [
  { label: 'Rider app', href: '#/rider' },
  { label: 'Driver check-in', href: '#/driver' },
  { label: 'Exit board', href: '#/board' },
  { label: 'Planning dashboard', href: '#/ops' },
] as const

/** Scrolls to a section without touching the hash, which the app uses for routing. */
const jump = (id: string) => (e: MouseEvent) => {
  e.preventDefault()
  document.getElementById(id.slice(1))?.scrollIntoView({ behavior: 'smooth' })
}

export function Landing() {
  return (
    <div className="lp">
      <header className="lp-nav">
        <a href="#/" className="lp-nav__logo" aria-label="Onward home">
          <Logo size={34} tone="light" />
        </a>
        <nav className="lp-nav__pill">
          {NAV.map((item) => (
            <a key={item.href} href={item.href} onClick={jump(item.href)}>
              {item.label}
            </a>
          ))}
        </nav>
        <div className="lp-nav__right">
          <a href="#/rider" className="lp-link">
            Rider app
          </a>
          <a href="#/ops" className="lp-btn lp-btn--sm">
            Open dashboard
          </a>
        </div>
      </header>

      <Hero />

      <div className="lp-strip">
        {APP_LINKS.map((link) => (
          <a key={link.href} href={link.href}>
            {link.label} <Icon name="arrow-up-right" size={18} />
          </a>
        ))}
      </div>

      <Problem />
      <HowItWorks />
      <LiveDashboard />
      <Winners />
      <ScreensGallery />
      <BuiltWith />
      <FinalCta />

      <footer className="lp-foot">
        <Logo size={26} tone="light" />
        <span>Built for the Urban Mobility track. Rider counts and fares are demo data. Map © OpenStreetMap contributors.</span>
      </footer>
    </div>
  )
}

function CursorTag({ label, tone, className }: { label: string; tone: 'blue' | 'ink' | 'accent'; className: string }) {
  return (
    <span className={`lp-tag lp-tag--${tone} ${className}`} aria-hidden="true">
      <svg viewBox="0 0 16 16" width="16" height="16">
        <path d="M2 1l11 6-5 1.5L6 14z" fill="currentColor" />
      </svg>
      <span>{label}</span>
    </span>
  )
}

function Hero() {
  return (
    <section className="lp-hero">
      <span className="lp-chip">
        <i /> Pune Metro · Purple, Aqua &amp; Pink lines · all 53 stations
      </span>
      <h1>
        <span className="lp-hero__soft">Get off the metro.</span>
        <br />
        Your <span className="hl">auto</span> is already <span className="serif">waiting.</span>
        <CursorTag label="Gemini · मराठी voice" tone="blue" className="lp-tag--a" />
        <CursorTag label="Pooled by train" tone="ink" className="lp-tag--b" />
        <CursorTag label="Bay 2 · code 42" tone="accent" className="lp-tag--c" />
      </h1>
      <p className="lp-hero__sub">
        Say where you’re going when you buy your ticket. By the time your train reaches Maan, a shared auto is
        waiting at the exit. ₹30 instead of ₹96.
      </p>
      <a href="#/ops" className="lp-btn lp-btn--lg">
        Open the live dashboard <Icon name="arrow-right" size={20} />
      </a>
      <p className="lp-hero__note">No login. Every screen is live. Includes simulated riders.</p>

      <div className="lp-stage">
        <div className="lp-stage__cards lp-stage__cards--left">
          <div className="lp-stat lp-stat--accent">
            <span className="lp-stat__label">Shared fare, per rider</span>
            <span className="lp-stat__big">
              <s>₹96</s> → ₹30
            </span>
          </div>
          <div className="lp-stat">
            <span className="lp-stat__label">Riders on this metro</span>
            <span className="lp-stat__mid">15 pre-booked</span>
            <span className="lp-stat__seats">
              {Array.from({ length: 4 }, (_, i) => (
                <i key={i} />
              ))}
            </span>
          </div>
        </div>
        <div className="lp-phone">
          <ScaledFrame src="#/rider?embed" w={366} h={800} title="Rider app" />
        </div>
        <div className="lp-stage__cards lp-stage__cards--right">
          <div className="lp-stat lp-stat--ink">
            <span className="lp-stat__label">Median wait at the exit</span>
            <span className="lp-stat__big">2m 40s</span>
          </div>
          <div className="lp-stat">
            <span className="lp-stat__label">Driver, full auto</span>
            <span className="lp-stat__mid">₹120 vs ₹96 solo</span>
            <span className="lp-stat__hint">First in line gets the fullest auto</span>
          </div>
        </div>
      </div>
    </section>
  )
}
