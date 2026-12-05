import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { VerdictBadge } from '../components/ScanResultView'
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorNote, Loading, PageHeader, Stat } from '../components/ui'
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
  const recentScans = (data?.scans.scans ?? []).slice(0, 4)

  const needsAttention = expiring.length + dueReminders.length + (data?.vault.unlocked === false ? 1 : 0)

  return (
    <div>
      <PageHeader
        eyebrow={`${pick('Your space', 'आपका स्थान')} · ${date(today)}`}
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
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
              tone={dueReminders.length > 0 ? 'attention' : 'default'}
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
                  <EmptyState
                    title={pick('Nothing tracked yet', 'अभी कुछ ट्रैक नहीं हो रहा')}
                    description={pick(
                      'Add an application to remember the reference number and the date you submitted it.',
                      'संदर्भ संख्या और जमा करने की तारीख याद रखने के लिए आवेदन जोड़ें।',
                    )}
                    action={
                      <Link to="/tracker">
                        <Button size="sm" variant="secondary">
                          {pick('Add an application', 'आवेदन जोड़ें')}
                        </Button>
                      </Link>
                    }
                  />
                ) : (
                  <ul className="divide-y divide-line-soft">
                    {data.apps.applications.slice(0, 5).map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-medium text-slate-900">{a.service_name}</p>
                          <p className="mt-0.5 text-[12px] text-slate-500">
                            {a.reference_no ? (
                              <span className="font-mono text-[11.5px] text-slate-600">{a.reference_no} · </span>
                            ) : null}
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
              <CardHeader
                title={pick('Do this next', 'आगे यह करें')}
                subtitle={
                  needsAttention > 0
                    ? pick(`${needsAttention} thing(s) need attention.`, `${needsAttention} चीज़ों पर ध्यान दें।`)
                    : undefined
                }
              />
              <CardBody className="space-y-3">
                {expiring.length > 0 ? (
                  <Alert tone="warning" title={pick('Documents expiring soon', 'दस्तावेज़ जल्द समाप्त')}>
                    <ul className="mt-1 space-y-1">
                      {expiring.slice(0, 3).map((i) => (
                        <li key={i.id} className="text-[13px]">
                          {i.title} — {i.days_to_expiry} {pick('days', 'दिन')}
                        </li>
                      ))}
                    </ul>
                  </Alert>
                ) : null}

                {dueReminders.length > 0 ? (
                  <div>
                    <p className="eyebrow-muted mb-1.5">{pick('Reminders', 'अनुस्मारक')}</p>
                    <ul className="space-y-1.5">
                      {dueReminders.slice(0, 4).map((r) => (
                        <li key={r.id} className="flex items-start gap-2 text-[13px] text-slate-700">
                          <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent-500" aria-hidden="true" />
                          <span>
                            <span className="font-medium text-slate-800">{r.title}</span>{' '}
                            <span className="text-slate-500">· {date(r.due_on)}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {data.vault.unlocked === false ? (
                  <Alert tone="info" title={pick('Your locker is locked', 'आपका लॉकर बंद है')}>
                    <p className="mb-2 text-[13px]">
                      {pick('Unlock it before uploading or opening documents.', 'दस्तावेज़ अपलोड या खोलने से पहले इसे अनलॉक करें।')}
                    </p>
                    <Link to="/vault">
                      <Button size="sm" variant="secondary">
                        {pick('Go to locker', 'लॉकर पर जाएँ')}
                      </Button>
                    </Link>
                  </Alert>
                ) : null}

                <div className="space-y-1.5 pt-1">
                  <QuickLink to="/schemes" icon="scheme" text={pick('Check which schemes you may qualify for', 'देखें कौन-सी योजनाएँ आपके लिए हो सकती हैं')} />
                  <QuickLink to="/verify" icon="stamp" text={pick('Verify a stamp or QR code', 'स्टाम्प या QR कोड सत्यापित करें')} />
                  <QuickLink to="/documents" icon="doc" text={pick('Draft a notice or application', 'सूचना या आवेदन का मसौदा बनाएँ')} />
                </div>
              </CardBody>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title={pick('Recent checks', 'हाल की जाँचें')}
                subtitle={pick(
                  'A score says what the text looked like, not that a site is safe.',
                  'स्कोर बताता है कि पाठ कैसा दिखा, यह नहीं कि साइट सुरक्षित है।',
                )}
                action={
                  <Link to="/cybershield">
                    <Button size="sm" variant="secondary">
                      {pick('Open CyberShield', 'साइबरशील्ड खोलें')}
                    </Button>
                  </Link>
                }
              />
              <CardBody>
                {recentScans.length === 0 ? (
                  <EmptyState
                    title={pick('No checks yet', 'अभी कोई जाँच नहीं')}
                    description={pick(
                      'Paste a suspicious link or forward a message — the result stays on this machine.',
                      'संदिग्ध लिंक चिपकाएँ या संदेश भेजें — परिणाम इसी मशीन पर रहता है।',
                    )}
                  />
                ) : (
                  <ul className="divide-y divide-line-soft">
                    {recentScans.map((s) => (
                      <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] text-slate-800">{s.input_preview || '—'}</p>
                          <p className="mt-0.5 text-[11.5px] text-slate-500">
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

            <div className="space-y-4">
              {user?.role === 'admin' ? (
                <Card>
                  <CardHeader title={pick('Administrator', 'एडमिन')} />
                  <CardBody className="space-y-3">
                    <p className="text-[13px] leading-relaxed text-slate-600">
                      {pick(
                        'Change user roles, read the audit trail and switch the AI provider. API keys are entered on the server, never in the browser.',
                        'उपयोगकर्ता भूमिकाएँ बदलें, ऑडिट लॉग पढ़ें और AI प्रदाता बदलें। API कुंजियाँ सर्वर पर दर्ज होती हैं, ब्राउज़र में कभी नहीं।',
                      )}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Link to="/admin">
                        <Button size="sm">{pick('Open admin', 'एडमिन खोलें')}</Button>
                      </Link>
                      <Link to="/admin?tab=ai">
                        <Button size="sm" variant="secondary">
                          {pick('AI settings', 'AI सेटिंग्स')}
                        </Button>
                      </Link>
                    </div>
                  </CardBody>
                </Card>
              ) : null}

              {user?.role === 'notary' || user?.role === 'vendor' || user?.role === 'admin' ? (
                <Card>
                  <CardHeader
                    title={pick('Directory listing', 'निर्देशिका प्रविष्टि')}
                    subtitle={pick('Keep your address, hours and licence number accurate.', 'अपना पता, समय और लाइसेंस संख्या सही रखें।')}
                  />
                  <CardBody>
                    <Link to={user?.role === 'vendor' ? '/vendor' : '/notary'}>
                      <Button size="sm" variant="secondary">
                        {pick('Open panel', 'पैनल खोलें')}
                      </Button>
                    </Link>
                  </CardBody>
                </Card>
              ) : null}

              <div className="rounded-2xl border border-line bg-white/60 px-4 py-4">
                <p className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-700">
                  <Icon name="lock" size={13} className="text-brand-700" />
                  {pick('Where this data is', 'यह डेटा कहाँ है')}
                </p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-slate-500">
                  {pick(
                    'In the local data folder for this installation. Deleting that folder deletes everything listed above.',
                    'इसी इंस्टॉलेशन के स्थानीय डेटा फ़ोल्डर में। उसे हटाने पर ऊपर की सारी चीज़ें हट जाती हैं।',
                  )}
                </p>
              </div>
            </div>
          </div>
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
    <Link
      to={to}
      className="group flex items-start gap-2.5 rounded-lg border border-transparent px-2 py-2 text-[13px] text-slate-600 transition hover:border-line hover:bg-paper-warm hover:text-slate-900"
    >
      <Icon name={icon} size={15} className="mt-0.5 shrink-0 text-brand-600" />
      <span className="flex-1">{text}</span>
      <Icon name="arrow" size={13} className="mt-0.5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
    </Link>
  )
}
