/** Anonymous identities kept in localStorage: no login, but a rider can cancel their own ride. */
const RIDER_KEY = 'onward.rider'
const DRIVER_KEY = 'onward.driver'

export interface RiderIdentity {
  id: string
  name: string
}

export function riderIdentity(): RiderIdentity {
  try {
    const raw = localStorage.getItem(RIDER_KEY)
    if (raw) return JSON.parse(raw) as RiderIdentity
  } catch {
    /* corrupted: make a new one */
  }
  const fresh = { id: crypto.randomUUID(), name: 'Rider' }
  localStorage.setItem(RIDER_KEY, JSON.stringify(fresh))
  return fresh
}

export function saveRiderName(name: string): RiderIdentity {
  const next = { ...riderIdentity(), name: name.trim().slice(0, 40) || 'Rider' }
  localStorage.setItem(RIDER_KEY, JSON.stringify(next))
  return next
}

export interface DriverIdentity {
  id: string
  token: string
}

export const loadDriver = (): DriverIdentity | null => {
  try {
    const raw = localStorage.getItem(DRIVER_KEY)
    return raw ? (JSON.parse(raw) as DriverIdentity) : null
  } catch {
    return null
  }
}
export const saveDriver = (d: DriverIdentity | null) => (d ? localStorage.setItem(DRIVER_KEY, JSON.stringify(d)) : localStorage.removeItem(DRIVER_KEY))
