import { useState } from 'react'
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
  Mono,
  PageHeader,
  Select,
  TextInput,
  useToast,
} from '../components/ui'
import { api, downloadBlob } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useMeta } from '../lib/meta'
import type { VaultCategory, VaultItem } from '../lib/types'
import { useAsync, useSubmit } from '../lib/useAsync'

// The secure locker.
//
// Encryption happens on the server side of this same machine, keyed with the
// passphrase the user types here. The passphrase is never stored; it derives a
// key that lives in memory until the locker is locked or the process stops.

export default function Vault() {
  const { pick, date } = useI18n()
  const toast = useToast()
  const { meta } = useMeta()

  const status = useAsync(() => api.get<{ unlocked: boolean; item_count: number }>('/vault/status'), [])
  const categories = useAsync(() => api.get<{ categories: VaultCategory[] }>('/vault/categories'), [])
  const items = useAsync(() => api.get<{ items: VaultItem[]; unlocked: boolean }>('/vault/items'), [])
  const expiring = useAsync(() => api.get<{ items: VaultItem[] }>('/vault/expiring?days=60'), [])

  const [passphrase, setPassphrase] = useState('')
  const unlock = useSubmit()

  const unlocked = status.data?.unlocked ?? items.data?.unlocked ?? false

  const doUnlock = async () => {
    const res = await unlock.submit(() => api.post<{ unlocked: boolean }>('/vault/unlock', { passphrase }))
    if (res) {
      toast.push('success', pick('Locker unlocked for this session.', 'लॉकर इस सत्र के लिए खुल गया।'))
      setPassphrase('')
      await Promise.all([status.reload(), items.reload(), expiring.reload()])
    }
  }

  const doLock = async () => {
    await api.post('/vault/lock').catch(() => null)
    toast.push('info', pick('Locker locked and the key wiped from memory.', 'लॉकर बंद और कुंजी मेमोरी से मिटा दी गई।'))
    await Promise.all([status.reload(), items.reload()])
  }

  return (
    <div>
      <PageHeader
        eyebrow={pick('Encrypted, on this computer', 'एन्क्रिप्टेड, इसी कंप्यूटर पर')}
        title={pick('Secure document locker', 'सुरक्षित दस्तावेज़ लॉकर')}
        description={pick(
          'Keep the documents you use most. They are encrypted with a key made from your passphrase, and the key never touches the disk.',
          'सबसे अधिक उपयोग होने वाले दस्तावेज़ रखें। ये आपके पासफ़्रेज़ से बनी कुंजी से एन्क्रिप्ट होते हैं, और कुंजी डिस्क पर कभी नहीं जाती।',
        )}
        actions={
          <Badge tone={unlocked ? 'green' : 'amber'}>{unlocked ? pick('Unlocked', 'खुला') : pick('Locked', 'बंद')}</Badge>
        }
      />

      <Alert tone="warning" title={pick('If you forget the passphrase, the files cannot be recovered', 'पासफ़्रेज़ भूलने पर फ़ाइलें वापस नहीं आ सकतीं')}>
        <p>
          {pick(
            'There is no password reset for the locker, because there is no master copy of your key anywhere — that is what makes it private. Write the passphrase down and keep it somewhere physically safe.',
            'लॉकर के लिए पासवर्ड रीसेट नहीं है, क्योंकि आपकी कुंजी की कोई मास्टर प्रति कहीं नहीं है — इसी से यह निजी रहता है। पासफ़्रेज़ लिखकर सुरक्षित जगह रखें।',
          )}
        </p>
      </Alert>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {!unlocked ? (
            <Card>
              <CardHeader title={pick('Unlock the locker', 'लॉकर खोलें')} subtitle={pick('Your passphrase is used once to derive the key and is not stored.', 'आपका पासफ़्रेज़ एक बार कुंजी बनाने के लिए उपयोग होता है, सहेजा नहीं जाता।')} />
              <CardBody className="space-y-3">
                <Field label={pick('Passphrase', 'पासफ़्रेज़')} required hint={pick('At least 10 characters. A short sentence you will remember works well.', 'कम से कम 10 अक्षर। कोई छोटा वाक्य जो याद रहे, अच्छा रहता है।')}>
                  <TextInput value={passphrase} onChange={setPassphrase} type="password" autoComplete="current-password" />
                </Field>
                {unlock.error ? <ErrorNote error={unlock.error} /> : null}
                <Button onClick={doUnlock} loading={unlock.busy} disabled={passphrase.length < 10}>
                  {pick('Unlock', 'खोलें')}
                </Button>
                <p className="text-xs text-slate-500">
                  {pick(
                    'First time here? Type a new passphrase and the locker will be created with it.',
                    'पहली बार आए हैं? नया पासफ़्रेज़ लिखें और लॉकर उसी से बन जाएगा।',
                  )}
                </p>
              </CardBody>
            </Card>
          ) : (
            <UploadCard
              categories={categories.data?.categories ?? []}
              onDone={async () => {
                await Promise.all([items.reload(), status.reload(), expiring.reload()])
              }}
              antivirusAvailable={!!meta?.capabilities.antivirus.available}
            />
          )}

          <Card>
            <CardHeader
              title={pick('Documents in the locker', 'लॉकर के दस्तावेज़')}
              action={
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={items.reload}>
                    {pick('Refresh', 'ताज़ा करें')}
                  </Button>
                  {unlocked ? (
                    <Button size="sm" variant="ghost" onClick={doLock}>
                      {pick('Lock now', 'अभी बंद करें')}
                    </Button>
                  ) : null}
                </div>
              }
            />
            <CardBody>
              {items.loading ? <Loading /> : null}
              {items.error ? <ErrorNote error={items.error} onRetry={items.reload} /> : null}
              {items.data && items.data.items.length === 0 ? (
                <EmptyState title={pick('No documents yet', 'अभी कोई दस्तावेज़ नहीं')} description={pick('Unlock the locker and add your first document.', 'लॉकर खोलें और पहला दस्तावेज़ जोड़ें।')} />
              ) : null}
              <ul className="divide-y divide-slate-100">
                {items.data?.items.map((it) => (
                  <li key={it.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{it.title}</p>
                      <p className="text-xs text-slate-500">
                        {it.file_name} · {(it.size_bytes / 1024).toFixed(0)} KB · {pick('added', 'जोड़ा')} {date(it.created_at)}
                      </p>
                      <p className="mt-1">
                        <Mono>{it.sha256.slice(0, 24)}…</Mono>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={it.scan_status === 'clean' ? 'green' : 'amber'}>
                        {it.scan_status === 'clean'
                          ? pick('Scanned, clean', 'स्कैन, साफ़')
                          : it.scan_status === 'unscanned'
                            ? pick('Not scanned', 'स्कैन नहीं')
                            : pick('Scan unavailable', 'स्कैन अनुपलब्ध')}
                      </Badge>
                      {it.days_to_expiry !== undefined && it.days_to_expiry <= 60 ? (
                        <Badge tone="amber">
                          {it.days_to_expiry} {pick('days left', 'दिन शेष')}
                        </Badge>
                      ) : null}
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          try {
                            const blob = await api.download(`/vault/items/${it.id}/download`)
                            downloadBlob(blob, it.file_name || 'document')
                          } catch {
                            toast.push('error', pick('Could not open that file. Is the locker unlocked?', 'वह फ़ाइल नहीं खुल सकी। क्या लॉकर खुला है?'))
                          }
                        }}
                      >
                        {pick('Open', 'खोलें')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await api.del(`/vault/items/${it.id}`).catch(() => null)
                          toast.push('info', pick('Removed from the locker.', 'लॉकर से हटा दिया।'))
                          await Promise.all([items.reload(), status.reload()])
                        }}
                      >
                        {pick('Delete', 'हटाएँ')}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title={pick('Expiring soon', 'जल्द समाप्त')} subtitle={pick('In the next 60 days', 'अगले 60 दिनों में')} />
            <CardBody>
              {expiring.loading ? <Loading /> : null}
              {expiring.data && expiring.data.items.length === 0 ? (
                <p className="text-sm text-slate-600">{pick('Nothing is expiring soon.', 'जल्द कुछ समाप्त नहीं हो रहा।')}</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {expiring.data?.items.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-2">
                      <span className="truncate text-slate-800">{i.title}</span>
                      <Badge tone="amber">
                        {i.days_to_expiry} {pick('days', 'दिन')}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={pick('How the encryption works', 'एन्क्रिप्शन कैसे काम करता है')} />
            <CardBody className="space-y-2 text-sm text-slate-600">
              <p>{pick('Each file gets its own random AES-256-GCM key.', 'हर फ़ाइल को अपनी अलग यादृच्छिक AES-256-GCM कुंजी मिलती है।')}</p>
              <p>{pick('That key is wrapped with a key derived from your passphrase using Argon2id.', 'वह कुंजी आपके पासफ़्रेज़ से Argon2id द्वारा बनी कुंजी से लपेटी जाती है।')}</p>
              <p>{pick('Only the wrapped key is written to the database; the unwrapped key stays in memory.', 'डेटाबेस में केवल लपेटी हुई कुंजी लिखी जाती है; खुली कुंजी मेमोरी में रहती है।')}</p>
              <p>{pick('Deleting an item removes the encrypted file from local storage.', 'आइटम हटाने पर एन्क्रिप्टेड फ़ाइल स्थानीय संग्रहण से हट जाती है।')}</p>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  )
}

function UploadCard({
  categories,
  onDone,
  antivirusAvailable,
}: {
  categories: VaultCategory[]
  onDone: () => Promise<void>
  antivirusAvailable: boolean
}) {
  const { pick, lang } = useI18n()
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('certificates')
  const [issuedOn, setIssuedOn] = useState('')
  const [expiresOn, setExpiresOn] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [touched, setTouched] = useState(false)
  const { busy, error, submit } = useSubmit()

  const titleError = touched && !title.trim() ? pick('Give the document a name', 'दस्तावेज़ को नाम दें') : undefined

  const upload = async () => {
    setTouched(true)
    if (!file || !title.trim()) return
    const form = new FormData()
    form.set('title', title.trim())
    form.set('category', category)
    form.set('file', file)
    if (issuedOn) form.set('issued_on', issuedOn)
    if (expiresOn) form.set('expires_on', expiresOn)
    const res = await submit(() => api.upload<{ item: VaultItem; scan: { status: string } }>('/vault/items', form))
    if (res) {
      toast.push(
        res.scan.status === 'clean' ? 'success' : 'info',
        res.scan.status === 'clean'
          ? pick('Encrypted and stored. The file was scanned and no malware was found.', 'एन्क्रिप्ट और सहेजा गया। फ़ाइल स्कैन हुई और मैलवेयर नहीं मिला।')
          : pick('Encrypted and stored. This file was NOT scanned for malware.', 'एन्क्रिप्ट और सहेजा गया। यह फ़ाइल मैलवेयर के लिए स्कैन नहीं हुई।'),
      )
      setTitle('')
      setIssuedOn('')
      setExpiresOn('')
      setFile(null)
      setTouched(false)
      await onDone()
    }
  }

  return (
    <Card>
      <CardHeader
        title={pick('Add a document', 'दस्तावेज़ जोड़ें')}
        subtitle={pick('PDF, JPG, PNG, WEBP, TIFF or TXT, up to 25 MB.', 'PDF, JPG, PNG, WEBP, TIFF या TXT, 25 MB तक।')}
      />
      <CardBody className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={pick('Document name', 'दस्तावेज़ का नाम')} required error={titleError}>
            <TextInput value={title} onChange={setTitle} error={!!titleError} placeholder={pick('e.g. Domicile certificate', 'जैसे मूल निवास प्रमाण पत्र')} />
          </Field>
          <Field label={pick('Category', 'श्रेणी')}>
            <Select
              value={category}
              onChange={setCategory}
              options={categories.map((c) => ({ value: c.code, label: lang === 'hi' ? c.hi : c.en }))}
            />
          </Field>
          <Field label={pick('Issued on (optional)', 'जारी तिथि (वैकल्पिक)')}>
            <TextInput value={issuedOn} onChange={setIssuedOn} type="date" />
          </Field>
          <Field label={pick('Expires on (optional)', 'समाप्ति तिथि (वैकल्पिक)')} hint={pick('Used to remind you before a document lapses.', 'दस्तावेज़ समाप्त होने से पहले याद दिलाने के लिए।')}>
            <TextInput value={expiresOn} onChange={setExpiresOn} type="date" />
          </Field>
        </div>
        <Field label={pick('File', 'फ़ाइल')} required>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,.tif,.tiff,.txt"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm"
          />
        </Field>
        {!antivirusAvailable ? (
          <p className="text-xs text-amber-800">
            {pick(
              'Antivirus is not installed here, so uploads will be stored as "not scanned". Nothing is implied about their safety.',
              'यहाँ एंटीवायरस स्थापित नहीं है, इसलिए अपलोड "स्कैन नहीं" के रूप में सहेजे जाएँगे। उनकी सुरक्षा के बारे में कुछ नहीं कहा जाता।',
            )}
          </p>
        ) : null}
        {error ? <ErrorNote error={error} /> : null}
        <Button onClick={upload} loading={busy} disabled={!file || !title.trim()}>
          {pick('Encrypt and store', 'एन्क्रिप्ट कर सहेजें')}
        </Button>
      </CardBody>
    </Card>
  )
}
