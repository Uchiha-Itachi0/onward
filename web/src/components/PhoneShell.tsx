import type { ReactNode } from 'react'
import './PhoneShell.css'

interface PhoneShellProps {
  children: ReactNode
  embed: boolean
  label: string
}

/**
 * On a real phone the screen fills the viewport. On a laptop it sits in a
 * device frame so the jury sees it the way a rider would.
 */
export function PhoneShell({ children, embed, label }: PhoneShellProps) {
  if (embed) return <div className="phone-embed">{children}</div>

  return (
    <div className="phone-stage">
      <a className="phone-stage__back" href="#/">
        ← Onward home
      </a>
      <div className="phone" aria-label={label}>
        <div className="phone__notch" aria-hidden="true" />
        <div className="phone__screen">{children}</div>
      </div>
      <p className="phone-stage__label">{label}</p>
    </div>
  )
}
