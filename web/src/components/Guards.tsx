import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { Alert, Loading } from './ui'

// Route protection is a convenience, not a security boundary — the Go handlers
// enforce every rule again. These guards only avoid showing a broken screen.

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth()
  const location = useLocation()
  if (!ready) return <Loading />
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />
  return <>{children}</>
}

export function RequireRole({ roles, children }: { roles: string[]; children: ReactNode }) {
  const { user, ready } = useAuth()
  const { pick } = useI18n()
  if (!ready) return <Loading />
  if (!user) return <Navigate to="/login" replace />
  if (!roles.includes(user.role)) {
    return (
      <Alert tone="warning" title={pick('This page is for a different role', 'यह पेज दूसरी भूमिका के लिए है')}>
        <p>
          {pick(
            `Your account role is "${user.role}". Ask an administrator to change it if you need this page.`,
            `आपकी खाता भूमिका "${user.role}" है। यदि यह पेज चाहिए तो एडमिन से भूमिका बदलवाएँ।`,
          )}
        </p>
      </Alert>
    )
  }
  return <>{children}</>
}
