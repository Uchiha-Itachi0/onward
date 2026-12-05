import { describe, expect, test } from 'vitest'
import { decisionOf, upsertLine, type TranscriptLine } from './liveTranscript'

describe('upsertLine', () => {
  test('starts a new line for the first words', () => {
    expect(upsertLine([], 'dispatch', 'New ride', false)).toEqual([{ id: 1, who: 'dispatch', text: 'New ride', done: false }])
  })

  test('grows the open line of the same speaker without mutating the input', () => {
    const lines: readonly TranscriptLine[] = Object.freeze([{ id: 1, who: 'dispatch', text: 'New', done: false }])
    const next = upsertLine(lines, 'dispatch', 'New ride to Hinjewadi', true)
    expect(next).toEqual([{ id: 1, who: 'dispatch', text: 'New ride to Hinjewadi', done: true }])
    expect(lines[0].text).toBe('New')
  })

  test('starts a new line after a finished turn or a change of speaker', () => {
    const done = upsertLine([], 'dispatch', 'Will you take it?', true)
    const driver = upsertLine(done, 'driver', 'ho', false)
    const again = upsertLine(upsertLine(driver, 'driver', 'ho dada', true), 'dispatch', 'Okay', false)
    expect(again.map((l) => [l.id, l.who, l.text])).toEqual([
      [1, 'dispatch', 'Will you take it?'],
      [2, 'driver', 'ho dada'],
      [3, 'dispatch', 'Okay'],
    ])
  })
})

describe('decisionOf', () => {
  test('maps the server tool names to driver actions', () => {
    expect(decisionOf('accept_ride')).toBe('accept')
    expect(decisionOf('skip_ride')).toBe('decline')
    expect(decisionOf('something_else')).toBeNull()
    expect(decisionOf(undefined)).toBeNull()
  })
})
