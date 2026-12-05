import { Component, lazy, Suspense, type ReactNode } from 'react'
import { useRoute } from './lib/route'
import { PhoneShell } from './components/PhoneShell'
import { WakeBanner } from './components/WakeBanner'

// Each screen is its own chunk: the map library only loads where a map is shown.
const RiderApp = lazy(() => import('./screens/rider/RiderApp').then((m) => ({ default: m.RiderApp })))
const DriverApp = lazy(() => import('./screens/driver/DriverApp').then((m) => ({ default: m.DriverApp })))
const ExitBoard = lazy(() => import('./screens/board/ExitBoard').then((m) => ({ default: m.ExitBoard })))
const OpsDashboard = lazy(() => import('./screens/ops/OpsDashboard').then((m) => ({ default: m.OpsDashboard })))
const TripWatch = lazy(() => import('./screens/trip/TripWatch').then((m) => ({ default: m.TripWatch })))
const Landing = lazy(() => import('./screens/landing/Landing').then((m) => ({ default: m.Landing })))

class ScreenBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="screen-error">
        <strong>This screen hit a problem.</strong>
        <button onClick={() => location.reload()}>Reload</button>
      </div>
    )
  }
}

function Screen() {
  const { name, embed } = useRoute()
  switch (name) {
    case 'rider':
      return (
        <PhoneShell embed={embed} label="Rider · metro ride assistant">
          <RiderApp />
        </PhoneShell>
      )
    case 'driver':
      return (
        <PhoneShell embed={embed} label="Driver · stand check-in">
          <DriverApp />
        </PhoneShell>
      )
    case 'board':
      return <ExitBoard />
    case 'ops':
      return <OpsDashboard />
    case 'trip':
      return <TripWatch />
    default:
      return <Landing />
  }
}

export default function App() {
  const { embed } = useRoute()
  return (
    <ScreenBoundary>
      {!embed && <WakeBanner />}
      <Suspense fallback={<div className="screen-loading" aria-busy="true" />}>
        <Screen />
      </Suspense>
    </ScreenBoundary>
  )
}
