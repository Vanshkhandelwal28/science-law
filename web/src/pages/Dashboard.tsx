import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Alert, Badge, Button, Card, CardBody, CardHeader, ErrorNote, Loading, PageHeader, Stat } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import type { Application, Reminder, ScanRow, VaultItem } from '../lib/types'
import { useAsync } from '../lib/useAsync'

// The dashboard is the one screen that must be useful in ten seconds: what is
// waiting, what is expiring, what to do next. It is also role-aware: an admin
// sees the operational link, a notary/vendor sees the panel link, a citizen sees
// their own applications only.

export default function Dashboard() {
  const { pick, date } = useI18n()
  const { user } = useAuth()

  const { data, loading, error, reload } = useAsync(async () => {
    const [apps, reminders, vault, scans] = await Promise.all([
      api.get<{ applications: Application[] }>('/applications').catch(() => ({ applications: [] })),
      api.get<{ reminders: Reminder[] }>('/reminders').catch(() => ({ reminders: [] })),
      api.get<{ items: VaultItem[]; unlocked: boolean }>('/vault/items').catch(() => ({ items: [], unlocked: false })),
      api.get<{ scans: ScanRow[] }>('/cyber/scans').catch(() => ({ scans: [] })),
    ])
    return { apps, reminders, vault, scans }
  }, [])

  const today = new Date().toISOString().slice(0, 10)
  const dueReminders = (data?.reminders.reminders ?? []).filter((r) => r.status === 'pending' && r.due_on <= today)
  const openApps = (data?.apps.applications ?? []).filter((a) => !['approved', 'collected', 'rejected'].includes(a.status))
  const expiring = (data?.vault.items ?? []).filter((i) => typeof i.days_to_expiry === 'number' && i.days_to_expiry <= 60)

  return (
    <div>
      <PageHeader
        eyebrow={pick('Your space', 'आपका स्थान')}
        title={pick(`Hello, ${user?.display_name ?? ''}`, `नमस्ते, ${user?.display_name ?? ''}`)}
        description={pick(
          'Everything here lives on this computer. Nothing is shared unless you choose to send it.',
          'यहाँ सब कुछ इसी कंप्यूटर पर है। जब तक आप भेजने का चयन न करें, कुछ भी साझा नहीं होता।',
        )}
        actions={
          <>
            <Link to="/services">
              <Button>
                {pick('Find a service', 'सेवा खोजें')}
                <Icon name="search" size={16} />
              </Button>
            </Link>
            <Link to="/assistant">
              <Button variant="secondary">{pick('Ask a question', 'प्रश्न पूछें')}</Button>
            </Link>
          </>
        }
      />

      {loading ? <Loading /> : null}
      {error ? <ErrorNote error={error} onRetry={reload} /> : null}

      {data ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label={pick('Applications in progress', 'चल रहे आवेदन')}
              value={openApps.length}
              hint={pick('Statuses you entered yourself', 'आपके द्वारा दर्ज स्थितियाँ')}
            />
            <Stat label={pick('Documents in locker', 'लॉकर में दस्तावेज़')} value={data.vault.items.length} />
            <Stat
              label={pick('Checks run', 'किए गए स्कैन')}
              value={data.scans.scans.length}
              hint={pick('Link, QR and message checks', 'लिंक, QR और संदेश जाँच')}
            />
            <Stat
              label={pick('Reminders due', 'देय अनुस्मारक')}
              value={dueReminders.length}
              hint={pick('Today or overdue', 'आज या पुराने')}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title={pick('Your applications', 'आपके आवेदन')}
                subtitle={pick(
                  'LegalEase does not log in to government portals. You update the status yourself, so nothing here is presented as official.',
                  'लीगलईज़ सरकारी पोर्टल में लॉगिन नहीं करता। स्थिति आप स्वयं भरते हैं, इसलिए यहाँ कुछ भी आधिकारिक नहीं माना जाता।',
                )}
                action={
                  <Link to="/tracker">
                    <Button size="sm" variant="secondary">
                      {pick('Open tracker', 'ट्रैकर खोलें')}
                    </Button>
                  </Link>
                }
              />
              <CardBody>
                {data.apps.applications.length === 0 ? (
                  <p className="text-sm text-slate-600">
                    {pick('Nothing tracked yet. Add an application from the tracker.', 'अभी कुछ ट्रैक नहीं हो रहा। ट्रैकर से आवेदन जोड़ें।')}
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {data.apps.applications.slice(0, 5).map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{a.service_name}</p>
                          <p className="text-xs text-slate-500">
                            {a.reference_no ? `${pick('Ref', 'संदर्भ')} ${a.reference_no} · ` : ''}
                            {pick('submitted', 'जमा')} {date(a.submitted_on)}
                          </p>
                        </div>
                        <StatusPill status={a.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={pick('Do this next', 'आगे यह करें')} />
              <CardBody className="space-y-3">
                {expiring.length > 0 ? (
                  <Alert tone="warning" title={pick('Documents expiring soon', 'दस्तावेज़ जल्द समाप्त')}>
                    <ul className="mt-1 space-y-1">
                      {expiring.slice(0, 3).map((i) => (
                        <li key={i.id} className="text-sm">
                          {i.title} — {i.days_to_expiry} {pick('days', 'दिन')}
                        </li>
                      ))}
                    </ul>
                  </Alert>
                ) : null}

                {dueReminders.length > 0 ? (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{pick('Reminders', 'अनुस्मारक')}</p>
                    <ul className="mt-1 space-y-1">
                      {dueReminders.slice(0, 4).map((r) => (
                        <li key={r.id} className="text-sm text-slate-700">
                          <span className="font-medium">{r.title}</span> · {date(r.due_on)}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {data.vault.unlocked === false ? (
                  <Alert tone="info" title={pick('Your locker is locked', 'आपका लॉकर बंद है')}>
                    <p className="mb-2 text-sm">
                      {pick('Unlock it before uploading or opening documents.', 'दस्तावेज़ अपलोड या खोलने से पहले इसे अनलॉक करें।')}
                    </p>
                    <Link to="/vault">
                      <Button size="sm" variant="secondary">
                        {pick('Go to locker', 'लॉकर पर जाएँ')}
                      </Button>
                    </Link>
                  </Alert>
                ) : null}

                <QuickLink to="/schemes" icon="scheme" text={pick('Check which schemes you may qualify for', 'देखें कौन-सी योजनाएँ आपके लिए हो सकती हैं')} />
                <QuickLink to="/verify" icon="stamp" text={pick('Verify a stamp or QR code', 'स्टाम्प या QR कोड सत्यापित करें')} />
                <QuickLink to="/documents" icon="doc" text={pick('Draft a notice or application', 'सूचना या आवेदन का मसौदा बनाएँ')} />
              </CardBody>
            </Card>
          </div>

          {user?.role === 'admin' ? (
            <Alert tone="info" title={pick('Administrator', 'एडमिन')}>
              <p className="text-sm">
                {pick(
                  'You can change user roles, read the audit trail and switch the AI provider. API keys are never entered in the browser.',
                  'आप उपयोगकर्ता भूमिकाएँ बदल सकते हैं, ऑडिट लॉग पढ़ सकते हैं और AI प्रदाता बदल सकते हैं। API कुंजियाँ ब्राउज़र में कभी नहीं डाली जातीं।',
                )}
              </p>
              <div className="mt-2 flex gap-2">
                <Link to="/admin">
                  <Button size="sm">{pick('Open admin', 'एडमिन खोलें')}</Button>
                </Link>
                <Link to="/admin?tab=ai">
                  <Button size="sm" variant="secondary">
                    {pick('AI settings', 'AI सेटिंग्स')}
                  </Button>
                </Link>
              </div>
            </Alert>
          ) : null}

          {(user?.role === 'notary' || user?.role === 'vendor' || user?.role === 'admin') ? (
            <Card>
              <CardHeader
                title={pick('Directory listing', 'निर्देशिका प्रविष्टि')}
                subtitle={pick('Keep your address, hours and licence number accurate.', 'अपना पता, समय और लाइसेंस संख्या सही रखें।')}
                action={
                  <Link to={user?.role === 'vendor' ? '/vendor' : '/notary'}>
                    <Button size="sm" variant="secondary">
                      {pick('Open panel', 'पैनल खोलें')}
                    </Button>
                  </Link>
                }
              />
            </Card>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function StatusPill({ status }: { status: string }) {
  const { pick } = useI18n()
  const map: Record<string, { en: string; hi: string; tone: 'neutral' | 'green' | 'amber' | 'red' | 'blue' }> = {
    submitted: { en: 'Submitted', hi: 'जमा', tone: 'blue' },
    under_verification: { en: 'Under verification', hi: 'सत्यापन में', tone: 'amber' },
    documents_required: { en: 'Documents required', hi: 'दस्तावेज़ चाहिए', tone: 'amber' },
    approved: { en: 'Approved', hi: 'स्वीकृत', tone: 'green' },
    rejected: { en: 'Rejected', hi: 'अस्वीकृत', tone: 'red' },
    ready: { en: 'Ready to collect', hi: 'लेने के लिए तैयार', tone: 'green' },
    collected: { en: 'Collected', hi: 'प्राप्त', tone: 'neutral' },
  }
  const s = map[status] ?? { en: status, hi: status, tone: 'neutral' as const }
  return <Badge tone={s.tone}>{pick(s.en, s.hi)}</Badge>
}

function QuickLink({ to, icon, text }: { to: string; icon: Parameters<typeof Icon>[0]['name']; text: string }) {
  return (
    <Link to={to} className="flex items-start gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
      <Icon name={icon} size={16} className="mt-0.5 shrink-0 text-brand-600" />
      <span>{text}</span>
    </Link>
  )
}
