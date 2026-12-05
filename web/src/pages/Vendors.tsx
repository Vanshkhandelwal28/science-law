import { useState } from 'react'
import { Icon } from '../components/Icon'
import { Alert, Badge, Card, CardBody, EmptyState, ErrorNote, Field, Loading, PageHeader, Select, TextInput, useFieldId } from '../components/ui'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { Vendor } from '../lib/types'
import { useAsync } from '../lib/useAsync'

const KINDS = ['notary', 'stamp_vendor', 'emitra_kiosk', 'csc'] as const

export default function Vendors() {
  const { pick, date } = useI18n()
  const [kind, setKind] = useState('')
  const [district, setDistrict] = useState('')
  const [term, setTerm] = useState('')
  const state = localStorage.getItem('legalease.state') ?? ''
  const searchId = useFieldId('vendor-search')

  const { data, loading, error, reload } = useAsync(() => {
    const p = new URLSearchParams()
    if (state) p.set('state', state)
    if (kind) p.set('kind', kind)
    if (district) p.set('district', district)
    if (term.trim()) p.set('q', term.trim())
    return api.get<{ vendors: Vendor[]; districts: string[] }>(`/vendors?${p.toString()}`)
  }, [state, kind, district, term])

  return (
    <div>
      <PageHeader
        eyebrow={pick('Directory', 'निर्देशिका')}
        title={pick('Notary and stamp vendor directory', 'नोटरी और स्टाम्प विक्रेता निर्देशिका')}
        description={pick(
          'Find a notary, stamp vendor or e-Mitra kiosk near you. Every entry says plainly whether it has been verified with an authority — at the moment, none have.',
          'अपने पास नोटरी, स्टाम्प विक्रेता या ई-मित्र कियोस्क खोजें। हर प्रविष्टि स्पष्ट बताती है कि क्या इसे किसी प्राधिकरण से सत्यापित किया गया है — अभी किसी को नहीं।',
        )}
      />

      <Alert tone="warning" title={pick('Listings, not recommendations', 'प्रविष्टियाँ, सिफ़ारिशें नहीं')}>
        <p>
          {pick(
            'This directory does not verify vendors with any authority. Always check the licence number and the official fee before paying anyone. A notary verifies your signature, not the truth of your document.',
            'यह निर्देशिका किसी प्राधिकरण से विक्रेता सत्यापित नहीं करती। किसी को भुगतान करने से पहले लाइसेंस संख्या और आधिकारिक शुल्क अवश्य जाँचें। नोटरी आपके हस्ताक्षर सत्यापित करता है, दस्तावेज़ की सत्यता नहीं।',
          )}
        </p>
      </Alert>

      <Card className="my-4">
        <CardBody className="grid gap-3 sm:grid-cols-3">
          <Field label={pick('Search', 'खोजें')} htmlFor={searchId}>
            <TextInput id={searchId} value={term} onChange={setTerm} inputMode="search" placeholder={pick('name or district', 'नाम या ज़िला')} />
          </Field>
          <Field label={pick('Type', 'प्रकार')}>
            <Select
              value={kind}
              onChange={setKind}
              placeholder={pick('All types', 'सभी प्रकार')}
              options={[
                { value: 'notary', label: pick('Notary', 'नोटरी') },
                { value: 'stamp_vendor', label: pick('Stamp vendor', 'स्टाम्प विक्रेता') },
                { value: 'emitra_kiosk', label: pick('e-Mitra kiosk', 'ई-मित्र कियोस्क') },
                { value: 'csc', label: pick('CSC centre', 'सीएससी केंद्र') },
              ]}
            />
          </Field>
          <Field label={pick('District', 'ज़िला')}>
            <Select
              value={district}
              onChange={setDistrict}
              placeholder={pick('All districts', 'सभी ज़िले')}
              options={(data?.districts ?? []).map((d) => ({ value: d, label: d }))}
            />
          </Field>
        </CardBody>
      </Card>

      {loading ? <Loading /> : null}
      {error ? <ErrorNote error={error} onRetry={reload} /> : null}

      {data && data.vendors.length === 0 ? (
        <EmptyState
          title={pick('No listing matches', 'कोई प्रविष्टि नहीं मिली')}
          description={pick('Try a different type or district.', 'दूसरा प्रकार या ज़िला आज़माएँ।')}
        />
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {data?.vendors.map((v) => (
          <Card key={v.id}>
            <CardBody>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{v.name}</h2>
                  <p className="text-sm text-slate-600">{v.district}</p>
                </div>
                <Badge tone="neutral">{kindLabel(v.kind, pick)}</Badge>
              </div>
              <p className="mt-2 text-sm text-slate-700">{pick(v.address_en, v.address_hi) || '—'}</p>
              <dl className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-600">
                <div>
                  <dt className="text-slate-500">{pick('Phone', 'फ़ोन')}</dt>
                  <dd>{v.phone || pick('Not listed', 'सूचीबद्ध नहीं')}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{pick('Hours', 'समय')}</dt>
                  <dd>{v.hours || pick('Not listed', 'सूचीबद्ध नहीं')}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{pick('Licence no.', 'लाइसेंस संख्या')}</dt>
                  <dd>{v.licence_no || pick('Ask at the counter', 'काउंटर पर पूछें')}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{pick('Recorded', 'दर्ज')}</dt>
                  <dd>{date(v.verified_at)}</dd>
                </div>
              </dl>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {v.officially_verified ? (
                  <Badge tone="green">{pick('Officially verified', 'आधिकारिक रूप से सत्यापित')}</Badge>
                ) : (
                  <Badge tone="amber">{pick('Not officially verified', 'आधिकारिक रूप से सत्यापित नहीं')}</Badge>
                )}
                <a href={v.source_url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline">
                  {pick('Source', 'स्रोत')} <Icon name="globe" size={12} />
                </a>
              </div>
              <p className="mt-2 text-xs text-slate-500">{pick(v.verification_note_en, v.verification_note_hi)}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      <p className="mt-4 text-xs text-slate-500">
        {pick(
          `Types shown: ${KINDS.join(', ').replace(/_/g, ' ')}.`,
          `दिखाए गए प्रकार: ${KINDS.join(', ').replace(/_/g, ' ')}।`,
        )}
      </p>
    </div>
  )
}

function kindLabel(kind: string, pick: (en: string, hi: string) => string) {
  const map: Record<string, [string, string]> = {
    notary: ['Notary', 'नोटरी'],
    stamp_vendor: ['Stamp vendor', 'स्टाम्प विक्रेता'],
    emitra_kiosk: ['e-Mitra kiosk', 'ई-मित्र कियोस्क'],
    csc: ['CSC centre', 'सीएससी केंद्र'],
  }
  const pair = map[kind] ?? [kind, kind]
  return pick(pair[0], pair[1])
}
