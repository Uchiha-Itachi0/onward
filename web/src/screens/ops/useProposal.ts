import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type FeederProposal } from '../../lib/api'

export type ProposalState = { status: 'loading' } | { status: 'done'; proposal: FeederProposal } | { status: 'error'; error: string }

export interface ProposalApi {
  state: ProposalState
  retry: () => void
}

const messageOf = (err: unknown): string => (err instanceof Error ? err.message : 'Could not draft the proposal. Try again.')

/** Drafts the feeder-bus proposal for a station on mount; the newest request wins. */
export function useProposal(stationId: string): ProposalApi {
  const [state, setState] = useState<ProposalState>({ status: 'loading' })
  const latest = useRef(0)

  const fetchProposal = useCallback(() => {
    const id = latest.current + 1
    latest.current = id
    api
      .proposal(stationId)
      .then((proposal) => {
        if (latest.current === id) setState({ status: 'done', proposal })
      })
      .catch((err: unknown) => {
        if (latest.current === id) setState({ status: 'error', error: messageOf(err) })
      })
  }, [stationId])

  // State starts as loading, so the first fetch needs no state reset.
  useEffect(() => {
    fetchProposal()
    return () => {
      latest.current += 1
    }
  }, [fetchProposal])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    fetchProposal()
  }, [fetchProposal])

  return { state, retry }
}
