import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { Alert, Badge, Button, Card, CardBody, CardHeader, PageHeader, Spinner, TextArea, useFieldId } from '../components/ui'
import { ErrorNote } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { useChat } from '../lib/useChat'
import type { Lang } from '../lib/types'

// Voice assistant.
//
// Deliberately built on the browser's own speech engine: no key, no upload, no
// cloud account. That means quality varies by device and Hindi may not be
// available at all — so the text box is always present, and the page says which
// part of voice is available.

type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: any) => void) | null
  onerror: ((event: any) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
}

function getRecognition(): SpeechRecognitionLike | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike
    webkitSpeechRecognition?: new () => SpeechRecognitionLike
  }
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  return Ctor ? new Ctor() : null
}

export default function VoiceAssistant() {
  const { pick, lang, setLang } = useI18n()
  const voiceLang: Lang = lang
  const { messages, sending, error, send, reset } = useChat(voiceLang)

  const [dictating, setDictating] = useState(false)
  const [interim, setInterim] = useState('')
  const [transcript, setTranscript] = useState('')
  const [speakReplies, setSpeakReplies] = useState(true)
  const [sttSupported] = useState(() => getRecognition() !== null)
  const [ttsSupported] = useState(() => typeof window !== 'undefined' && 'speechSynthesis' in window)
  const recogRef = useRef<SpeechRecognitionLike | null>(null)
  const textId = useFieldId('voice-text')

  // Speak the newest assistant reply, if the user wants audio.
  const lastSpoken = useRef('')
  useEffect(() => {
    if (!speakReplies || !ttsSupported) return
    const last = [...messages].reverse().find((m) => m.role === 'assistant')
    if (!last || last.id === lastSpoken.current) return
    lastSpoken.current = last.id
    const utter = new SpeechSynthesisUtterance(last.content)
    utter.lang = voiceLang === 'hi' ? 'hi-IN' : 'en-IN'
    utter.rate = 0.95
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utter)
  }, [messages, speakReplies, ttsSupported, voiceLang])

  useEffect(() => () => window.speechSynthesis?.cancel(), [])

  const startListening = () => {
    const rec = getRecognition()
    if (!rec) return
    recogRef.current = rec
    rec.lang = voiceLang === 'hi' ? 'hi-IN' : 'en-IN'
    rec.continuous = false
    rec.interimResults = true
    rec.maxAlternatives = 1

    rec.onstart = () => {
      setDictating(true)
      setInterim('')
    }
    rec.onresult = (event: any) => {
      let finalText = ''
      let partial = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i]
        if (res.isFinal) finalText += res[0].transcript
        else partial += res[0].transcript
      }
      if (partial) setInterim(partial)
      if (finalText) {
        setTranscript((prev) => (prev ? `${prev} ${finalText}` : finalText).trim())
        setInterim('')
      }
    }
    rec.onerror = () => {
      setDictating(false)
      setInterim('')
    }
    rec.onend = () => setDictating(false)

    try {
      rec.start()
    } catch {
      setDictating(false)
    }
  }

  const stopListening = () => {
    recogRef.current?.stop()
    setDictating(false)
  }

  const ask = async () => {
    const question = transcript.trim()
    if (!question) return
    setTranscript('')
    await send(question)
  }

  return (
    <div>
      <PageHeader
        eyebrow={pick('Speak instead of typing', 'लिखने के बजाय बोलें')}
        title={pick('Hindi and English voice assistant', 'हिंदी और अंग्रेज़ी वॉइस सहायक')}
        description={pick(
          'Ask your question out loud and hear the answer. Voice uses the browser on this computer — no audio is sent to any service.',
          'अपना प्रश्न बोलकर पूछें और उत्तर सुनें। आवाज़ इसी कंप्यूटर के ब्राउज़र का उपयोग करती है — कोई ऑडियो किसी सेवा को नहीं भेजा जाता।',
        )}
        actions={
          <div className="flex overflow-hidden rounded-xl border border-slate-300 text-xs" role="group" aria-label={pick('Spoken language', 'बोलने की भाषा')}>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-3 py-1.5 ${lang === 'en' ? 'bg-brand-600 text-white' : 'bg-white text-slate-700'}`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLang('hi')}
              className={`px-3 py-1.5 ${lang === 'hi' ? 'bg-brand-600 text-white' : 'bg-white text-slate-700'}`}
            >
              हिंदी
            </button>
          </div>
        }
      />

      {!sttSupported ? (
        <div className="mb-4">
          <Alert tone="warning" title={pick('Speech input is not available in this browser', 'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं')}>
            <p>
              {pick(
                'Chrome and Edge support it; Firefox and some browsers on older systems do not. Type your question below instead — everything else works the same.',
                'क्रोम और एज इसे सपोर्ट करते हैं; फ़ायरफ़ॉक्स और पुराने सिस्टम के कुछ ब्राउज़र नहीं। नीचे प्रश्न लिखें — बाकी सब वैसे ही चलेगा।',
              )}
            </p>
          </Alert>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <CardHeader
            title={pick('Speak your question', 'अपना प्रश्न बोलें')}
            subtitle={pick('Press the microphone, speak, then press "Ask".', 'माइक्रोफ़ोन दबाएँ, बोलें, फिर "पूछें" दबाएँ।')}
          />
          <CardBody className="space-y-4">
            <div className="flex flex-col items-center gap-3 rounded-2xl bg-slate-50 py-6">
              <button
                type="button"
                onClick={dictating ? stopListening : startListening}
                disabled={!sttSupported}
                className={`grid h-20 w-20 place-items-center rounded-full text-white transition ${
                  dictating ? 'animate-pulse bg-rose-600' : 'bg-brand-600 hover:bg-brand-700'
                } disabled:cursor-not-allowed disabled:bg-slate-300`}
                aria-label={dictating ? pick('Stop listening', 'सुनना बंद करें') : pick('Start listening', 'सुनना शुरू करें')}
                aria-pressed={dictating}
              >
                <Icon name="mic" size={32} />
              </button>
              <p className="text-sm text-slate-600">
                {dictating
                  ? pick('Listening… speak now', 'सुन रहा है… अब बोलें')
                  : sttSupported
                    ? pick('Tap the microphone to start', 'शुरू करने के लिए माइक्रोफ़ोन दबाएँ')
                    : pick('Voice input unavailable', 'वॉइस इनपुट अनुपलब्ध')}
              </p>
              {interim ? (
                <p className="max-w-md rounded-xl bg-white px-3 py-2 text-center text-sm italic text-slate-500">{interim}…</p>
              ) : null}
            </div>

            <div>
              <p className="mb-1 flex items-center gap-2 text-sm font-medium text-slate-800">
                {pick('Transcription', 'लिखित रूप')}
                {transcript ? <Badge tone="blue">{pick('Edited by you', 'आपके द्वारा संपादित')}</Badge> : null}
              </p>
              <label htmlFor={textId} className="sr-only">
                {pick('Your question', 'आपका प्रश्न')}
              </label>
              <TextArea
                id={textId}
                value={transcript}
                onChange={setTranscript}
                rows={3}
                placeholder={pick('What you say will appear here. You can correct it before sending.', 'आप जो बोलेंगे वह यहाँ दिखेगा। भेजने से पहले सुधार सकते हैं।')}
              />
            </div>

            {error ? <ErrorNote error={error} /> : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={ask} loading={sending} disabled={!transcript.trim()}>
                {pick('Ask', 'पूछें')}
              </Button>
              <Button variant="ghost" onClick={() => setTranscript('')} disabled={!transcript}>
                {pick('Clear text', 'पाठ साफ़ करें')}
              </Button>
              <label className="ml-auto flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={speakReplies}
                  onChange={(e) => setSpeakReplies(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-400"
                />
                {pick('Read answers aloud', 'उत्तर सुनाएँ')}
                {!ttsSupported ? <span className="text-xs text-amber-700">({pick('not supported here', 'यहाँ समर्थित नहीं')})</span> : null}
              </label>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title={pick('Conversation', 'बातचीत')}
            action={messages.length > 0 ? <Button size="sm" variant="ghost" onClick={reset}>{pick('Clear', 'साफ़ करें')}</Button> : undefined}
          />
          <CardBody className="max-h-[32rem] space-y-3 overflow-y-auto" aria-live="polite">
            {messages.length === 0 ? (
              <p className="text-sm text-slate-600">
                {pick('Your questions and answers will appear here.', 'आपके प्रश्न और उत्तर यहाँ दिखेंगे।')}
              </p>
            ) : null}
            {messages.map((m) => (
              <div key={m.id} className={m.role === 'user' ? 'text-right' : ''}>
                <div
                  className={`inline-block max-w-full rounded-2xl px-3 py-2 text-sm ${
                    m.role === 'user' ? 'bg-brand-600 text-white' : 'border border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  <p className="whitespace-pre-wrap text-left">{m.content}</p>
                </div>
                {m.meta ? (
                  <div className="mt-1 flex flex-wrap gap-1 text-left">
                    <Badge tone={m.meta.mode === 'ai' ? 'violet' : 'blue'}>
                      {m.meta.mode === 'ai' ? pick('AI', 'AI') : pick('Knowledge base', 'ज्ञान-कोश')}
                    </Badge>
                    {m.meta.citations.slice(0, 2).map((c, i) => (
                      <a key={i} href={c.source_url} target="_blank" rel="noreferrer noopener" className="text-xs text-brand-700 hover:underline">
                        {pick('source', 'स्रोत')} {i + 1}
                      </a>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
            {sending ? (
              <p className="flex items-center gap-2 text-sm text-slate-500">
                <Spinner size={14} /> {pick('Thinking…', 'सोच रहा है…')}
              </p>
            ) : null}
          </CardBody>
        </Card>
      </div>

      <div className="mt-4">
        <Alert tone="info" title={pick('Voice quality depends on your device', 'आवाज़ की गुणवत्ता आपके डिवाइस पर निर्भर है')}>
          <p>
            {pick(
              'Hindi speech recognition is not available on every operating system, and it can mishear names, numbers and place names. Always read the transcription before sending, and check any figure on the official portal.',
              'हिंदी वाक् पहचान हर ऑपरेटिंग सिस्टम पर उपलब्ध नहीं होती, और यह नाम, संख्या व स्थान के नाम गलत सुन सकती है। भेजने से पहले लिखित रूप पढ़ें, और किसी भी आँकड़े को आधिकारिक पोर्टल पर जाँचें।',
            )}
          </p>
        </Alert>
      </div>
    </div>
  )
}
