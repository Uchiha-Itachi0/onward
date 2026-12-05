import { useCallback, useRef, useState } from 'react'
import { api } from '../../lib/api'

/** Server limits for a question (see POST /api/ops/:stationId/ask). */
export const QUESTION_MIN = 3
export const QUESTION_MAX = 300

export type AskState =
  | { status: 'idle' }
  | { status: 'loading'; question: string }
  | { status: 'done'; question: string; answer: string }
  | { status: 'error'; question: string; error: string }

export interface AskOps {
  state: AskState
  ask: (question: string) => void
}

const IDLE: AskState = { status: 'idle' }

/** Sends planner questions to Gemini for one station; the newest question wins. */
export function useAskOps(stationId: string): AskOps {
  // State is tagged with its station, so switching stations shows a fresh card with no reset effect.
  const [tagged, setTagged] = useState<{ stationId: string; state: AskState }>({ stationId, state: IDLE })
  const latest = useRef(0)

  const ask = useCallback(
    (raw: string) => {
      const question = raw.trim()
      const id = latest.current + 1
      latest.current = id
      const settle = (state: AskState) => {
        if (latest.current === id) setTagged({ stationId, state })
      }
      if (question.length < QUESTION_MIN) {
        settle({ status: 'error', question, error: `Ask a question of at least ${QUESTION_MIN} characters.` })
        return
      }
      settle({ status: 'loading', question })
      api
        .askOps(stationId, question.slice(0, QUESTION_MAX))
        .then((res) => settle({ status: 'done', question, answer: res.answer }))
        .catch((err: unknown) => settle({ status: 'error', question, error: err instanceof Error ? err.message : 'Gemini could not answer right now.' }))
    },
    [stationId],
  )

  return { state: tagged.stationId === stationId ? tagged.state : IDLE, ask }
}
