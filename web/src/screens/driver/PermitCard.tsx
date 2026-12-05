import { useRef, useState } from 'react'
import type { DriverView } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { api } from '../../lib/api'
import type { DriverIdentity } from '../../lib/identity'
import type { DriverCopy } from './copy'

const MAX_SIDE = 1024
const JPEG_QUALITY = 0.8

/** Shrink a camera photo to a JPEG data URL small enough to send (≤1024px on the long side). */
async function toJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY)
}

/**
 * Driver photographs their auto permit (or RC). Gemini reads it; plain rules decide
 * whether the plate matches and the date is valid. Riders then see "Permit checked".
 */
export function PermitCard({ t, driver, auth, onDriver }: { t: DriverCopy; driver: DriverView; auth: DriverIdentity; onDriver: (d: DriverView) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<{ phase: 'idle' | 'reading' } | { phase: 'failed'; reason: string }>({ phase: 'idle' })

  if (driver.permitChecked) {
    return (
      <div className="d-permit is-ok" role="status">
        <Icon name="check" size={16} stroke={3} />
        <span>{t.permitChecked}</span>
      </div>
    )
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setState({ phase: 'reading' })
    try {
      const { check, driver: fresh } = await api.permit(driver.id, auth.token, await toJpeg(file))
      if (fresh) onDriver(fresh)
      setState(check.checked ? { phase: 'idle' } : { phase: 'failed', reason: check.reason })
    } catch (err) {
      setState({ phase: 'failed', reason: err instanceof Error ? err.message : t.permitFail })
    } finally {
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="d-permit">
      <button className="d-permit__btn" onClick={() => input.current?.click()} disabled={state.phase === 'reading'}>
        <Icon name="camera" size={18} />
        {state.phase === 'reading' ? t.permitReading : t.permitCta}
      </button>
      <small>{state.phase === 'failed' ? `${t.permitFail}: ${state.reason}` : t.permitSub}</small>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
    </div>
  )
}
