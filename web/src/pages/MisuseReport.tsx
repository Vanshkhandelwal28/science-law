import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  CopyButton,
  EmptyState,
  ErrorNote,
  Field,
  Loading,
  PageHeader,
  Select,
  TextInput,
} from '../components/ui'
import { api, downloadBlob } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { MisuseReport as Report, Watch } from '../lib/types'
import { useAsync, useSubmit } from '../lib/useAsync'

// Document misuse reporting.
//
// The output is a DRAFT for the user to file themselves. The backend status
// vocabulary is drafted | downloaded | filed_by_user — there is no "filed",
// because this tool has no channel into any authority.

export default function MisuseReport() {
  const { pick } = useI18n()
  const [params] = useSearchParams()
  const [watchId, setWatchId] = useState(params.get('watch') ?? '')
  const [foundURL, setFoundURL] = useState('')
  const [kind, setKind] = useState('cybercrime_portal')
  const [report, setReport] = useState<Report | null>(null)
  const { busy, error, submit } = useSubmit()

  const watches = useAsync(() => api.get<{ watches: Watch[] }>('/trace/watches'), [])

  const create = async () => {
    if (!watchId) return
    const res = await submit(() =>
      api.post<Report>(`/trace/matches/${watchId}/report`, { found_url: foundURL.trim(), kind }),
    )
    if (res) setReport(res)
  }

  const download = () => {
    if (!report) return
    const blob = new Blob([report.body_md], { type: 'text/markdown;charset=utf-8' })
    downloadBlob(blob, `misuse-report-${report.id.slice(0, 8)}.md`)
  }

  return (
    <div>
      <PageHeader
        eyebrow={pick('Evidence and complaint draft', 'साक्ष्य और शिकायत मसौदा')}
        title={pick('Document misuse reporting', 'दस्तावेज़ दुरुपयोग रिपोर्टिंग')}
        description={pick(
          'If someone is using a copy of your document, put the facts in order, keep a timestamped record, and get a complaint draft you can print and file yourself.',
          'यदि कोई आपके दस्तावेज़ की प्रति का उपयोग कर रहा है, तथ्यों को क्रम में रखें, समय-चिह्नित रिकॉर्ड रखें, और ऐसा शिकायत मसौदा पाएँ जिसे आप स्वयं छापकर दर्ज कर सकें।',
        )}
      />

      <Alert tone="warning" title={pick('You file it, not us', 'दर्ज आप करते हैं, हम नहीं')}>
        <p>
          {pick(
            'LegalEase cannot file a complaint with any authority. You take this draft to cybercrime.gov.in (or call 1930), or to the police station, and submit it there.',
            'लीगलईज़ किसी प्राधिकरण में शिकायत दर्ज नहीं कर सकता। आप यह मसौदा cybercrime.gov.in (या 1930 पर कॉल) या थाने में ले जाकर स्वयं जमा करें।',
          )}
        </p>
      </Alert>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader title={pick('Describe what happened', 'क्या हुआ, बताएँ')} />
          <CardBody className="space-y-3">
            {watches.loading ? <Loading /> : null}
            {watches.error ? <ErrorNote error={watches.error} onRetry={watches.reload} /> : null}
            {watches.data && watches.data.watches.length === 0 ? (
              <EmptyState
                title={pick('No watched documents', 'कोई निगरानी वाला दस्तावेज़ नहीं')}
                description={pick('DocTrace needs to know which document was misused.', 'DocTrace को जानना ज़रूरी है कि कौन-सा दस्तावेज़ दुरुपयोग हुआ।')}
                action={
                  <Link to="/doctrace">
                    <Button size="sm">{pick('Start watching a document', 'दस्तावेज़ पर निगरानी शुरू करें')}</Button>
                  </Link>
                }
              />
            ) : (
              <>
                <Field label={pick('Which document?', 'कौन-सा दस्तावेज़?')} required>
                  <Select
                    value={watchId}
                    onChange={setWatchId}
                    placeholder={pick('Choose a watched document', 'निगरानी वाला दस्तावेज़ चुनें')}
                    options={(watches.data?.watches ?? []).map((w) => ({ value: w.id, label: w.label }))}
                  />
                </Field>
                <Field label={pick('Where did you find it?', 'आपने कहाँ पाया?')} hint={pick('A link, or the page name if there is no link.', 'लिंक, या लिंक न हो तो पेज का नाम।')}>
                  <TextInput value={foundURL} onChange={setFoundURL} placeholder="https://…" inputMode="url" />
                </Field>
                <Field label={pick('Where will you file it?', 'आप इसे कहाँ दर्ज करेंगे?')}>
                  <Select
                    value={kind}
                    onChange={setKind}
                    options={[
                      { value: 'cybercrime_portal', label: pick('Cybercrime portal / 1930', 'साइबर अपराध पोर्टल / 1930') },
                      { value: 'police_station', label: pick('Police station', 'थाना') },
                      { value: 'department', label: pick('Issuing department', 'जारी करने वाला विभाग') },
                      { value: 'platform', label: pick('The website or platform', 'वेबसाइट या प्लेटफ़ॉर्म') },
                    ]}
                  />
                </Field>
                {error ? <ErrorNote error={error} /> : null}
                <Button onClick={create} loading={busy} disabled={!watchId}>
                  {pick('Create complaint draft', 'शिकायत मसौदा बनाएँ')}
                </Button>
              </>
            )}
          </CardBody>
        </Card>

        <div className="space-y-4">
          {report ? (
            <>
              <Card>
                <CardHeader
                  title={pick('Draft complaint', 'शिकायत मसौदा')}
                  subtitle={pick('Status: drafted. Nothing has been sent anywhere.', 'स्थिति: मसौदा। कहीं कुछ भेजा नहीं गया।')}
                  action={
                    <div className="flex gap-2">
                      <CopyButton value={report.body_md} />
                      <Button size="sm" variant="secondary" onClick={download}>
                        {pick('Download', 'डाउनलोड')}
                      </Button>
                    </div>
                  }
                />
                <CardBody>
                  <pre className="doc-paper max-h-[26rem] overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 p-4 text-sm leading-relaxed text-slate-800">
                    {report.body_md}
                  </pre>
                </CardBody>
              </Card>
              <Alert tone="info" title={pick('Next steps', 'आगे के कदम')}>
                <ol className="list-decimal space-y-1 pl-4 text-sm">
                  {(report.next_steps_en ? report.next_steps_en : []).map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </Alert>
            </>
          ) : (
            <Card>
              <CardBody>
                <p className="text-sm text-slate-600">
                  {pick(
                    'Your draft will appear here with the timestamp, the fingerprint of the document, and the link you reported.',
                    'आपका मसौदा यहाँ समय, दस्तावेज़ के फिंगरप्रिंट और आपके बताए लिंक के साथ दिखेगा।',
                  )}
                </p>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
