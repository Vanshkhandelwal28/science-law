import { useState } from 'react'
import { Alert, Badge, Button, Card, CardBody, CardHeader, CopyButton, EmptyState, ErrorNote, Field, Loading, Mono, PageHeader, TextInput, useToast } from '../components/ui'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { IntegrityRecord } from '../lib/types'
import { useAsync, useSubmit } from '../lib/useAsync'

// Document integrity verification.
//
// A SHA-256 hash answers one question: is this byte-for-byte the same file I had
// before? It answers nothing about whether the original document was genuine.
// Both halves of that sentence are on the screen at all times.

export default function Integrity() {
  const { pick, date } = useI18n()
  const toast = useToast()
  const [file, setFile] = useState<File | null>(null)
  const [label, setLabel] = useState('')
  const [hashed, setHashed] = useState<{ sha256: string; size_bytes: number; file_name: string } | null>(null)
  const { busy, error, submit } = useSubmit()
  const records = useAsync(() => api.get<{ records: IntegrityRecord[] }>('/integrity/records'), [])

  const hashOnly = async () => {
    if (!file) return
    const form = new FormData()
    form.set('file', file)
    const res = await submit(() => api.upload<{ sha256: string; size_bytes: number; file_name: string }>('/integrity/hash', form))
    if (res) setHashed(res)
  }

  const record = async () => {
    if (!file) return
    const form = new FormData()
    form.set('file', file)
    form.set('label', label.trim() || file.name)
    const res = await submit(() => api.upload<{ id: string; sha256: string }>('/integrity/records', form))
    if (res) {
      toast.push('success', pick('Fingerprint recorded.', 'फिंगरप्रिंट दर्ज हुआ।'))
      setHashed({ sha256: res.sha256, size_bytes: file.size, file_name: file.name })
      setLabel('')
      await records.reload()
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={pick('Has anyone changed this file?', 'क्या किसी ने यह फ़ाइल बदली?')}
        title={pick('Document integrity verification', 'दस्तावेज़ अखंडता सत्यापन')}
        description={pick(
          'A fingerprint (SHA-256) is calculated on this computer. Record it now, and later you can prove whether a copy is identical.',
          'इसी कंप्यूटर पर फिंगरप्रिंट (SHA-256) बनता है। अभी दर्ज करें, और बाद में साबित करें कि कोई प्रति बिल्कुल वैसी ही है या नहीं।',
        )}
      />

      <Alert tone="neutral" title={pick('What a matching fingerprint means — and does not mean', 'मिलता फिंगरप्रिंट क्या बताता है — और क्या नहीं')}>
        <p>
          {pick(
            'If two files have the same SHA-256, they are byte-for-byte identical. That proves the copy has not been altered since you recorded it. It does not prove the original document was issued by the government — for that, verify with the issuing office.',
            'यदि दो फ़ाइलों का SHA-256 समान है, वे बाइट दर बाइट समान हैं। यह साबित करता है कि दर्ज करने के बाद प्रति में बदलाव नहीं हुआ। यह साबित नहीं करता कि मूल दस्तावेज़ सरकार ने जारी किया था — उसके लिए जारी करने वाले कार्यालय से पुष्टि करें।',
          )}
        </p>
      </Alert>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader title={pick('Hash or record a file', 'फ़ाइल का हैश बनाएँ या दर्ज करें')} subtitle={pick('The file is read locally and not stored unless you record it.', 'फ़ाइल स्थानीय रूप से पढ़ी जाती है और जब तक आप दर्ज न करें, सहेजी नहीं जाती।')} />
          <CardBody className="space-y-3">
            <input
              type="file"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null)
                setHashed(null)
              }}
              className="block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm"
            />
            <Field label={pick('Label (optional)', 'लेबल (वैकल्पिक)')} hint={pick('e.g. "Domicile certificate, issued 12 Mar 2026".', 'जैसे "मूल निवास प्रमाण पत्र, जारी 12 मार्च 2026"।')}>
              <TextInput value={label} onChange={setLabel} placeholder={pick('What is this document?', 'यह कौन-सा दस्तावेज़ है?')} />
            </Field>
            {error ? <ErrorNote error={error} /> : null}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={hashOnly} loading={busy} disabled={!file}>
                {pick('Just show the fingerprint', 'केवल फिंगरप्रिंट दिखाएँ')}
              </Button>
              <Button onClick={record} loading={busy} disabled={!file}>
                {pick('Record it for later', 'बाद के लिए दर्ज करें')}
              </Button>
            </div>

            {hashed ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{pick('SHA-256', 'SHA-256')}</p>
                <p className="mt-1">
                  <Mono>{hashed.sha256}</Mono>
                </p>
                <p className="mt-2 text-xs text-slate-600">
                  {hashed.file_name} · {hashed.size_bytes} {pick('bytes', 'बाइट')}
                </p>
                <div className="mt-2">
                  <CopyButton value={hashed.sha256} label={pick('Copy fingerprint', 'फिंगरप्रिंट कॉपी करें')} />
                </div>
              </div>
            ) : null}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title={pick('Your recorded fingerprints', 'आपके दर्ज फिंगरप्रिंट')}
            action={
              <Button size="sm" variant="secondary" onClick={records.reload}>
                {pick('Refresh', 'ताज़ा करें')}
              </Button>
            }
          />
          <CardBody>
            {records.loading ? <Loading /> : null}
            {records.error ? <ErrorNote error={records.error} onRetry={records.reload} /> : null}
            {records.data && records.data.records.length === 0 ? (
              <EmptyState title={pick('Nothing recorded yet', 'अभी कुछ दर्ज नहीं')} description={pick('Record a fingerprint so you can check a copy later.', 'फिंगरप्रिंट दर्ज करें ताकि बाद में प्रति जाँच सकें।')} />
            ) : null}
            <ul className="divide-y divide-slate-100">
              {records.data?.records.map((r) => (
                <li key={r.id} className="py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900">{r.label}</p>
                    <Badge tone="neutral">{date(r.created_at)}</Badge>
                  </div>
                  <p className="mt-1">
                    <Mono>{r.sha256.slice(0, 32)}…</Mono>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {r.file_name || '—'} · {r.size_bytes} {pick('bytes', 'बाइट')}
                  </p>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
