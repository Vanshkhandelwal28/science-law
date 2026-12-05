import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './lib/auth'
import { I18nProvider } from './lib/i18n'
import { MetaProvider } from './lib/meta'
import { ToastProvider } from './components/ui'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <ToastProvider>
        <MetaProvider>
          <AuthProvider>
            {/* On GitHub Pages the app is served from /<repo>/, so the router
                needs that prefix. Vite's BASE_URL is "/" everywhere else. */}
            <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || undefined}>
              <App />
            </BrowserRouter>
          </AuthProvider>
        </MetaProvider>
      </ToastProvider>
    </I18nProvider>
  </StrictMode>,
)
