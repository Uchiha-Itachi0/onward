import type { PermitCheck } from '@onward/shared'

/** What Gemini read off the driver's photo. */
export interface PermitRead {
  documentType: PermitCheck['documentType']
  plate: string
  validUntil: string
  readable: boolean
}

/** "MH 12 AB 1234", "mh12ab1234" and "MH-12-AB-1234" are the same plate. */
export const normalisePlate = (plate: string): string => plate.toUpperCase().replace(/[^A-Z0-9]/g, '')

/**
 * Plain rules on top of what Gemini read: the photo must be a permit, RC or plate,
 * show the plate the driver checked in with, and not be past its validity date.
 */
export function judgePermit(read: PermitRead, driverPlate: string, today: string): PermitCheck {
  const plateRead = read.plate.trim() ? read.plate.trim().toUpperCase() : null
  const validUntil = /^\d{4}-\d{2}-\d{2}$/.test(read.validUntil) ? read.validUntil : null
  const base = { documentType: read.documentType, plateRead, validUntil }
  if (!read.readable || read.documentType === 'other') return { ...base, checked: false, reason: 'That photo is not a permit, RC or number plate we can read. Try again in good light.' }
  if (!plateRead) return { ...base, checked: false, reason: 'The plate number is not readable in the photo. Try again closer.' }
  if (normalisePlate(plateRead) !== normalisePlate(driverPlate)) return { ...base, checked: false, reason: `The photo shows ${plateRead}, but you checked in as ${driverPlate}.` }
  if (validUntil && validUntil < today) return { ...base, checked: false, reason: `This document expired on ${validUntil}.` }
  return { ...base, checked: true, reason: validUntil ? `Plate matches. Valid until ${validUntil}.` : 'Plate matches.' }
}
