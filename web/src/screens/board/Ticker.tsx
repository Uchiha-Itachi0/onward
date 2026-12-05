import type { BoardView } from '@onward/shared'
import { Icon } from '../../components/Icon'

interface AreaBays {
  label: string
  bays: number[]
}

/** Assigned pools grouped by drop area, in bay order: "Phase 3 North → Bay 1 & 4". */
function areaBays(board: BoardView): AreaBays[] {
  const assigned = board.pools.filter((p) => p.bay !== null).toSorted((a, b) => (a.bay ?? 0) - (b.bay ?? 0))
  return assigned.reduce<AreaBays[]>((acc, pool) => {
    const bay = pool.bay as number
    const found = acc.find((a) => a.label === pool.label)
    return found ? acc.map((a) => (a === found ? { ...a, bays: [...a.bays, bay] } : a)) : [...acc, { label: pool.label, bays: [bay] }]
  }, [])
}

function announcement(board: BoardView): { en: string; mr: string } {
  const next = board.nextTrains[0]
  const groups = areaBays(board)
  const en = [
    next ? `Next metro ${next.at}` : null,
    ...groups.map((g) => `${g.label} → Bay ${g.bays.join(' & ')}`),
    groups.length ? 'Show your pickup code to board' : 'Pre-book a shared auto on Onward before you arrive',
  ]
  const mr = [
    next ? `पुढील मेट्रो ${next.at}` : null,
    ...groups.map((g) => `${g.label} → बे ${g.bays.join(', ')}`),
    groups.length ? 'कोड दाखवून बसा' : 'येण्याआधी Onward वर शेअर रिक्षा बुक करा',
  ]
  return { en: en.filter(Boolean).join(' · '), mr: mr.filter(Boolean).join(' · ') }
}

export function Ticker({ board }: { board: BoardView }) {
  const text = announcement(board)
  return (
    <footer className="b-ticker">
      <span className="b-ticker__icon">
        <Icon name="speaker" size={34} />
      </span>
      <div className="b-ticker__track" aria-live="off">
        <div className="b-ticker__text">
          <span>{text.en}</span>
          <span lang="mr">{text.mr}</span>
        </div>
      </div>
    </footer>
  )
}
