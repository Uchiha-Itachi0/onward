import { useState } from 'react'
import { PUNE_METRO, findStation, type PlaceCandidate, type TripDirection } from '@onward/shared'
import type { RiderCopy } from './copy'
import { safeHttpUrl } from './format'
import type { PlaceSource } from './useRider'
import { DropMap } from './DropMap'

const PIN_DECIMALS = 4

interface DropProps {
  t: RiderCopy
  /** The station the auto meets: exit station (from metro) or boarding station (to metro). */
  stationId: string | null
  direction: TripDirection
  candidates: PlaceCandidate[]
  placeSource: PlaceSource | null
  busy: boolean
  name: string
  womenOnly: boolean
  onWomenOnly: (on: boolean) => void
  needsHelp: boolean
  onNeedsHelp: (on: boolean) => void
  onRename: (n: string) => void
  onBook: (c: PlaceCandidate) => void
}

/** Pick the drop (from metro) or pickup (to metro) place, then hold a seat. */
export function DropChooser({ t, stationId, direction, candidates, placeSource, busy, name, womenOnly, onWomenOnly, needsHelp, onNeedsHelp, onRename, onBook }: DropProps) {
  const station = stationId ? findStation(PUNE_METRO, stationId)[0]?.station : undefined
  const [selected, setSelected] = useState<number | null>(candidates.length ? 0 : null)
  const [pin, setPin] = useState<[number, number] | null>(null)
  if (!station) return null

  const pinned: PlaceCandidate | null = pin ? { label: t.pinLabel(station.name), detail: `${pin[1].toFixed(PIN_DECIMALS)}, ${pin[0].toFixed(PIN_DECIMALS)}`, lat: pin[1], lng: pin[0], km: 0 } : null
  const choice = pinned && selected === null ? pinned : selected !== null ? candidates[selected] : null
  const select = (i: number) => {
    setSelected(i)
    setPin(null)
  }

  return (
    <div className="drop">
      <div className="drop__map">
        <DropMap
          station={station}
          candidates={candidates}
          selected={selected}
          pin={pin}
          onPin={(p) => {
            setPin(p)
            setSelected(null)
          }}
          onSelect={select}
        />
        <span className="drop__hint">{t.dir[direction].dropPin}</span>
      </div>
      {candidates.length > 0 && (
        <ol className="drop__list">
          {candidates.map((c, i) => {
            const mapsUrl = safeHttpUrl(c.mapsUri)
            return (
              <li key={`${c.lat},${c.lng}`}>
                <button className={selected === i ? 'is-on' : ''} onClick={() => select(i)}>
                  <span className="drop__n">{i + 1}</span>
                  <span className="drop__label">
                    <strong>{c.label}</strong>
                    <small>{c.detail}</small>
                  </span>
                  <span className="drop__km mono">{c.km} km</span>
                </button>
                {mapsUrl && (
                  <a className="drop__maps" href={mapsUrl} target="_blank" rel="noreferrer">
                    {t.openInMaps} ↗
                  </a>
                )}
              </li>
            )
          })}
        </ol>
      )}
      {candidates.length > 0 && placeSource && <PlaceAttribution t={t} source={placeSource} />}
      <OptionToggle on={womenOnly} onChange={onWomenOnly} title={t.womenOnly} help={t.womenOnlyHelp} />
      <OptionToggle tone="help" on={needsHelp} onChange={onNeedsHelp} title={t.needsHelp} help={t.needsHelpHelp} />
      <label className="drop__name">
        <span>{t.yourName}</span>
        <input value={name === 'Rider' ? '' : name} placeholder="Aditi" maxLength={40} onChange={(e) => onRename(e.target.value)} />
      </label>
      <button className="btn btn--primary drop__go" disabled={!choice || busy} onClick={() => choice && onBook(choice)}>
        {busy ? '…' : t.holdSeat}
        {choice && <small>{choice.label}</small>}
      </button>
    </div>
  )
}

/** Google Maps grounding results must show their sources; OSM results carry the ODbL credit. */
function PlaceAttribution({ t, source }: { t: RiderCopy; source: PlaceSource }) {
  if (source.source === 'openstreetmap') {
    return (
      <p className="drop__attrib">
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          {t.osm}
        </a>
      </p>
    )
  }
  const links = source.attributions.flatMap((a) => {
    const href = safeHttpUrl(a.uri)
    return href ? [{ href, title: a.title || href }] : []
  })
  return (
    <p className="drop__attrib">
      <span>{t.fromGoogle}</span>
      {links.map((l) => (
        <a key={l.href} href={l.href} target="_blank" rel="noreferrer">
          {l.title}
        </a>
      ))}
    </p>
  )
}

interface OptionToggleProps {
  on: boolean
  onChange: (on: boolean) => void
  title: string
  help: string
  tone?: 'women' | 'help'
}

/** A switch with a title and a line of help: women-only pools, help boarding. */
function OptionToggle({ on, onChange, title, help, tone = 'women' }: OptionToggleProps) {
  return (
    <label className={`drop__women drop__women--${tone} ${on ? 'is-on' : ''}`}>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className="drop__switch" aria-hidden="true" />
      <span className="drop__women-text">
        <strong>{title}</strong>
        <small>{help}</small>
      </span>
    </label>
  )
}
