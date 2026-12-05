import { useMemo, useState } from 'react'
import { PUNE_METRO, type Lang, type Station } from '@onward/shared'
import { Icon } from '../../../components/Icon'
import type { RiderCopy } from '../copy'
import type { Trip } from '../useRider'
import { MetroMap } from './MetroMap'
import './metro.css'

interface Props {
  t: RiderCopy
  lang: Lang
  trip: Trip
  onDone: (trip: Trip) => void
  onClose: () => void
}

/** Full-screen sheet: the network map plus a searchable list, for picking From and To. */
export function MetroPicker({ t, lang, trip, onDone, onClose }: Props) {
  const [draft, setDraft] = useState<Trip>(trip)
  const [field, setField] = useState<'from' | 'to'>(trip.from ? 'to' : 'from')
  const [query, setQuery] = useState('')

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return PUNE_METRO.lines.flatMap((line) =>
      line.stations
        .filter((s) => !q || s.name.toLowerCase().includes(q) || (s.nameMr ?? '').includes(q))
        .map((s) => ({ line, station: s })),
    )
  }, [query])

  const pick = (s: Station) => {
    const next = { ...draft, [field]: s.id }
    if (next.from && next.from === next.to) return
    setDraft(next)
    setQuery('')
    if (field === 'from' && !next.to) setField('to')
    if (next.from && next.to) onDone(next)
  }

  const label = (id: string | null) => {
    const s = PUNE_METRO.lines.flatMap((l) => l.stations).find((x) => x.id === id)
    if (!s) return t.chooseStation
    return lang === 'en' || !s.nameMr ? s.name : s.nameMr
  }

  return (
    <div className="mp" role="dialog" aria-label={t.chooseStation}>
      <header className="mp__head">
        <button className="mp__close" onClick={onClose} aria-label="Close">
          <Icon name="x" size={20} />
        </button>
        <strong>Pune Metro</strong>
        <span className="mp__legend">
          {PUNE_METRO.lines.map((l) => (
            <span key={l.id}>
              <i style={{ background: l.color }} />
              {l.name.replace(' Line', '')}
            </span>
          ))}
        </span>
      </header>

      <div className="mp__fields">
        {(['from', 'to'] as const).map((f) => (
          <button key={f} className={`mp__field ${field === f ? 'is-on' : ''}`} onClick={() => setField(f)}>
            <span>{f === 'from' ? t.from : t.to}</span>
            <strong>{label(draft[f])}</strong>
          </button>
        ))}
        <button className="mp__swap" onClick={() => setDraft({ from: draft.to, to: draft.from })} aria-label="Swap">
          <Icon name="arrow-right" size={16} />
        </button>
      </div>

      <div className="mp__map">
        <MetroMap from={draft.from} to={draft.to} onPick={pick} />
      </div>

      <div className="mp__search">
        <Icon name="pin" size={16} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.searchStation} aria-label={t.searchStation} />
      </div>
      <ul className="mp__list">
        {rows.map(({ line, station }) => (
          <li key={`${line.id}-${station.id}`}>
            <button disabled={!station.open} onClick={() => pick(station)} className={draft[field] === station.id ? 'is-on' : ''}>
              <i style={{ background: line.color }} />
              <span className="mp__name">
                {station.name}
                {station.nameMr && <small lang="mr">{station.nameMr}</small>}
              </span>
              {!station.open && <span className="mp__closed">{t.closed}</span>}
              {station.interchange.length > 0 && <span className="mp__x">⇄</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
