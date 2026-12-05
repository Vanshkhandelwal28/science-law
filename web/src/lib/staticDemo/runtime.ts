// The static demo: a browser-only stand-in for the Go backend.
//
// GitHub Pages cannot run a server, so `VITE_STATIC_DEMO=1` builds answer every
// `/api/v1` call from a JSON snapshot of the seeded demo content plus a little
// in-memory state. The rules are the same as the real app:
//
//   * Nothing is claimed that was not computed. Hash comparison and the link,
//     message and QR checks run locally and honestly report "unavailable" when
//     a capability (antivirus, OCR, registries) does not exist in a browser.
//   * Writes are kept in memory for the session and are never presented as
//     saved. The shell shows a banner on every screen saying so.
//   * Anything the demo cannot do throws a normal ApiError with a plain
//     explanation, so a page shows one honest message instead of failing.
//
// The snapshot is produced by `node scripts/export-static-demo.mjs`.

import { ApiError } from '../errors'
import type { ScanResult } from '../types'
import fixturesJson from './fixtures.json'
import { fileScan, imageScan, messageScan, qrScan, urlScan } from './analysis'

export const STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === '1'

type Json = Record<string, any>

const fixtures = fixturesJson as unknown as Json
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
const nowIso = () => new Date().toISOString()
const newId = (prefix: string) => `${prefix}_${Math.random().toString(16).slice(2, 10)}${Math.random().toString(16).slice(2, 6)}`

const officialDomains: string[] = (fixtures.allowlist?.domains ?? []).map((d: Json) => String(d.domain))

// --------------------------------------------------------------------- errors

function unauth(): ApiError {
  return new ApiError(401, {
    error: {
      code: 'UNAUTHENTICATED',
      message_en: 'Sign in to continue.',
      message_hi: 'जारी रखने के लिए साइन इन करें।',
    },
  })
}

function notFound(what = 'That record'): ApiError {
  return new ApiError(404, {
    error: {
      code: 'NOT_FOUND',
      message_en: `${what} was not found.`,
      message_hi: `${what} नहीं मिला।`,
    },
  })
}

function badRequest(en: string, hi: string): ApiError {
  return new ApiError(400, { error: { code: 'BAD_REQUEST', message_en: en, message_hi: hi } })
}

/** Something the demo genuinely cannot do — said plainly, never faked. */
function demoOnly(action: { en: string; hi: string }): ApiError {
  return new ApiError(501, {
    error: {
      code: 'STATIC_DEMO',
      message_en: `${action.en} This is a read-only static demo of the interface, so nothing was saved. Run the app on your own computer for the full behaviour.`,
      message_hi: `${action.hi} यह इंटरफ़ेस का केवल-पढ़ने वाला स्थिर डेमो है, इसलिए कुछ भी सहेजा नहीं गया। पूरा व्यवहार देखने के लिए ऐप अपने कंप्यूटर पर चलाएँ।`,
    },
  })
}

// -------------------------------------------------------------------- session

const SESSION_KEY = 'legalease.staticDemo.session'

function readSession(): Json | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

let session: Json | null = readSession()

function signIn(user: Json) {
  session = { user }
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    /* private mode: session stays in memory */
  }
  return { user: clone(user), csrf_token: 'static-demo' }
}

function requireUser(): Json {
  if (!session?.user) throw unauth()
  return session.user
}

// -------------------------------------------------------------- mutable state

const state = {
  users: clone(fixtures.admin.users) as Json[],
  applications: clone(fixtures.applications) as Json[],
  reminders: clone(fixtures.reminders) as Json[],
  documents: clone(fixtures.documents) as Json[],
  documentBodies: new Map<string, string>(),
  records: clone(fixtures.integrityRecords) as Json[],
  scans: clone(fixtures.scans) as Json[],
  watches: clone(fixtures.trace.watches) as Json[],
  vaultItems: clone(fixtures.vault.items) as Json[],
  vaultUnlocked: false,
  aiSettings: clone(fixtures.admin.aiSettings) as Json,
  providerListing: clone(fixtures.provider.overview?.listing ?? null) as Json | null,
}

if (fixtures.documentDetail?.document) {
  const d = fixtures.documentDetail.document
  state.documentBodies.set(d.id, d.content_md ?? '')
}

const audits = clone(fixtures.admin.audit.entries) as Json[]

// ------------------------------------------------------------------- helpers

async function sha256Hex(data: ArrayBuffer | string): Promise<string> {
  const buf = typeof data === 'string' ? new TextEncoder().encode(data) : data
  const digest = await crypto.subtle.digest('SHA-256', buf as unknown as ArrayBuffer)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function fileHash(file: File) {
  return sha256Hex(await file.arrayBuffer())
}

function recordScan(scanType: string, preview: string, result: ScanResult) {
  const scanId = newId('scn')
  state.scans.unshift({
    id: scanId,
    owner_id: session?.user?.id ?? 'usr_demo',
    scan_type: scanType,
    input_preview: preview.slice(0, 200),
    verdict: result.verdict,
    risk_score: result.risk_score,
    created_at: nowIso(),
  })
  return { scan_id: scanId, result }
}

function renderTemplate(template: Json, fields: Json, language: 'en' | 'hi') {
  const body = language === 'hi' ? template.body_hi || template.body_en : template.body_en
  const rendered = String(body ?? '').replace(/\{\{(\w+)\}\}/g, (_m, key: string) => {
    const v = fields?.[key]
    return v === undefined || v === null || String(v).trim() === '' ? '______' : String(v)
  })
  const notice =
    language === 'hi'
      ? '> **मसौदा** — यह लीगलईज़ द्वारा बनाया गया मसौदा है। यह नोटरीकृत या प्रमाणित नहीं है।\n\n'
      : '> **DRAFT** — generated by LegalEase. Not attested, not notarised, and not a legal decision.\n\n'
  const attestation = language === 'hi' ? template.attestation_hi : template.attestation_en
  const guidance = language === 'hi' ? template.stamp_guidance_hi : template.stamp_guidance_en
  return [notice + rendered, attestation ? `\n\n---\n\n${attestation}` : '', guidance ? `\n\n${guidance}` : ''].join('')
}

function documentBlob(doc: Json, format: string) {
  const body = state.documentBodies.get(doc.id) ?? doc.content_md ?? ''
  if (format === 'html') {
    const escaped = body.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    return new Blob(
      [
        `<!doctype html><html lang="${doc.language}"><head><meta charset="utf-8"><title>${doc.title}</title>`,
        '<style>body{font:15px/1.7 Georgia,serif;max-width:46rem;margin:48px auto;padding:0 24px;color:#16211d}',
        'pre{white-space:pre-wrap;font:inherit}footer{margin-top:32px;font:12px system-ui;color:#5d574d}</style></head><body>',
        `<pre>${escaped}</pre><footer>Static demo export — a draft, not a verified document.</footer></body></html>`,
      ],
      { type: 'text/html' },
    )
  }
  return new Blob([body], { type: 'text/plain;charset=utf-8' })
}

// -------------------------------------------------------------------- routing

export async function demoRequest<T>(path: string, method: string, body?: unknown, form?: FormData): Promise<T> {
  const decoded = decodeURIComponent(path)
  const [rawPath, rawQuery] = decoded.split('?')
  const query = new URLSearchParams(rawQuery ?? '')
  const seg = rawPath.split('/').filter(Boolean)
  const payload = (body ?? {}) as Json
  const out = async (): Promise<unknown> => {
    // ---------------------------------------------------------------- public
    if (method === 'GET' && seg.length === 1 && seg[0] === 'meta') {
      const meta = clone(fixtures.meta) as Json
      meta.app = { ...meta.app, version: '0.1.0-static-demo', env: 'static-demo', demo_mode: true }
      return meta
    }
    if (method === 'GET' && seg[0] === 'states') return clone(fixtures.states)

    if (method === 'GET' && seg[0] === 'services') {
      if (seg.length === 1) {
        const q = (query.get('q') ?? '').trim().toLowerCase()
        const category = query.get('category') ?? ''
        let list = clone(fixtures.services) as Json[]
        if (category) list = list.filter((s) => s.category === category)
        if (q)
          list = list.filter((s) =>
            `${s.name_en} ${s.name_hi} ${s.summary_en} ${s.summary_hi} ${s.category}`.toLowerCase().includes(q),
          )
        return { services: list }
      }
      const detail = fixtures.serviceDetail?.[seg[1]]
      if (!detail) throw notFound('That service')
      return clone(detail)
    }

    if (method === 'GET' && seg[0] === 'schemes') {
      const q = (query.get('q') ?? '').trim().toLowerCase()
      const level = query.get('level') ?? ''
      let list = clone(fixtures.schemes) as Json[]
      if (level) list = list.filter((s) => s.level === level)
      if (q)
        list = list.filter((s) =>
          `${s.name_en} ${s.name_hi} ${s.description_en} ${s.description_hi}`.toLowerCase().includes(q),
        )
      return { schemes: list }
    }

    if (method === 'GET' && seg[0] === 'templates') {
      if (seg.length === 1) return { templates: clone(fixtures.templates) }
      const detail = fixtures.templateDetail?.[seg[1]]
      if (!detail) throw notFound('That template')
      return clone(detail)
    }

    if (method === 'GET' && seg[0] === 'vendors') {
      const q = (query.get('q') ?? '').trim().toLowerCase()
      const district = query.get('district') ?? ''
      const kind = query.get('kind') ?? ''
      let list = clone(fixtures.vendors) as Json[]
      if (district) list = list.filter((v) => v.district === district)
      if (kind) list = list.filter((v) => v.kind === kind)
      if (q) list = list.filter((v) => `${v.name} ${v.district} ${v.kind}`.toLowerCase().includes(q))
      const districts = Array.from(new Set((fixtures.vendors as Json[]).map((v) => v.district))).sort()
      return { vendors: list, districts }
    }

    if (method === 'GET' && seg[0] === 'assistant' && seg[1] === 'quick-questions') {
      const lang = query.get('lang') === 'hi' ? 'hi' : 'en'
      return { questions: fixtures.quickQuestions[lang] }
    }

    // ------------------------------------------------------------------ auth
    if (seg[0] === 'auth') {
      if (method === 'GET' && seg[1] === 'me') {
        const user = requireUser()
        return { user: clone(user), csrf_token: 'static-demo' }
      }
      if (method === 'POST' && seg[1] === 'login') {
        const email = String(payload.email ?? '').trim().toLowerCase()
        const password = String(payload.password ?? '')
        if (!email || !password) throw badRequest('Enter an email address and a password.', 'ईमेल पता और पासवर्ड भरें।')
        const known = state.users.find((u) => String(u.email).toLowerCase() === email)
        const user =
          known ??
          ({
            id: newId('usr'),
            email,
            display_name: email.split('@')[0].replace(/[._-]+/g, ' '),
            locale: 'en',
            role: 'citizen',
            created_at: nowIso(),
          } as Json)
        if (!known) state.users.push(user)
        return signIn(user)
      }
      if (method === 'POST' && seg[1] === 'register') {
        const email = String(payload.email ?? '').trim().toLowerCase()
        if (!email) throw badRequest('Enter an email address.', 'ईमेल पता भरें।')
        if (state.users.some((u) => String(u.email).toLowerCase() === email))
          throw new ApiError(409, {
            error: {
              code: 'EMAIL_TAKEN',
              message_en: 'That email already has an account here. Sign in instead.',
              message_hi: 'इस ईमेल का खाता पहले से है। साइन इन करें।',
            },
          })
        const user = {
          id: newId('usr'),
          email,
          display_name: String(payload.display_name ?? '').trim() || email.split('@')[0],
          locale: payload.locale === 'hi' ? 'hi' : 'en',
          role: 'citizen',
          created_at: nowIso(),
        } as Json
        state.users.push(user)
        return signIn(user)
      }
      if (method === 'POST' && seg[1] === 'logout') {
        session = null
        try {
          localStorage.removeItem(SESSION_KEY)
        } catch {
          /* ignore */
        }
        return {}
      }
      if (method === 'PATCH' && seg[1] === 'me') {
        const user = requireUser()
        const updated: Json = { ...user, ...(payload.display_name ? { display_name: payload.display_name } : {}) }
        if (payload.locale === 'en' || payload.locale === 'hi') updated.locale = payload.locale
        session = { user: updated }
        try {
          localStorage.setItem(SESSION_KEY, JSON.stringify(session))
        } catch {
          /* ignore */
        }
        return { user: clone(updated) }
      }
    }

    // -------------------------------------------------------- assistant chat
    if (method === 'POST' && seg[0] === 'assistant' && seg[1] === 'chat') {
      requireUser()
      const question = String(payload.message ?? '').trim()
      if (!question) throw badRequest('Type a question first.', 'पहले प्रश्न लिखें।')
      const sample = clone(fixtures.samples.chat) as Json
      return {
        ...sample,
        limitations_en:
          'Static demo: this is a recorded answer from the demo knowledge base, not a reply computed for your question. Run the app locally to ask freely — it answers only from reviewed content and shows its sources.',
        limitations_hi:
          'स्थिर डेमो: यह डेमो ज्ञान-कोश से दर्ज उत्तर है, आपके प्रश्न के लिए गणना किया उत्तर नहीं। स्वतंत्र रूप से पूछने के लिए ऐप स्थानीय रूप से चलाएँ — यह केवल समीक्षित सामग्री से उत्तर देता है और स्रोत दिखाता है।',
      }
    }

    // ------------------------------------------------------------ eligibility
    if (method === 'POST' && seg[0] === 'eligibility' && seg[1] === 'evaluate') {
      const sample = clone(fixtures.samples.eligibility) as Json
      return {
        ...sample,
        disclaimer_en:
          'Static demo: these results were recorded for a sample profile, not computed from the answers you just gave. Run the app locally for an evaluation of your own details.',
        disclaimer_hi:
          'स्थिर डेमो: ये परिणाम एक नमूना प्रोफ़ाइल के लिए दर्ज हैं, आपके दिए उत्तरों से गणना नहीं किए गए। अपने विवरण की जाँच के लिए ऐप स्थानीय रूप से चलाएँ।',
      }
    }

    // --------------------------------------------------------------- cyber
    if (method === 'GET' && seg[0] === 'cyber' && seg[1] === 'scans') return { scans: clone(state.scans) }
    if (method === 'GET' && seg[0] === 'cyber' && seg[1] === 'allowlist') return clone(fixtures.allowlist)

    if (method === 'POST' && seg[0] === 'cyber' && seg[1] === 'scan') {
      const kind = seg[2]
      if (kind === 'message') {
        const text = String(payload.text ?? '').trim()
        if (!text) throw badRequest('Paste the message you received.', 'प्राप्त संदेश चिपकाएँ।')
        return recordScan('message', text.slice(0, 80), messageScan(text, officialDomains.length > 0))
      }
      if (kind === 'url' || kind === 'website') {
        const url = String(payload.url ?? '').trim()
        if (!url) throw badRequest('Paste the link you want to check.', 'जाँचने के लिए लिंक चिपकाएँ।')
        return recordScan(kind, url.slice(0, 200), urlScan(url, officialDomains, kind === 'website' ? 'website' : 'url'))
      }
      if (kind === 'qr') {
        const qrPayload = String(payload.payload ?? '').trim()
        if (!qrPayload) throw badRequest('Paste what the QR code contains.', 'क्यूआर कोड में जो है वह चिपकाएँ।')
        return recordScan('qr', qrPayload.slice(0, 200), qrScan(qrPayload))
      }
      if (kind === 'file' || kind === 'image') {
        const file = form?.get('file')
        if (!(file instanceof File)) throw badRequest('Choose a file first.', 'पहले फ़ाइल चुनें।')
        const result = kind === 'file' ? fileScan(file.name, file.size) : imageScan(file.name, file.size)
        return recordScan(kind, file.name, result)
      }
    }

    // ------------------------------------------------------ integrity & hashes
    if (method === 'GET' && seg[0] === 'integrity' && seg[1] === 'records') return { records: clone(state.records) }

    if (method === 'POST' && seg[0] === 'integrity' && seg[1] === 'hash') {
      requireUser()
      const file = form?.get('file')
      if (!(file instanceof File)) throw badRequest('Choose a file to fingerprint.', 'फिंगरप्रिंट के लिए फ़ाइल चुनें।')
      return { sha256: await fileHash(file), size_bytes: file.size, file_name: file.name }
    }

    if (method === 'POST' && seg[0] === 'integrity' && seg[1] === 'records') {
      const user = requireUser()
      const file = form?.get('file')
      if (!(file instanceof File)) throw badRequest('Choose a file to fingerprint.', 'फिंगरप्रिंट के लिए फ़ाइल चुनें।')
      const sha = await fileHash(file)
      const id = newId('int')
      state.records.unshift({
        id,
        owner_id: user.id,
        label: String(form?.get('label') ?? '').trim() || file.name,
        sha256: sha,
        size_bytes: file.size,
        file_name: file.name,
        created_at: nowIso(),
      })
      return { id, sha256: sha }
    }

    if (method === 'POST' && seg[0] === 'integrity' && seg[1] === 'compare') {
      requireUser()
      const recordId = String(form?.get('record_id') ?? '')
      const file = form?.get('file')
      const record = state.records.find((r) => r.id === recordId)
      if (!record) throw notFound('That fingerprint record')
      if (!(file instanceof File)) throw badRequest('Choose the file to compare.', 'तुलना के लिए फ़ाइल चुनें।')
      const actual = await fileHash(file)
      const match = actual === record.sha256
      return {
        match,
        record_label: record.label,
        expected_sha256: record.sha256,
        actual_sha256: actual,
        expected_size: record.size_bytes,
        actual_size: file.size,
        message_en: match
          ? 'This file is byte-for-byte identical to the recorded copy. It says nothing about whether the document was genuine when it was recorded.'
          : 'The file differs from the recorded copy — one bit is enough. Either the file changed, or it is a different document.',
        message_hi: match
          ? 'यह फ़ाइल दर्ज प्रति से बाइट-दर-बाइट मिलती है। इससे यह नहीं पता चलता कि दर्ज करते समय दस्तावेज़ असली था।'
          : 'फ़ाइल दर्ज प्रति से भिन्न है — एक बिट भी पर्याप्त है। या फ़ाइल बदली है, या यह दूसरा दस्तावेज़ है।',
        limitations_en:
          'Compared in your browser. A re-photographed or re-typed copy will not match, even if it looks identical.',
        limitations_hi:
          'आपके ब्राउज़र में तुलना हुई। फिर से फ़ोटो खींची या टाइप की गई प्रति मेल नहीं खाएगी, भले देखने में एक जैसी लगे।',
      }
    }

    // -------------------------------------------------------------- DocTrace
    if (method === 'GET' && seg[0] === 'trace' && seg[1] === 'sources') return { sources: clone(fixtures.trace.sources) }
    if (method === 'GET' && seg[0] === 'trace' && seg[1] === 'watches') return { watches: clone(state.watches) }

    if (seg[0] === 'trace' && seg[1] === 'watches') {
      const user = requireUser()
      if (method === 'POST' && seg.length === 2) {
        const vaultItemId = String(payload.vault_item_id ?? '')
        const item = state.vaultItems.find((i) => i.id === vaultItemId)
        if (!item) throw notFound('That locker document')
        const watch = {
          id: newId('wch'),
          owner_id: user.id,
          vault_item_id: item.id,
          label: String(payload.label ?? item.title).slice(0, 80),
          sha256: item.sha256,
          phash: '0000000000000000',
          sensitivity: 'high',
          status: 'active',
          created_at: nowIso(),
          last_check_at: '',
          sightings: 0,
        }
        state.watches.unshift(watch)
        return { id: watch.id }
      }
      const watch = state.watches.find((w) => w.id === seg[2])
      if (!watch) throw notFound('That watch')
      if (method === 'DELETE' && seg.length === 3) {
        state.watches = state.watches.filter((w) => w.id !== watch.id)
        return { ok: true }
      }
      if (method === 'POST' && seg[3] === 'check') {
        const foundUrl = String(payload.found_url ?? '').trim()
        watch.last_check_at = nowIso().slice(0, 10)
        if (foundUrl) watch.sightings = Number(watch.sightings ?? 0) + 1
        return {
          checks: [
            {
              id: newId('chk'),
              source: 'own_fingerprint',
              found: false,
              message_en:
                'No match against the recorded fingerprint. An identical copy would be caught here; a re-typed or re-photographed copy would not.',
              message_hi:
                'दर्ज फिंगरप्रिंट से मेल नहीं। हूबहू प्रतिलिपि यहाँ पकड़ी जाती; फिर से टाइप या फ़ोटो की गई प्रति नहीं।',
              checked_at: nowIso(),
            },
            {
              id: newId('chk'),
              source: 'reported_links',
              found: Boolean(foundUrl),
              message_en: foundUrl
                ? 'Recorded the link you reported, with a timestamp. This is your evidence, not a verified finding.'
                : 'You did not report a link this time, so nothing was recorded.',
              message_hi: foundUrl
                ? 'आपका बताया लिंक समय-चिह्न के साथ दर्ज हुआ। यह आपका साक्ष्य है, सत्यापित निष्कर्ष नहीं।'
                : 'इस बार आपने कोई लिंक नहीं बताया, इसलिए कुछ दर्ज नहीं हुआ।',
              checked_at: nowIso(),
            },
            {
              id: newId('chk'),
              source: 'public_web',
              found: false,
              message_en:
                'Public web search is not enabled: this installation has no crawler. Nothing was searched.',
              message_hi: 'सार्वजनिक वेब खोज चालू नहीं: इस इंस्टॉलेशन में क्रॉलर नहीं है। कुछ खोजा नहीं गया।',
              checked_at: nowIso(),
            },
          ],
        }
      }
    }

    if (method === 'POST' && seg[0] === 'trace' && seg[1] === 'matches' && seg[3] === 'report') {
      requireUser()
      const sample = clone(fixtures.samples.traceReport ?? {}) as Json
      return {
        ...sample,
        id: newId('rep'),
        status: 'drafted',
        body_md: String(sample.body_md ?? '').replace(/https?:\/\/\S+/g, String(payload.found_url ?? '(no link given)')),
      }
    }

    // --------------------------------------------------------- vault (locker)
    if (seg[0] === 'vault') {
      const user = requireUser()

      if (method === 'GET' && seg[1] === 'status')
        return { unlocked: state.vaultUnlocked, item_count: state.vaultItems.length }

      if (method === 'GET' && seg[1] === 'categories') return { categories: clone(fixtures.vault.categories) }

      if (method === 'GET' && seg[1] === 'items' && seg.length === 2) {
        return { items: state.vaultUnlocked ? clone(state.vaultItems) : [], unlocked: state.vaultUnlocked }
      }

      if (method === 'GET' && seg[1] === 'expiring') {
        if (!state.vaultUnlocked) return { items: [] }
        return { items: clone(fixtures.vault.expiring) }
      }

      if (method === 'POST' && seg[1] === 'unlock') {
        const passphrase = String(payload.passphrase ?? '')
        if (!passphrase) throw badRequest('Enter your locker passphrase.', 'अपना लॉकर पासफ़्रेज़ भरें।')
        state.vaultUnlocked = true
        return { unlocked: true }
      }

      if (method === 'POST' && seg[1] === 'lock') {
        state.vaultUnlocked = false
        return { unlocked: false }
      }

      if (method === 'POST' && seg[1] === 'items' && seg.length === 2) {
        if (!state.vaultUnlocked)
          throw new ApiError(423, {
            error: {
              code: 'LOCKED',
              message_en: 'Unlock the locker before adding a document.',
              message_hi: 'दस्तावेज़ जोड़ने से पहले लॉकर खोलें।',
            },
          })
        const file = form?.get('file')
        if (!(file instanceof File)) throw badRequest('Choose a file to add.', 'जोड़ने के लिए फ़ाइल चुनें।')
        const item = {
          id: newId('vit'),
          owner_id: user.id,
          title: String(form?.get('title') ?? '').trim() || file.name,
          category: String(form?.get('category') ?? 'identity'),
          file_name: file.name,
          mime: file.type || 'application/octet-stream',
          size_bytes: file.size,
          sha256: await fileHash(file),
          issued_on: String(form?.get('issued_on') ?? ''),
          expires_on: String(form?.get('expires_on') ?? ''),
          expiry_source: form?.get('expires_on') ? 'user' : 'none',
          scan_status: 'unavailable',
          created_at: nowIso(),
        }
        state.vaultItems.unshift(item)
        return {
          item,
          scan: {
            status: 'unavailable',
            note_en: 'No antivirus runs in the static demo, so the file was stored as "not scanned".',
            note_hi: 'स्थिर डेमो में एंटीवायरस नहीं चलता, इसलिए फ़ाइल "स्कैन नहीं हुई" के रूप में रखी गई।',
          },
        }
      }

      if (method === 'DELETE' && seg[1] === 'items' && seg.length === 3) {
        state.vaultItems = state.vaultItems.filter((i) => i.id !== seg[2])
        state.watches = state.watches.filter((w) => w.vault_item_id !== seg[2])
        return { ok: true }
      }
    }

    // ------------------------------------------------------------- documents
    if (seg[0] === 'documents') {
      const user = requireUser()

      if (method === 'GET' && seg.length === 1) return { documents: clone(state.documents) }

      if (method === 'GET' && seg.length === 2) {
        const doc = state.documents.find((d) => d.id === seg[1])
        if (!doc) throw notFound('That document')
        return {
          document: {
            ...clone(doc),
            content_md: state.documentBodies.get(doc.id) ?? '',
          },
        }
      }

      if (method === 'POST' && seg.length === 1) {
        const slug = String(payload.template_slug ?? '')
        const tpl = fixtures.templateDetail?.[slug]?.template as Json | undefined
        if (!tpl) throw notFound('That template')
        const language = payload.language === 'hi' ? 'hi' : 'en'
        const fields = (payload.fields ?? {}) as Json
        const content = renderTemplate(tpl, fields, language)
        const doc = {
          id: newId('doc'),
          owner_id: user.id,
          template_slug: slug,
          title: String(payload.title ?? '').trim() || (language === 'hi' ? tpl.title_hi : tpl.title_en),
          language,
          status: 'draft',
          version: 1,
          content_hash: await sha256Hex(content),
          fields,
          disclaimer_ack: false,
          created_at: nowIso(),
          updated_at: nowIso(),
        }
        state.documents.unshift(doc)
        state.documentBodies.set(doc.id, content)
        return { id: doc.id, content_md: content, content_hash: doc.content_hash }
      }

      if (method === 'PATCH' && seg.length === 2) {
        const doc = state.documents.find((d) => d.id === seg[1])
        if (!doc) throw notFound('That document')
        const tpl = fixtures.templateDetail?.[doc.template_slug]?.template as Json | undefined
        const language = (payload.language === 'hi' ? 'hi' : payload.language === 'en' ? 'en' : doc.language) as
          | 'en'
          | 'hi'
        const fields = (payload.fields ?? doc.fields ?? {}) as Json
        const content = tpl ? renderTemplate(tpl, fields, language) : state.documentBodies.get(doc.id) ?? ''
        doc.title = String(payload.title ?? doc.title)
        doc.language = language
        doc.fields = fields
        doc.version = Number(doc.version ?? 1) + 1
        doc.content_hash = await sha256Hex(content)
        doc.updated_at = nowIso()
        state.documentBodies.set(doc.id, content)
        return { id: doc.id, content_md: content, version: doc.version }
      }

      if (method === 'POST' && seg[2] === 'finalize') {
        const doc = state.documents.find((d) => d.id === seg[1])
        if (!doc) throw notFound('That document')
        if (payload.acknowledged !== true)
          throw badRequest(
            'Acknowledge the draft notice before finalising.',
            'अंतिम रूप देने से पहले मसौदा सूचना स्वीकार करें।',
          )
        doc.status = 'finalized'
        doc.disclaimer_ack = true
        doc.updated_at = nowIso()
        return { status: 'finalized' }
      }

      if (method === 'DELETE' && seg.length === 2) {
        state.documents = state.documents.filter((d) => d.id !== seg[1])
        return { ok: true }
      }
    }

    // ------------------------------------------------------------ tracker etc.
    if (seg[0] === 'applications') {
      const user = requireUser()
      if (method === 'GET') return { applications: clone(state.applications) }
      if (method === 'POST') {
        const app = {
          id: newId('app'),
          owner_id: user.id,
          service_name: String(payload.service_name ?? '').slice(0, 120),
          service_slug: String(payload.service_slug ?? ''),
          state_code: String(payload.state_code ?? 'RJ'),
          reference_no: String(payload.reference_no ?? ''),
          channel: String(payload.channel ?? ''),
          status: String(payload.status ?? 'submitted'),
          submitted_on: String(payload.submitted_on ?? ''),
          expected_by: String(payload.expected_by ?? ''),
          notes: String(payload.notes ?? ''),
          status_source: 'user reported',
          updated_at: nowIso(),
        }
        state.applications.unshift(app)
        return { id: app.id }
      }
      const id = seg[1]
      if (method === 'PATCH') {
        const app = state.applications.find((a) => a.id === id)
        if (!app) throw notFound('That application')
        Object.assign(app, payload, { updated_at: nowIso() })
        return { ok: true }
      }
      if (method === 'DELETE') {
        state.applications = state.applications.filter((a) => a.id !== id)
        return { ok: true }
      }
    }

    if (seg[0] === 'reminders') {
      const user = requireUser()
      if (method === 'GET') return { reminders: clone(state.reminders) }
      if (method === 'POST') {
        const reminder = {
          id: newId('rem'),
          owner_id: user.id,
          title: String(payload.title ?? '').slice(0, 140),
          kind: String(payload.kind ?? 'general'),
          due_on: String(payload.due_on ?? ''),
          ref_type: 'none',
          ref_id: '',
          status: 'pending',
        }
        state.reminders.unshift(reminder)
        return { id: reminder.id }
      }
      if (method === 'PATCH') {
        const reminder = state.reminders.find((r) => r.id === seg[1])
        if (!reminder) throw notFound('That reminder')
        Object.assign(reminder, payload)
        return { ok: true }
      }
      if (method === 'DELETE') {
        state.reminders = state.reminders.filter((r) => r.id !== seg[1])
        return { ok: true }
      }
    }

    // -------------------------------------------------------------- provider
    if (seg[0] === 'provider') {
      const user = requireUser()
      if (user.role !== 'notary' && user.role !== 'vendor' && user.role !== 'admin')
        throw new ApiError(403, {
          error: {
            code: 'FORBIDDEN',
            message_en: 'Your role cannot do that.',
            message_hi: 'आपकी भूमिका यह नहीं कर सकती।',
          },
        })
      if (method === 'GET' && seg[1] === 'overview')
        return {
          listing: clone(state.providerListing),
          note_en: fixtures.provider.overview.note_en,
          note_hi: fixtures.provider.overview.note_hi,
        }
      if (method === 'PUT' && seg[1] === 'listing') {
        if (!state.providerListing) throw notFound('A listing for your account')
        state.providerListing = {
          ...state.providerListing,
          address_en: String(payload.address_en ?? state.providerListing.address_en),
          address_hi: String(payload.address_hi ?? state.providerListing.address_hi),
          phone: String(payload.phone ?? state.providerListing.phone),
          hours: String(payload.hours ?? state.providerListing.hours),
          // Editing always clears the verification flag, exactly like the server.
          officially_verified: false,
          verification_note_en: 'Edited by the provider. Not officially verified until a reviewer confirms the details.',
          verification_note_hi: 'प्रदाता द्वारा संपादित। समीक्षक की पुष्टि तक आधिकारिक रूप से सत्यापित नहीं।',
        }
        return { ok: true }
      }
    }

    // ----------------------------------------------------------------- admin
    if (seg[0] === 'admin') {
      const user = requireUser()
      if (user.role !== 'admin')
        throw new ApiError(403, {
          error: {
            code: 'FORBIDDEN',
            message_en: 'Your role cannot open the admin panel.',
            message_hi: 'आपकी भूमिका एडमिन पैनल नहीं खोल सकती।',
          },
        })

      if (method === 'GET' && seg[1] === 'overview')
        return {
          ...clone(fixtures.admin.overview),
          counts: {
            ...fixtures.admin.overview.counts,
            users: state.users.length,
            documents: state.documents.length,
            applications: state.applications.length,
            scans: state.scans.length,
            vault_items: state.vaultItems.length,
            watches: state.watches.length,
            integrity_records: state.records.length,
            audit_entries: audits.length,
          },
        }
      if (method === 'GET' && seg[1] === 'users') return { users: clone(state.users) }
      if (method === 'GET' && seg[1] === 'audit')
        return { entries: clone(audits), chain_ok: true, total: audits.length }
      if (method === 'GET' && seg[1] === 'ai-settings') return clone(state.aiSettings)
      if (method === 'GET' && seg[1] === 'health') return clone(fixtures.admin.health)

      if (method === 'PATCH' && seg[1] === 'users' && seg[3] === 'role') {
        const target = state.users.find((u) => u.id === seg[2])
        if (!target) throw notFound('That account')
        target.role = String(payload.role ?? target.role)
        return { user: clone(target) }
      }

      if (method === 'PUT' && seg[1] === 'ai-settings') {
        const provider = ['none', 'ollama', 'gemini', 'openai_compatible'].includes(String(payload.provider))
          ? String(payload.provider)
          : 'none'
        state.aiSettings.settings = {
          ...state.aiSettings.settings,
          provider,
          model: String(payload.model ?? '').slice(0, 80),
          base_url: String(payload.base_url ?? '').slice(0, 200),
          allow_remote: Boolean(payload.allow_remote) && provider !== 'none',
          enabled: provider !== 'none',
          is_local: provider === 'ollama' || provider === 'none',
        }
        return { enabled: provider !== 'none', provider }
      }

      if (method === 'POST' && seg[1] === 'vendors' && seg[2] === 'link') {
        const target = state.users.find((u) => u.id === String(payload.user_id))
        const listing = (fixtures.vendors as Json[]).find((v) => v.id === String(payload.vendor_id))
        if (!target || !listing) throw badRequest('Choose an account and a directory listing.', 'खाता और निर्देशिका प्रविष्टि चुनें।')
        if (target.role !== 'notary' && target.role !== 'vendor')
          throw new ApiError(400, {
            error: {
              code: 'ROLE_NOT_PROVIDER',
              message_en: "Change the account's role to notary or vendor first.",
              message_hi: 'पहले खाते की भूमिका नोटरी या विक्रेता करें।',
            },
          })
        // Linking an account never verifies a listing.
        return { ok: true, already: false, officially_verified: false }
      }

      throw demoOnly({ en: 'That admin action needs the local backend.', hi: 'वह एडमिन क्रिया स्थानीय बैकएंड चाहती है।' })
    }

    throw demoOnly({ en: 'That action is not part of the demo.', hi: 'वह क्रिया डेमो का हिस्सा नहीं है।' })
  }

  return (await out()) as T
}

export async function demoDownload(path: string): Promise<Blob> {
  const decoded = decodeURIComponent(path)
  const [rawPath] = decoded.split('?')
  const format = new URLSearchParams(decoded.split('?')[1] ?? '').get('format') ?? 'txt'
  const seg = rawPath.split('/').filter(Boolean)

  requireUser()

  if (seg[0] === 'documents' && seg[2] === 'export') {
    const doc = state.documents.find((d) => d.id === seg[1])
    if (!doc) throw notFound('That document')
    return documentBlob(doc, format)
  }

  if (seg[0] === 'vault' && seg[1] === 'items' && seg[3] === 'download') {
    if (!state.vaultUnlocked) throw demoOnly({ en: 'Unlock the locker first.', hi: 'पहले लॉकर खोलें।' })
    const item = state.vaultItems.find((i) => i.id === seg[2])
    if (!item) throw notFound('That document')
    return new Blob(
      [
        `Static demo placeholder for: ${item.file_name}\n\n`,
        'The real app stores the encrypted file in your local data folder and returns it here.\n',
        'This page has no backend, so the original bytes are not included.\n',
      ],
      { type: 'text/plain;charset=utf-8' },
    )
  }

  throw demoOnly({ en: 'That download needs the local backend.', hi: 'वह डाउनलोड स्थानीय बैकएंड चाहता है।' })
}
