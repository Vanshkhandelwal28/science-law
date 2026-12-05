#!/usr/bin/env node
// Fill a fresh installation with synthetic demo data — through the public API.
//
// WHY A SCRIPT AND NOT A SEED IN THE DATABASE:
//   * It goes through the same routes a citizen uses, so it proves the API works
//     end to end (CSRF, roles, validation) instead of quietly writing rows that
//     a handler would have rejected.
//   * It runs identically against the Go backend and the dev stub.
//   * It is idempotent: run it twice and it reports "present" instead of making
//     duplicates, so you can run it five minutes before an exhibition.
//
// What it creates (all synthetic, no real people):
//   accounts   citizen, notary, vendor (roles set by the admin), demo passwords
//   citizen    1 draft document, 1 tracked application, 1 reminder,
//              1 locker item (+ integrity record + DocTrace watch),
//              2 scan results for the history panel
//   providers  a directory listing linked to the notary and to the vendor
//
// Run:   node scripts/seed-demo.mjs            (uses http://127.0.0.1:8787)
//        LEGALEASE_URL=http://127.0.0.1:8787 node scripts/seed-demo.mjs
//
// Env:
//   LEGALEASE_DEMO_EMAIL / LEGALEASE_DEMO_PASSWORD   admin account
//   LEGALEASE_VAULT_PASSPHRASE                       needed to put a file in the
//                                                    locker; skip with a warning if absent

// Read the same .env the server reads, so `make demo-data` picks up the demo
// credentials and vault passphrase without the operator exporting anything.
// Values already in the environment win, exactly like the Go loader.
import { readFileSync } from 'node:fs'

function loadDotEnv() {
  const paths = process.env.LEGALEASE_ENV_FILE ? [process.env.LEGALEASE_ENV_FILE] : ['.env', '../.env']
  for (const path of paths) {
    let text
    try {
      text = readFileSync(path, 'utf8')
    } catch {
      continue
    }
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim().replace(/^export\s+/, '')
      if (!line || line.startsWith('#')) continue
      const eq = line.indexOf('=')
      if (eq <= 0) continue
      const key = line.slice(0, eq).trim()
      let value = line.slice(eq + 1).trim()
      if (value.length >= 2 && /^".*"$|^'.*'$/.test(value)) value = value.slice(1, -1)
      if (process.env[key] === undefined || process.env[key] === '') process.env[key] = value
    }
    return
  }
}

loadDotEnv()

const BASE = (process.env.LEGALEASE_URL ?? 'http://127.0.0.1:8787').replace(/\/$/, '')
const API = `${BASE}/api/v1`

const ADMIN = {
  email: process.env.LEGALEASE_DEMO_EMAIL ?? 'admin@legalease.local',
  password: process.env.LEGALEASE_DEMO_PASSWORD ?? 'demo-admin-1234',
}
const CITIZEN = { email: 'citizen@legalease.local', password: 'demo-citizen-1234', name: 'Demo Citizen', locale: 'en' }
const NOTARY = { email: 'notary@legalease.local', password: 'demo-notary-1234', name: 'Demo Notary', locale: 'en' }
const VENDOR = { email: 'vendor@legalease.local', password: 'demo-vendor-1234', name: 'Demo Vendor', locale: 'hi' }
const VAULT_PASSPHRASE = process.env.LEGALEASE_VAULT_PASSPHRASE ?? ''

const SAMPLE_FILE = Buffer.from(
  [
    'SYNTHETIC SAMPLE — NOT A REAL DOCUMENT',
    '',
    'This file exists so the encrypted locker, the integrity checker and DocTrace',
    'have something to work with during a demonstration.',
    '',
    'Name: Demo Citizen',
    'Issued: 2019-06-14',
    'Reference: SAMPLE-0000-0001',
    '',
    'It contains no personal data of any living person.',
  ].join('\n'),
)

let created = 0
let present = 0
let skipped = 0
const notes = []

function line(status, what) {
  const mark = status === 'created' ? '+' : status === 'present' ? '=' : '-'
  console.log(`  ${mark} ${what}`)
}

function mark(status, what) {
  if (status === 'created') created++
  else if (status === 'present') present++
  else skipped++
  line(status, what)
}

// One session per account: the API issues a cookie and a CSRF token, and both
// have to travel together on every write.
class Session {
  constructor() {
    this.cookie = ''
    this.csrf = ''
  }

  async request(method, path, { json, form, allow = [] } = {}) {
    const headers = { Accept: 'application/json' }
    if (this.cookie) headers.Cookie = this.cookie
    if (method !== 'GET' && this.csrf) headers['X-CSRF-Token'] = this.csrf

    let body
    if (form) body = form
    else if (json !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(json)
    }

    const res = await fetch(`${API}${path}`, { method, headers, body })
    const setCookie = res.headers.getSetCookie?.() ?? []
    for (const c of setCookie) {
      const pair = c.split(';')[0]
      if (pair.startsWith('le_session=')) this.cookie = pair
    }
    const text = await res.text()
    let payload = null
    try {
      payload = text ? JSON.parse(text) : null
    } catch {
      payload = null
    }
    if (!res.ok && !allow.includes(res.status)) {
      const err = payload?.error
      throw new Error(`${method} ${path} → ${res.status} ${err?.code ?? ''} ${err?.message_en ?? text.slice(0, 120)}`)
    }
    return { status: res.status, data: payload?.data, error: payload?.error }
  }

  get(path) {
    return this.request('GET', path)
  }
  post(path, json) {
    return this.request('POST', path, { json })
  }
  patch(path, json) {
    return this.request('PATCH', path, { json })
  }
  upload(path, form) {
    return this.request('POST', path, { form })
  }

  async login(email, password) {
    const res = await this.request('POST', '/auth/login', { json: { email, password }, allow: [401, 404] })
    if (res.status === 200) {
      this.csrf = res.data.csrf_token
      return true
    }
    return false
  }

  async registerThenLogin(account) {
    // 409 means the account is already there, which is the normal second run.
    const reg = await this.request('POST', '/auth/register', {
      json: { email: account.email, password: account.password, display_name: account.name, locale: account.locale },
      allow: [409],
    })
    if (reg.status === 201) {
      this.csrf = reg.data.csrf_token
      return 'created'
    }
    const ok = await this.login(account.email, account.password)
    if (!ok) {
      throw new Error(
        `${account.email} exists but the demo password does not match. ` +
          `Run \`make reset-data\` or delete that user, then run this script again.`,
      )
    }
    return 'present'
  }
}

// A field filler that reads the template's own variables, so it keeps working
// when the content pack changes. Specific values for the demo documents, and a
// type-based fallback for anything new.
function fillTemplate(tpl) {
  const today = new Date().toISOString().slice(0, 10)
  const ago = (days) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10)
  const specific = {
    date: today,
    your_name: 'Demo Citizen',
    your_address: 'House 12, Sector 4, Kota, Rajasthan 324005',
    your_phone: '98XXXXXX12',
    your_email: CITIZEN.email,
    opposite_party_name: 'Mobile World (sample listing)',
    opposite_party_address: 'Shop 12, Main Market, Kota, Rajasthan',
    product_or_service: 'Smartphone, 128 GB',
    purchase_date: ago(64),
    amount: '18999',
    invoice_number: 'INV-4621',
    complaint_details:
      'The screen developed vertical lines within nine days of purchase. The seller refused a replacement and offered only a paid repair.',
    first_complaint_date: ago(52),
    response_received: 'The seller said the defect was caused by the buyer and is not covered.',
    remedy_requested: 'replace the product',
    response_days: '15',
    place: 'Kota',
    public_authority_name: 'Tehsil Office, Kota North',
    public_authority_address: 'Collectorate Campus, Kota, Rajasthan',
    information_requested:
      'A certified copy of the inspection report and the date on which my domicile application was forwarded to the Tehsildar.',
    information_period: '1 November 2026 to 5 December 2026',
    preferred_format: 'photocopy by post',
    fee_mode: 'court fee stamp affixed on the first page',
    id_proof_description: 'photocopy of Aadhaar card (self-attested)',
  }

  const fields = {}
  for (const v of tpl.variables) {
    if (specific[v.name] !== undefined) {
      fields[v.name] = specific[v.name]
      continue
    }
    if (!v.required) continue
    if (v.type === 'date') fields[v.name] = today
    else if (v.type === 'number') fields[v.name] = '1'
    else if (v.type === 'enum') fields[v.name] = (v.options ?? [])[0] ?? 'not specified'
    else if (v.type === 'textarea') fields[v.name] = 'Synthetic sample text for the exhibition demonstration.'
    else fields[v.name] = 'Sample'
  }
  return fields
}

async function main() {
  console.log(`\nSeeding demo data into ${BASE}\n`)

  // Fail early and clearly if the API is not there.
  try {
    const health = await fetch(`${API}/healthz`)
    if (!health.ok) throw new Error(`healthz returned ${health.status}`)
  } catch (e) {
    console.error(`  ! Cannot reach the API at ${BASE}. Start it first (make dev, make run, or make e2e-stub).\n`)
    process.exit(1)
  }

  // --------------------------------------------------------------- accounts
  const admin = new Session()
  const okAdmin = await admin.login(ADMIN.email, ADMIN.password)
  if (!okAdmin) {
    console.error(
      `  ! The admin account ${ADMIN.email} could not sign in.\n` +
        `    Set LEGALEASE_DEMO_EMAIL / LEGALEASE_DEMO_PASSWORD, or delete the database and start again.\n`,
    )
    process.exit(1)
  }
  mark('present', `admin account (${ADMIN.email})`)

  const citizen = new Session()
  mark(await citizen.registerThenLogin(CITIZEN), `citizen account (${CITIZEN.email})`)

  const notary = new Session()
  mark(await notary.registerThenLogin(NOTARY), `notary account (${NOTARY.email})`)

  const vendor = new Session()
  mark(await vendor.registerThenLogin(VENDOR), `vendor account (${VENDOR.email})`)

  // Roles and listings are admin actions, so they happen in the admin session.
  const users = (await admin.get('/admin/users')).data.users
  const byEmail = Object.fromEntries(users.map((u) => [u.email, u]))

  for (const [account, role] of [
    [NOTARY, 'notary'],
    [VENDOR, 'vendor'],
  ]) {
    const row = byEmail[account.email]
    if (!row) continue
    if (row.role === role) {
      mark('present', `role ${role} for ${account.email}`)
    } else {
      await admin.patch(`/admin/users/${row.id}/role`, { role })
      mark('created', `role ${role} for ${account.email}`)
    }
  }

  // Link one directory listing to each provider account. Any failure here is
  // reported, never fatal: the rest of the demo data is still useful.
  const vendors = (await admin.get('/vendors')).data.vendors
  const wanted = [
    [NOTARY, vendors.find((v) => v.kind === 'notary')],
    [VENDOR, vendors.find((v) => v.kind === 'stamp_vendor') ?? vendors.find((v) => v.kind === 'csc')],
  ]
  for (const [account, listing] of wanted) {
    if (!listing) continue
    const row = byEmail[account.email]
    if (!row) continue
    const res = await admin.request('POST', '/admin/vendors/link', {
      json: { user_id: row.id, vendor_id: listing.id },
      allow: [400, 409, 404],
    })
    if (res.status === 200 && res.data?.already) mark('present', `listing already linked for ${account.email}`)
    else if (res.status === 200) mark('created', `listing "${listing.name}" → ${account.email}`)
    else if (res.error?.code === 'VENDOR_CLAIMED') mark('present', `listing already linked for ${account.email}`)
    else notes.push(`Listing link for ${account.email}: ${res.error?.message_en ?? res.status}`)
  }

  // ---------------------------------------------------------------- citizen
  // 1. a document built from whichever template the content pack exposes
  const templates = (await citizen.get('/templates')).data.templates
  const templateSlug = templates.find((t) => t.slug === 'consumer-complaint')?.slug ?? templates[0]?.slug
  if (templateSlug) {
    const existing = (await citizen.get('/documents')).data.documents
    const already = existing.find((d) => d.template_slug === templateSlug)
    if (already) {
      mark('present', `draft document (${already.title})`)
    } else {
      const tpl = (await citizen.get(`/templates/${encodeURIComponent(templateSlug)}`)).data.template
      const doc = await citizen.post('/documents', {
        template_slug: tpl.slug,
        language: 'en',
        title: 'Consumer complaint — defective phone (sample)',
        fields: fillTemplate(tpl),
      })
      mark('created', `draft document ${doc.data.id} (still a DRAFT, by design)`)
    }
  }

  // 2. a tracked application and its reminder
  const apps = (await citizen.get('/applications')).data.applications
  let appID = apps.find((a) => a.reference_no === 'EMT-DEMO-00931')?.id
  if (appID) {
    mark('present', 'tracked application (domicile certificate)')
  } else {
    const createdApp = await citizen.post('/applications', {
      service_slug: 'domicile-certificate',
      service_name: 'Domicile certificate',
      state_code: 'RJ',
      reference_no: 'EMT-DEMO-00931',
      channel: 'e-Mitra kiosk',
      status: 'under_verification',
      submitted_on: new Date(Date.now() - 8 * 86400000).toISOString().slice(0, 10),
      expected_by: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      notes: 'Kiosk said tehsil verification is pending. Status reported by the citizen, not by the department.',
    })
    appID = createdApp.data.id
    mark('created', 'tracked application (status labelled "user reported")')
  }

  const reminders = (await citizen.get('/reminders')).data.reminders
  if (reminders.some((r) => r.title.startsWith('Collect the domicile certificate'))) {
    mark('present', 'reminder to collect the certificate')
  } else {
    await citizen.post('/reminders', {
      title: 'Collect the domicile certificate from e-Mitra',
      kind: 'collect',
      due_on: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      ref_type: 'application',
      ref_id: appID ?? '',
    })
    mark('created', 'reminder to collect the certificate')
  }

  // 3. locker item, integrity record and a DocTrace watch
  let vaultItemID = null
  const itemsBefore = (await citizen.get('/vault/items')).data.items
  const existingItem = itemsBefore.find((i) => i.title === 'Aadhaar — synthetic sample')
  if (existingItem) {
    vaultItemID = existingItem.id
    mark('present', 'locker item (Aadhaar — synthetic sample)')
  } else if (!VAULT_PASSPHRASE) {
    mark('skipped', 'locker item — set LEGALEASE_VAULT_PASSPHRASE to include one')
    notes.push('Locker item skipped: LEGALEASE_VAULT_PASSPHRASE is not set in the environment running this script.')
  } else {
    const unlock = await citizen.request('POST', '/vault/unlock', { json: { passphrase: VAULT_PASSPHRASE }, allow: [400, 401] })
    if (unlock.status !== 200) {
      mark('skipped', 'locker item — the vault passphrase was not accepted')
      notes.push('Locker item skipped: the passphrase did not unlock the vault. Check LEGALEASE_VAULT_PASSPHRASE.')
    } else {
      const form = new FormData()
      form.set('title', 'Aadhaar — synthetic sample')
      form.set('category', 'identity')
      form.set('file', new Blob([SAMPLE_FILE], { type: 'text/plain' }), 'aadhaar-sample.txt')
      form.set('issued_on', '2019-06-14')
      form.set('expires_on', new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10))
      const up = await citizen.upload('/vault/items', form)
      vaultItemID = up.data.item.id
      mark('created', `locker item ${vaultItemID} (scan status: ${up.data.item.scan_status})`)
    }
  }

  const records = (await citizen.get('/integrity/records')).data.records
  if (records.some((r) => r.label === 'Aadhaar — synthetic sample')) {
    mark('present', 'integrity fingerprint')
  } else {
    const form = new FormData()
    form.set('label', 'Aadhaar — synthetic sample')
    form.set('file', new Blob([SAMPLE_FILE], { type: 'text/plain' }), 'aadhaar-sample.txt')
    await citizen.upload('/integrity/records', form)
    mark('created', 'integrity fingerprint')
  }

  if (vaultItemID) {
    const watches = (await citizen.get('/trace/watches')).data.watches
    if (watches.some((w) => w.vault_item_id === vaultItemID)) {
      mark('present', 'DocTrace watch')
    } else {
      await citizen.post('/trace/watches', { vault_item_id: vaultItemID, sensitivity: 'high' })
      mark('created', 'DocTrace watch (fingerprint + reported links only)')
    }
  }

  // 4. two scan results, so the CyberShield history is not empty on stage
  const scans = (await citizen.get('/cyber/scans')).data.scans
  if (scans.length > 0) {
    mark('present', `scan history (${scans.length} entries)`)
  } else {
    await citizen.post('/cyber/scan/website', { url: 'http://rajasthan-gov-scheme.xyz/apply' })
    await citizen.post('/cyber/scan/message', {
      text: 'Dear customer, your electricity connection will be disconnected today. Share the OTP with officer 98XXXXXX12 to stop disconnection.',
    })
    mark('created', 'scan history (one lookalike site, one OTP message)')
  }

  // ---------------------------------------------------------------- summary
  console.log('')
  console.log(`  ${created} created, ${present} already present, ${skipped} skipped`)
  if (notes.length) {
    console.log('')
    for (const n of notes) console.log(`  note: ${n}`)
  }
  console.log('')
  console.log('  Sign in to look at it:')
  console.log(`    ${CITIZEN.email} / ${CITIZEN.password}   (documents, locker, tracker)`)
  console.log(`    ${NOTARY.email} / ${NOTARY.password}    (provider panel, unverified listing)`)
  console.log(`    ${VENDOR.email} / ${VENDOR.password}    (provider panel, Hindi)`)
  console.log(`    ${ADMIN.email} / ${ADMIN.password}      (admin tabs)`)
  console.log('')
  console.log('  Everything here is synthetic. The document is a draft, the login is a demo')
  console.log('  password, and the listing is still marked "not officially verified".')
  console.log('')
}

main().catch((e) => {
  console.error(`\n  Seeding stopped: ${e.message}\n`)
  process.exit(1)
})
