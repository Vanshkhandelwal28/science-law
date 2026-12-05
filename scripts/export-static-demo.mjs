#!/usr/bin/env node
// Export the demo content into a JSON snapshot for the *static* build.
//
// Why this exists: GitHub Pages can serve the React app but cannot run the Go
// backend, so the published site has no API. Rather than shipping an empty shell
// that shows "backend not answering" on every screen, we capture the responses
// of the seeded dev stub once and replay them in the browser.
//
// The snapshot is synthetic demo content (the same pack as `make demo-data`),
// and the published site labels it as a demo on every screen. Nothing here is a
// real verification result and nothing is saved.
//
// Usage:
//   node devstub/server.mjs --port 8787 &
//   LEGALEASE_VAULT_PASSPHRASE=demo-locker-1234 node scripts/seed-demo.mjs
//   node scripts/export-static-demo.mjs
//
// Output: web/src/lib/staticDemo/fixtures.json

import { writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const BASE = process.env.STUB_URL ?? 'http://127.0.0.1:8787'
const OUT = resolve(ROOT, 'web/src/lib/staticDemo/fixtures.json')

const ACCOUNTS = {
  admin: ['admin@legalease.local', 'demo-admin-1234'],
  citizen: ['citizen@legalease.local', 'demo-citizen-1234'],
  notary: ['notary@legalease.local', 'demo-notary-1234'],
}

class Session {
  constructor() {
    this.cookie = ''
    this.csrf = ''
    this.user = null
  }

  async call(method, path, body) {
    const headers = { Accept: 'application/json' }
    if (this.cookie) headers.Cookie = this.cookie
    if (this.csrf && method !== 'GET') headers['X-CSRF-Token'] = this.csrf
    let payload
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      payload = JSON.stringify(body)
    }
    const res = await fetch(`${BASE}/api/v1${path}`, { method, headers, body: payload })
    const setCookie = res.headers.getSetCookie?.() ?? []
    if (setCookie.length) this.cookie = setCookie.map((c) => c.split(';')[0]).join('; ')
    const text = await res.text()
    let json = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      /* non-JSON */
    }
    if (!res.ok) {
      const code = json?.error?.code ?? res.status
      throw new Error(`${method} ${path} → ${res.status} ${code}`)
    }
    return json?.data ?? json
  }

  get(path) {
    return this.call('GET', path)
  }

  post(path, body) {
    return this.call('POST', path, body ?? {})
  }
}

async function login(role) {
  const s = new Session()
  const [email, password] = ACCOUNTS[role]
  const out = await s.post('/auth/login', { email, password })
  s.csrf = out.csrf_token ?? ''
  s.user = out.user
  return s
}

async function main() {
  const admin = await login('admin')
  const citizen = await login('citizen')
  const notary = await login('notary')

  const log = (m) => process.stdout.write(`  ${m}\n`)
  log('capturing public content…')

  const meta = await admin.get('/meta')
  const states = await admin.get('/states')
  const services = (await admin.get('/services')).services
  const schemes = (await admin.get('/schemes')).schemes
  const templates = (await admin.get('/templates')).templates
  const vendors = (await admin.get('/vendors')).vendors

  const serviceDetail = {}
  for (const s of services) serviceDetail[s.slug] = await admin.get(`/services/${encodeURIComponent(s.slug)}`)

  const templateDetail = {}
  for (const t of templates) templateDetail[t.slug] = await admin.get(`/templates/${encodeURIComponent(t.slug)}`)

  log('capturing the citizen space…')
  const applications = (await citizen.get('/applications')).applications
  const reminders = (await citizen.get('/reminders')).reminders
  const documents = (await citizen.get('/documents')).documents
  const citizenScans = (await citizen.get('/cyber/scans')).scans
  const integrityRecords = (await citizen.get('/integrity/records')).records
  const quickQuestions = {
    en: (await admin.get('/assistant/quick-questions?lang=en')).questions,
    hi: (await admin.get('/assistant/quick-questions?lang=hi')).questions,
  }

  // The vault is unlocked once so the snapshot contains item metadata; the
  // static demo always starts locked and asks for a passphrase.
  const vaultStatus = await citizen.get('/vault/status')
  await citizen.post('/vault/unlock', { passphrase: 'demo-locker-1234' })
  const vaultItems = (await citizen.get('/vault/items')).items
  const vaultCategories = (await citizen.get('/vault/categories')).categories
  const vaultExpiring = (await citizen.get('/vault/expiring?days=60')).items

  log('capturing one document…')
  let documentDetail = null
  if (documents.length > 0) {
    documentDetail = await citizen.get(`/documents/${documents[0].id}`)
  }

  log('capturing DocTrace and CyberShield…')
  const traceSources = (await citizen.get('/trace/sources')).sources
  const traceWatches = (await citizen.get('/trace/watches')).watches
  const allowlist = await admin.get('/cyber/allowlist')

  log('capturing the provider and admin panels…')
  const providerOverview = await notary.get('/provider/overview')
  const adminOverview = await admin.get('/admin/overview')
  const adminUsers = (await admin.get('/admin/users')).users
  const adminAudit = await admin.get('/admin/audit?limit=50')
  const adminAi = await admin.get('/admin/ai-settings')
  const adminHealth = await admin.get('/admin/health')

  log('sampling live responses (chat, eligibility, scans, report)…')
  const samples = {}

  samples.chat = await citizen.post('/assistant/chat', {
    message: 'What documents do I need for a domicile certificate?',
    lang: 'en',
  })

  samples.eligibility = await citizen.post('/eligibility/evaluate', {
    age: 24,
    gender: 'female',
    category: 'obc',
    education_level: 'graduate',
    annual_family_income: 180000,
    area_type: 'rural',
    is_bpl: false,
    is_student: true,
    is_government_employee: false,
    disability_percent: 0,
    occupation: 'student',
    has_bank_account: true,
    land_hectares: 0,
  })

  samples.scanMessage = await citizen.post('/cyber/scan/message', {
    text: 'Dear customer, your electricity connection will be disconnected today. Pay Rs 1999 on this link immediately: http://raj-kseb-bill-pay.top/verify and share the OTP with our officer.',
  })
  samples.scanUrl = await citizen.post('/cyber/scan/url', {
    url: 'https://sso.rajasthan.gov.in/signin',
  })
  samples.scanWebsite = await citizen.post('/cyber/scan/website', {
    url: 'http://rajasthan-gov-verify.online/login',
  })
  samples.scanQr = await citizen.post('/cyber/scan/qr', {
    payload: 'upi://pay?pa=refund-desk@okaxis&pn=Rajasthan%20Refund&am=2500',
  })

  if (traceWatches.length > 0) {
    const w = traceWatches[0]
    samples.traceCheck = await citizen.post(`/trace/watches/${w.id}/check`, {
      found_url: 'https://example.com/copied-document',
    })
    samples.traceReport = await citizen.post(`/trace/matches/${w.id}/report`, {
      found_url: 'https://example.com/copied-document',
    })
  }

  const fixtures = {
    generated_at: new Date().toISOString(),
    note: 'Synthetic demo content captured from the dev stub. Not official data.',
    meta,
    states,
    services,
    serviceDetail,
    schemes,
    templates,
    templateDetail,
    vendors,
    quickQuestions,
    applications,
    reminders,
    documents,
    documentDetail,
    integrityRecords,
    scans: citizenScans,
    vault: { status: vaultStatus, items: vaultItems, categories: vaultCategories, expiring: vaultExpiring },
    trace: { sources: traceSources, watches: traceWatches },
    allowlist,
    provider: { overview: providerOverview },
    admin: {
      overview: adminOverview,
      users: adminUsers,
      audit: adminAudit,
      aiSettings: adminAi,
      health: adminHealth,
    },
    samples,
  }

  await writeFile(OUT, `${JSON.stringify(fixtures, null, 2)}\n`, 'utf8')
  const kb = Math.round(Buffer.byteLength(JSON.stringify(fixtures)) / 1024)
  log(`wrote ${OUT.replace(`${ROOT}/`, '')} (${kb} kB)`)
}

main().catch((err) => {
  console.error(`\nexport failed: ${err.message}`)
  console.error('Is the dev stub running on :8787 and seeded? See the header of this file.')
  process.exit(1)
})
