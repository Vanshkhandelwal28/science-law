// Shell for the route render check (scripts/route-render-check.mjs).
//
// It mirrors the provider nesting in main.tsx, minus StrictMode and
// BrowserRouter, so every route can be rendered with react-dom/server. That
// catches the class of bug TypeScript cannot: a component that throws while
// rendering because a field is undefined, a context is missing, or a hook is
// called conditionally.
import type { ReactNode } from 'react'
import App from '../src/App'
import { AuthProvider } from '../src/lib/auth'
import { I18nProvider } from '../src/lib/i18n'
import { MetaProvider } from '../src/lib/meta'
import { ToastProvider } from '../src/components/ui'

export function Shell({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <ToastProvider>
        <MetaProvider>
          <AuthProvider>{children}</AuthProvider>
        </MetaProvider>
      </ToastProvider>
    </I18nProvider>
  )
}

export default App
