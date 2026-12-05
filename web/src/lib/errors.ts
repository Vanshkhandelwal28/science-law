// The error type every screen already knows how to render.
//
// It lives in its own module so the static-demo layer can throw the same class
// without importing `api.ts` (which imports the demo layer). `api.ts` re-exports
// it, so existing `import { ApiError } from '../lib/api'` keeps working.

export class ApiError extends Error {
  status: number
  code: string
  messageEn: string
  messageHi: string
  details?: string
  requestId?: string

  constructor(status: number, payload: any) {
    const err = payload?.error ?? {}
    super(err.message_en || `Request failed (${status})`)
    this.name = 'ApiError'
    this.status = status
    this.code = err.code || 'UNKNOWN'
    this.messageEn = err.message_en || 'Something went wrong.'
    this.messageHi = err.message_hi || 'कुछ गड़बड़ हुई।'
    this.details = err.details
    this.requestId = err.request_id
  }

  // The message a citizen should read in their chosen language.
  text(lang: 'en' | 'hi') {
    const base = lang === 'hi' ? this.messageHi : this.messageEn
    return this.details ? `${base} (${this.details})` : base
  }
}
