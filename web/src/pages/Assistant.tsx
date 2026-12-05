import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Alert, Badge, Button, Card, CardBody, PageHeader, Spinner, TextArea, useFieldId } from '../components/ui'
import { ErrorNote } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { useMeta } from '../lib/meta'
import { useChat } from '../lib/useChat'
import { useAsync } from '../lib/useAsync'
import { api } from '../lib/api'

export default function Assistant() {
  const { pick, lang } = useI18n()
  const { meta } = useMeta()
  const { messages, sending, error, send, reset } = useChat(lang)
  const [text, setText] = useState('')
  const inputId = useFieldId('question')
  const caps = meta?.capabilities.ai

  const { data: quick } = useAsync(
    () => api.get<{ questions: string[] }>(`/assistant/quick-questions?lang=${lang}`),
    [lang],
  )

  const onSend = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    const t = text
    setText('')
    await send(t)
  }

  return (
    <div>
      <PageHeader
        eyebrow={pick('Plain language, with sources', 'आसान भाषा, स्रोत सहित')}
        title={pick('AI legal assistant', 'AI कानूनी सहायक')}
        description={pick(
          'Ask about a consumer complaint, RTI, a lost document or an OTP scam. Answers explain the general position; they are not advice about your specific case.',
          'उपभोक्ता शिकायत, आरटीआई, खोया दस्तावेज़ या ओटीपी धोखाधड़ी के बारे में पूछें। उत्तर सामान्य स्थिति समझाते हैं; यह आपके विशेष मामले की सलाह नहीं है।',
        )}
        actions={
          <Link to="/voice">
            <Button variant="secondary">
              <Icon name="mic" size={16} />
              {pick('Use voice instead', 'आवाज़ से बोलें')}
            </Button>
          </Link>
        }
      />

      {caps && !caps.enabled ? (
        <div className="mb-4">
          <Alert tone="info" title={pick('AI is off — and that is fine', 'AI बंद है — और यह ठीक है')}>
            <p>
              {pick(
                'No AI provider is configured on this computer, so answers come from a small reviewed knowledge base. Every other feature works normally.',
                'इस कंप्यूटर पर कोई AI प्रदाता सेट नहीं है, इसलिए उत्तर एक छोटे समीक्षित ज्ञान-कोश से आते हैं। बाकी सभी सुविधाएँ सामान्य रूप से चलती हैं।',
              )}
            </p>
          </Alert>
        </div>
      ) : null}

      {caps?.enabled && !caps.is_local ? (
        <div className="mb-4">
          <Alert tone="warning" title={pick('Your question leaves this computer', 'आपका प्रश्न इस कंप्यूटर से बाहर जाएगा')}>
            <p>
              {pick(
                `A remote AI provider is configured (${caps.provider}). When you send a question it is transmitted to that service. Do not type Aadhaar, Jan Aadhaar, bank or OTP numbers. Use the local knowledge base instead if that is a problem.`,
                `रिमोट AI प्रदाता सेट है (${caps.provider})। प्रश्न भेजने पर वह उस सेवा को भेजा जाता है। आधार, जन आधार, बैंक या ओटीपी संख्या न लिखें। यदि यह ठीक नहीं है तो स्थानीय ज्ञान-कोश का उपयोग करें।`,
              )}
            </p>
          </Alert>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardBody className="flex min-h-[24rem] flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto pr-1" aria-live="polite">
              {messages.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line-strong bg-paper-warm/60 px-4 py-6 text-[13.5px] leading-relaxed text-slate-600">
                  {pick(
                    'Type a question below, or pick one of the suggestions. Nothing is sent anywhere unless you press send.',
                    'नीचे प्रश्न लिखें या सुझाव में से चुनें। जब तक आप भेजें नहीं, कुछ भी कहीं नहीं जाता।',
                  )}
                </div>
              ) : null}

              {messages.map((m) => (
                <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                  <div
                    className={`max-w-[85%] px-4 py-3 text-[13.5px] shadow-line ${
                      m.role === 'user'
                        ? 'rounded-2xl rounded-br-md bg-ink text-paper'
                        : 'rounded-2xl rounded-bl-md border border-line bg-paper-warm text-slate-800'
                    }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                    {m.meta ? (
                      <div className="mt-2 space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={m.meta.mode === 'ai' ? 'violet' : m.meta.mode === 'guardrail' ? 'amber' : 'blue'}>
                            {m.meta.mode === 'ai'
                              ? pick('AI answer', 'AI उत्तर')
                              : m.meta.mode === 'guardrail'
                                ? pick('Fixed safety answer', 'निर्धारित सुरक्षा उत्तर')
                                : pick('Knowledge base', 'ज्ञान-कोश')}
                          </Badge>
                          {m.meta.mode === 'ai' ? (
                            <Badge tone="neutral">
                              {m.meta.model || m.meta.provider}
                              {m.meta.isLocal ? pick(' · local', ' · स्थानीय') : pick(' · remote', ' · रिमोट')}
                            </Badge>
                          ) : null}
                          {m.meta.flags.length > 0 ? (
                            <Badge tone="amber">{m.meta.flags.join(', ')}</Badge>
                          ) : null}
                        </div>
                        {m.meta.citations.length > 0 ? (
                          <ul className="space-y-1 text-xs">
                            {m.meta.citations.map((c, i) => (
                              <li key={i}>
                                <a href={c.source_url} target="_blank" rel="noreferrer noopener" className="text-brand-700 hover:underline">
                                  {c.title}
                                </a>
                                <span className="text-slate-500"> · {pick('checked', 'जाँचा')} {c.verified_at}</span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        <p className="text-xs italic text-slate-500">{m.meta.limitations}</p>
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}

              {sending ? (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <Spinner size={14} /> {pick('Thinking…', 'सोच रहा है…')}
                </div>
              ) : null}
            </div>

            {error ? (
              <div className="mt-3">
                <ErrorNote error={error} />
              </div>
            ) : null}

            <form onSubmit={onSend} className="mt-4 space-y-2">
              <label htmlFor={inputId} className="sr-only">
                {pick('Your question', 'आपका प्रश्न')}
              </label>
              <TextArea
                id={inputId}
                value={text}
                onChange={setText}
                rows={3}
                placeholder={pick('e.g. The shop will not refund a broken phone. What can I do?', 'जैसे दुकानदार खराब फ़ोन का पैसा वापस नहीं दे रहा। मैं क्या कर सकता हूँ?')}
              />
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-500">
                  {pick('Never type OTPs, PINs or full ID numbers.', 'ओटीपी, पिन या पूरा आईडी नंबर कभी न लिखें।')}
                </p>
                <div className="flex gap-2">
                  {messages.length > 0 ? (
                    <Button variant="ghost" size="sm" onClick={reset}>
                      {pick('Clear', 'साफ़ करें')}
                    </Button>
                  ) : null}
                  <Button type="submit" loading={sending} disabled={!text.trim()}>
                    {pick('Send', 'भेजें')}
                  </Button>
                </div>
              </div>
            </form>
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardBody>
              <h2 className="text-sm font-semibold text-slate-900">{pick('Common questions', 'सामान्य प्रश्न')}</h2>
              <ul className="mt-2 space-y-1.5">
                {(quick?.questions ?? []).map((q) => (
                  <li key={q}>
                    <button
                      type="button"
                      onClick={() => void send(q)}
                      className="w-full rounded-lg border border-line bg-white px-3 py-2 text-left text-[13px] text-slate-700 transition hover:border-slate-300 hover:bg-paper-warm"
                    >
                      {q}
                    </button>
                  </li>
                ))}
                {quick && quick.questions.length === 0 ? (
                  <li className="text-sm text-slate-500">{pick('No suggestions loaded.', 'कोई सुझाव लोड नहीं हुआ।')}</li>
                ) : null}
              </ul>
            </CardBody>
          </Card>

          <Alert tone="neutral" title={pick('What this assistant will not do', 'यह सहायक क्या नहीं करेगा')}>
            <ul className="list-disc space-y-1 pl-4 text-sm">
              <li>{pick('It will not tell you that a document is legally valid.', 'यह नहीं कहेगा कि कोई दस्तावेज़ कानूनी रूप से मान्य है।')}</li>
              <li>{pick('It will not notarise, file or certify anything.', 'यह कुछ भी नोटरीकृत, दर्ज या प्रमाणित नहीं करेगा।')}</li>
              <li>{pick('It will not guarantee scheme eligibility.', 'यह योजना पात्रता की गारंटी नहीं देगा।')}</li>
              <li>{pick('It will refuse to help with a crime or a false document.', 'यह किसी अपराध या झूठे दस्तावेज़ में सहायता से मना कर देगा।')}</li>
            </ul>
          </Alert>
        </div>
      </div>
    </div>
  )
}
