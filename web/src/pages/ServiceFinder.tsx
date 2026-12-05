import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import {
  Badge,
  Card,
  CardBody,
  EmptyState,
  ErrorNote,
  Field,
  Loading,
  PageHeader,
  Select,
  TextInput,
  useFieldId,
} from '../components/ui'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { ServiceSummary } from '../lib/types'
import { useAsync } from '../lib/useAsync'

// Server-side search: the query string goes to /services, and the backend does
// the bilingual LIKE match. Doing it client-side would silently ignore records
// outside the first page.

export default function ServiceFinder() {
  const { pick, date } = useI18n()
  const searchId = useFieldId('search')
  const categoryId = useFieldId('category')

  const [term, setTerm] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [category, setCategory] = useState('')
  const state = localStorage.getItem('legalease.state') ?? ''

  const { data, loading, error, reload } = useAsync(() => {
    const params = new URLSearchParams()
    if (state) params.set('state', state)
    if (submitted) params.set('q', submitted)
    if (category) params.set('category', category)
    return api.get<{ services: ServiceSummary[] }>(`/services?${params.toString()}`)
  }, [state, submitted, category])

  const categories = useMemo(() => {
    const list = data?.services.map((s) => s.category) ?? []
    return Array.from(new Set(list)).sort()
  }, [data])

  return (
    <div>
      <PageHeader
        eyebrow={pick('Certificates and services', 'प्रमाण पत्र और सेवाएँ')}
        title={pick('Find a government service', 'सरकारी सेवा खोजें')}
        description={pick(
          'Plain-language steps, the documents you need, realistic timelines, and the reasons applications usually come back unpaid or rejected.',
          'आसान भाषा में चरण, आवश्यक दस्तावेज़, वास्तविक समय-सीमा, और वे कारण जिनसे आवेदन अक्सर लौटाए या अस्वीकार होते हैं।',
        )}
      />

      <Card className="mb-5">
        <CardBody>
          <form
            className="grid gap-3 sm:grid-cols-[2fr_1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault()
              setSubmitted(term.trim())
            }}
          >
            <Field label={pick('Search by name or keyword', 'नाम या शब्द से खोजें')} htmlFor={searchId}>
              <TextInput
                id={searchId}
                value={term}
                onChange={setTerm}
                placeholder={pick('e.g. domicile, income, pension', 'जैसे मूल निवास, आय, पेंशन')}
                inputMode="search"
              />
            </Field>
            <Field label={pick('Category', 'श्रेणी')} htmlFor={categoryId}>
              <Select
                id={categoryId}
                value={category}
                onChange={setCategory}
                placeholder={pick('All categories', 'सभी श्रेणियाँ')}
                options={categories.map((c) => ({ value: c, label: c.replace(/_/g, ' ') }))}
              />
            </Field>
            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700"
              >
                {pick('Search', 'खोजें')}
              </button>
              {submitted || category ? (
                <button
                  type="button"
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-50"
                  onClick={() => {
                    setTerm('')
                    setSubmitted('')
                    setCategory('')
                  }}
                >
                  {pick('Clear', 'साफ़ करें')}
                </button>
              ) : null}
            </div>
          </form>
          <p className="mt-2 text-xs text-slate-500">
            {state ? pick(`Showing services for ${state}.`, `${state} की सेवाएँ दिखाई जा रही हैं।`) : pick('No state chosen yet.', 'अभी राज्य नहीं चुना।')}{' '}
            <Link to="/state" className="text-brand-700 hover:underline">
              {pick('Change state', 'राज्य बदलें')}
            </Link>
          </p>
        </CardBody>
      </Card>

      {loading ? <Loading /> : null}
      {error ? <ErrorNote error={error} onRetry={reload} /> : null}

      {data && data.services.length === 0 ? (
        <EmptyState
          title={pick('No service matches that search', 'इस खोज से कोई सेवा नहीं मिली')}
          description={pick(
            'Try a shorter word, or clear the category filter. Only services with reviewed content appear here.',
            'छोटा शब्द आज़माएँ या श्रेणी फ़िल्टर हटाएँ। यहाँ केवल समीक्षित सामग्री वाली सेवाएँ दिखती हैं।',
          )}
        />
      ) : null}

      {data && data.services.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {data.services.map((s) => (
            <Link key={s.slug} to={`/services/${s.slug}`} className="group">
              <Card className="h-full transition group-hover:border-brand-300 group-hover:shadow-md">
                <CardBody>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-base font-semibold text-slate-900">{pick(s.name_en, s.name_hi)}</h2>
                    <Badge tone="neutral">{s.category.replace(/_/g, ' ')}</Badge>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">{pick(s.summary_en, s.summary_hi)}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600">
                    <div>
                      <dt className="text-slate-500">{pick('Typical time', 'सामान्य समय')}</dt>
                      <dd className="font-medium text-slate-800">
                        {s.days_min}–{s.days_max} {pick('days', 'दिन')}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">{pick('Department', 'विभाग')}</dt>
                      <dd className="truncate font-medium text-slate-800">{pick(s.department_en, s.department_hi)}</dd>
                    </div>
                  </dl>
                  <p className="mt-3 flex items-center gap-1 text-xs text-slate-500">
                    <Icon name="check" size={14} className="text-emerald-600" />
                    {pick('Checked', 'जाँचा')} {date(s.verified_at)}
                  </p>
                </CardBody>
              </Card>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  )
}
