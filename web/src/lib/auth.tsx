import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api, setCsrfToken } from './api'
import type { Lang, User } from './types'

// Who is signed in, and the CSRF token that goes with the session cookie.
// The cookie itself is HttpOnly, so JavaScript cannot read it — which is the
// point. This context only ever holds the public user object.

type LoginInput = { email: string; password: string }
type RegisterInput = { email: string; password: string; display_name: string; locale?: Lang }

type Auth = {
  user: User | null
  ready: boolean
  login: (input: LoginInput) => Promise<User>
  register: (input: RegisterInput) => Promise<User>
  logout: () => Promise<void>
  refresh: () => Promise<void>
  updateProfile: (input: { display_name?: string; locale?: Lang }) => Promise<User>
}

const Ctx = createContext<Auth | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const data = await api.get<{ user: User; csrf_token: string }>('/auth/me')
      setCsrfToken(data.csrf_token)
      setUser(data.user)
    } catch {
      // 401 simply means "not signed in" — not an error worth showing.
      setUser(null)
    } finally {
      setReady(true)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const onUnauthorized = () => setUser(null)
    window.addEventListener('le:unauthorized', onUnauthorized)
    return () => window.removeEventListener('le:unauthorized', onUnauthorized)
  }, [refresh])

  const login = useCallback(async (input: LoginInput) => {
    const data = await api.post<{ user: User; csrf_token: string }>('/auth/login', input)
    setCsrfToken(data.csrf_token)
    setUser(data.user)
    return data.user
  }, [])

  const register = useCallback(async (input: RegisterInput) => {
    const data = await api.post<{ user: User; csrf_token: string }>('/auth/register', {
      ...input,
      locale: input.locale ?? 'en',
    })
    setCsrfToken(data.csrf_token)
    setUser(data.user)
    return data.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } finally {
      setUser(null)
      setCsrfToken('')
    }
  }, [])

  const updateProfile = useCallback(async (input: { display_name?: string; locale?: Lang }) => {
    const data = await api.patch<{ user: User }>('/auth/me', input)
    setUser(data.user)
    return data.user
  }, [])

  const value = useMemo(
    () => ({ user, ready, login, register, logout, refresh, updateProfile }),
    [user, ready, login, register, logout, refresh, updateProfile],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
