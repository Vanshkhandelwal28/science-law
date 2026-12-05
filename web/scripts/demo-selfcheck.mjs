#!/usr/bin/env node
// Contract check for the static (GitHub Pages) demo layer.
//
// The demo answers /api/v1/* in the browser from fixtures.json plus in-memory
// state. This script bundles that module with esbuild, runs it in Node with the
// few browser globals it needs, and asserts that every screen's data call is
// answered — and that the things the demo cannot do fail loudly instead of
// inventing a result.
//
//   node scripts/demo-selfcheck.mjs

import { build } from 'esbuild'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// This script lives in web/scripts/, so the app root is its parent.
const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const HARNESS = `
import { demoRequest, demoDownload } from './src/lib/staticDemo/index.ts'

const results = []
async function call(method, path, body, form) {
  try {
    const data = await demoRequest(path, method, body, form)
    return { ok: true, data }
  } catch (err) {
    return { ok: false, status: err.status, code: err.code, message: err.messageEn }
  }
}

async function main() {
  const out = (name, pass, detail) => results.push({ name, pass, detail })

  // Signed out: /auth/me must be a 401, not an empty user object.
  const me = await call('GET', '/auth/me')
  out('signed out → 401', !me.ok && me.status === 401, me.code)

  const login = await call('POST', '/auth/login', { email: 'admin@legalease.local', password: 'x' })
  out('login succeeds', login.ok && login.data.user.role === 'admin', login.ok ? login.data.user.email : login.message)
  const badLogin = await call('POST', '/auth/login', { email: '', password: '' })
  out('empty login → 400', !badLogin.ok && badLogin.status === 400, badLogin.code)

  const reads = [
    ['/meta', (d) => d.app.demo_mode === true && d.app.env === 'static-demo'],
    ['/states', (d) => d.states.length === 1],
    ['/services', (d) => d.services.length === 8],
    ['/services/domicile-certificate', (d) => !!d.service.slug],
    ['/schemes', (d) => d.schemes.length === 10],
    ['/templates', (d) => d.templates.length === 6],
    ['/templates/affidavit-general', (d) => !!d.template.body_en],
    ['/vendors', (d) => d.vendors.length === 6 && d.districts.length >= 1],
    ['/assistant/quick-questions?lang=hi', (d) => d.questions.length > 0],
    ['/applications', (d) => Array.isArray(d.applications)],
    ['/reminders', (d) => Array.isArray(d.reminders)],
    ['/documents', (d) => Array.isArray(d.documents)],
    ['/integrity/records', (d) => Array.isArray(d.records)],
    ['/cyber/scans', (d) => Array.isArray(d.scans)],
    ['/cyber/allowlist', (d) => d.domains.length >= 10],
    ['/trace/sources', (d) => d.sources.length >= 2],
    ['/trace/watches', (d) => Array.isArray(d.watches)],
    ['/vault/status', (d) => d.unlocked === false],
    ['/vault/categories', (d) => d.categories.length > 0],
    ['/provider/overview', (d) => !!d.listing],
    ['/admin/overview', (d) => d.counts.services === 8],
    ['/admin/users', (d) => d.users.length >= 4],
    ['/admin/audit', (d) => d.chain_ok === true && d.entries.length > 0],
    ['/admin/ai-settings', (d) => d.settings.provider === 'none'],
    ['/admin/health', (d) => d.privacy.telemetry === false],
  ]
  for (const [path, check] of reads) {
    const r = await call('GET', path)
    let pass = false
    try {
      pass = r.ok && check(r.data)
    } catch (err) {
      console.error('check threw for', path, err.message)
    }
    out('GET ' + path, pass, r.ok ? '' : r.message)
  }

  // Locked locker: items must not leak.
  const locked = await call('GET', '/vault/items')
  out('locked locker returns no items', locked.ok && locked.data.items.length === 0)

  const unlock = await call('POST', '/vault/unlock', { passphrase: 'anything' })
  out('unlock works', unlock.ok && unlock.data.unlocked === true)
  const items = await call('GET', '/vault/items')
  out('unlocked locker returns items', items.ok && items.data.items.length > 0, String(items.data?.items?.length))

  // Scans run locally and must produce real indicators.
  const msg = await call('POST', '/cyber/scan/message', {
    text: 'Pay Rs 1999 now or your connection is disconnected. Share the OTP with our officer: http://kseb-pay.top/x',
  })
  const verdict = msg.ok ? msg.data.result.verdict : msg.code
  out('scam message is flagged', msg.ok && ['high', 'critical'].includes(verdict), verdict)
  out('indicator count survives', msg.ok && msg.data.result.indicators.length >= 3, String(msg.data?.result?.indicators?.length))
  const benign = await call('POST', '/cyber/scan/url', { url: 'https://sso.rajasthan.gov.in/signin' })
  out('official link is not flagged', benign.ok && benign.data.result.risk_score === 0, JSON.stringify(benign.data?.result?.verdict))
  const lookalike = await call('POST', '/cyber/scan/website', { url: 'http://rajasthan-gov-verify.online/login' })
  out('lookalike domain scores high', lookalike.ok && lookalike.data.result.risk_score >= 45, String(lookalike.data?.result?.risk_score))
  const emptyScan = await call('POST', '/cyber/scan/message', { text: '   ' })
  out('empty scan → 400', !emptyScan.ok && emptyScan.status === 400)

  // Chat and eligibility must say they are recorded samples.
  const chat = await call('POST', '/assistant/chat', { message: 'How do I file an RTI?' })
  out('chat answers', chat.ok && !!chat.data.reply)
  out('chat is labelled as recorded', chat.ok && /recorded|Static demo/i.test(chat.data.limitations_en))
  const elig = await call('POST', '/eligibility/evaluate', { age: 24 })
  out('eligibility says sample', elig.ok && /Static demo/i.test(elig.data.disclaimer_en))

  // A document can be created, edited and exported as text.
  const tpl = await call('GET', '/templates/affidavit-general')
  const doc = await call('POST', '/documents', {
    template_slug: 'affidavit-general',
    title: 'Test affidavit',
    language: 'en',
    fields: Object.fromEntries((tpl.data.template.variables ?? []).map((v) => [v.name, 'Demo value'])),
  })
  out('document created', doc.ok && !!doc.data.id, doc.ok ? '' : doc.message)
  out('draft carries a watermark', doc.ok && /DRAFT/.test(doc.data.content_md))
  const patched = await call('PATCH', '/documents/' + (doc.ok ? doc.data.id : 'missing'), { title: 'Renamed' })
  out('document edit bumps version', patched.ok && patched.data.version === 2, String(patched.data?.version))
  const fin = await call('POST', '/documents/' + (doc.ok ? doc.data.id : 'missing') + '/finalize', { acknowledged: true })
  out('finalize works', fin.ok && fin.data.status === 'finalized')
  const html = await demoDownload('/documents/' + (doc.ok ? doc.data.id : 'missing') + '/export?format=html')
  const htmlText = await html.text()
  out('export produces html', htmlText.includes('<pre>') && htmlText.includes('Static demo export'))

  // Tracker and reminders write to memory.
  const app = await call('POST', '/applications', { service_name: 'Test', status: 'submitted' })
  out('application added', app.ok && !!app.data.id)
  const afterAdd = await call('GET', '/applications')
  out('application appears in the list', afterAdd.ok && afterAdd.data.applications.length >= 3)

  // Linking an account must never verify a listing.
  const link = await call('POST', '/admin/vendors/link', { user_id: 'x', vendor_id: 'y' })
  out('bad link request → 400', !link.ok && link.status === 400, link.code)

  // Unsupported admin action must be an explicit demo error, never a fake success.
  const fake = await call('POST', '/admin/nonexistent', {})
  out('unknown admin action → 501', !fake.ok && fake.status === 501, fake.code)

  // A hash comparison is computed, not invented.
  const fileA = new File([new TextEncoder().encode('hello world')], 'a.txt', { type: 'text/plain' })
  const form = new FormData()
  form.set('file', fileA)
  form.set('label', 'A')
  const rec = await call('POST', '/integrity/records', undefined, form)
  out('fingerprint recorded', rec.ok && rec.data.sha256.length === 64, String(rec.data?.sha256).slice(0, 12))
  const form2 = new FormData()
  form2.set('file', fileA)
  form2.set('record_id', rec.ok ? rec.data.id : 'missing')
  const same = await call('POST', '/integrity/compare', undefined, form2)
  out('identical file matches', same.ok && same.data.match === true)
  const form3 = new FormData()
  form3.set('file', new File([new TextEncoder().encode('hello world!')], 'b.txt'))
  form3.set('record_id', rec.ok ? rec.data.id : 'missing')
  const diff = await call('POST', '/integrity/compare', undefined, form3)
  out('one byte different fails', diff.ok && diff.data.match === false)

  const failed = results.filter((r) => !r.pass)
  for (const r of results) {
    console.log((r.pass ? 'ok   ' : 'FAIL ') + r.name + (r.detail ? '  [' + r.detail + ']' : ''))
  }
  console.log('')
  console.log(failed.length === 0 ? 'ALL ' + results.length + ' STATIC-DEMO CHECKS PASSED' : failed.length + ' of ' + results.length + ' CHECKS FAILED')
  process.exit(failed.length === 0 ? 0 : 1)
}

main().catch((err) => {
  console.error('harness crashed:', err)
  process.exit(1)
})
`

const dir = await mkdtemp(join(tmpdir(), 'le-demo-'))
// esbuild resolves relative imports from a real file, so the harness is written
// next to src/ and removed afterwards.
const entry = join(WEB, '.demo-selfcheck.tmp.ts')
await writeFile(entry, HARNESS, 'utf8')

try {
  const outfile = join(dir, 'bundle.mjs')
  await build({
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile,
    absWorkingDir: WEB,
    loader: { '.json': 'json' },
    define: { 'import.meta.env.VITE_STATIC_DEMO': '"1"' },
    logLevel: 'error',
  })

  // The demo layer uses browser storage; give it a throwaway one.
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  }

  await import(pathToFileURL(outfile).href)
} finally {
  await rm(entry, { force: true }).catch(() => {})
  await rm(dir, { recursive: true, force: true }).catch(() => {})
}
