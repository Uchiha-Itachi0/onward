import { useCallback, useEffect, useState } from 'react'
import type { BoardView, ServerEvent } from '@onward/shared'
import { api } from '../../lib/api'
import { useTopic } from '../../lib/live'
import { offsetFromServerNow } from './serverTime'

export interface StationBoard {
  board: BoardView | null
  /** Server clock minus device clock, in ms. Null until the first board arrives. */
  offsetMs: number | null
  error: string | null
}

interface BoardState extends StationBoard {
  stationId: string | null
}

const EMPTY: BoardState = { stationId: null, board: null, offsetMs: null, error: null }

const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : 'Could not load the board.')

/** Live BoardView for one station: one fetch on mount, then WebSocket pushes. */
export function useStationBoard(stationId: string | null): StationBoard {
  const [state, setState] = useState<BoardState>(EMPTY)

  const accept = useCallback((board: BoardView) => {
    setState((prev) => {
      const sameStation = prev.stationId === board.stationId && prev.board !== null
      // A slow fetch must not overwrite a newer push.
      if (sameStation && prev.board && Date.parse(prev.board.now) > Date.parse(board.now)) return prev
      return { stationId: board.stationId, board, offsetMs: offsetFromServerNow(board.now), error: null }
    })
  }, [])

  useEffect(() => {
    if (!stationId) return
    let cancelled = false
    api
      .board(stationId)
      .then((board) => {
        if (!cancelled) accept(board)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setState((prev) => (prev.stationId === stationId ? { ...prev, error: errorMessage(err) } : { ...EMPTY, stationId, error: errorMessage(err) }))
      })
    return () => {
      cancelled = true
    }
  }, [stationId, accept])

  useTopic(stationId ? `station:${stationId}` : null, (e: ServerEvent) => {
    if (e.type === 'board' && e.stationId === stationId) accept(e.board)
  })

  if (state.stationId !== stationId) return { board: null, offsetMs: null, error: null }
  return { board: state.board, offsetMs: state.offsetMs, error: state.error }
}
