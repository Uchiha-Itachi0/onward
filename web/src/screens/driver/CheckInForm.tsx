import { useState, type FormEvent } from 'react'
import { DriverCheckInSchema, type DriverCheckInInput } from '@onward/shared'
import { Icon } from '../../components/Icon'
import { DRIVER_COPY, type DriverCopy, type DriverLang } from './copy'
import { StationPicker } from './StationPicker'
import type { CheckInDraft } from './useDriverSession'

type Field = 'name' | 'plate' | 'stationId'
type FieldErrors = Partial<Record<Field, string>>

interface CheckInFormProps {
  t: DriverCopy
  lang: DriverLang
  onLang: (lang: DriverLang) => void
  draft: CheckInDraft
  busy: boolean
  error: string | null
  onSubmit: (input: DriverCheckInInput) => void
}

const FIELDS: readonly Field[] = ['name', 'plate', 'stationId']
const isField = (key: unknown): key is Field => typeof key === 'string' && (FIELDS as readonly string[]).includes(key)

function validate(draft: CheckInDraft, lang: DriverLang, t: DriverCopy): { input: DriverCheckInInput | null; errors: FieldErrors } {
  const result = DriverCheckInSchema.safeParse({ ...draft, lang })
  if (result.success) return { input: result.data, errors: {} }
  const message: Record<Field, string> = { name: t.nameError, plate: t.plateError, stationId: t.stationError }
  const errors = result.error.issues.reduce<FieldErrors>((acc, issue) => {
    const key = issue.path[0]
    return isField(key) && !acc[key] ? { ...acc, [key]: message[key] } : acc
  }, {})
  return { input: null, errors }
}

export function CheckInForm({ t, lang, onLang, draft: initial, busy, error, onSubmit }: CheckInFormProps) {
  const [draft, setDraft] = useState<CheckInDraft>(initial)
  const [errors, setErrors] = useState<FieldErrors>({})

  const update = (field: Field, value: string) => {
    setDraft((d) => ({ ...d, [field]: value }))
    setErrors((e) => ({ ...e, [field]: undefined }))
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const { input, errors: found } = validate(draft, lang, t)
    setErrors(found)
    if (input) onSubmit(input)
  }

  return (
    <form className="d-form" onSubmit={submit} noValidate>
      <h1>{t.checkInTitle}</h1>
      <p className="d-form__sub">{t.checkInSub}</p>

      {error && (
        <p className="d-error" role="alert">
          {error}
        </p>
      )}

      <label className="d-field" htmlFor="d-name">
        <span>{t.name}</span>
        <input
          id="d-name"
          className="d-input"
          autoComplete="name"
          placeholder={t.namePh}
          value={draft.name}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'd-name-err' : undefined}
          onChange={(e) => update('name', e.target.value)}
        />
        {errors.name && <small id="d-name-err" className="d-field__err">{errors.name}</small>}
      </label>

      <label className="d-field" htmlFor="d-plate">
        <span>{t.plate}</span>
        <input
          id="d-plate"
          className="d-input d-input--plate mono"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder={t.platePh}
          value={draft.plate}
          aria-invalid={Boolean(errors.plate)}
          aria-describedby={errors.plate ? 'd-plate-err' : undefined}
          onChange={(e) => update('plate', e.target.value.toUpperCase())}
        />
        {errors.plate && <small id="d-plate-err" className="d-field__err">{errors.plate}</small>}
      </label>

      <div className="d-field">
        <label htmlFor="d-station">{t.station}</label>
        <StationPicker
          id="d-station"
          value={draft.stationId}
          onChange={(id) => update('stationId', id)}
          t={t}
          lang={lang}
          invalid={Boolean(errors.stationId)}
          describedBy={errors.stationId ? 'd-station-err' : undefined}
        />
        {errors.stationId && <small id="d-station-err" className="d-field__err">{errors.stationId}</small>}
      </div>

      <fieldset className="d-field d-field--lang">
        <legend>{t.language}</legend>
        <div className="d-seg">
          {(['en', 'mr'] as const).map((l) => (
            <label key={l} className={l === lang ? 'is-on' : ''}>
              <input type="radio" name="d-lang" value={l} checked={l === lang} onChange={() => onLang(l)} />
              {DRIVER_COPY[l].label}
            </label>
          ))}
        </div>
      </fieldset>

      <button type="submit" className="d-btn d-btn--pink d-form__go" disabled={busy}>
        <Icon name="arrow-right" size={22} />
        {busy ? t.joining : t.join}
      </button>
    </form>
  )
}
