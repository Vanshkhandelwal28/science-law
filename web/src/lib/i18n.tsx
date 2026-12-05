import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Lang } from './types'

// Bilingual text is written inline as pick('English', 'हिंदी') rather than in a
// keyed dictionary. It keeps each sentence next to the screen it belongs to, and
// it makes a missing translation impossible: TypeScript needs both arguments.

type I18n = {
  lang: Lang
  setLang: (l: Lang) => void
  toggle: () => void
  /** Choose the string for the current language. */
  pick: (en: string, hi: string) => string
  /** Choose from an API object that has name_en / name_hi style fields. */
  field: (obj: Record<string, any>, key: string) => string
  /** Format an ISO date (or date-time) in the current language. */
  date: (value?: string) => string
  number: (value: number) => string
}

const Ctx = createContext<I18n | null>(null)

const STORAGE_KEY = 'legalease.lang'

function initialLang(): Lang {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored === 'hi' || stored === 'en') return stored
  // Respect the browser, but default to English for a non-Hindi locale.
  return navigator.language.toLowerCase().startsWith('hi') ? 'hi' : 'en'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, lang)
    document.documentElement.lang = lang
  }, [lang])

  const setLang = useCallback((l: Lang) => setLangState(l), [])
  const toggle = useCallback(() => setLangState((l) => (l === 'en' ? 'hi' : 'en')), [])

  const value = useMemo<I18n>(() => {
    const pick = (en: string, hi: string) => (lang === 'hi' ? hi : en)
    return {
      lang,
      setLang,
      toggle,
      pick,
      field: (obj, key) => {
        const v = obj?.[`${key}_${lang}`] ?? obj?.[`${key}_en`] ?? ''
        return typeof v === 'string' ? v : String(v ?? '')
      },
      date: (value) => {
        if (!value) return '—'
        const d = new Date(value.length === 10 ? `${value}T00:00:00` : value)
        if (Number.isNaN(d.getTime())) return value
        return d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      },
      number: (v) => (Number.isFinite(v) ? v.toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN') : '—'),
    }
  }, [lang, setLang, toggle])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useI18n() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>')
  return ctx
}
