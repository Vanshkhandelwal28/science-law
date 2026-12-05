import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Card, CardBody, CardHeader, ErrorNote, Field, Facts, Loading, PageHeader, TextArea, TextInput, useToast } from './ui'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useAsync, useSubmit } from '../lib/useAsync'

// Shared panel for the notary and vendor roles: the same listing record, the
// same rule that self-submitted changes are never marked officially verified.

type Listing = {
  id: string
  name: string
  kind: string
  district: string
  address_en: string
  address_hi: string
  phone: string
  hours: string
  licence_no: string
  source_url: string
  verified_at: string
  officially_verified: boolean
}

type Overview = { listing: Listing | null; note_en?: string; note_hi?: string }

export function ProviderPanel({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string
  title: string
  description: string
}) {
  const { pick, date } = useI18n()
  const toast = useToast()
  const { data, loading, error, reload } = useAsync(() => api.get<Overview>('/provider/overview'), [])
  const { busy, error: saveError, submit } = useSubmit()

  const [addressEN, setAddressEN] = useState('')
  const [addressHI, setAddressHI] = useState('')
  const [phone, setPhone] = useState('')
  const [hours, setHours] = useState('')
  const [licence, setLicence] = useState('')

  useEffect(() => {
    const l = data?.listing
    if (l) {
      setAddressEN(l.address_en)
      setAddressHI(l.address_hi)
      setPhone(l.phone)
      setHours(l.hours)
      setLicence(l.licence_no)
    }
  }, [data])

  const save = async () => {
    const res = await submit(() =>
      api.put<{ ok: boolean }>('/provider/listing', {
        address_en: addressEN,
        address_hi: addressHI,
        phone,
        hours,
        licence_no: licence,
      }),
    )
    if (res) {
      toast.push('info', pick('Saved. Your listing is marked "not officially verified" until a reviewer confirms it.', 'सहेजा गया। समीक्षक की पुष्टि तक आपकी प्रविष्टि "आधिकारिक रूप से सत्यापित नहीं" रहेगी।'))
      await reload()
    }
  }

  return (
    <div>
      <PageHeader eyebrow={eyebrow} title={title} description={description} />

      {loading ? <Loading /> : null}
      {error ? <ErrorNote error={error} onRetry={reload} /> : null}

      {data && !data.listing ? (
        <Alert tone="info" title={pick('No listing is linked to this account', 'इस खाते से कोई प्रविष्टि जुड़ी नहीं')}>
          <p>{pick(data.note_en ?? '', data.note_hi ?? '')}</p>
          <p className="mt-2 text-sm">
            {pick(
              'An administrator links a directory record to your account. Until then this panel stays read-only.',
              'एडमिन आपके खाते से निर्देशिका रिकॉर्ड जोड़ता है। तब तक यह पैनल केवल पढ़ने के लिए है।',
            )}
          </p>
        </Alert>
      ) : null}

      {data?.listing ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
          <Card>
            <CardHeader
              title={data.listing.name}
              subtitle={`${data.listing.kind.replace(/_/g, ' ')} · ${data.listing.district}`}
              action={
                data.listing.officially_verified ? (
                  <Badge tone="green">{pick('Officially verified', 'आधिकारिक रूप से सत्यापित')}</Badge>
                ) : (
                  <Badge tone="amber">{pick('Not officially verified', 'आधिकारिक रूप से सत्यापित नहीं')}</Badge>
                )
              }
            />
            <CardBody>
              <Facts
                items={[
                  { label: pick('Licence number', 'लाइसेंस संख्या'), value: data.listing.licence_no || pick('Not provided', 'नहीं दिया') },
                  { label: pick('Recorded on', 'दर्ज तिथि'), value: date(data.listing.verified_at) },
                  { label: pick('Phone', 'फ़ोन'), value: data.listing.phone || '—' },
                  { label: pick('Hours', 'समय'), value: data.listing.hours || '—' },
                ]}
              />
              <div className="mt-4">
                <Alert tone="neutral" title={pick('How verification works', 'सत्यापन कैसे होता है')}>
                  <p>
                    {pick(
                      'Editing your details sets the record back to "not officially verified". A reviewer with access to the authority’s list marks it verified again. This app never claims a vendor is licensed without that check.',
                      'विवरण बदलने पर रिकॉर्ड फिर "आधिकारिक रूप से सत्यापित नहीं" हो जाता है। प्राधिकरण की सूची तक पहुँच वाला समीक्षक इसे फिर सत्यापित चिह्नित करता है। यह ऐप उस जाँच के बिना किसी विक्रेता को लाइसेंस प्राप्त नहीं कहता।',
                    )}
                  </p>
                </Alert>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={pick('Update your listing', 'अपनी प्रविष्टि बदलें')} />
            <CardBody className="space-y-3">
              <Field label={pick('Address (English)', 'पता (अंग्रेज़ी)')}>
                <TextArea value={addressEN} onChange={setAddressEN} rows={2} />
              </Field>
              <Field label={pick('Address (Hindi)', 'पता (हिंदी)')}>
                <TextArea value={addressHI} onChange={setAddressHI} rows={2} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={pick('Phone', 'फ़ोन')} hint={pick('Shown in the public directory.', 'सार्वजनिक निर्देशिका में दिखेगा।')}>
                  <TextInput value={phone} onChange={setPhone} inputMode="tel" />
                </Field>
                <Field label={pick('Hours', 'समय')}>
                  <TextInput value={hours} onChange={setHours} placeholder="10:00–17:00, Mon–Sat" />
                </Field>
              </div>
              <Field label={pick('Licence number', 'लाइसेंस संख्या')} hint={pick('People will check this before paying you.', 'लोग भुगतान से पहले इसे जाँचेंगे।')}>
                <TextInput value={licence} onChange={setLicence} />
              </Field>
              {saveError ? <ErrorNote error={saveError} /> : null}
              <Button onClick={save} loading={busy}>
                {pick('Save changes', 'बदलाव सहेजें')}
              </Button>
            </CardBody>
          </Card>
        </div>
      ) : null}
    </div>
  )
}
