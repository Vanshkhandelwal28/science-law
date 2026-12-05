import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorNote,
  Field,
  Loading,
  PageHeader,
  Select,
  TextInput,
  useToast,
} from '../components/ui'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { TraceCheck, TraceSource, VaultItem, Watch } from '../lib/types'
import { useAsync, useSubmit } from '../lib/useAsync'

// DocTrace monitoring.
//
// The name promises more than any local tool can deliver, so the page leads with
// the source list: what is actually checked (your own fingerprint, and a link you
// report yourself) and what is not (public web search, WhatsApp, private
// accounts, email). Each check row records "found nothing" as information.

export default function DocTrace() {
  const { pick, date } = useI18n()
  const toast = useToast()
  const [checkResults, setCheckResults] = useState<Record<string, TraceCheck[]>>({})
  const [foundURL, setFoundURL] = useState('')

  const sources = useAsync(() => api.get<{ sources: TraceSource[] }>('/trace/sources'), [])
  const watches = useAsync(() => api.get<{ watches: Watch[] }>('/trace/watches'), [])
  const vault = useAsync(() => api.get<{ items: VaultItem[] }>('/vault/items').catch(() => ({ items: [] as VaultItem[] })), [])

  const [vaultItemId, setVaultItemId] = useState('')
  const [sensitivity, setSensitivity] = useState('medium')
  const create = useSubmit()

  const addWatch = async () => {
    if (!vaultItemId) return
    const res = await create.submit(() =>
      api.post<{ id: string }>('/trace/watches', { vault_item_id: vaultItemId, sensitivity }),
    )
    if (res) {
      toast.push('success', pick('Now watching that document.', 'अब उस दस्तावेज़ पर निगरानी है।'))
      setVaultItemId('')
      await watches.reload()
    }
  }

  const runCheck = async (watchID: string) => {
    const res = await api
      .post<{ checks: TraceCheck[] }>(`/trace/watches/${watchID}/check`, { found_url: foundURL.trim() })
      .catch(() => null)
    if (res) {
      setCheckResults((prev) => ({ ...prev, [watchID]: res.checks }))
      toast.push('success', pick('Check recorded.', 'जाँच दर्ज हुई।'))
    } else {
      toast.push('error', pick('The check could not run.', 'जाँच नहीं चल सकी।'))
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={pick('Document monitoring', 'दस्तावेज़ निगरानी')}
        title={pick('DocTrace document monitoring', 'DocTrace दस्तावेज़ निगरानी')}
        description={pick(
          'Watch a document you keep in your locker and keep an evidence trail if a copy turns up somewhere.',
          'अपने लॉकर के दस्तावेज़ पर निगरानी रखें और यदि कोई प्रति कहीं दिखे तो साक्ष्य का रिकॉर्ड रखें।',
        )}
      />

      <div className="mb-4">
        <Alert tone="warning" title={pick('We cannot search the whole internet — and we will not pretend to', 'हम पूरे इंटरनेट पर खोज नहीं सकते — और दिखावा नहीं करेंगे')}>
          <p>
            {pick(
              'This installation has no web crawler. What it does: keeps a fingerprint of your document so any copy you give us can be matched, records links you report yourself as timestamped evidence, and drafts a complaint for you to file.',
              'इस इंस्टॉलेशन में कोई वेब क्रॉलर नहीं है। यह क्या करता है: आपके दस्तावेज़ का फिंगरप्रिंट रखता है ताकि आपकी दी कोई प्रति मिलान हो सके, आपके बताए लिंक को समय-चिह्नित साक्ष्य के रूप में दर्ज करता है, और दर्ज करने के लिए शिकायत का मसौदा बनाता है।',
            )}
          </p>
        </Alert>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={pick('Documents being watched', 'निगरानी में दस्तावेज़')} action={<Button size="sm" variant="secondary" onClick={watches.reload}>{pick('Refresh', 'ताज़ा करें')}</Button>} />
          <CardBody>
            {watches.loading ? <Loading /> : null}
            {watches.error ? <ErrorNote error={watches.error} onRetry={watches.reload} /> : null}
            {watches.data && watches.data.watches.length === 0 ? (
              <EmptyState
                title={pick('No documents watched yet', 'अभी कोई दस्तावेज़ निगरानी में नहीं')}
                description={pick('Add one from your locker using the form on the right.', 'दाईं ओर के फ़ॉर्म से लॉकर में से जोड़ें।')}
              />
            ) : null}

            <ul className="space-y-3">
              {watches.data?.watches.map((w) => (
                <li key={w.id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{w.label}</p>
                      <p className="text-xs text-slate-500">
                        {pick('Watching since', 'निगरानी आरंभ')} {date(w.created_at)} · {pick('sensitivity', 'संवेदनशीलता')} {w.sensitivity}
                      </p>
                    </div>
                    <Badge tone={w.sightings > 0 ? 'amber' : 'green'}>
                      {w.sightings > 0
                        ? `${w.sightings} ${pick('reported sightings', 'बताई गई प्रतियाँ')}`
                        : pick('No sightings recorded', 'कोई प्रति दर्ज नहीं')}
                    </Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button size="sm" onClick={() => runCheck(w.id)}>
                      {pick('Run a check now', 'अभी जाँच चलाएँ')}
                    </Button>
                    <Link to={`/misuse-report?watch=${w.id}`}>
                      <Button size="sm" variant="secondary">
                        {pick('Draft a misuse report', 'दुरुपयोग रिपोर्ट का मसौदा')}
                      </Button>
                    </Link>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await api.del(`/trace/watches/${w.id}`)
                        await watches.reload()
                      }}
                    >
                      {pick('Stop watching', 'निगरानी बंद करें')}
                    </Button>
                  </div>

                  {checkResults[w.id] ? (
                    <ul className="mt-3 space-y-2">
                      {checkResults[w.id].map((c) => (
                        <li key={c.id} className="flex gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          <Icon name={c.found ? 'warning' : 'check'} size={14} className={`mt-0.5 shrink-0 ${c.found ? 'text-amber-600' : 'text-emerald-600'}`} />
                          <span>
                            <span className="font-medium">{c.source}</span>: {pick(c.message_en, c.message_hi)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title={pick('Watch another document', 'दूसरा दस्तावेज़ जोड़ें')} />
            <CardBody className="space-y-3">
              <Field label={pick('From your locker', 'अपने लॉकर से')}>
                <Select
                  value={vaultItemId}
                  onChange={setVaultItemId}
                  placeholder={pick('Choose a document', 'दस्तावेज़ चुनें')}
                  options={(vault.data?.items ?? []).map((i) => ({ value: i.id, label: i.title }))}
                />
              </Field>
              <Field label={pick('Sensitivity', 'संवेदनशीलता')} hint={pick('Higher sensitivity marks reported sightings as urgent.', 'अधिक संवेदनशीलता बताई गई प्रतियों को तत्काल चिह्नित करती है।')}>
                <Select
                  value={sensitivity}
                  onChange={setSensitivity}
                  options={[
                    { value: 'low', label: pick('Low', 'कम') },
                    { value: 'medium', label: pick('Medium', 'मध्यम') },
                    { value: 'high', label: pick('High', 'उच्च') },
                  ]}
                />
              </Field>
              {create.error ? <ErrorNote error={create.error} /> : null}
              <Button onClick={addWatch} loading={create.busy} disabled={!vaultItemId}>
                {pick('Start watching', 'निगरानी शुरू करें')}
              </Button>
              {(vault.data?.items ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">
                  {pick('Your locker is empty.', 'आपका लॉकर खाली है।')}{' '}
                  <Link to="/vault" className="text-brand-700 hover:underline">
                    {pick('Add a document', 'दस्तावेज़ जोड़ें')}
                  </Link>
                </p>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={pick('Report a sighting', 'प्रति देखे जाने की सूचना')} />
            <CardBody className="space-y-2">
              <Field label={pick('Where did you see it?', 'आपने कहाँ देखा?')} hint={pick('Paste the link you found. It is recorded, not opened.', 'जो लिंक मिला उसे चिपकाएँ। वह दर्ज होता है, खोला नहीं जाता।')}>
                <TextInput value={foundURL} onChange={setFoundURL} inputMode="url" placeholder="https://…" />
              </Field>
              <p className="text-xs text-slate-500">
                {pick('Then press "Run a check now" on the document above to record it.', 'फिर ऊपर दस्तावेज़ पर "अभी जाँच चलाएँ" दबाएँ।')}
              </p>
            </CardBody>
          </Card>
        </div>
      </div>

      <Card className="mt-4">
        <CardHeader
          title={pick('What is actually checked', 'वास्तव में क्या जाँचा जाता है')}
          subtitle={pick('Loaded from the backend, not from the UI text.', 'बैकएंड से लोड, UI पाठ से नहीं।')}
        />
        <CardBody>
          {sources.loading ? <Loading /> : null}
          {sources.error ? <ErrorNote error={sources.error} onRetry={sources.reload} /> : null}
          <ul className="space-y-2">
            {sources.data?.sources.map((s) => (
              <li key={s.code} className="rounded-xl border border-slate-200 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900">{pick(s.name_en, s.name_hi)}</p>
                  <Badge tone={s.enabled ? 'green' : 'neutral'}>{s.enabled ? pick('Enabled', 'चालू') : pick('Not enabled', 'चालू नहीं')}</Badge>
                </div>
                <p className="mt-1 text-sm text-slate-600">{pick(s.description_en, s.description_hi)}</p>
                <p className="mt-1 text-xs text-slate-500">{pick(s.limitations_en, s.limitations_hi)}</p>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  )
}
