import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from './api'
import type { Meta } from './types'

// /meta tells the UI what this installation can actually do. Every capability
// banner reads from here, so the app never claims OCR, antivirus or AI is
// present when it is not.

const Ctx = createContext<{ meta: Meta | null; failed: boolean; reload: () => void }>({
  meta: null,
  failed: false,
  reload: () => {},
})

export function MetaProvider({ children }: { children: ReactNode }) {
  const [meta, setMeta] = useState<Meta | null>(null)
  const [failed, setFailed] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    api
      .get<Meta>('/meta')
      .then((m) => {
        if (alive) {
          setMeta(m)
          setFailed(false)
        }
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [tick])

  return <Ctx.Provider value={{ meta, failed, reload: () => setTick((t) => t + 1) }}>{children}</Ctx.Provider>
}

export function useMeta() {
  return useContext(Ctx)
}
