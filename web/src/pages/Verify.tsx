import { useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { ScanResultView } from '../components/ScanResultView'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorNote,
  Field,
  Mono,
  PageHeader,
  TextArea,
  useFieldId,
} from '../components/ui'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { ScanResponse } from '../lib/types'
import { useAsync, useSubmit } from '../lib/useAsync'

// Stamp and QR verification.
//
// This page is where a false "verified" would do the most damage, so the rules
// are explicit:
//   1. We cannot verify an e-stamp or certificate against a government registry
//      from this installation. No official channel is configured, and we say so
//      before the user types anything.
//   2. What we CAN do is inspect the text inside a QR code (which the user reads
//      with their phone camera) for the indicators of a fake payment or fake
//      certificate request, and check a file against a fingerprint the user
//      recorded earlier.
//   3. "No indicators found" is displayed as exactly that, never as "genuine".

type Verdict = 'verified' | 'suspicious' | 'failed' | 'unavailable' | 'unverified'

export default function Verify() {
  const { pick } = useI18n()
  const [tab, setTab] = useState<'qr' | 'file'>('qr')

  return (
    <div>
      <PageHeader
        eyebrow={pick('Before you trust a document', 'दस्तावेज़ पर भरोसा करने से पहले')}
        title={pick('Stamp and QR verification', 'स्टाम्प और QR सत्यापन')}
        description={pick(
          'Check what a QR code actually contains, and check whether a file is the same one you saved. We will tell you plainly when official verification is not possible on this computer.',
          'जाँचें कि QR कोड में वास्तव में क्या है, और क्या फ़ाइल वही है जो आपने सहेजी थी। जब इस कंप्यूटर पर आधिकारिक सत्यापन संभव न हो तो हम साफ़ बताएँगे।',
        )}
      />

      <div className="mb-4">
        <Alert tone="warning" title={pick('Official verification is not available here', 'यहाँ आधिकारिक सत्यापन उपलब्ध नहीं')}>
          <p>
            {pick(
              'This installation has no connection to any government e-stamp, eSign or certificate registry. A certificate is only "verified" when the issuing portal or the issuing office confirms it. Until then, treat any stamp as unverified — including one that came from this app.',
              'इस इंस्टॉलेशन का किसी सरकारी ई-स्टाम्प, ईसाइन या प्रमाण पत्र रजिस्ट्री से कोई संबंध नहीं है। कोई प्रमाण पत्र तभी "सत्यापित" माना जाता है जब जारी करने वाला पोर्टल या कार्यालय उसकी पुष्टि करे। तब तक किसी भी स्टाम्प को असत्यापित मानें — वह इस ऐप से आया हो तो भी।',
            )}
          </p>
          <p className="mt-2">
            <a href="https://sso.rajasthan.gov.in" target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 font-medium underline">
              {pick('Go to the official Rajasthan portal to verify', 'सत्यापन के लिए आधिकारिक राजस्थान पोर्टल पर जाएँ')}
              <Icon name="globe" size={12} />
            </a>
          </p>
        </Alert>
      </div>

      <div className="mb-4 inline-flex rounded-xl border border-slate-300 bg-white p-1 text-sm">
        <button type="button" onClick={() => setTab('qr')} className={`rounded-lg px-3 py-1.5 ${tab === 'qr' ? 'bg-brand-600 text-white' : 'text-slate-700'}`}>
          {pick('QR code content', 'QR कोड की सामग्री')}
        </button>
        <button type="button" onClick={() => setTab('file')} className={`rounded-lg px-3 py-1.5 ${tab === 'file' ? 'bg-brand-600 text-white' : 'text-slate-700'}`}>
          {pick('Compare with my record', 'मेरे रिकॉर्ड से मिलाएँ')}
        </button>
      </div>

      {tab === 'qr' ? <QrCheck /> : <FileCompare />}

      <VerdictLegend />
    </div>
  )
}

function QrCheck() {
  const { pick } = useI18n()
  const [payload, setPayload] = useState('')
  const [result, setResult] = useState<ScanResponse | null>(null)
  const { busy, error, submit } = useSubmit()
  const id = useFieldId('qr')

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!payload.trim()) return
    const res = await submit(() => api.post<ScanResponse>('/cyber/scan/qr', { payload: payload.trim() }))
    if (res) setResult(res)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader
          title={pick('What does the QR code contain?', 'QR कोड में क्या है?')}
          subtitle={pick(
            'Open your phone camera, point it at the code, and copy the text or link it shows. Do not open the link yet.',
            'फ़ोन का कैमरा खोलें, कोड पर दिखाएँ और जो पाठ या लिंक दिखे उसे कॉपी करें। लिंक अभी न खोलें।',
          )}
        />
        <CardBody>
          <form onSubmit={onSubmit} className="space-y-3">
            <Field label={pick('QR content', 'QR सामग्री')} htmlFor={id} required>
              <TextArea id={id} value={payload} onChange={setPayload} rows={3} placeholder="upi://pay?pa=...&am=499" />
            </Field>
            {error ? <ErrorNote error={error} /> : null}
            <Button type="submit" loading={busy} disabled={!payload.trim()}>
              {pick('Check the content', 'सामग्री जाँचें')}
            </Button>
            <p className="text-xs text-slate-500">
              {pick(
                'We analyse the text only. The link is never opened and no request is made to any server named in it.',
                'हम केवल पाठ का विश्लेषण करते हैं। लिंक कभी नहीं खोला जाता और उसमें लिखे किसी सर्वर पर कोई अनुरोध नहीं भेजा जाता।',
              )}
            </p>
          </form>
        </CardBody>
      </Card>

      <div className="space-y-4">
        {result ? <ScanResultView result={result.result} /> : <Placeholder />}
        <StatusExplainer
          current={
            result
              ? result.result.verdict === 'no_indicators_found'
                ? 'unverified'
                : result.result.risk_score >= 45
                  ? 'suspicious'
                  : 'unverified'
              : null
          }
        />
      </div>
    </div>
  )
}

function FileCompare() {
  const { pick } = useI18n()
  const [file, setFile] = useState<File | null>(null)
  const [recordId, setRecordId] = useState('')
  const [outcome, setOutcome] = useState<CompResult | null>(null)
  const { busy, error, submit } = useSubmit()

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader
          title={pick('Is this the same file I saved?', 'क्या यह वही फ़ाइल है जो मैंने सहेजी थी?')}
          subtitle={pick(
            'Choose a fingerprint you recorded earlier, then the file you were given. We compare them byte for byte.',
            'पहले दर्ज किया गया फिंगरप्रिंट चुनें, फिर जो फ़ाइल मिली है उसे चुनें। हम उन्हें बाइट दर बाइट मिलाते हैं।',
          )}
        />
        <CardBody className="space-y-3">
          <Field label={pick('Fingerprint record', 'फिंगरप्रिंट रिकॉर्ड')} hint={pick('Record one on the Integrity page first.', 'पहले अखंडता पेज पर एक रिकॉर्ड बनाएँ।')}>
            <RecordPicker value={recordId} onChange={setRecordId} />
          </Field>
          <Field label={pick('The file you received', 'जो फ़ाइल आपको मिली')}>
            <input
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm"
            />
          </Field>
          {error ? <ErrorNote error={error} /> : null}
          <Button
            loading={busy}
            disabled={!file || !recordId}
            onClick={async () => {
              if (!file || !recordId) return
              const form = new FormData()
              form.set('record_id', recordId)
              form.set('file', file)
              const res = await submit(() => api.upload<CompResult>('/integrity/compare', form))
              if (res) setOutcome(res)
            }}
          >
            {pick('Compare', 'मिलाएँ')}
          </Button>
        </CardBody>
      </Card>

      <div className="space-y-4">
        {outcome ? (
          <Card>
            <CardHeader
              title={pick('Comparison result', 'तुलना परिणाम')}
              subtitle={<Badge tone={outcome.match ? 'green' : 'red'}>{outcome.match ? pick('Identical', 'बिल्कुल समान') : pick('Different', 'अलग')}</Badge>}
            />
            <CardBody className="space-y-3 text-sm">
              <p className="text-slate-800">{pick(outcome.message_en, outcome.message_hi)}</p>
              <dl className="space-y-2 text-xs">
                <div>
                  <dt className="text-slate-500">{pick('Record', 'रिकॉर्ड')}</dt>
                  <dd className="text-slate-800">{outcome.record_label}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{pick('Expected fingerprint', 'अपेक्षित फिंगरप्रिंट')}</dt>
                  <dd>
                    <Mono>{outcome.expected_sha256}</Mono>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{pick('Fingerprint of this file', 'इस फ़ाइल का फिंगरप्रिंट')}</dt>
                  <dd>
                    <Mono>{outcome.actual_sha256}</Mono>
                  </dd>
                </div>
                <div className="flex gap-6">
                  <span>
                    {pick('Recorded size', 'दर्ज आकार')}: {outcome.expected_size} B
                  </span>
                  <span>
                    {pick('This file', 'यह फ़ाइल')}: {outcome.actual_size} B
                  </span>
                </div>
              </dl>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                {pick(outcome.limitations_en, outcome.limitations_hi)}
              </div>
            </CardBody>
          </Card>
        ) : (
          <Placeholder />
        )}
        <StatusExplainer current={outcome ? (outcome.match ? 'unverified' : 'failed') : null} />
      </div>
    </div>
  )
}

type IntegrityRec = { id: string; label: string; created_at: string }

type CompResult = {
  match: boolean
  record_label: string
  expected_sha256: string
  actual_sha256: string
  expected_size: number
  actual_size: number
  message_en: string
  message_hi: string
  limitations_en: string
  limitations_hi: string
}

function RecordPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { pick } = useI18n()
  const { data, loading, error, reload } = useAsync(
    () => api.get<{ records: IntegrityRec[] }>('/integrity/records'),
    [],
  )

  if (loading) return <p className="text-sm text-slate-500">{pick('Loading your records…', 'आपके रिकॉर्ड लोड हो रहे हैं…')}</p>

  if (error) {
    return (
      <div>
        <p className="text-sm text-rose-700">{pick('Could not load your fingerprint records.', 'आपके फिंगरप्रिंट रिकॉर्ड लोड नहीं हो सके।')}</p>
        <button type="button" onClick={reload} className="mt-1 text-xs text-brand-700 hover:underline">
          {pick('Try again', 'फिर कोशिश करें')}
        </button>
      </div>
    )
  }

  if (!data || data.records.length === 0) {
    return <p className="text-sm text-slate-500">{pick('You have not recorded any fingerprint yet. Do that on the Integrity page.', 'आपने अभी कोई फिंगरप्रिंट दर्ज नहीं किया। यह अखंडता पेज पर करें।')}</p>
  }

  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
    >
      <option value="">{pick('Choose a record', 'रिकॉर्ड चुनें')}</option>
      {data.records.map((r) => (
        <option key={r.id} value={r.id}>
          {r.label}
        </option>
      ))}
    </select>
  )
}

function Placeholder() {
  const { pick } = useI18n()
  return (
    <Card>
      <CardBody>
        <p className="text-sm text-slate-600">
          {pick('The result will appear here. Nothing is checked until you press the button.', 'परिणाम यहाँ दिखेगा। बटन दबाने तक कुछ जाँचा नहीं जाता।')}
        </p>
      </CardBody>
    </Card>
  )
}

function StatusExplainer({ current }: { current: Verdict | null }) {
  const { pick } = useI18n()
  const rows: { key: Verdict; tone: 'green' | 'amber' | 'red' | 'neutral'; en: string; hi: string }[] = [
    { key: 'verified', tone: 'green', en: 'Verified — an official source confirmed it', hi: 'सत्यापित — किसी आधिकारिक स्रोत ने पुष्टि की' },
    { key: 'suspicious', tone: 'amber', en: 'Suspicious — indicators of a problem were found', hi: 'संदिग्ध — समस्या के संकेत मिले' },
    { key: 'failed', tone: 'red', en: 'Failed — the check did not pass', hi: 'विफल — जाँच पास नहीं हुई' },
    { key: 'unavailable', tone: 'neutral', en: 'Unavailable — this check cannot run here', hi: 'अनुपलब्ध — यह जाँच यहाँ नहीं चल सकती' },
    { key: 'unverified', tone: 'neutral', en: 'Unverified — nothing official was confirmed', hi: 'असत्यापित — कुछ भी आधिकारिक पुष्टि नहीं हुई' },
  ]
  return (
    <Card>
      <CardHeader title={pick('What the four states mean', 'चार स्थितियों का अर्थ')} />
      <CardBody>
        <ul className="space-y-2 text-sm">
          {rows.map((r) => (
            <li key={r.key} className={`flex items-start gap-2 rounded-xl px-3 py-2 ${current === r.key ? 'bg-slate-50 ring-1 ring-slate-200' : ''}`}>
              <Badge tone={r.tone}>{pick(r.en.split(' — ')[0], r.hi.split(' — ')[0])}</Badge>
              <span className="text-slate-600">{pick(r.en.split(' — ')[1], r.hi.split(' — ')[1])}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">
          {pick(
            'This build cannot produce a "verified" state, because no official verification channel is configured. That is a limitation, not an oversight.',
            'यह बिल्ड "सत्यापित" स्थिति नहीं दे सकता, क्योंकि कोई आधिकारिक सत्यापन चैनल सेट नहीं है। यह एक सीमा है, चूक नहीं।',
          )}
        </p>
      </CardBody>
    </Card>
  )
}

function VerdictLegend() {
  const { pick } = useI18n()
  return (
    <p className="mt-4 text-xs text-slate-500">
      <Icon name="warning" size={12} className="mr-1 inline" />
      {pick(
        'A genuine-looking stamp, a matching hash or an official-looking URL is not proof by itself. Verify with the issuing office whenever money or a legal right depends on it.',
        'असली जैसा दिखने वाला स्टाम्प, मिलता हैश या आधिकारिक जैसा URL अपने आप प्रमाण नहीं है। जहाँ पैसा या कानूनी अधिकार दाँव पर हो, वहाँ जारी करने वाले कार्यालय से पुष्टि करें।',
      )}
    </p>
  )
}
