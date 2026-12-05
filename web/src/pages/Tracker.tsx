import { useState } from 'react'
import { StatusPill } from './Dashboard'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorNote,
  Field,
  Loading,
  PageHeader,
  Select,
  TextArea,
  TextInput,
  useToast,
} from '../components/ui'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { Application, Reminder, ServiceSummary } from '../lib/types'
import { useAsync, useSubmit } from '../lib/useAsync'

const STATUSES = ['submitted', 'under_verification', 'documents_required', 'approved', 'rejected', 'ready', 'collected'] as const

export default function Tracker() {
  const { pick, date } = useI18n()
  const toast = useToast()
  const apps = useAsync(() => api.get<{ applications: Application[] }>('/applications'), [])
  const reminders = useAsync(() => api.get<{ reminders: Reminder[] }>('/reminders'), [])
  const services = useAsync(() => api.get<{ services: ServiceSummary[] }>('/services'), [])
  const state = localStorage.getItem('legalease.state') ?? 'RJ'

  const [serviceName, setServiceName] = useState('')
  const [reference, setReference] = useState('')
  const [channel, setChannel] = useState('online')
  const [submittedOn, setSubmittedOn] = useState('')
  const [expectedBy, setExpectedBy] = useState('')
  const [notes, setNotes] = useState('')
  const [touched, setTouched] = useState(false)
  const { busy, error, submit } = useSubmit()

  const [remTitle, setRemTitle] = useState('')
  const [remDate, setRemDate] = useState('')
  const remSubmit = useSubmit()

  const addApp = async () => {
    setTouched(true)
    if (!serviceName.trim()) return
    const res = await submit(() =>
      api.post<{ id: string }>('/applications', {
        service_name: serviceName.trim(),
        service_slug: (services.data?.services ?? []).find((s) => s.name_en === serviceName)?.slug ?? '',
        state_code: state,
        reference_no: reference.trim(),
        channel,
        status: 'submitted',
        submitted_on: submittedOn,
        expected_by: expectedBy,
        notes: notes.trim(),
      }),
    )
    if (res) {
      toast.push('success', pick('Application added.', 'आवेदन जोड़ा गया।'))
      setServiceName('')
      setReference('')
      setNotes('')
      setSubmittedOn('')
      setExpectedBy('')
      setTouched(false)
      await apps.reload()
    }
  }

  const addReminder = async () => {
    if (!remTitle.trim() || !remDate) return
    const res = await remSubmit.submit(() => api.post<{ id: string }>('/reminders', { title: remTitle.trim(), due_on: remDate }))
    if (res) {
      toast.push('success', pick('Reminder saved.', 'अनुस्मारक सहेजा गया।'))
      setRemTitle('')
      setRemDate('')
      await reminders.reload()
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={pick('What you applied for', 'जिसके लिए आवेदन किया')}
        title={pick('Application tracker', 'आवेदन ट्रैकर')}
        description={pick(
          'Keep your own record of every application: reference number, expected date, and the status you were told. This is a personal notebook, not an official status feed.',
          'हर आवेदन का अपना रिकॉर्ड रखें: संदर्भ संख्या, अपेक्षित तारीख, और जो स्थिति आपको बताई गई। यह व्यक्तिगत नोटबुक है, आधिकारिक स्थिति फ़ीड नहीं।',
        )}
      />

      <Alert tone="info" title={pick('Where the status comes from', 'स्थिति कहाँ से आती है')}>
        <p>
          {pick(
            'You type it. LegalEase does not log in to e-Mitra or any department portal, so it cannot fetch an official status. To confirm, use the Transaction ID on the official portal.',
            'यह आप भरते हैं। लीगलईज़ ई-मित्र या किसी विभागीय पोर्टल में लॉगिन नहीं करता, इसलिए आधिकारिक स्थिति नहीं ला सकता। पुष्टि के लिए आधिकारिक पोर्टल पर ट्रांज़ैक्शन आईडी से देखें।',
          )}
        </p>
      </Alert>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={pick('Your applications', 'आपके आवेदन')} action={<Button size="sm" variant="secondary" onClick={apps.reload}>{pick('Refresh', 'ताज़ा करें')}</Button>} />
          <CardBody>
            {apps.loading ? <Loading /> : null}
            {apps.error ? <ErrorNote error={apps.error} onRetry={apps.reload} /> : null}
            {apps.data && apps.data.applications.length === 0 ? (
              <EmptyState title={pick('Nothing tracked yet', 'अभी कुछ ट्रैक नहीं')} description={pick('Add your first application with the form on the right.', 'दाईं ओर के फ़ॉर्म से पहला आवेदन जोड़ें।')} />
            ) : null}

            <ul className="space-y-3">
              {apps.data?.applications.map((a) => (
                <li key={a.id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{a.service_name}</p>
                      <p className="text-xs text-slate-500">
                        {a.reference_no ? `${pick('Ref', 'संदर्भ')} ${a.reference_no} · ` : ''}
                        {pick('submitted', 'जमा')} {date(a.submitted_on)}
                        {a.expected_by ? ` · ${pick('expected by', 'अपेक्षित')} ${date(a.expected_by)}` : ''}
                      </p>
                    </div>
                    <StatusPill status={a.status} />
                  </div>
                  {a.notes ? <p className="mt-2 text-sm text-slate-600">{a.notes}</p> : null}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <label className="text-xs text-slate-500" htmlFor={`status-${a.id}`}>
                      {pick('Update status', 'स्थिति बदलें')}
                    </label>
                    <select
                      id={`status-${a.id}`}
                      value={a.status}
                      onChange={async (e) => {
                        await api.patch(`/applications/${a.id}`, { status: e.target.value }).catch(() => null)
                        await apps.reload()
                      }}
                      className="rounded-md border border-line px-2 py-1 text-xs text-slate-600 transition hover:border-slate-300 hover:bg-white"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await api.del(`/applications/${a.id}`).catch(() => null)
                        await apps.reload()
                      }}
                    >
                      {pick('Remove', 'हटाएँ')}
                    </Button>
                  </div>
                  <p className="mt-2 text-[11px] uppercase tracking-wide text-slate-400">{pick('source: user reported', 'स्रोत: उपयोगकर्ता द्वारा बताया')}</p>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title={pick('Add an application', 'आवेदन जोड़ें')} />
            <CardBody className="space-y-3">
              <Field label={pick('Service', 'सेवा')} required error={touched && !serviceName ? pick('Choose or type a service', 'सेवा चुनें या लिखें') : undefined}>
                <TextInput
                  value={serviceName}
                  onChange={setServiceName}
                  placeholder={pick('e.g. Domicile certificate', 'जैसे मूल निवास प्रमाण पत्र')}
                  error={touched && !serviceName}
                />
              </Field>
              <datalist id="service-options">
                {(services.data?.services ?? []).map((s) => (
                  <option key={s.slug} value={s.name_en} />
                ))}
              </datalist>
              <Field label={pick('Reference / transaction ID', 'संदर्भ / ट्रांज़ैक्शन आईडी')}>
                <TextInput value={reference} onChange={setReference} />
              </Field>
              <Field label={pick('Channel', 'माध्यम')}>
                <Select
                  value={channel}
                  onChange={setChannel}
                  options={[
                    { value: 'online', label: pick('Online', 'ऑनलाइन') },
                    { value: 'emitra', label: 'e-Mitra' },
                    { value: 'office', label: pick('Office counter', 'कार्यालय काउंटर') },
                  ]}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={pick('Submitted on', 'जमा तिथि')}>
                  <TextInput value={submittedOn} onChange={setSubmittedOn} type="date" />
                </Field>
                <Field label={pick('Expected by', 'अपेक्षित तिथि')}>
                  <TextInput value={expectedBy} onChange={setExpectedBy} type="date" />
                </Field>
              </div>
              <Field label={pick('Notes', 'टिप्पणी')}>
                <TextArea value={notes} onChange={setNotes} rows={2} placeholder={pick('Anything you were told at the counter', 'काउंटर पर जो बताया गया')} />
              </Field>
              {error ? <ErrorNote error={error} /> : null}
              <Button onClick={addApp} loading={busy} disabled={!serviceName.trim()}>
                {pick('Add', 'जोड़ें')}
              </Button>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={pick('Reminders', 'अनुस्मारक')} />
            <CardBody className="space-y-3">
              <Field label={pick('What to remember', 'क्या याद रखना है')}>
                <TextInput value={remTitle} onChange={setRemTitle} placeholder={pick('Collect certificate', 'प्रमाण पत्र लेना')} />
              </Field>
              <Field label={pick('Due date', 'देय तिथि')}>
                <TextInput value={remDate} onChange={setRemDate} type="date" />
              </Field>
              {remSubmit.error ? <ErrorNote error={remSubmit.error} /> : null}
              <Button variant="secondary" onClick={addReminder} loading={remSubmit.busy} disabled={!remTitle.trim() || !remDate}>
                {pick('Add reminder', 'अनुस्मारक जोड़ें')}
              </Button>

              <ul className="space-y-2 pt-2">
                {reminders.data?.reminders.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className={r.status === 'dismissed' ? 'text-slate-400 line-through' : 'text-slate-800'}>
                      {r.title}
                      <span className="ml-1 text-xs text-slate-500">({date(r.due_on)})</span>
                    </span>
                    <span className="flex gap-1">
                      {r.status === 'pending' ? (
                        <button
                          type="button"
                          className="rounded-lg px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                          onClick={async () => {
                            await api.patch(`/reminders/${r.id}`, { status: 'dismissed' }).catch(() => null)
                            await reminders.reload()
                          }}
                        >
                          {pick('Done', 'हो गया')}
                        </button>
                      ) : (
                        <Badge tone="neutral">{r.status}</Badge>
                      )}
                      <button
                        type="button"
                        className="rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-slate-100"
                        onClick={async () => {
                          await api.del(`/reminders/${r.id}`).catch(() => null)
                          await reminders.reload()
                        }}
                      >
                        ×
                      </button>
                    </span>
                  </li>
                ))}
                {reminders.data && reminders.data.reminders.length === 0 ? (
                  <li className="text-xs text-slate-500">{pick('No reminders yet.', 'अभी कोई अनुस्मारक नहीं।')}</li>
                ) : null}
              </ul>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  )
}
