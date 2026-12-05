import { Link, useParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Alert, Badge, Card, CardBody, CardHeader, ErrorNote, Facts, Loading, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { ServiceDetail as ServiceDetailType } from '../lib/types'
import { useAsync } from '../lib/useAsync'

export default function ServiceDetail() {
  const { slug = '' } = useParams()
  const { pick, date } = useI18n()
  const { data, loading, error, reload } = useAsync(
    () => api.get<{ service: ServiceDetailType }>(`/services/${encodeURIComponent(slug)}`),
    [slug],
  )

  if (loading) return <Loading />
  if (error) return <ErrorNote error={error} onRetry={reload} />
  if (!data) return null

  const s = data.service

  return (
    <div>
      <nav className="mb-3 text-sm text-slate-500">
        <Link to="/services" className="hover:underline">
          {pick('Service finder', 'सेवा खोजक')}
        </Link>{' '}
        <span aria-hidden="true">/</span> <span className="text-slate-700">{pick(s.name_en, s.name_hi)}</span>
      </nav>

      <PageHeader
        eyebrow={pick(s.department_en, s.department_hi)}
        title={pick(s.name_en, s.name_hi)}
        description={pick(s.summary_en, s.summary_hi)}
        actions={
          <a
            href={s.official_url}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700"
          >
            {pick('Open official portal', 'आधिकारिक पोर्टल खोलें')}
            <Icon name="globe" size={16} />
          </a>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title={pick('How to apply, step by step', 'आवेदन कैसे करें, चरण दर चरण')} />
            <CardBody>
              <ol className="space-y-4">
                {s.steps.map((step) => (
                  <li key={step.step_no} className="flex gap-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">
                      {step.step_no}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{pick(step.title_en, step.title_hi)}</p>
                      <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{pick(step.detail_en, step.detail_hi)}</p>
                      {step.tip_en || step.tip_hi ? (
                        <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                          <span className="font-semibold">{pick('Practical tip', 'व्यावहारिक सुझाव')}: </span>
                          {pick(step.tip_en, step.tip_hi)}
                        </p>
                      ) : null}
                      {step.official_url ? (
                        <a
                          href={step.official_url}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="mt-1 inline-flex items-center gap-1 text-xs text-brand-700 hover:underline"
                        >
                          {pick('Official page for this step', 'इस चरण का आधिकारिक पेज')}
                          <Icon name="chevron" size={12} />
                        </a>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={pick('What you need', 'आपको क्या चाहिए')} subtitle={pick('Requirements marked mandatory are the usual minimum.', 'अनिवार्य चिह्नित दस्तावेज़ सामान्यतः न्यूनतम आवश्यक होते हैं।')} />
            <CardBody>
              <ul className="divide-y divide-slate-100">
                {s.documents.map((d, i) => (
                  <li key={i} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                    <div>
                      <p className="text-sm font-medium text-slate-900">{pick(d.name_en, d.name_hi)}</p>
                      {d.notes_en || d.notes_hi ? (
                        <p className="text-xs text-slate-500">{pick(d.notes_en, d.notes_hi)}</p>
                      ) : null}
                    </div>
                    <Badge tone={d.requirement === 'mandatory' ? 'red' : d.requirement === 'conditional' ? 'amber' : 'neutral'}>
                      {d.requirement === 'mandatory'
                        ? pick('Mandatory', 'अनिवार्य')
                        : d.requirement === 'conditional'
                          ? pick('Sometimes', 'कभी-कभी')
                          : pick('Optional', 'वैकल्पिक')}
                    </Badge>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          {s.common_rejections.length > 0 ? (
            <Card>
              <CardHeader
                title={pick('Why applications get rejected', 'आवेदन क्यों अस्वीकार होते हैं')}
                subtitle={pick('From the department’s own guidance — check this before you submit.', 'विभाग के अपने दिशानिर्देश से — जमा करने से पहले यह जाँचें।')}
              />
              <CardBody>
                <ul className="space-y-3">
                  {s.common_rejections.map((r, i) => (
                    <li key={i} className="rounded-xl border border-slate-200 px-4 py-3">
                      <p className="text-sm font-medium text-slate-900">{pick(r.reason_en, r.reason_hi)}</p>
                      <p className="mt-1 text-sm text-slate-600">
                        <span className="font-medium text-slate-700">{pick('Fix', 'समाधान')}: </span>
                        {pick(r.fix_en, r.fix_hi)}
                      </p>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title={pick('At a glance', 'एक नज़र में')} />
            <CardBody>
              <Facts
                items={[
                  { label: pick('Fee', 'शुल्क'), value: pick(s.fee_summary_en, s.fee_summary_hi) || '—' },
                  {
                    label: pick('Typical time', 'सामान्य समय'),
                    value: `${s.days_min}–${s.days_max} ${pick('working days', 'कार्य दिवस')}`,
                  },
                  {
                    label: pick('Validity', 'वैधता'),
                    value: s.validity_months > 0 ? `${s.validity_months} ${pick('months', 'महीने')}` : pick('No fixed validity stated', 'निश्चित वैधता नहीं दी गई'),
                  },
                  { label: pick('Channel', 'माध्यम'), value: s.channel.replace(/_/g, ' ') },
                  { label: pick('Last checked', 'अंतिम जाँच'), value: date(s.verified_at) },
                  { label: pick('Reviewed by', 'समीक्षक'), value: s.reviewed_by },
                ]}
              />
            </CardBody>
          </Card>

          <Alert tone="neutral" title={pick('Fees and rules change', 'शुल्क और नियम बदलते हैं')}>
            <p>
              {pick(
                'This record was checked on the date above and is dated on purpose. Confirm the current fee at the counter or on the official portal before you pay anything.',
                'यह रिकॉर्ड ऊपर दी तारीख को जाँचा गया है और जानबूझकर दिनांकित है। भुगतान से पहले काउंटर या आधिकारिक पोर्टल पर वर्तमान शुल्क की पुष्टि करें।',
              )}
            </p>
          </Alert>

          <Card>
            <CardBody>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{pick('Source', 'स्रोत')}</p>
              <a href={s.source_url} target="_blank" rel="noreferrer noopener" className="mt-1 block break-all text-sm text-brand-700 hover:underline">
                {s.source_url}
              </a>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{pick('Related tools', 'संबंधित टूल')}</p>
              <ul className="mt-1 space-y-1 text-sm">
                <li>
                  <Link to="/tracker" className="text-brand-700 hover:underline">
                    {pick('Track this application', 'इस आवेदन को ट्रैक करें')}
                  </Link>
                </li>
                <li>
                  <Link to="/schemes" className="text-brand-700 hover:underline">
                    {pick('Check scheme eligibility', 'योजना पात्रता जाँचें')}
                  </Link>
                </li>
                <li>
                  <Link to="/verify" className="text-brand-700 hover:underline">
                    {pick('Verify a certificate stamp or QR', 'प्रमाण पत्र का स्टाम्प या QR जाँचें')}
                  </Link>
                </li>
              </ul>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  )
}
