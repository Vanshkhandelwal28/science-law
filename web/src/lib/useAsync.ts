import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from './api'

// Every screen needs the same four states: loading, error, empty, loaded.
// This hook exists so no page forgets one of them.

type State<T> = { data: T | null; loading: boolean; error: ApiError | null }

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<State<T>>({ data: null, loading: true, error: null })
  const alive = useRef(true)
  const fnRef = useRef(fn)
  fnRef.current = fn

  const run = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }))
    try {
      const data = await fnRef.current()
      if (alive.current) setState({ data, loading: false, error: null })
    } catch (e) {
      if (!alive.current) return
      const err = e instanceof ApiError ? e : new ApiError(0, { error: { code: 'UNKNOWN', message_en: 'Unexpected error.', message_hi: 'अनपेक्षित त्रुटि।' } })
      setState({ data: null, loading: false, error: err })
    }
  }, [])

  useEffect(() => {
    alive.current = true
    void run()
    return () => {
      alive.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { ...state, reload: run, setData: (d: T) => setState({ data: d, loading: false, error: null }) }
}

// For actions triggered by a button: tracks submitting state and surfaces the
// error next to the button instead of throwing into the console.
export function useSubmit() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  const submit = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setBusy(true)
    setError(null)
    try {
      return await fn()
    } catch (e) {
      const err =
        e instanceof ApiError
          ? e
          : new ApiError(0, { error: { code: 'UNKNOWN', message_en: 'Unexpected error.', message_hi: 'अनपेक्षित त्रुटि।' } })
      setError(err)
      return null
    } finally {
      setBusy(false)
    }
  }, [])

  return { busy, error, submit, clearError: () => setError(null) }
}
