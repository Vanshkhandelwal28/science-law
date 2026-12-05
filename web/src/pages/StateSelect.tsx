import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Alert, Button, ButtonLink, Card, ErrorNote, Loading, PageHeader, useToast } from '../components/ui'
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
    <div className="max-w-3xl">
      <PageHeader
        eyebrow={pick('Step 1 of 2', 'चरण 1 / 2')}
        title={pick('Choose your state', 'अपना राज्य चुनें')}
        description={pick(
          'Rules, fees and portals differ by state. Only states with verified content are listed — we do not pretend to cover the whole country.',
          'नियम, शुल्क और पोर्टल राज्य के अनुसार बदलते हैं। केवल वे राज्य सूचीबद्ध हैं जिनकी सामग्री सत्यापित है — हम पूरे देश को कवर करने का दावा नहीं करते।',
        )}
      />

      {loading ? <Loading rows={2} /> : null}
      {error ? <ErrorNote error={error} onRetry={reload} /> : null}

      {data ? (
        <div className="space-y-3">
          {data.states.map((s) => (
            <Card key={s.code}>
              <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-4">
                  <span
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-line bg-paper-warm font-display text-[15px] font-semibold tracking-wide text-brand-800"
                    aria-hidden="true"
                  >
                    {s.code}
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-[20px] leading-snug text-slate-900">{pick(s.name_en, s.name_hi)}</h2>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] text-slate-500">
                      <span className="font-medium text-slate-700">
                        {s.service_count} {pick('services', 'सेवाएँ')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {pick('Portal', 'पोर्टल')} {s.portal_name || '—'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {pick('checked', 'जाँचा')} {date(s.verified_at)}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button onClick={() => choose(s.code)}>
                    {pick('Use this state', 'यह राज्य चुनें')}
                    <Icon name="arrow" size={15} />
                  </Button>
                  {s.portal_url ? (
                    <ButtonLink href={s.portal_url}>{pick('Official portal', 'आधिकारिक पोर्टल')}</ButtonLink>
                  ) : null}
                </div>
              </div>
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
