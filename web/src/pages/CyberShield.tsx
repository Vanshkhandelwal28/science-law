import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { ScanResultView, VerdictBadge } from '../components/ScanResultView'
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorNote,
  Field,
  Loading,
  PageHeader,
  TextArea,
  TextInput,
  useFieldId,
} from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import type { ScanResponse, ScanRow } from '../lib/types'
import { useAsync, useSubmit } from '../lib/useAsync'

type Tab = 'url' | 'message' | 'qr'

export default function CyberShield() {
  const { pick } = useI18n()
  const { user } = useAuth()
  const [tab, setTab] = useState<Tab>('url')
  const [result, setResult] = useState<ScanResponse | null>(null)
  const [history, setHistory] = useState<ScanRow[] | null>(null)

  const refreshHistory = () => {
    if (!user) return
    api
      .get<{ scans: ScanRow[] }>('/cyber/scans')
      .then((r) => setHistory(r.scans))
      .catch(() => setHistory([]))
  }

  return (
    <div>
      <PageHeader
        eyebrow={pick('Fraud checks', 'धोखाधड़ी जाँच')}
        title={pick('CyberShield dashboard', 'साइबरशील्ड डैशबोर्ड')}
        description={pick(
          'Check a link, a message or a QR payload for the patterns used in phishing and payment fraud. Everything runs on this computer, and nothing is ever opened or fetched.',
          'फिशिंग और भुगतान धोखाधड़ी में इस्तेमाल होने वाले पैटर्न के लिए लिंक, संदेश या QR सामग्री जाँचें। सब कुछ इसी कंप्यूटर पर चलता है, और कुछ भी खोला या लाया नहीं जाता।',
        )}
        actions={
          <>
            <Link to="/website-checker">
              <Button size="sm" variant="secondary">
                {pick('Website checker', 'वेबसाइट जाँच')}
              </Button>
            </Link>
            <Link to="/malware">
              <Button size="sm" variant="secondary">
                {pick('File scan', 'फ़ाइल स्कैन')}
              </Button>
            </Link>
          </>
        }
      />

      <Alert tone="neutral" title={pick('What this does not do', 'यह क्या नहीं करता')}>
        <p>
          {pick(
            'It does not open the link, download the page, or ask any outside service about it. That means it cannot see a site that is brand new or one that only turns malicious later. A low score is "nothing suspicious in the text", not a guarantee.',
            'यह लिंक नहीं खोलता, पेज डाउनलोड नहीं करता, और किसी बाहरी सेवा से इसके बारे में नहीं पूछता। इसका अर्थ है कि यह बिल्कुल नई साइट या बाद में खतरनाक बनने वाली साइट नहीं देख सकता। कम स्कोर का अर्थ "पाठ में कुछ संदिग्ध नहीं" है, गारंटी नहीं।',
          )}
        </p>
      </Alert>

      <div className="my-4 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <CardHeader
            title={pick('Run a check', 'जाँच चलाएँ')}
            subtitle={pick('Pick what you want to inspect.', 'जाँचने के लिए चुनें।')}
          />
          <CardBody>
            <div className="mb-4 flex flex-wrap gap-2">
              {(
                [
                  ['url', pick('Link', 'लिंक'), 'globe'],
                  ['message', pick('Message', 'संदेश'), 'chat'],
                  ['qr', pick('QR content', 'QR सामग्री'), 'stamp'],
                ] as const
              ).map(([key, label, icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setTab(key)
                    setResult(null)
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm ${
                    tab === key ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon name={icon} size={14} />
                  {label}
                </button>
              ))}
            </div>

            <Scanner
              tab={tab}
              onResult={(r) => {
                setResult(r)
                refreshHistory()
              }}
            />

            <p className="mt-3 text-xs text-slate-500">
              {user
                ? pick('Signed-in checks are saved to your history.', 'साइन-इन जाँच आपके इतिहास में सहेजी जाती हैं।')
                : pick('Sign in to keep a history of what you checked.', 'क्या जाँचा, इसका इतिहास रखने के लिए साइन इन करें।')}
            </p>
          </CardBody>
        </Card>

        <div className="space-y-4">
          {result ? (
            <ScanResultView result={result.result} />
          ) : (
            <Card>
              <CardBody>
                <p className="text-sm text-slate-600">
                  {pick(
                    'Results appear here with the exact verdict, the indicators found, and what was not checked.',
                    'परिणाम यहाँ सटीक निर्णय, मिले संकेत, और क्या जाँचा नहीं गया — सब के साथ दिखेंगे।',
                  )}
                </p>
              </CardBody>
            </Card>
          )}
          <Alert tone="warning" title={pick('If you already lost money', 'यदि पैसा जा चुका है')}>
            <p>
              {pick('Call 1930 (national cybercrime helpline) and report at cybercrime.gov.in immediately. Reporting fast gives the best chance of a freeze. Do not wait for this tool.', 'तुरंत 1930 (राष्ट्रीय साइबर अपराध हेल्पलाइन) पर कॉल करें और cybercrime.gov.in पर शिकायत करें। जल्दी शिकायत से फ्रीज़ होने की संभावना सबसे अच्छी है। इस टूल का इंतज़ार न करें।')}
            </p>
          </Alert>
        </div>
      </div>

      {user ? <History history={history} onLoad={refreshHistory} /> : null}
    </div>
  )
}

function Scanner({ tab, onResult }: { tab: Tab; onResult: (r: ScanResponse) => void }) {
  const { pick } = useI18n()
  const [text, setText] = useState('')
  const { busy, error, submit } = useSubmit()
  const id = useFieldId('scan-input')

  const submitForm = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    const path = tab === 'url' ? '/cyber/scan/url' : tab === 'message' ? '/cyber/scan/message' : '/cyber/scan/qr'
    const body = tab === 'url' ? { url: text.trim() } : tab === 'message' ? { text: text.trim() } : { payload: text.trim() }
    const res = await submit(() => api.post<ScanResponse>(path, body))
    if (res) onResult(res)
  }

  const placeholder =
    tab === 'url'
      ? 'https://example-bank-verify.xyz/login'
      : tab === 'message'
        ? pick('Paste the SMS or WhatsApp message here.', 'यहाँ SMS या WhatsApp संदेश चिपकाएँ।')
        : 'upi://pay?pa=someone@upi&am=999'

  return (
    <form onSubmit={submitForm} className="space-y-3">
      <Field
        label={
          tab === 'url'
            ? pick('Link to check', 'जाँचने का लिंक')
            : tab === 'message'
              ? pick('Message text', 'संदेश का पाठ')
              : pick('QR content', 'QR सामग्री')
        }
        htmlFor={id}
        required
      >
        {tab === 'url' ? (
          <TextInput id={id} value={text} onChange={setText} inputMode="url" placeholder={placeholder} />
        ) : (
          <TextArea id={id} value={text} onChange={setText} rows={4} placeholder={placeholder} />
        )}
      </Field>
      {error ? <ErrorNote error={error} /> : null}
      <Button type="submit" loading={busy} disabled={!text.trim()}>
        {pick('Check it', 'जाँचें')}
      </Button>
      <p className="text-xs text-slate-500">
        {pick(
          'Only a short redacted preview is stored with the result, never the full message.',
          'परिणाम के साथ केवल छोटा, संवेदनशील जानकारी हटाया हुआ अंश सहेजा जाता है, पूरा संदेश कभी नहीं।',
        )}
      </p>
    </form>
  )
}

function History({ history, onLoad }: { history: ScanRow[] | null; onLoad: () => void }) {
  const { pick, date } = useI18n()
  const { data, loading, error, reload } = useAsync(() => api.get<{ scans: ScanRow[] }>('/cyber/scans'), [])
  const rows = history ?? data?.scans ?? []

  if (loading && !history) return <Loading />
  if (error) return <ErrorNote error={error} onRetry={reload} />

  return (
    <Card>
      <CardHeader
        title={pick('Your recent checks', 'आपकी हाल की जाँच')}
        action={
          <Button size="sm" variant="secondary" onClick={() => { reload(); onLoad() }}>
            {pick('Refresh', 'ताज़ा करें')}
          </Button>
        }
      />
      <CardBody>
        {rows.length === 0 ? (
          <EmptyState title={pick('No checks yet', 'अभी कोई जाँच नहीं')} description={pick('Run a check above and it will appear here.', 'ऊपर जाँच चलाएँ, वह यहाँ दिखेगी।')} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm text-slate-800">{s.input_preview || '—'}</p>
                  <p className="text-xs text-slate-500">
                    {s.scan_type} · {date(s.created_at)} · {pick('score', 'स्कोर')} {s.risk_score}
                  </p>
                </div>
                <VerdictBadge verdict={s.verdict} />
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}
