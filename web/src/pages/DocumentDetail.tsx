import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  CopyButton,
  ErrorNote,
  Field,
  Loading,
  Mono,
  PageHeader,
  Select,
  TextArea,
  TextInput,
  useToast,
} from '../components/ui'
import { api, downloadBlob } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { DocumentDetail as DocType, TemplateDetail } from '../lib/types'
import { useAsync, useSubmit } from '../lib/useAsync'

// Two modes in one route:
//   /documents/new?template=slug  -> build a draft
//   /documents/:id                -> edit / finalize / export an existing one
//
// Required fields are validated here for a friendly message, and again on the
// server from the template_variables table, which is the check that counts.

export default function DocumentDetail() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const isNew = id === 'new'
  const templateSlug = params.get('template') ?? ''
  const { pick, lang, date } = useI18n()
  const toast = useToast()
  const navigate = useNavigate()
  const { busy, error, submit } = useSubmit()

  const [title, setTitle] = useState('')
  const [values, setValues] = useState<Record<string, string>>({})
  const [touched, setTouched] = useState(false)
  const [docLang, setDocLang] = useState<'en' | 'hi'>(lang === 'hi' ? 'hi' : 'en')
  const [ack, setAck] = useState(false)
  const [preview, setPreview] = useState<string>('')

  const template = useAsync(async () => {
    const slug = isNew ? templateSlug : ''
    if (isNew) {
      if (!slug) throw new Error('missing template')
      return api.get<{ template: TemplateDetail }>(`/templates/${encodeURIComponent(slug)}`)
    }
    return null
  }, [isNew, templateSlug])

  const doc = useAsync(async () => {
    if (isNew) return null
    return api.get<{ document: DocType }>(`/documents/${id}`)
  }, [id, isNew])

  // Seed the form from an existing document.
  useEffect(() => {
    if (doc.data?.document) {
      setTitle(doc.data.document.title)
      setValues(doc.data.document.fields ?? {})
      setDocLang(doc.data.document.language)
      setAck(doc.data.document.disclaimer_ack)
      setPreview(doc.data.document.content_md)
    }
  }, [doc.data])

  const tpl = isNew ? template.data?.template : undefined

  useEffect(() => {
    if (tpl && !title) setTitle(docLang === 'hi' ? tpl.title_hi : tpl.title_en)
  }, [tpl, docLang, title])

  const missing = useMemo(() => {
    if (!tpl) return []
    return tpl.variables.filter((v) => v.required && !(values[v.name] ?? '').trim())
  }, [tpl, values])

  if (isNew && template.loading) return <Loading />
  if (!isNew && doc.loading) return <Loading />
  if (isNew && !templateSlug) {
    return (
      <Alert tone="warning" title={pick('No template was chosen', 'कोई टेम्पलेट नहीं चुना गया')}>
        <p className="mb-3">{pick('Pick a template first, then fill it in.', 'पहले टेम्पलेट चुनें, फिर उसे भरें।')}</p>
        <Link to="/documents">
          <Button size="sm">{pick('See templates', 'टेम्पलेट देखें')}</Button>
        </Link>
      </Alert>
    )
  }
  if (isNew && template.error) return <ErrorNote error={template.error} onRetry={template.reload} />
  if (!isNew && doc.error) return <ErrorNote error={doc.error} onRetry={doc.reload} />

  const existing = doc.data?.document
  const status = existing?.status ?? 'draft'

  const save = async () => {
    setTouched(true)
    if (!tpl || missing.length > 0) {
      toast.push('error', pick('Fill the required fields first.', 'पहले अनिवार्य फ़ील्ड भरें।'))
      return
    }
    const payload = {
      template_slug: isNew ? templateSlug : (existing?.template_slug ?? templateSlug),
      fields: values,
      language: docLang,
      title: title.trim(),
    }
    if (isNew) {
      const res = await submit(() => api.post<{ id: string; content_md: string; content_hash: string }>('/documents', payload))
      if (res) {
        toast.push('success', pick('Draft saved.', 'मसौदा सहेजा गया।'))
        navigate(`/documents/${res.id}`, { replace: true })
      }
    } else {
      const res = await submit(() => api.patch<{ id: string; content_md: string; version: number }>(`/documents/${id}`, payload))
      if (res) {
        toast.push('success', pick('Changes saved.', 'बदलाव सहेजे गए।'))
        setPreview(res.content_md)
        await doc.reload()
      }
    }
  }

  const finalize = async () => {
    if (!ack) return
    const res = await submit(() => api.post<{ status: string }>(`/documents/${id}/finalize`, { acknowledged: true }))
    if (res) {
      toast.push('success', pick('Marked as a finalized draft. It still needs printing and attestation.', 'अंतिम मसौदा चिह्नित। इसे अभी छपाई और सत्यापन चाहिए।'))
      await doc.reload()
    }
  }

  const exportAs = async (kind: 'txt' | 'html') => {
    try {
      const blob = await api.download(`/documents/${id}/export?format=${kind}`)
      downloadBlob(blob, `${(title || 'document').replace(/[^\w\- ]+/g, '').trim() || 'document'}.${kind}`)
      toast.push('success', pick('Downloaded. The DRAFT watermark is part of the file.', 'डाउनलोड हुआ। ड्राफ्ट वॉटरमार्क फ़ाइल का हिस्सा है।'))
    } catch (e) {
      toast.push('error', pick('Could not export that document.', 'दस्तावेज़ निर्यात नहीं हो सका।'))
      void e
    }
  }

  return (
    <div>
      <nav className="mb-3 text-sm text-slate-500">
        <Link to="/documents" className="hover:underline">
          {pick('Documents', 'दस्तावेज़')}
        </Link>{' '}
        / <span className="text-slate-700">{title || pick('New draft', 'नया मसौदा')}</span>
      </nav>

      <PageHeader
        eyebrow={pick('Draft builder', 'मसौदा निर्माता')}
        title={title || pick('New draft', 'नया मसौदा')}
        description={
          tpl
            ? pick(tpl.description_en, tpl.description_hi)
            : existing
              ? `${pick('Template', 'टेम्पलेट')}: ${existing.template_slug} · v${existing.version}`
              : undefined
        }
        actions={
          <>
            <Badge tone={status === 'finalized' ? 'green' : 'amber'}>
              {status === 'finalized' ? pick('Finalized draft', 'अंतिम मसौदा') : pick('Draft', 'ड्राफ्ट')}
            </Badge>
            {!isNew ? (
              <>
                <Button size="sm" variant="secondary" onClick={() => exportAs('txt')}>
                  <Icon name="download" size={14} /> TXT
                </Button>
                <Button size="sm" variant="secondary" onClick={() => exportAs('html')}>
                  <Icon name="download" size={14} /> HTML
                </Button>
              </>
            ) : null}
          </>
        }
      />

      {(tpl?.draft_notice_en || existing) && (
        <div className="mb-4">
          <Alert tone="warning" title={pick('DRAFT — not legally valid yet', 'ड्राफ्ट — अभी कानूनी रूप से मान्य नहीं')}>
            <p>
              {tpl ? pick(tpl.draft_notice_en, tpl.draft_notice_hi) : pick('This document is a draft. Print it on the required stamp paper, sign it and get it attested where the law requires.', 'यह दस्तावेज़ मसौदा है। इसे आवश्यक स्टाम्प पेपर पर छापें, हस्ताक्षर करें और जहाँ कानून कहता है वहाँ सत्यापन कराएँ।')}
            </p>
          </Alert>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader
            title={pick('Fill in the details', 'विवरण भरें')}
            subtitle={pick('Fields marked * are required by the template.', '* वाले फ़ील्ड टेम्पलेट के अनुसार अनिवार्य हैं।')}
          />
          <CardBody className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={pick('Document title', 'दस्तावेज़ शीर्षक')} required>
                <TextInput value={title} onChange={setTitle} placeholder={pick('Shown on the exported file', 'निर्यात फ़ाइल पर दिखेगा')} />
              </Field>
              <Field label={pick('Language of the document', 'दस्तावेज़ की भाषा')}>
                <Select
                  value={docLang}
                  onChange={(v) => setDocLang(v as 'en' | 'hi')}
                  options={[
                    { value: 'en', label: 'English' },
                    { value: 'hi', label: 'हिंदी' },
                  ]}
                />
              </Field>
            </div>

            {tpl
              ? tpl.variables.map((v) => {
                  const label = pick(v.label_en, v.label_hi)
                  const help = v.help_en || v.help_hi ? pick(v.help_en, v.help_hi) : undefined
                  const isMissing = touched && v.required && !(values[v.name] ?? '').trim()
                  const common = {
                    value: values[v.name] ?? '',
                    onChange: (val: string) => setValues((prev) => ({ ...prev, [v.name]: val })),
                    error: isMissing,
                  }
                  return (
                    <Field
                      key={v.name}
                      label={label}
                      required={v.required}
                      hint={help}
                      error={isMissing ? pick('This is required', 'यह आवश्यक है') : undefined}
                    >
                      {v.type === 'textarea' ? (
                        <TextArea {...common} rows={3} />
                      ) : v.type === 'enum' ? (
                        <Select
                          value={values[v.name] ?? ''}
                          onChange={common.onChange}
                          error={isMissing}
                          placeholder={pick('Select an option', 'विकल्प चुनें')}
                          options={(v.options ?? []).map((o) => ({ value: o, label: o }))}
                        />
                      ) : (
                        <TextInput {...common} type={v.type === 'date' ? 'date' : v.type === 'number' ? 'number' : 'text'} />
                      )}
                    </Field>
                  )
                })
              : null}

            {error ? <ErrorNote error={error} /> : null}

            <div className="flex flex-wrap gap-2 pt-2">
              <Button onClick={save} loading={busy}>
                {isNew ? pick('Create draft', 'मसौदा बनाएँ') : pick('Save changes', 'बदलाव सहेजें')}
              </Button>
              {!isNew && status === 'draft' ? (
                <Button
                  variant="secondary"
                  onClick={finalize}
                  disabled={!ack || busy}
                  title={!ack ? pick('Tick the acknowledgement below first', 'पहले नीचे पुष्टि पर टिक करें') : undefined}
                >
                  {pick('Finalize draft', 'मसौदा अंतिम करें')}
                </Button>
              ) : null}
            </div>

            {!isNew ? (
              <div className="pt-2">
                <Checkbox id="ack" checked={ack} onChange={setAck}>
                  {pick(
                    'I understand this is a draft. It becomes legally usable only after printing on the required stamp paper, signing by the parties, and attestation by the competent officer. LegalEase does not notarise or certify documents.',
                    'मैं समझता/समझती हूँ कि यह मसौदा है। यह आवश्यक स्टाम्प पेपर पर छपाई, पक्षकारों के हस्ताक्षर और सक्षम अधिकारी के सत्यापन के बाद ही कानूनी रूप से उपयोगी होता है। लीगलईज़ दस्तावेज़ नोटरीकृत या प्रमाणित नहीं करता।',
                  )}
                </Checkbox>
              </div>
            ) : null}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title={pick('Preview', 'पूर्वावलोकन')}
              subtitle={pick('Exactly what the export will contain, minus the watermark.', 'निर्यात में यही होगा, वॉटरमार्क के बिना।')}
              action={preview ? <CopyButton value={preview} /> : undefined}
            />
            <CardBody>
              {preview ? (
                <pre className="doc-paper max-h-[28rem] overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 p-4 text-sm leading-relaxed text-slate-800">
                  {preview}
                </pre>
              ) : (
                <p className="text-sm text-slate-600">
                  {pick(
                    'Fill the form and save to generate the draft text here.',
                    'फ़ॉर्म भरें और मसौदा यहाँ देखने के लिए सहेजें।',
                  )}
                </p>
              )}
            </CardBody>
          </Card>

          {tpl ? (
            <Card>
              <CardHeader title={pick('Attestation and stamp guidance', 'सत्यापन और स्टाम्प मार्गदर्शन')} />
              <CardBody className="space-y-3 text-sm text-slate-700">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{pick('Attestation', 'सत्यापन')}</p>
                  <p className="mt-1">{pick(tpl.attestation_en, tpl.attestation_hi)}</p>
                </div>
                {tpl.stamp_guidance_en || tpl.stamp_guidance_hi ? (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{pick('Stamp paper', 'स्टाम्प पेपर')}</p>
                    <p className="mt-1">{pick(tpl.stamp_guidance_en, tpl.stamp_guidance_hi)}</p>
                  </div>
                ) : null}
                <p className="text-xs text-slate-500">
                  {pick('Template reviewed by', 'टेम्पलेट समीक्षक')}: {tpl.reviewed_by} · {date(tpl.verified_at)}
                </p>
              </CardBody>
            </Card>
          ) : null}

          {existing ? (
            <Card>
              <CardBody className="space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">{pick('Content fingerprint', 'सामग्री फिंगरप्रिंट')}</span>
                  <Mono>{existing.content_hash.slice(0, 16)}…</Mono>
                </div>
                <p className="text-xs text-slate-500">
                  {pick(
                    'The fingerprint changes whenever the text changes, so you can tell two versions apart.',
                    'पाठ बदलने पर फिंगरप्रिंट बदल जाता है, इसलिए दो संस्करण अलग पहचाने जा सकते हैं।',
                  )}
                </p>
                <Link to="/integrity" className="text-brand-700 hover:underline">
                  {pick('Record this file for later integrity checks', 'बाद की अखंडता जाँच के लिए इसे दर्ज करें')}
                </Link>
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  )
}
