import { useId, useState, type KeyboardEvent } from 'react'
import type { Station } from '@onward/shared'
import { OPEN_STATIONS, stationById } from '../board/stations'
import type { DriverCopy, DriverLang } from './copy'

const MAX_MATCHES = 6

interface StationPickerProps {
  id: string
  value: string
  onChange: (stationId: string) => void
  t: DriverCopy
  lang: DriverLang
  invalid: boolean
  describedBy?: string
}

const matches = (station: Station, query: string): boolean => {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return station.name.toLowerCase().includes(q) || station.id.includes(q) || (station.nameMr ?? '').includes(query.trim())
}

const displayName = (station: Station | null, lang: DriverLang): string =>
  station ? (lang === 'mr' && station.nameMr ? `${station.nameMr} · ${station.name}` : station.name) : ''

/** Searchable select of open metro stations (a small ARIA combobox). */
export function StationPicker({ id, value, onChange, t, lang, invalid, describedBy }: StationPickerProps) {
  const listId = useId()
  const [query, setQuery] = useState<string | null>(null)
  const [active, setActive] = useState(0)
  const open = query !== null
  const options = open ? OPEN_STATIONS.filter((s) => matches(s, query)).slice(0, MAX_MATCHES) : []

  const choose = (station: Station) => {
    onChange(station.id)
    setQuery(null)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return setQuery('')
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => (options.length ? (i + step + options.length) % options.length : 0))
    } else if (e.key === 'Enter' && open) {
      e.preventDefault()
      const pick = options[active]
      if (pick) choose(pick)
    } else if (e.key === 'Escape') {
      setQuery(null)
    }
  }

  return (
    <div className="d-picker">
      <input
        id={id}
        className="d-input"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        aria-activedescendant={open && options[active] ? `${listId}-${options[active].id}` : undefined}
        autoComplete="off"
        placeholder={t.stationPh}
        value={open ? query : displayName(stationById(value), lang)}
        onFocus={() => {
          setQuery('')
          setActive(0)
        }}
        onBlur={() => setQuery(null)}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul className="d-picker__list" id={listId} role="listbox">
          {options.length === 0 && <li className="d-picker__none">{t.noStations}</li>}
          {options.map((s, i) => (
            <li
              key={s.id}
              id={`${listId}-${s.id}`}
              role="option"
              aria-selected={s.id === value}
              className={i === active ? 'is-active' : ''}
              // mousedown, not click: it fires before the input's blur closes the list.
              onMouseDown={(e) => {
                e.preventDefault()
                choose(s)
              }}
            >
              <span>{s.name}</span>
              {s.nameMr && <small lang="mr">{s.nameMr}</small>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
