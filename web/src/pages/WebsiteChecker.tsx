import { useState, type FormEvent } from 'react'
import { ScanResultView } from '../components/ScanResultView'
import { Alert, Button, Card, CardBody, CardHeader, ErrorNote, Field, Loading, PageHeader, TextInput, useFieldId } from '../components/ui'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { ScanResponse } from '../lib/types'
import { useAsync, useSubmit } from '../lib/useAsync'

// "Is this a fake government website?"
//
// The honest answer this build can give: it compares the domain against a fixed
// allowlist of government domains. A domain that is not on the list is *not*
// called fake — it is reported as "not on the official list", which is a fact.
// Deciding intent would need evidence this tool does not have.

export default function WebsiteChecker() {
  const { pick } = useI18n()
  const [url, setUrl] = useState('')
  const [result, setResult] = useState<ScanResponse | null>(null)
  const { busy, error, submit, clearError } = useSubmit()
  const id = useFieldId('website')
  const allow = useAsync(() => api.get<{ domains: { domain: string; kind: string; note_en: string; note_hi: string }[] }>('/cyber/allowlist'), [])

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    clearError()
    if (!url.trim()) return
    const res = await submit(() => api.post<ScanResponse>('/cyber/scan/website', { url: url.trim() }))
    if (res) setResult(res)
  }

  return (
    <div>
      <PageHeader
        eyebrow={pick('Lookalike domains', 'मिलते-जुलते डोमेन')}
        title={pick('Fake government website checker', 'नकली सरकारी वेबसाइट जाँच')}
        description={pick(
          'Government of India sites end in .gov.in or .nic.in. This tool compares the domain you were given with the official list — it does not judge intent.',
          'भारत सरकार की साइटें .gov.in या .nic.in पर समाप्त होती हैं। यह टूल दिए गए डोमेन की तुलना आधिकारिक सूची से करता है — यह नीयत का अनुमान नहीं लगाता।',
        )}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader title={pick('Check a website address', 'वेबसाइट पता जाँचें')} />
          <CardBody>
            <form onSubmit={onSubmit} className="space-y-3">
              <Field
                label={pick('Website address', 'वेबसाइट पता')}
                htmlFor={id}
                required
                hint={pick('Paste exactly what you received, including any extra words before the domain.', 'जो मिला है वही चिपकाएँ, डोमेन से पहले के अतिरिक्त शब्दों सहित।')}
              >
                <TextInput id={id} value={url} onChange={setUrl} inputMode="url" placeholder="https://rajasthan-gov-scheme.xyz/apply" />
              </Field>
              {error ? <ErrorNote error={error} /> : null}
              <Button type="submit" loading={busy} disabled={!url.trim()}>
                {pick('Check the domain', 'डोमेन जाँचें')}
              </Button>
              <p className="text-xs text-slate-500">
                {pick(
                  'We never open the page. Nothing is downloaded and no request is sent to the site.',
                  'हम पेज कभी नहीं खोलते। कुछ डाउनलोड नहीं होता और साइट पर कोई अनुरोध नहीं भेजा जाता।',
                )}
              </p>
            </form>
          </CardBody>
        </Card>

        <div className="space-y-4">
          {result ? (
            <ScanResultView result={result.result} />
          ) : (
            <Alert tone="info" title={pick('How to read the result', 'परिणाम कैसे पढ़ें')}>
              <ul className="list-disc space-y-1 pl-4">
                <li>{pick('On the official list: the domain belongs to a government body.', 'आधिकारिक सूची में: डोमेन किसी सरकारी निकाय का है।')}</li>
                <li>{pick('Not on the list: we cannot confirm it is official. It is not automatically fake either.', 'सूची में नहीं: हम पुष्टि नहीं कर सकते कि यह आधिकारिक है। इसका अर्थ अपने आप नकली भी नहीं।')}</li>
                <li>{pick('Indicators found: lookalike spelling, a strange ending, or a payment request.', 'संकेत मिले: मिलती-जुलती वर्तनी, अजीब अंत, या भुगतान माँग।')}</li>
              </ul>
            </Alert>
          )}
          <Alert tone="warning" title={pick('Never enter an OTP on a site you reached from a link', 'जिस साइट पर लिंक से पहुँचे वहाँ ओटीपी कभी न डालें')}>
            <p>
              {pick(
                'Type the department name into your browser and navigate from the official portal instead. A page that looks exactly like the real one can still be a copy.',
                'विभाग का नाम ब्राउज़र में लिखकर आधिकारिक पोर्टल से जाएँ। बिल्कुल असली जैसा दिखने वाला पेज भी नकल हो सकता है।',
              )}
            </p>
          </Alert>
        </div>
      </div>

      <Card className="mt-4">
        <CardHeader
          title={pick('Government domains recognised by this build', 'इस बिल्ड में मान्य सरकारी डोमेन')}
          subtitle={pick('Loaded from the local allowlist table. Adding a domain requires a code change and review.', 'स्थानीय allowlist तालिका से लोड। डोमेन जोड़ने के लिए कोड बदलना और समीक्षा चाहिए।')}
        />
        <CardBody>
          {allow.loading ? <Loading /> : null}
          {allow.error ? <ErrorNote error={allow.error} onRetry={allow.reload} /> : null}
          <ul className="grid gap-1.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {allow.data?.domains.map((d) => (
              <li key={d.domain} className="rounded-lg border border-slate-200 px-3 py-1.5">
                <span className="font-mono text-xs text-slate-800">{d.domain}</span>
                <span className="ml-2 text-xs text-slate-500">{pick(d.note_en, d.note_hi)}</span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  )
}
