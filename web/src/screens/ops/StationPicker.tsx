import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Station } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { OPEN_BY_LINE, linesOf, matchesQuery } from './stations'
import './picker.css'

interface StationPickerProps {
  value: Station
  onChange: (stationId: string) => void
}

interface Option {
  key: string
  station: Station
  lineName: string
  color: string
}

/** Searchable station combobox, grouped by metro line. */
export function StationPicker({ value, onChange }: StationPickerProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const listId = useId()

  const groups = useMemo(
    () =>
      OPEN_BY_LINE.map((g) => ({
        line: g.line,
        options: g.stations
          .filter((s) => matchesQuery(s, query))
          .map<Option>((s) => ({ key: `${g.line.id}:${s.id}`, station: s, lineName: g.line.name, color: g.line.color })),
      })).filter((g) => g.options.length > 0),
    [query],
  )
  const flat = useMemo(() => groups.flatMap((g) => g.options), [groups])

  useEffect(() => {
    if (!open) return
    input.current?.focus()
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const close = () => {
    setOpen(false)
    setQuery('')
    setActive(0)
  }
  const choose = (option: Option | undefined) => {
    if (!option) return
    onChange(option.station.id)
    close()
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(flat.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(flat[active])
    } else if (e.key === 'Escape') {
      close()
    }
  }

  const activeKey = flat[active]?.key
  return (
    <div className="picker" ref={root}>
      <button type="button" className="picker__button" aria-haspopup="listbox" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        <span className="picker__dots" aria-hidden="true">
          {linesOf(value.id).map((l) => (
            <i key={l.id} style={{ background: l.color }} />
          ))}
        </span>
        {value.name}
        <Icon name="arrow-right" size={14} className="picker__chev" />
      </button>
      {open && (
        <div className="picker__pop">
          <input
            ref={input}
            className="picker__search"
            placeholder="Search any open station…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            onKeyDown={onKey}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={activeKey ? `${listId}-${activeKey}` : undefined}
            aria-label="Search stations"
          />
          <div className="picker__list" id={listId} role="listbox" aria-label="Stations">
            {groups.length === 0 && <p className="picker__empty">No open station matches “{query}”</p>}
            {groups.map((g) => (
              <div key={g.line.id} role="group" aria-label={g.line.name}>
                <p className="picker__group" style={{ color: g.line.color }}>
                  {g.line.name}
                </p>
                {g.options.map((o) => (
                  <div
                    key={o.key}
                    id={`${listId}-${o.key}`}
                    role="option"
                    aria-selected={o.station.id === value.id}
                    className={`picker__opt ${o.key === activeKey ? 'is-active' : ''}`}
                    onMouseEnter={() => setActive(flat.indexOf(o))}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(o)}
                  >
                    <i style={{ borderColor: o.color }} />
                    <span>{o.station.name}</span>
                    {o.station.nameMr && <small lang="mr">{o.station.nameMr}</small>}
                    {o.station.id === value.id && <Icon name="check" size={14} />}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
