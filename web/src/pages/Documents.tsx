import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorNote, Loading, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { DocumentRow, TemplateSummary } from '../lib/types'
import { useAsync } from '../lib/useAsync'

export default function Documents() {
  const { pick, date } = useI18n()
  const navigate = useNavigate()

  const docs = useAsync(() => api.get<{ documents: DocumentRow[] }>('/documents'), [])
  const templates = useAsync(() => api.get<{ templates: TemplateSummary[] }>('/templates'), [])

  return (
    <div>
      <PageHeader
        eyebrow={pick('Letters, notices and applications', 'पत्र, सूचना और आवेदन')}
        title={pick('Legal document generator', 'कानूनी दस्तावेज़ जनरेटर')}
        description={pick(
          'Pick a reviewed template, answer the questions, and get a draft you can print. Every draft stays marked DRAFT: printing, signing and attestation are still your responsibility.',
          'समीक्षित टेम्पलेट चुनें, प्रश्नों के उत्तर दें और छपाई योग्य मसौदा पाएँ। हर मसौदा ड्राफ्ट ही रहता है: छपाई, हस्ताक्षर और सत्यापन आपकी ज़िम्मेदारी है।',
        )}
      />

      <section className="mb-8">
        <h2 className="mb-3 text-lg font-semibold tracking-tight text-slate-900">{pick('My documents', 'मेरे दस्तावेज़')}</h2>
        {docs.loading ? <Loading /> : null}
        {docs.error ? <ErrorNote error={docs.error} onRetry={docs.reload} /> : null}
        {docs.data && docs.data.documents.length === 0 ? (
          <EmptyState
            title={pick('No documents yet', 'अभी कोई दस्तावेज़ नहीं')}
            description={pick('Choose a template below to create your first draft.', 'पहला मसौदा बनाने के लिए नीचे से टेम्पलेट चुनें।')}
          />
        ) : null}
        {docs.data && docs.data.documents.length > 0 ? (
          <Card>
            <ul className="divide-y divide-slate-100">
              {docs.data.documents.map((d) => (
                <li key={d.id}>
                  <Link to={`/documents/${d.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-slate-50">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{d.title}</p>
                      <p className="text-xs text-slate-500">
                        {d.template_slug} · v{d.version} · {pick('updated', 'अद्यतन')} {date(d.updated_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={d.status === 'finalized' ? 'green' : 'amber'}>
                        {d.status === 'finalized' ? pick('Finalized draft', 'अंतिम मसौदा') : pick('Draft', 'ड्राफ्ट')}
                      </Badge>
                      <Icon name="chevron" size={16} className="text-slate-400" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold tracking-tight text-slate-900">{pick('Start a new document', 'नया दस्तावेज़ शुरू करें')}</h2>
        {templates.loading ? <Loading /> : null}
        {templates.error ? <ErrorNote error={templates.error} onRetry={templates.reload} /> : null}
        <div className="grid gap-4 md:grid-cols-2">
          {templates.data?.templates.map((t) => (
            <Card key={t.slug} className="h-full">
              <CardBody className="flex h-full flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-semibold text-slate-900">{pick(t.title_en, t.title_hi)}</h3>
                  <Badge tone="blue">{t.kind.replace(/_/g, ' ')}</Badge>
                </div>
                <p className="mt-1 flex-1 text-sm text-slate-600">{pick(t.description_en, t.description_hi)}</p>
                <p className="mt-2 text-xs text-slate-500">
                  {pick('Reviewed by', 'समीक्षक')}: {t.reviewed_by} · {date(t.verified_at)}
                </p>
                <div className="mt-3">
                  <Button size="sm" onClick={() => navigate(`/documents/new?template=${encodeURIComponent(t.slug)}`)}>
                    {pick('Use this template', 'यह टेम्पलेट चुनें')}
                    <Icon name="chevron" size={14} />
                  </Button>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      </section>

      <div className="mt-6">
        <Alert tone="warning" title={pick('A draft is not a legal document', 'ड्राफ्ट कानूनी दस्तावेज़ नहीं है')}>
          <p>
            {pick(
              'These templates are starting points reviewed by a legal reviewer for the demo pack. They do not replace a lawyer, they cannot be notarised by this app, and stamp paper requirements differ by purpose and state — confirm them before you pay for stamp paper.',
              'ये टेम्पलेट डेमो सामग्री के लिए कानूनी समीक्षक द्वारा जाँचे गए प्रारंभिक बिंदु हैं। ये वकील का विकल्प नहीं हैं, यह ऐप इन्हें नोटरीकृत नहीं कर सकता, और स्टाम्प पेपर की आवश्यकता प्रयोजन व राज्य के अनुसार बदलती है — खरीदने से पहले पुष्टि करें।',
            )}
          </p>
        </Alert>
      </div>
    </div>
  )
}

export function DocumentCardHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return <CardHeader title={title} subtitle={subtitle} />
}
