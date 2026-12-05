import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Alert, Badge, Button, Card, CardBody, ErrorNote, Loading, PageHeader, useToast } from '../components/ui'
import { useAsync } from '../lib/useAsync'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { GovState } from '../lib/types'

export default function StateSelect() {
  const { pick, date } = useI18n()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, loading, error, reload } = useAsync(() => api.get<{ states: (GovState & { service_count: number })[] }>('/states'), [])

  const choose = (code: string) => {
    localStorage.setItem('legalease.state', code)
    toast.push('success', pick(`State saved: ${code}`, `राज्य सहेजा गया: ${code}`))
    navigate('/services')
  }

  return (
    <div>
      <PageHeader
        eyebrow={pick('Step 1', 'चरण 1')}
        title={pick('Choose your state', 'अपना राज्य चुनें')}
        description={pick(
          'Rules, fees and portals differ by state. Only states with verified content are listed — we do not pretend to cover the whole country.',
          'नियम, शुल्क और पोर्टल राज्य के अनुसार बदलते हैं। केवल वे राज्य सूचीबद्ध हैं जिनकी सामग्री सत्यापित है — हम पूरे देश को कवर करने का दावा नहीं करते।',
        )}
      />

      {loading ? <Loading /> : null}
      {error ? <ErrorNote error={error} onRetry={reload} /> : null}

      {data ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {data.states.map((s) => (
            <Card key={s.code}>
              <CardBody>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">{pick(s.name_en, s.name_hi)}</h2>
                    <p className="mt-1 text-sm text-slate-600">
                      {pick('Services available', 'उपलब्ध सेवाएँ')}: <span className="font-medium">{s.service_count}</span>
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {pick('Portal', 'पोर्टल')}: {s.portal_name || '—'} · {pick('checked', 'जाँचा')} {date(s.verified_at)}
                    </p>
                  </div>
                  <Badge tone="blue">{s.code}</Badge>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button onClick={() => choose(s.code)}>
                    {pick('Use this state', 'यह राज्य चुनें')}
                    <Icon name="chevron" size={16} />
                  </Button>
                  {s.portal_url ? (
                    <a
                      href={s.portal_url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      {pick('Official portal', 'आधिकारिक पोर्टल')}
                      <Icon name="globe" size={14} />
                    </a>
                  ) : null}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      ) : null}

      {data && data.states.length === 1 ? (
        <div className="mt-6">
          <Alert tone="info" title={pick('Why only one state so far', 'अभी केवल एक राज्य क्यों')}>
            <p>
              {pick(
                'Each state needs its own reviewed content pack: fees, timelines, office names and document lists. Shipping a half-checked pack for another state would give people wrong information, so the state list stays honest until a reviewer signs off.',
                'हर राज्य के लिए अलग समीक्षित सामग्री चाहिए: शुल्क, समय-सीमा, कार्यालय के नाम और दस्तावेज़ सूची। किसी अन्य राज्य के अधूरे सामग्री-पैक से लोगों को गलत जानकारी मिलेगी, इसलिए समीक्षक की स्वीकृति तक सूची ईमानदार रहती है।',
              )}
            </p>
          </Alert>
        </div>
      ) : null}
    </div>
  )
}
