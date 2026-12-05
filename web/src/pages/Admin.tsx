import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorNote,
  Field,
  Loading,
  Mono,
  PageHeader,
  Select,
  Stat,
  TextInput,
  useToast,
} from '../components/ui'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { AdminOverview, AdminUser, AISettings, AuditRow, Vendor } from '../lib/types'
import { useAsync, useSubmit } from '../lib/useAsync'

type Tab = 'overview' | 'users' | 'audit' | 'ai' | 'health'

export default function Admin() {
  const { pick } = useI18n()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'overview'

  const tabs: { key: Tab; label: string }[] = [
    { key: 'overview', label: pick('Overview', 'सारांश') },
    { key: 'users', label: pick('Users', 'उपयोगकर्ता') },
    { key: 'audit', label: pick('Audit trail', 'ऑडिट लॉग') },
    { key: 'ai', label: pick('AI settings', 'AI सेटिंग्स') },
    { key: 'health', label: pick('Health', 'स्वास्थ्य') },
  ]

  return (
    <div>
      <PageHeader
        eyebrow={pick('Operations', 'संचालन')}
        title={pick('Admin dashboard', 'एडमिन डैशबोर्ड')}
        description={pick(
          'Content status, user roles, the append-only audit trail, and the AI provider. API keys are read from the server environment and are never shown or accepted here.',
          'सामग्री स्थिति, उपयोगकर्ता भूमिकाएँ, केवल जोड़ने वाला ऑडिट लॉग, और AI प्रदाता। API कुंजियाँ सर्वर के एनवायरनमेंट से पढ़ी जाती हैं और यहाँ कभी नहीं दिखाई या स्वीकार नहीं की जातीं।',
        )}
      />

      <div className="mb-5 flex flex-wrap gap-1 rounded-[10px] border border-line bg-paper-warm p-1 text-[13px]">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setParams(t.key === 'overview' ? {} : { tab: t.key })}
            className={`rounded-[7px] px-3 py-1.5 transition ${tab === t.key ? 'bg-white text-slate-900 shadow-line ring-1 ring-line' : 'text-slate-500 hover:text-slate-800'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' ? <Overview /> : null}
      {tab === 'users' ? <Users /> : null}
      {tab === 'audit' ? <Audit /> : null}
      {tab === 'ai' ? <AISettingsPanel /> : null}
      {tab === 'health' ? <Health /> : null}
    </div>
  )
}

function Overview() {
  const { pick, date } = useI18n()
  const { data, loading, error, reload } = useAsync(() => api.get<AdminOverview>('/admin/overview'), [])

  if (loading) return <Loading />
  if (error) return <ErrorNote error={error} onRetry={reload} />
  if (!data) return null

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Object.entries(data.counts).map(([k, v]) => (
          <Stat key={k} label={k.replace(/_/g, ' ')} value={v} />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={pick('Audit chain', 'ऑडिट श्रृंखला')} />
          <CardBody className="space-y-2 text-sm">
            <p className="flex items-center gap-2">
              {data.audit.chain_ok ? (
                <Badge tone="green">{pick('Intact', 'अक्षुण्ण')}</Badge>
              ) : (
                <Badge tone="red">{pick('Broken', 'टूटी')}</Badge>
              )}
              {data.audit.entries} {pick('entries', 'प्रविष्टियाँ')}
            </p>
            {!data.audit.chain_ok ? (
              <p className="text-rose-700">
                {pick('The chain breaks at sequence', 'श्रृंखला इस क्रम पर टूटती है')} {data.audit.broken_at_seq}.{' '}
                {pick('Somebody altered or deleted a log row.', 'किसी ने लॉग पंक्ति बदली या हटाई है।')}
              </p>
            ) : (
              <p className="text-slate-600">
                {pick(
                  'Every audit row is hashed with the row before it. Update and delete are blocked by database triggers, so tampering shows up here.',
                  'हर ऑडिट पंक्ति पिछली पंक्ति के साथ हैश होती है। अपडेट और डिलीट डेटाबेस ट्रिगर से रोके जाते हैं, इसलिए छेड़छाड़ यहाँ दिखती है।',
                )}
              </p>
            )}
            <p className="text-xs text-slate-500">
              {pick('Content checked up to', 'सामग्री जाँची गई')} {date(data.content.verified_to)}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={pick('Capabilities', 'क्षमताएँ')} />
          <CardBody className="space-y-2 text-sm">
            <Row label={pick('Antivirus', 'एंटीवायरस')} ok={data.capabilities.antivirus.available} reason={data.capabilities.antivirus.reason} />
            <Row label={pick('OCR', 'OCR')} ok={data.capabilities.ocr.available} reason={data.capabilities.ocr.reason} />
            <Row
              label={pick('AI', 'AI')}
              ok={data.capabilities.ai.enabled}
              reason={
                data.capabilities.ai.enabled
                  ? `${data.capabilities.ai.provider} / ${data.capabilities.ai.model} (${data.capabilities.ai.is_local ? pick('local', 'स्थानीय') : pick('remote', 'रिमोट')})`
                  : pick('Off — knowledge base only', 'बंद — केवल ज्ञान-कोश')
              }
            />
          </CardBody>
        </Card>
      </div>
    </div>
  )
}

function Row({ label, ok, reason }: { label: string; ok: boolean; reason?: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-slate-700">{label}</span>
      <span className="max-w-[60%] text-right text-xs text-slate-500">
        <Badge tone={ok ? 'green' : 'amber'}>{ok ? 'on' : 'off'}</Badge> {reason}
      </span>
    </div>
  )
}

function Users() {
  const { pick, date } = useI18n()
  const toast = useToast()
  const { data, loading, error, reload } = useAsync(() => api.get<{ users: AdminUser[] }>('/admin/users'), [])
  const vendors = useAsync(() => api.get<{ vendors: Vendor[] }>('/vendors'), [])
  const [pending, setPending] = useState<string | null>(null)
  const [linkFor, setLinkFor] = useState<string | null>(null)
  const [vendorID, setVendorID] = useState('')

  if (loading) return <Loading />
  if (error) return <ErrorNote error={error} onRetry={reload} />

  const setRole = async (id: string, role: string) => {
    setPending(id)
    try {
      await api.patch(`/admin/users/${id}/role`, { role })
      toast.push('success', pick('Role updated.', 'भूमिका बदली गई।'))
      await reload()
    } catch {
      toast.push('error', pick('Could not change that role — the last admin cannot be demoted.', 'वह भूमिका नहीं बदल सकी — अंतिम एडमिन को हटाया नहीं जा सकता।'))
    } finally {
      setPending(null)
    }
  }

  // Linking a listing to an account is an admin action on purpose: a
  // self-service claim would let anyone take over someone else's entry. It never
  // marks the listing verified — see the note under the table.
  const linkListing = async (userID: string) => {
    if (!vendorID) return
    setPending(userID)
    try {
      await api.post('/admin/vendors/link', { user_id: userID, vendor_id: vendorID })
      toast.push('success', pick('Listing linked. It is still marked "not officially verified".', 'प्रविष्टि जुड़ गई। वह अभी भी "आधिकारिक रूप से सत्यापित नहीं" है।'))
      setLinkFor(null)
      setVendorID('')
      await reload()
    } catch (e: any) {
      toast.push('error', e?.code === 'VENDOR_CLAIMED'
        ? pick('That listing is already linked to another account.', 'यह प्रविष्टि पहले से किसी अन्य खाते से जुड़ी है।')
        : pick('Could not link that listing.', 'वह प्रविष्टि नहीं जुड़ सकी।'))
    } finally {
      setPending(null)
    }
  }

  return (
    <Card>
      <CardHeader
        title={pick('Users on this installation', 'इस इंस्टॉलेशन के उपयोगकर्ता')}
        subtitle={pick('Roles decide which dashboards and panels a person can open.', 'भूमिका तय करती है कि कौन-सा डैशबोर्ड खुल सकता है।')}
      />
      <CardBody>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead className="border-b border-line text-[11px] uppercase tracking-wider2 text-slate-500">
              <tr>
                <th className="py-2.5 pr-4 font-semibold">{pick('Name', 'नाम')}</th>
                <th className="py-2.5 pr-4 font-semibold">{pick('Email', 'ईमेल')}</th>
                <th className="py-2.5 pr-4 font-semibold">{pick('Joined', 'जुड़े')}</th>
                <th className="py-2.5 pr-4 font-semibold">{pick('Role', 'भूमिका')}</th>
                <th className="py-2.5 font-semibold">{pick('Directory listing', 'निर्देशिका प्रविष्टि')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {data?.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 pr-4 font-medium text-slate-900">{u.display_name}</td>
                  <td className="py-3 pr-4 text-slate-600">{u.email}</td>
                  <td className="py-3 pr-4 tabular text-slate-600">{date(u.created_at)}</td>
                  <td className="py-3 pr-4">
                    <Select
                      value={u.role}
                      disabled={pending === u.id}
                      onChange={(v) => void setRole(u.id, v)}
                      options={[
                        { value: 'citizen', label: pick('Citizen', 'नागरिक') },
                        { value: 'notary', label: pick('Notary', 'नोटरी') },
                        { value: 'vendor', label: pick('Vendor', 'विक्रेता') },
                        { value: 'admin', label: pick('Admin', 'एडमिन') },
                      ]}
                    />
                  </td>
                  <td className="py-2">
                    {u.role === 'notary' || u.role === 'vendor' ? (
                      linkFor === u.id ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Select
                            value={vendorID}
                            onChange={setVendorID}
                            placeholder={pick('Choose a listing', 'प्रविष्टि चुनें')}
                            options={(vendors.data?.vendors ?? []).map((v) => ({
                              value: v.id,
                              label: `${v.name} · ${v.district}`,
                            }))}
                          />
                          <Button size="sm" disabled={!vendorID || pending === u.id} onClick={() => void linkListing(u.id)}>
                            {pick('Link', 'जोड़ें')}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setLinkFor(null)}>
                            {pick('Cancel', 'रद्द करें')}
                          </Button>
                        </div>
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => { setLinkFor(u.id); setVendorID('') }}>
                          {pick('Link a listing', 'प्रविष्टि जोड़ें')}
                        </Button>
                      )
                    ) : (
                      <span className="text-xs text-slate-400">{pick('not applicable', 'लागू नहीं')}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          {pick(
            'Linking lets a notary or vendor keep their own address and hours current. It does not verify them: the listing stays "not officially verified" until a reviewer confirms the details.',
            'जोड़ने से नोटरी या विक्रेता अपना पता और समय स्वयं अद्यतन रख सकते हैं। इससे सत्यापन नहीं होता: समीक्षक की पुष्टि तक प्रविष्टि "आधिकारिक रूप से सत्यापित नहीं" रहती है।',
          )}
        </p>
      </CardBody>
    </Card>
  )
}

function Audit() {
  const { pick, date } = useI18n()
  const { data, loading, error, reload } = useAsync(
    () => api.get<{ entries: AuditRow[]; chain_ok: boolean; total: number }>('/admin/audit'),
    [],
  )

  if (loading) return <Loading />
  if (error) return <ErrorNote error={error} onRetry={reload} />

  return (
    <Card>
      <CardHeader
        title={pick('Audit trail', 'ऑडिट लॉग')}
        subtitle={
          data
            ? `${data.total} ${pick('entries', 'प्रविष्टियाँ')} · ${data.chain_ok ? pick('chain intact', 'श्रृंखला अक्षुण्ण') : pick('CHAIN BROKEN', 'श्रृंखला टूटी')}`
            : undefined
        }
        action={<Button size="sm" variant="secondary" onClick={reload}>{pick('Refresh', 'ताज़ा करें')}</Button>}
      />
      <CardBody>
        <div className="max-h-[32rem] overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-white text-slate-500">
              <tr>
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">{pick('When', 'कब')}</th>
                <th className="py-2 pr-3">{pick('Action', 'कार्य')}</th>
                <th className="py-2 pr-3">{pick('Outcome', 'परिणाम')}</th>
                <th className="py-2 pr-3">{pick('Actor', 'कर्ता')}</th>
                <th className="py-2">{pick('Resource', 'संसाधन')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.entries.map((e) => (
                <tr key={e.seq}>
                  <td className="py-1.5 pr-3 text-slate-400">{e.seq}</td>
                  <td className="py-1.5 pr-3 text-slate-600">{date(e.created_at)}</td>
                  <td className="py-1.5 pr-3 font-medium text-slate-800">{e.action}</td>
                  <td className="py-1.5 pr-3">
                    <Badge tone={e.outcome === 'success' ? 'green' : e.outcome === 'denied' ? 'amber' : 'red'}>{e.outcome}</Badge>
                  </td>
                  <td className="py-1.5 pr-3 text-slate-600">{e.actor_role || '—'}</td>
                  <td className="py-1.5 text-slate-500">{e.resource ? <Mono>{e.resource.slice(0, 12)}…</Mono> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardBody>
    </Card>
  )
}

function AISettingsPanel() {
  const { pick, lang } = useI18n()
  const toast = useToast()
  const { data, loading, error, reload } = useAsync(() => api.get<AISettings>('/admin/ai-settings'), [])
  const [provider, setProvider] = useState<string | null>(null)
  const [model, setModel] = useState<string | null>(null)
  const [baseURL, setBaseURL] = useState<string | null>(null)
  const [allowRemote, setAllowRemote] = useState<boolean | null>(null)
  const { busy, error: saveError, submit } = useSubmit()

  if (loading) return <Loading />
  if (error) return <ErrorNote error={error} onRetry={reload} />
  if (!data) return null

  const s = data.settings
  const curProvider = provider ?? s.provider
  const curModel = model ?? s.model
  const curBase = baseURL ?? s.base_url
  const curAllow = allowRemote ?? s.allow_remote
  const chosen = data.providers.find((p) => p.code === curProvider)

  const save = async () => {
    const res = await submit(() =>
      api.put<{ enabled: boolean; provider: string }>('/admin/ai-settings', {
        provider: curProvider,
        model: curModel,
        base_url: curBase,
        allow_remote: curAllow,
      }),
    )
    if (res) {
      toast.push('success', pick('Provider updated for this session.', 'इस सत्र के लिए प्रदाता बदला गया।'))
      await reload()
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
      <Card>
        <CardHeader title={pick('AI provider', 'AI प्रदाता')} subtitle={pick('Applies immediately to this running server.', 'चल रहे सर्वर पर तुरंत लागू होता है।')} />
        <CardBody className="space-y-3">
          <Field label={pick('Provider', 'प्रदाता')}>
            <Select
              value={curProvider}
              onChange={(v) => setProvider(v)}
              options={data.providers.map((p) => ({
                value: p.code,
                label: `${lang === 'hi' ? p.name_hi : p.name_en}${p.local ? ` · ${pick('local', 'स्थानीय')}` : ` · ${pick('remote', 'रिमोट')}`}`,
              }))}
            />
          </Field>
          <Field label={pick('Model', 'मॉडल')} hint={pick('Leave blank to use the provider default.', 'प्रदाता डिफ़ॉल्ट के लिए खाली छोड़ें।')}>
            <TextInput value={curModel} onChange={setModel} placeholder="qwen2.5:3b" />
          </Field>
          <Field label={pick('Base URL', 'बेस URL')} hint={pick('For a local Ollama: http://127.0.0.1:11434', 'स्थानीय Ollama के लिए: http://127.0.0.1:11434')}>
            <TextInput value={curBase} onChange={setBaseURL} placeholder="http://127.0.0.1:11434" />
          </Field>

          {chosen && !chosen.local ? (
            <div>
              <label className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <input
                  type="checkbox"
                  checked={curAllow}
                  onChange={(e) => setAllowRemote(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-amber-400"
                />
                <span>
                  {pick(
                    'I understand that with a remote provider, the questions people type are sent to that external service. This is off by default.',
                    'मैं समझता/समझती हूँ कि रिमोट प्रदाता के साथ लोगों के लिखे प्रश्न उस बाहरी सेवा को भेजे जाते हैं। यह डिफ़ॉल्ट रूप से बंद है।',
                  )}
                </span>
              </label>
            </div>
          ) : null}

          {saveError ? <ErrorNote error={saveError} /> : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={save} loading={busy}>
              {pick('Apply', 'लागू करें')}
            </Button>
            <Badge tone={s.enabled ? 'green' : 'amber'}>
              {s.enabled ? pick('AI active', 'AI सक्रिय') : pick('AI off', 'AI बंद')}
            </Badge>
            <Badge tone="neutral">
              {pick('API key', 'API कुंजी')}: {s.has_key ? pick('configured', 'सेट') : pick('not configured', 'सेट नहीं')}
            </Badge>
          </div>

          <p className="rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">{pick(data.note_en, data.note_hi)}</p>
        </CardBody>
      </Card>

      <div className="space-y-4">
        <Alert tone="info" title={pick('Keys never touch the browser', 'कुंजियाँ ब्राउज़र तक नहीं आतीं')}>
          <p>
            {pick(
              'There is deliberately no API-key field on this screen. A key typed into a web page can be read by any script on that page. Set LEGALEASE_AI_API_KEY in .env and restart.',
              'इस स्क्रीन पर जानबूझकर कोई API-कुंजी फ़ील्ड नहीं है। वेब पेज में डाली कुंजी उस पेज की कोई भी स्क्रिप्ट पढ़ सकती है। .env में LEGALEASE_AI_API_KEY सेट करें और पुनः चालू करें।',
            )}
          </p>
        </Alert>
        <Card>
          <CardHeader title={pick('What changes for users', 'उपयोगकर्ताओं के लिए क्या बदलता है')} />
          <CardBody className="space-y-2 text-sm text-slate-700">
            <p>{pick('With AI off: the assistant answers from the reviewed knowledge base and says so.', 'AI बंद: सहायक समीक्षित ज्ञान-कोश से उत्तर देता और यही बताता है।')}</p>
            <p>{pick('With a local model: answers improve, nothing leaves the computer.', 'स्थानीय मॉडल: उत्तर बेहतर, कुछ भी कंप्यूटर से बाहर नहीं जाता।')}</p>
            <p>{pick('With a remote model: a warning appears before anyone types a question.', 'रिमोट मॉडल: प्रश्न लिखने से पहले चेतावनी दिखती है।')}</p>
            <p className="flex items-center gap-1 text-xs text-slate-500">
              <Icon name="shield" size={12} /> {pick('No feature depends on AI being on.', 'कोई सुविधा AI के चालू होने पर निर्भर नहीं।')}
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}

function Health() {
  const { pick } = useI18n()
  const { data, loading, error, reload } = useAsync(
    () =>
      api.get<{
        app: { version: string; env: string; data_dir: string }
        db: { path: string; size_mb: number }
        vault: { dir: string; size_mb: number }
        clamav: { available: boolean; reason: string }
        ocr: { available: boolean; languages: string[]; reason: string }
        ai: { enabled: boolean; provider: string; model: string }
        audit: { chain_ok: boolean; broken_at_seq: number; entries: number }
        privacy: { data_leaves_computer: boolean; remote_provider: boolean; telemetry: boolean }
      }>('/admin/health'),
    [],
  )

  if (loading) return <Loading />
  if (error) return <ErrorNote error={error} onRetry={reload} />
  if (!data) return null

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader title={pick('Installation', 'इंस्टॉलेशन')} action={<Button size="sm" variant="secondary" onClick={reload}>{pick('Refresh', 'ताज़ा करें')}</Button>} />
        <CardBody className="space-y-2 text-sm">
          <Row label={pick('Version', 'संस्करण')} ok={true} reason={data.app.version} />
          <Row label={pick('Environment', 'वातावरण')} ok={true} reason={data.app.env} />
          <div className="flex justify-between gap-3">
            <span className="text-slate-700">{pick('Data folder', 'डेटा फ़ोल्डर')}</span>
            <Mono>{data.app.data_dir}</Mono>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-slate-700">{pick('Database', 'डेटाबेस')}</span>
            <span className="text-xs text-slate-500">
              {data.db.size_mb.toFixed(2)} MB
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-slate-700">{pick('Vault storage', 'लॉकर संग्रहण')}</span>
            <span className="text-xs text-slate-500">{data.vault.size_mb.toFixed(2)} MB</span>
          </div>
          <p className="break-all text-xs text-slate-500">{data.db.path}</p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={pick('Privacy and tools', 'गोपनीयता और टूल')} />
        <CardBody className="space-y-2 text-sm">
          <Row label={pick('Telemetry', 'टेलीमेट्री')} ok={!data.privacy.telemetry} reason={data.privacy.telemetry ? 'on' : pick('none', 'कोई नहीं')} />
          <Row
            label={pick('Data leaving this computer', 'इस कंप्यूटर से बाहर जाने वाला डेटा')}
            ok={!data.privacy.data_leaves_computer}
            reason={data.privacy.data_leaves_computer ? pick('remote AI enabled', 'रिमोट AI चालू') : pick('nothing configured', 'कुछ सेट नहीं')}
          />
          <Row label="ClamAV" ok={data.clamav.available} reason={data.clamav.reason} />
          <Row label="OCR" ok={data.ocr.available} reason={data.ocr.available ? data.ocr.languages.join(', ') : data.ocr.reason} />
          <Row label="AI" ok={data.ai.enabled} reason={data.ai.enabled ? `${data.ai.provider} / ${data.ai.model}` : pick('off', 'बंद')} />
          <Row
            label={pick('Audit chain', 'ऑडिट श्रृंखला')}
            ok={data.audit.chain_ok}
            reason={`${data.audit.entries} ${pick('entries', 'प्रविष्टियाँ')}`}
          />
        </CardBody>
      </Card>
    </div>
  )
}
