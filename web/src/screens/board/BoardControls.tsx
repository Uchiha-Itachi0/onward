import { useState } from 'react'
import type { BoardView } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { api, ApiError } from '../../lib/api'
import { bayAnnouncement, generalAnnouncement, poolsAtBay, type AnnounceLang, type Announcement } from './announcements'
import { formatIst } from './serverTime'
import './board-controls.css'

/**
 * Operator controls for the exit board, hidden until the mouse is over the speaker corner
 * (or a control has keyboard focus), so the board itself stays clean for riders.
 */
const LANGS: { id: AnnounceLang; label: string; lang: string }[] = [
  { id: 'mr', label: 'मराठी', lang: 'mr' },
  { id: 'hi', label: 'हिंदी', lang: 'hi' },
  { id: 'en', label: 'English', lang: 'en' },
]
const SKIPS = [1, 5, 15] as const

interface BoardControlsProps {
  board: BoardView | null
  serverNow: number
  autoOn: boolean
  onAutoToggle: () => void
  langs: readonly AnnounceLang[]
  onLangsChange: (langs: AnnounceLang[]) => void
  speaking: boolean
  announce: (items: readonly Announcement[]) => void
  stop: () => void
}

export function BoardControls(props: BoardControlsProps) {
  const { board, serverNow, autoOn, onAutoToggle, langs, onLangsChange, speaking, announce, stop } = props
  const [skipping, setSkipping] = useState<number | null>(null)
  const [note, setNote] = useState<string | null>(null)

  const toggleLang = (id: AnnounceLang) => {
    const next = langs.includes(id) ? langs.filter((l) => l !== id) : [...langs, id]
    if (next.length > 0) onLangsChange(next)
  }

  const announceNow = () => {
    if (!board) return
    const atBay = poolsAtBay(board.pools)
    announce(atBay.length > 0 ? atBay.map(bayAnnouncement) : [generalAnnouncement(board.nextTrains[0]?.at ?? null)])
  }

  const skip = async (minutes: number) => {
    setSkipping(minutes)
    setNote(null)
    try {
      const r = await api.advanceClock(minutes)
      setNote(`Clock now ${formatIst(r.now)}`)
    } catch (err) {
      setNote(err instanceof ApiError ? err.message : 'Could not move the clock.')
    } finally {
      setSkipping(null)
    }
  }

  return (
    <div className={`bc ${speaking ? 'is-speaking' : ''}`}>
      <button type="button" className="bc__handle" aria-label="Board controls" tabIndex={-1}>
        <Icon name="speaker" size={34} />
      </button>
      <div className="bc__panel" role="group" aria-label="Board controls">
        <div className="bc__group">
          <span className="bc__label">Announcements</span>
          <div className="bc__row">
            <button type="button" className={`bc__btn ${autoOn ? 'is-on' : ''}`} aria-pressed={autoOn} onClick={onAutoToggle}>
              {autoOn ? 'Auto: on' : 'Auto: off'}
            </button>
            {speaking ? (
              <button type="button" className="bc__btn bc__btn--stop" onClick={stop}>
                <Icon name="stop" size={18} /> Stop
              </button>
            ) : (
              <button type="button" className="bc__btn bc__btn--go" onClick={announceNow} disabled={!board}>
                <Icon name="speaker" size={20} /> Announce now
              </button>
            )}
          </div>
        </div>
        <div className="bc__group">
          <span className="bc__label">Languages</span>
          <div className="bc__row">
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                lang={l.lang}
                className={`bc__chip ${langs.includes(l.id) ? 'is-on' : ''}`}
                aria-pressed={langs.includes(l.id)}
                onClick={() => toggleLang(l.id)}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
        <div className="bc__group">
          <span className="bc__label">
            Skip time <span className="mono">{formatIst(serverNow)}</span>
          </span>
          <div className="bc__row">
            {SKIPS.map((m) => (
              <button key={m} type="button" className="bc__btn" onClick={() => void skip(m)} disabled={skipping !== null}>
                {skipping === m ? '…' : `+${m} min`}
              </button>
            ))}
          </div>
          {note && (
            <span className="bc__note" role="status">
              {note}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
