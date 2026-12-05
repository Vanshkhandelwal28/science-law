// The single place that talks to the Go backend.
//
// Two rules that matter:
//  1. Every URL is relative ("/api/v1/..."). The Vite dev server proxies it in
//     development and the Go server serves the SPA in production, so there is
//     never a hard-coded host and never a CORS request.
//  2. The CSRF token lives in memory only. It is fetched from /auth/me after a
//     page load and never written to localStorage.

export const API_BASE = '/api/v1'

let csrfToken = ''

export function setCsrfToken(token: string) {
  csrfToken = token
}

export function getCsrfToken() {
  return csrfToken
}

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

type Options = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  form?: FormData
  signal?: AbortSignal
}

async function request<T>(path: string, opts: Options = {}): Promise<T> {
  const method = opts.method ?? 'GET'
  const headers: Record<string, string> = { Accept: 'application/json' }

  if (method !== 'GET') {
    headers['X-CSRF-Token'] = csrfToken
  }

  let body: BodyInit | undefined
  if (opts.form) {
    body = opts.form // let the browser set the multipart boundary
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(opts.body)
  }

  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body,
      credentials: 'same-origin',
      signal: opts.signal,
    })
  } catch (e) {
    // Network-level failure: the backend is probably not running.
    throw new ApiError(0, {
      error: {
        code: 'NETWORK',
        message_en: 'Cannot reach the local server. Is the backend running on port 8787?',
        message_hi: 'स्थानीय सर्वर से संपर्क नहीं हो रहा। क्या बैकएंड पोर्ट 8787 पर चल रहा है?',
      },
    })
  }

  if (res.status === 204) return undefined as T

  const text = await res.text()
  let payload: any = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = null
    }
  }

  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new CustomEvent('le:unauthorized'))
    throw new ApiError(res.status, payload)
  }

  // Success envelope is { data: ... }. Fall back to the raw body if a handler
  // ever returns something else, so the UI still gets usable data.
  return (payload && 'data' in payload ? payload.data : payload) as T
}

export const api = {
  get: <T,>(path: string, signal?: AbortSignal) => request<T>(path, { signal }),
  post: <T,>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  put: <T,>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  patch: <T,>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  del: <T,>(path: string) => request<T>(path, { method: 'DELETE' }),
  upload: <T,>(path: string, form: FormData, method: 'POST' | 'PUT' = 'POST') =>
    request<T>(path, { method, form }),
  // Binary download (document export, vault file). Uses the same cookie session.
  download: async (path: string): Promise<Blob> => {
    const res = await fetch(`${API_BASE}${path}`, { credentials: 'same-origin' })
    if (!res.ok) {
      const text = await res.text()
      let payload: any = null
      try {
        payload = JSON.parse(text)
      } catch {
        /* not JSON */
      }
      throw new ApiError(res.status, payload)
    }
    return res.blob()
  },
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Give the browser a moment before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
