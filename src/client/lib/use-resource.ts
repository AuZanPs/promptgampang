import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, isAbortError } from './api'

export type ResourceState<T> =
  | { status: 'idle'; data: undefined; error: null }
  | { status: 'loading'; data: T | undefined; error: null }
  | { status: 'success'; data: T; error: null }
  | { status: 'error'; data: T | undefined; error: ApiError }

export type Resource<T> = ResourceState<T> & { reload: () => void }

const IDLE = { status: 'idle', data: undefined, error: null } as const

/**
 * Loads data for a key, cancelling the previous request when the key
 * changes. A null key means "not yet": nothing loads. Data from the last
 * key stays available while the next one loads, so lists can dim rather
 * than flash.
 */
export function useResource<T>(
  key: string | null,
  load: (signal: AbortSignal) => Promise<T>,
): Resource<T> {
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
  })

  const [state, setState] = useState<ResourceState<T>>(
    key === null ? IDLE : { status: 'loading', data: undefined, error: null },
  )
  const [attempt, setAttempt] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt is a counter; bumping it re-runs the load for the same key
  useEffect(() => {
    if (key === null) {
      setState(IDLE)
      return
    }
    const controller = new AbortController()
    setState((prev) => ({ status: 'loading', data: prev.data, error: null }))
    loadRef.current(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) {
          setState({ status: 'success', data, error: null })
        }
      },
      (err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return
        const error =
          err instanceof ApiError ? err : new ApiError(0, 'network_error')
        setState((prev) => ({ status: 'error', data: prev.data, error }))
      },
    )
    return () => controller.abort()
  }, [key, attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  return { ...state, reload }
}
