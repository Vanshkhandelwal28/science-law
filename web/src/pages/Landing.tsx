import { Link } from 'react-router-dom'
import { Icon, type IconName } from '../components/Icon'
import { Alert, Badge, Button, Card, CardBody } from '../components/ui'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useMeta } from '../lib/meta'

const TOOLS: { to: string; icon: IconName; title: [string, string]; text: [string, string]; needsLogin?: boolean }[] = [
  {
    to: '/services',
    icon: 'search',
    title: ['Find a government service', 'सरकारी सेवा खोजें'],
    text: [
      'Steps, documents, fees and the reasons applications get rejected — for Rajasthan services, checked against the source on a dated sheet.',
      'राजस्थान की सेवाओं के चरण, दस्तावेज़, शुल्क और आवेदन खारिज होने के कारण — स्रोत से जाँची गई तारीख के साथ।',
    ],
  },
  {
    to: '/schemes',
    icon: 'scheme',
    title: ['Check scheme eligibility', 'योजना पात्रता जाँचें'],
    text: [
      'Answer a few questions and see which schemes are likely to fit, which need more information, and which do not. No false promises.',
      'कुछ प्रश्नों के उत्तर दें और देखें कौन-सी योजनाएँ संभवतः उपयुक्त हैं, किसमें और जानकारी चाहिए, और कौन-सी नहीं। कोई झूठा वादा नहीं।',
    ],
  },
  {
    to: '/assistant',
    icon: 'chat',
    title: ['Ask a plain-language question', 'आसान भाषा में प्रश्न पूछें'],
    text: [
      'Consumer problems, RTI, lost documents, OTP fraud. Works with no AI key at all, using reviewed answers with their sources.',
      'उपभोक्ता समस्या, आरटीआई, खोए दस्तावेज़, ओटीपी धोखाधड़ी। बिना AI कुंजी भी चलता है, स्रोत सहित समीक्षित उत्तरों से।',
    ],
  },
  {
    to: '/documents',
    icon: 'doc',
    title: ['Draft a letter or notice', 'पत्र या सूचना का मसौदा'],
    text: [
      'Six reviewed templates. The result is always marked DRAFT, because printing, signing and attestation are still yours to do.',
      'छह समीक्षित टेम्पलेट। परिणाम सदैव ड्राफ्ट रहता है, क्योंकि छपाई, हस्ताक्षर और सत्यापन आपको ही करना है।',
    ],
    needsLogin: true,
  },
  {
    to: '/cybershield',
    icon: 'shield',
    title: ['Check a link, QR or message', 'लिंक, QR या संदेश जाँचें'],
    text: [
      'Offline analysis of scam indicators. We never open the link, and we never call something "safe" — only "no indicators found".',
      'धोखाधड़ी के संकेतों की ऑफ़लाइन जाँच। हम लिंक नहीं खोलते, और किसी को "सुरक्षित" नहीं कहते — केवल "कोई संकेत नहीं मिला"।',
    ],
  },
  {
    to: '/vault',
    icon: 'vault',
    title: ['Keep documents encrypted', 'दस्तावेज़ एन्क्रिप्ट कर सुरक्षित रखें'],
    text: [
      'Files are encrypted on this computer with a key made from your passphrase. The key is never written to disk.',
      'फ़ाइलें इसी कंप्यूटर पर आपके पासफ़्रेज़ से बनी कुंजी से एन्क्रिप्ट होती हैं। कुंजी कभी डिस्क पर नहीं लिखी जाती।',
    ],
    needsLogin: true,
  },
]

export default function Landing() {
  const { pick } = useI18n()
  const { meta, failed } = useMeta()
  const { user } = useAuth()
  const caps = meta?.capabilities

  return (
    <div className="space-y-10">
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-card">
        <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <Badge tone="blue">
              {pick('Local-first · Rajasthan pilot', 'स्थानीय-प्रथम · राजस्थान पायलट')}
            </Badge>
            <h1 className="mt-4 text-3xl font-semibold leading-tight tracking-tight text-slate-900 sm:text-4xl">
              {pick('Government paperwork, explained clearly.', 'सरकारी काग़ज़ी काम, साफ़ भाषा में।')}
            </h1>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-600">
              {pick(
                'Find the right service, know which documents you need, check whether a scheme fits, and see whether a stamp or QR code is genuine — all on your own computer, in English or Hindi.',
                'सही सेवा खोजें, जानें कौन-से दस्तावेज़ चाहिए, देखें योजना आपके लिए है या नहीं, और जाँचें स्टाम्प या QR असली है या नहीं — सब आपके अपने कंप्यूटर पर, अंग्रेज़ी या हिंदी में।',
              )}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to={user ? '/dashboard' : '/state'}>
                <Button>
                  {pick('Start with your state', 'अपने राज्य से शुरू करें')}
                  <Icon name="chevron" size={16} />
                </Button>
              </Link>
              <Link to="/assistant">
                <Button variant="secondary">{pick('Ask a question', 'प्रश्न पूछें')}</Button>
              </Link>
            </div>
            <p className="mt-4 text-xs text-slate-500">
              {meta?.content
                ? pick(
                    `${meta.content.services} services, ${meta.content.schemes} schemes and ${meta.content.templates} templates loaded · content checked up to ${meta.content.verified_to}`,
                    `${meta.content.services} सेवाएँ, ${meta.content.schemes} योजनाएँ और ${meta.content.templates} टेम्पलेट लोड · सामग्री ${meta.content.verified_to} तक जाँची`,
                  )
                : pick('Loading content summary…', 'सामग्री सारांश लोड हो रहा है…')}
            </p>
          </div>

          <Card className="self-start bg-slate-50/60">
            <CardBody>
              <h2 className="text-sm font-semibold text-slate-900">
                {pick('What this installation can and cannot do', 'यह इंस्टॉलेशन क्या कर सकता है और क्या नहीं')}
              </h2>
              <ul className="mt-3 space-y-2 text-sm">
                <StatusLine
                  ok={!!caps?.ai.enabled}
                  label={pick('AI answers', 'AI उत्तर')}
                  detail={
                    caps?.ai.enabled
                      ? `${caps.ai.provider} · ${caps.ai.model}${caps.ai.is_local ? pick(' · on this computer', ' · इसी कंप्यूटर पर') : pick(' · remote', ' · रिमोट')}`
                      : pick('Off — knowledge base only', 'बंद — केवल ज्ञान-कोश')
                  }
                />
                <StatusLine
                  ok={!!caps?.ocr.available}
                  label={pick('Text from images', 'छवियों से पाठ')}
                  detail={caps?.ocr.available ? (caps.ocr.languages ?? []).join(', ') : pick('Unavailable', 'उपलब्ध नहीं')}
                />
                <StatusLine
                  ok={!!caps?.antivirus.available}
                  label={pick('Antivirus', 'एंटीवायरस')}
                  detail={caps?.antivirus.available ? pick('ClamAV connected', 'ClamAV जुड़ा है') : pick('Not installed', 'स्थापित नहीं')}
                />
                <StatusLine ok label={pick('Voice input', 'वॉइस इनपुट')} detail={pick('Browser engine', 'ब्राउज़र इंजन')} />
                <StatusLine ok label={pick('Telemetry', 'टेलीमेट्री')} detail={pick('None', 'कोई नहीं')} positive />
              </ul>
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                {pick(
                  'A missing tool is shown as missing. It is never silently replaced with a guess.',
                  'जो टूल नहीं है उसे नहीं ही दिखाया जाता। उसकी जगह चुपचाप अनुमान नहीं लगाया जाता।',
                )}
              </p>
            </CardBody>
          </Card>
        </div>
      </section>

      {failed ? (
        <Alert tone="warning" title={pick('Backend not reachable', 'बैकएंड से संपर्क नहीं')}>
          <p>
            {pick(
              'Start the Go server (port 8787) and reload. Until then every screen below will show an error instead of data.',
              'Go सर्वर (पोर्ट 8787) चालू करें और पेज फिर लोड करें। तब तक नीचे हर स्क्रीन डेटा के बजाय त्रुटि दिखाएगी।',
            )}
          </p>
        </Alert>
      ) : null}

      <section>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">{pick('What you can do here', 'यहाँ आप क्या कर सकते हैं')}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map((t) => (
            <Link key={t.to} to={t.to} className="group">
              <Card className="h-full transition group-hover:border-brand-300 group-hover:shadow-md">
                <CardBody>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700">
                    <Icon name={t.icon} size={20} />
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-slate-900">{pick(t.title[0], t.title[1])}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{pick(t.text[0], t.text[1])}</p>
                  {t.needsLogin && !user ? (
                    <p className="mt-2 text-xs text-slate-500">{pick('Needs a free account', 'मुफ़्त खाता चाहिए')}</p>
                  ) : null}
                </CardBody>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardBody>
            <h2 className="text-base font-semibold text-slate-900">{pick('How it stays honest', 'यह ईमानदार कैसे रहता है')}</h2>
            <ul className="mt-3 space-y-3 text-sm text-slate-700">
              <li className="flex gap-3">
                <Icon name="check" size={18} className="mt-0.5 shrink-0 text-emerald-600" />
                <span>
                  {pick(
                    'Every service and scheme record shows the date a human last checked it and the official page it came from.',
                    'हर सेवा और योजना रिकॉर्ड पर वह तारीख दिखती है जब किसी व्यक्ति ने उसे अंतिम बार जाँचा, और वह आधिकारिक पेज जहाँ से वह आया।',
                  )}
                </span>
              </li>
              <li className="flex gap-3">
                <Icon name="check" size={18} className="mt-0.5 shrink-0 text-emerald-600" />
                <span>
                  {pick(
                    'A verification result is one of four things: verified, suspicious, failed, or unavailable. Never "probably fine".',
                    'सत्यापन परिणाम चार में से एक होता है: सत्यापित, संदिग्ध, विफल, या अनुपलब्ध। "शायद ठीक है" कभी नहीं।',
                  )}
                </span>
              </li>
              <li className="flex gap-3">
                <Icon name="check" size={18} className="mt-0.5 shrink-0 text-emerald-600" />
                <span>
                  {pick(
                    'Generated letters are watermarked DRAFT. This app cannot notarise, certify or file anything on your behalf.',
                    'बनाए गए पत्रों पर ड्राफ्ट वॉटरमार्क होता है। यह ऐप कुछ भी नोटरीकृत, प्रमाणित या आपकी ओर से दर्ज नहीं कर सकता।',
                  )}
                </span>
              </li>
            </ul>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <h2 className="text-base font-semibold text-slate-900">{pick('Where your data goes', 'आपका डेटा कहाँ जाता है')}</h2>
            <dl className="mt-3 space-y-2 text-sm text-slate-700">
              <div>
                <dt className="font-medium">{pick('Database', 'डेटाबेस')}</dt>
                <dd className="text-slate-600">{pick('A SQLite file on this machine', 'इसी मशीन की SQLite फ़ाइल')}</dd>
              </div>
              <div>
                <dt className="font-medium">{pick('Uploads', 'अपलोड')}</dt>
                <dd className="text-slate-600">{pick('Encrypted, local storage only', 'एन्क्रिप्टेड, केवल स्थानीय संग्रहण')}</dd>
              </div>
              <div>
                <dt className="font-medium">{pick('External services', 'बाहरी सेवाएँ')}</dt>
                <dd className="text-slate-600">
                  {caps?.ai.enabled && !caps.ai.is_local
                    ? pick('A remote AI provider is configured — you are warned before typing', 'रिमोट AI प्रदाता सेट है — लिखने से पहले चेतावनी मिलती है')
                    : pick('None configured', 'कोई सेट नहीं')}
                </dd>
              </div>
            </dl>
          </CardBody>
        </Card>
      </section>
    </div>
  )
}

function StatusLine({
  ok,
  label,
  detail,
  positive,
}: {
  ok: boolean
  label: string
  detail: string
  positive?: boolean
}) {
  const tone = positive ? 'text-emerald-600' : ok ? 'text-emerald-600' : 'text-amber-600'
  return (
    <li className="flex items-start gap-2">
      <Icon name={ok ? 'check' : 'warning'} size={16} className={`mt-0.5 shrink-0 ${tone}`} />
      <span>
        <span className="font-medium text-slate-800">{label}</span>
        <span className="text-slate-500"> · {detail}</span>
      </span>
    </li>
  )
}
