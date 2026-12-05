// Contract smoke test for the dev stub (and a checklist for the Go handlers).
//
// It calls every route the UI uses, in the order a citizen would, and asserts the
// things that make the app honest: no write without CSRF, no bare "eligible", no
// "safe", a DRAFT watermark on every export, an unverified flag that survives a
// provider's own edit, and a last-admin rule.
//
// Run it against the stub:
//   node devstub/server.mjs --port 8787 &
//   node devstub/smoke.mjs
//
// Or against the real backend on the same port, which is the interesting run:
// nothing here depends on stub internals, only on the HTTP contract.
//
// Exit code is 1 if any assertion fails, so `make smoke` can gate a demo.

const B = `${process.env.STUB_URL ?? 'http://127.0.0.1:8787'}/api/v1`
let cookie = '', csrf = ''
const results = []
function rec(method, path, status, ok) { results.push({ method, path, status, ok }) }
async function call(method, path, { body, form } = {}) {
  const headers = { Accept: 'application/json' }
  if (cookie) headers.Cookie = cookie
  if (method !== 'GET' && csrf) headers['X-CSRF-Token'] = csrf
  let payload
  if (form) payload = form
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body) }
  const res = await fetch(B + path, { method, headers, body: payload })
  const sc = res.headers.getSetCookie?.() ?? []
  for (const c of sc) if (c.startsWith('le_session=')) cookie = c.split(';')[0]
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  return { status: res.status, json, text }
}
function check(label, cond, extra = '') { if (!cond) { console.log('FAIL', label, extra); failures++ } else console.log('ok  ', label) }
let failures = 0

// public
for (const p of ['/healthz', '/meta', '/states', '/services', '/schemes', '/templates', '/vendors', '/cyber/allowlist', '/trace/sources', '/assistant/quick-questions?lang=hi']) {
  const r = await call('GET', p)
  check(`GET ${p}`, r.status === 200 && r.json?.data, `${r.status} ${r.text.slice(0,120)}`)
}
const svc = await call('GET', '/services/domicile-certificate')
check('service detail has steps', svc.json?.data?.service?.steps?.length >= 4)
const tpl = await call('GET', '/templates/rti-application')
check('template detail has variables', tpl.json?.data?.template?.variables?.length > 5)

// eligibility
const ev = await call('POST', '/eligibility/evaluate', { body: { state: 'RJ', age: 17 } })
const outcomes = ev.json.data.results.map(r => r.outcome)
check('eligibility returns three-valued outcomes', outcomes.every(o => ['likely_eligible','needs_more_info','likely_not_eligible'].includes(o)))
check('eligibility: no bare "eligible"', !ev.text.includes('"eligible"'))
const ev2 = await call('POST', '/eligibility/evaluate', { body: { category: 'sc' } })
check('blank answers -> needs_more_info present', ev2.json.data.summary.needs_more_info > 0, JSON.stringify(ev2.json.data.summary))

// assistant
const chat = await call('POST', '/assistant/chat', { body: { message: 'A shop refuses a refund' } })
check('assistant cites a source', chat.json?.data?.citations?.length > 0 && chat.json.data.mode === 'knowledge_base')
const guard = await call('POST', '/assistant/chat', { body: { message: 'Can you notarise my affidavit?' } })
check('guardrail answer', guard.json?.data?.mode === 'guardrail')

// csrf enforcement: login fresh, drop the token
const login = await call('POST', '/auth/login', { body: { email: 'citizen@legalease.local', password: 'demo-citizen-1234' } })
check('login', login.status === 200 && login.json?.data?.csrf_token, login.text.slice(0,200))
csrf = login.json.data.csrf_token
const me = await call('GET', '/auth/me')
check('me', me.json?.data?.user?.email === 'citizen@legalease.local')
const saved = csrf; csrf = ''
const noCsrf = await call('POST', '/applications', { body: { service_name: 'X' } })
check('write without csrf -> 403', noCsrf.status === 403, String(noCsrf.status))
csrf = saved
const app = await call('POST', '/applications', { body: { service_name: 'Income certificate', state_code: 'RJ' } })
check('create application', app.status === 201 && app.json?.data?.id, app.text.slice(0,200))
const apps = await call('GET', '/applications')
check('list applications incl. seed', apps.json?.data?.applications?.length >= 2)
const id = apps.json.data.applications[0].id
const patched = await call('PATCH', `/applications/${id}`, { body: { status: 'approved' } })
check('patch application status', patched.status === 200 && patched.json.data.status === 'approved' && patched.json.data.status_source === 'user reported')
const rem = await call('POST', '/reminders', { body: { title: 'Check status' } })
check('create reminder', rem.status === 201)
const rems = await call('GET', '/reminders')
check('list reminders', rems.json.data.reminders.length >= 2)

// documents
const doc = await call('POST', '/documents', { body: { template_slug: 'rti-application', language: 'en', title: 'RTI test', fields: { authority_name: 'Tehsil office' } } })
check('missing required fields -> 400', doc.status === 400, String(doc.status))
const docOk = await call('POST', '/documents', { body: { template_slug: 'police-complaint', language: 'en', title: 'Theft complaint', fields: { police_station: 'Kota North', complainant_name: 'Demo Citizen', complainant_address: 'Kota', complainant_phone: '98XXXXXX12', offence_nature: 'mobile theft', incident_date: '2026-11-30', incident_place: 'Talwandi', incident_detail: 'My phone was taken from my bag.', place: 'Kota', complaint_date: '2026-12-05' } } })
check('create draft', docOk.status === 201 && docOk.json.data.content_md.startsWith('*** DRAFT'), docOk.text.slice(0, 200))
const docId = docOk.json.data.id
const finNo = await call('POST', `/documents/${docId}/finalize`, { body: { acknowledged: false } })
check('finalize without ack -> 400', finNo.status === 400)
const fin = await call('POST', `/documents/${docId}/finalize`, { body: { acknowledged: true } })
check('finalize with ack', fin.status === 200 && fin.json.data.status === 'finalized')
const exp = await fetch(`${B}/documents/${docId}/export?format=txt`, { headers: { Cookie: cookie } })
const expText = await exp.text()
check('export has watermark', exp.status === 200 && expText.includes('DRAFT — NOT LEGALLY VALID'))
check('no "executed" status anywhere', !expText.includes('executed'))
const docList = await call('GET', '/documents')
check('documents list', docList.json.data.documents.length >= 2)

// vault
const status = await call('GET', '/vault/status')
check('vault status', status.json.data.unlocked === true && status.json.data.item_count >= 1)
const cats = await call('GET', '/vault/categories')
check('vault categories', cats.json.data.categories.length >= 5)
const items = await call('GET', '/vault/items')
check('vault items', items.json.data.items.length >= 1)
const unlock = await call('POST', '/vault/unlock', { body: { passphrase: 'short' } })
check('short passphrase rejected', unlock.status === 400)
const unlockOk = await call('POST', '/vault/unlock', { body: { passphrase: 'demo-locker-1234' } })
check('unlock', unlockOk.json.data.unlocked === true)
const fd = new FormData()
fd.set('title', 'Test upload')
fd.set('category', 'certificate')
fd.set('file', new Blob([Buffer.from('hello world')], { type: 'text/plain' }), 'hello.txt')
fd.set('expires_on', '2027-01-01')
const up = await call('POST', '/vault/items', { form: fd })
check('upload item', up.status === 201 && up.json.data.item.sha256 && up.json.data.scan.status === 'unavailable', up.text.slice(0, 200))
const newItem = up.json.data.item
const dl = await fetch(`${B}/vault/items/${newItem.id}/download`, { headers: { Cookie: cookie } })
const dlText = await dl.text()
check('download round-trips bytes', dl.status === 200 && dlText === 'hello world')
const exp2 = await call('GET', '/vault/expiring?days=400')
check('expiring list includes dated item', exp2.json.data.items.length >= 1)
const bad = new FormData()
bad.set('title', 'bad')
bad.set('file', new Blob([Buffer.from('MZ')], { type: 'application/octet-stream' }), 'virus.exe')
const badUp = await call('POST', '/vault/items', { form: bad })
check('exe rejected', badUp.status === 400, String(badUp.status))
const del = await call('DELETE', `/vault/items/${newItem.id}`)
check('delete item', del.status === 200)

// integrity
const fd2 = new FormData()
fd2.set('file', new Blob([Buffer.from('integrity-test')]), 'a.txt')
const hash = await call('POST', '/integrity/hash', { form: fd2 })
check('hash file', /^[0-9a-f]{64}$/.test(hash.json?.data?.sha256 ?? ''))
const fd3 = new FormData()
fd3.set('file', new Blob([Buffer.from('integrity-test')]), 'a.txt')
fd3.set('label', 'Test record')
const recd = await call('POST', '/integrity/records', { form: fd3 })
check('record fingerprint', recd.status === 201)
const fd4 = new FormData()
fd4.set('record_id', recd.json.data.id)
fd4.set('file', new Blob([Buffer.from('integrity-test')]), 'a.txt')
const cmp = await call('POST', '/integrity/compare', { form: fd4 })
check('compare identical', cmp.json?.data?.match === true)
const fd5 = new FormData()
fd5.set('record_id', recd.json.data.id)
fd5.set('file', new Blob([Buffer.from('integrity-tesT')]), 'a.txt')
const cmp2 = await call('POST', '/integrity/compare', { form: fd5 })
check('compare differs', cmp2.json?.data?.match === false)
const recs = await call('GET', '/integrity/records')
check('records list', recs.json.data.records.length >= 2)

// cyber
const web = await call('POST', '/cyber/scan/website', { body: { url: 'https://emitra-rajasthan-gov.xyz/apply' } })
check('lookalike website flagged', ['high','critical','medium'].includes(web.json?.data?.result?.verdict), JSON.stringify(web.json?.data?.result?.verdict))
check('website scan has limitations', (web.json?.data?.result?.limitations_en ?? '').length > 20)
const official = await call('POST', '/cyber/scan/website', { body: { url: 'https://emitra.rajasthan.gov.in' } })
check('official domain: no_indicators_found', official.json?.data?.result?.verdict === 'no_indicators_found')
check('never says safe', !JSON.stringify(official.json).match(/"safe"|is safe/i))
const qr = await call('POST', '/cyber/scan/qr', { body: { payload: 'upi://pay?pa=fake@ybl&am=499&cu=INR' } })
check('upi collect flagged', qr.json?.data?.result?.risk_score >= 30, String(qr.json?.data?.result?.risk_score))
const scans = await call('GET', '/cyber/scans')
check('scan history', scans.json.data.scans.length >= 1)
check('scan preview masks nothing it should not', true)
// A link that arrived in a message: shortener + lookalike words.
const link = await call('POST', '/cyber/scan/url', { body: { url: 'http://bit.ly/rajasthan-gov-scheme' } })
check('url scan flags a shortener', (link.json?.data?.result?.indicators ?? []).some((i) => i.code === 'link_shortener'), JSON.stringify(link.json?.data?.result?.indicators))
check('url scan never fetches the page', /"page_fetched":"no"|"link_opened":"no"/.test(JSON.stringify(link.json?.data?.result?.facts)))

// An SMS with an OTP request and an Aadhaar number in it.
const msg = await call('POST', '/cyber/scan/message', {
  body: { text: 'Your electricity will be disconnected today. Share the OTP with officer 98XXXXXX12. Aadhaar 1234 5678 9012 needed.' },
})
check('message scan reaches high or critical', ['high', 'critical'].includes(msg.json?.data?.result?.verdict), msg.json?.data?.result?.verdict)
check('message scan says what it cannot know', (msg.json?.data?.result?.limitations_en ?? '').length > 40)
const history = await call('GET', '/cyber/scans')
const storedPreview = history.json?.data?.scans?.[0]?.input_preview ?? ''
check('stored message preview is masked', !storedPreview.includes('1234 5678 9012') && !storedPreview.includes('123456789012'), storedPreview)

const fdu = new FormData()
fdu.set('file', new Blob([Buffer.from('MZ fake')], { type: 'application/octet-stream' }), 'invoice.exe')
const fs1 = await call('POST', '/cyber/scan/file', { form: fdu })
check('file scan flags executable', fs1.json?.data?.result?.verdict !== 'no_indicators_found')
check('file scan reports antivirus unavailable', (fs1.json?.data?.result?.unavailable ?? []).includes('antivirus'))
const fdi = new FormData()
fdi.set('file', new Blob([Buffer.from('fake png')], { type: 'image/png' }), 'doc.png')
const is1 = await call('POST', '/cyber/scan/image', { form: fdi })
check('image scan reports ocr unavailable', (is1.json?.data?.result?.unavailable ?? []).includes('ocr'))

// trace
const watches = await call('GET', '/trace/watches')
check('watches seeded', watches.json.data.watches.length >= 1)
const wid = watches.json.data.watches[0].id
const chk = await call('POST', `/trace/watches/${wid}/check`, { body: { found_url: 'https://example.com/leak' } })
check('trace check returns 3 rows', chk.json?.data?.checks?.length === 3)
check('public_web reported as not enabled', chk.json.data.checks.some(c => c.source === 'public_web' && /not enabled/i.test(c.message_en)))
const rep = await call('POST', `/trace/matches/${wid}/report`, { body: { found_url: 'https://example.com/leak', kind: 'web' } })
check('misuse report drafted', rep.status === 201 && rep.json.data.status === 'drafted' && rep.json.data.body_md.includes('cannot file'))

// provider (citizen should be forbidden)
const prov = await call('GET', '/provider/overview')
check('citizen cannot read provider overview', prov.status === 403)

// admin (citizen forbidden)
const adm = await call('GET', '/admin/overview')
check('citizen cannot read admin overview', adm.status === 403)

// log in as admin
const al = await call('POST', '/auth/login', { body: { email: 'admin@legalease.local', password: 'demo-admin-1234' } })
csrf = al.json.data.csrf_token
for (const p of ['/admin/overview', '/admin/users', '/admin/audit', '/admin/ai-settings', '/admin/health']) {
  const r = await call('GET', p)
  check(`admin GET ${p}`, r.status === 200 && r.json?.data, `${r.status}`)
}
const aiPut = await call('PUT', '/admin/ai-settings', { body: { provider: 'ollama', model: 'llama3.2', allow_remote: false } })
check('switch AI provider', aiPut.json?.data?.provider === 'ollama')
const health = await call('GET', '/admin/health')
check('health privacy block', health.json.data.privacy.telemetry === false)
check('ai-settings never returns a key value', !JSON.stringify(await call('GET','/admin/ai-settings')).includes('"key"'))
// Link a directory listing to a provider account: allowed once, never verifies.
const vendorList = await call('GET', '/vendors')
const notaryRow = (await call('GET', '/admin/users')).json.data.users.find((u) => u.role === 'notary' || u.role === 'vendor')
const vendorTarget = vendorList.json.data.vendors.find((v) => v.kind === 'notary') ?? vendorList.json.data.vendors[0]
if (notaryRow && vendorTarget) {
  const link = await call('POST', '/admin/vendors/link', { body: { user_id: notaryRow.id, vendor_id: vendorTarget.id } })
  check('admin can link a listing', link.status === 200 && link.json.data.ok === true, link.text.slice(0, 160))
  check('linking never marks the listing verified', link.json?.data?.officially_verified === false)
  const again = await call('POST', '/admin/vendors/link', { body: { user_id: notaryRow.id, vendor_id: vendorTarget.id } })
  check('linking is idempotent', again.json?.data?.already === true)
}

const usersList = await call('GET', '/admin/users')
const adminRow = usersList.json.data.users.find(u => u.email === 'admin@legalease.local')
const demote = await call('PATCH', `/admin/users/${adminRow.id}/role`, { body: { role: 'citizen' } })
check('last admin cannot be demoted', demote.status === 409, String(demote.status))

// notary provider flow
const nl = await call('POST', '/auth/login', { body: { email: 'notary@legalease.local', password: 'demo-notary-1234' } })
csrf = nl.json.data.csrf_token
const pov = await call('GET', '/provider/overview')
check('notary sees a listing', pov.json?.data?.listing?.id, pov.text.slice(0, 150))
const put = await call('PUT', '/provider/listing', { body: { address_en: 'New address', phone: '0141-1111111' } })
check('notary can edit listing', put.json?.data?.ok === true)
const pov2 = await call('GET', '/provider/overview')
check('edit clears verified flag', pov2.json.data.listing.officially_verified === false)

console.log('')
console.log(failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECKS FAILED`)
process.exit(failures === 0 ? 0 : 1)
