import { Link } from 'react-router-dom'
import { Icon, type IconName } from '../components/Icon'
import { Alert, Button } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { useMeta } from '../lib/meta'

// The first screen has one job: explain in ten seconds what this is, what it
// will not do, and where to start. No feature carousel, no stock illustrations.

type Status = 'on' | 'off' | 'partial'

function StatusDot({ status }: { status: Status }) {
  const colour = status === 'on' ? 'bg-emerald-600' : status === 'partial' ? 'bg-amber-500' : 'bg-slate-300'
  return <span className={`mt-[7px] h-[7px] w-[7px] shrink-0 rounded-full ${colour}`} aria-hidden="true" />
}

function StatusRow({ label, value, status }: { label: string; value: string; status: Status }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <StatusDot status={status} />
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] font-medium text-slate-800">{label}</p>
        <p className="mt-0.5 text-[12px] leading-snug text-slate-500">{value}</p>
      </div>
    </div>
  )
}

function ActionRow({
  to,
  index,
  title,
  body,
  cta,
}: {
  to: string
  index: string
  title: string
  body: string
  cta: string
}) {
  return (
    <Link
      to={to}
      className="group flex items-start gap-4 border-t border-line py-5 transition first:border-t-0 sm:gap-6"
    >
      <span className="mt-0.5 font-display text-[13px] font-semibold tabular text-slate-400 transition group-hover:text-brand-700">
        {index}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-[19px] font-semibold leading-snug tracking-display text-slate-900 transition group-hover:text-brand-900">
          {title}
        </span>
        <span className="mt-1 block max-w-xl text-[13.5px] leading-relaxed text-slate-600">{body}</span>
        <span className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-brand-700">
          {cta}
          <Icon name="arrow" size={13} className="transition-transform duration-200 ease-smooth group-hover:translate-x-1" />
        </span>
      </span>
    </Link>
  )
}

function ToolCard({ to, icon, title, body }: { to: string; icon: IconName; title: string; body: string }) {
  return (
    <Link
      to={to}
      className="group surface flex flex-col p-5 transition duration-200 ease-smooth hover:-translate-y-0.5 hover:shadow-lift"
    >
      <span className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-paper-warm text-brand-700">
        <Icon name={icon} size={17} />
      </span>
      <span className="mt-3.5 block text-[14.5px] font-semibold text-slate-900">{title}</span>
      <span className="mt-1 block text-[13px] leading-relaxed text-slate-600">{body}</span>
      <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-brand-700">
        Open
        <Icon name="arrow" size={12} className="transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  )
}

export default function Landing() {
  const { pick } = useI18n()
  const { meta, failed } = useMeta()

  const caps = meta?.capabilities
  const counts = meta?.content

  const aiStatus: Status = caps?.ai?.enabled ? 'on' : 'off'
  const aiValue = caps?.ai?.enabled
    ? `${caps.ai.provider}${caps.ai.model ? ` · ${caps.ai.model}` : ''}${caps.ai.is_local ? pick(' · on this machine', ' · इसी मशीन पर') : pick(' · external, asks first', ' · बाहरी, पहले पूछता है')}`
    : pick('Off. Answers are limited to the loaded content.', 'बंद। उत्तर लोड की गई सामग्री तक सीमित हैं।')

  return (
    <div>
      {failed ? (
        <div className="mb-8">
          <Alert tone="danger" title={pick('The local backend is not answering', 'स्थानीय बैकएंड जवाब नहीं दे रहा')}>
            {pick(
              'Start it with `make dev` and reload this page. The page you are reading is static; search, schemes and checks need the backend.',
              '`make dev` से चालू करें और पेज फिर लोड करें। यह पेज स्थिर है; खोज, योजनाएँ और जाँच के लिए बैकएंड चाहिए।',
            )}
          </Alert>
        </div>
      ) : null}

      {/* ------------------------------------------------------------- hero */}
      <section className="grid gap-10 pb-10 pt-2 lg:grid-cols-[1.12fr_0.88fr] lg:gap-14 lg:pb-14 lg:pt-6">
        <div className="max-w-2xl">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider2 text-slate-500">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-600" aria-hidden="true" />
            {pick('Rajasthan pilot · runs on your computer', 'राजस्थान पायलट · आपके कंप्यूटर पर')}
          </p>

          <h1 className="mt-5 text-[2.35rem] leading-[1.04] tracking-display text-slate-900 sm:text-[3rem] lg:text-[3.35rem]">
            {pick('Government paperwork,', 'सरकारी कागज़ी काम,')}
            <br />
            <em className="font-display italic text-brand-800">{pick('explained clearly.', 'आसान भाषा में।')}</em>
          </h1>

          <p className="mt-5 max-w-xl text-[16.5px] leading-relaxed text-slate-600">
            {pick(
              'Find the right office, check whether a scheme applies to you, draft a notice or an affidavit, and inspect a QR code before you trust it. In Hindi or English, with no account to create on a server.',
              'सही कार्यालय खोजें, देखें कोई योजना आप पर लागू होती है या नहीं, सूचना या शपथपत्र का मसौदा बनाएँ, और किसी QR कोड पर भरोसा करने से पहले उसे जाँचें। हिंदी या अंग्रेज़ी में, बिना किसी सर्वर खाते के।',
            )}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-2.5">
            <Link to="/state">
              <Button>
                {pick('Choose your state', 'अपना राज्य चुनें')}
                <Icon name="arrow" size={15} />
              </Button>
            </Link>
            <Link to="/assistant">
              <Button variant="secondary">{pick('Ask a question', 'प्रश्न पूछें')}</Button>
            </Link>
          </div>

          <p className="mt-5 text-[12.5px] leading-relaxed text-slate-500">
            {counts ? (
              <>
                <span className="font-medium text-slate-700">
                  {counts.services} {pick('services', 'सेवाएँ')} · {counts.schemes} {pick('schemes', 'योजनाएँ')} ·{' '}
                  {counts.templates} {pick('templates', 'टेम्पलेट')}
                </span>{' '}
                · {pick('checked up to', 'जाँच तक')} {counts.verified_to}
              </>
            ) : (
              pick('Reading what this installation can do…', 'देखा जा रहा है यह इंस्टॉलेशन क्या कर सकता है…')
            )}
          </p>
        </div>

        {/* What this installation can actually do — read from /meta, so the page
            can never claim a capability that is not installed. */}
        <aside className="lg:pt-2">
          <div className="surface overflow-hidden">
            <div className="flex items-center justify-between border-b border-line-soft bg-paper-warm px-4 py-3">
              <p className="eyebrow">{pick('This installation', 'यह इंस्टॉलेशन')}</p>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-500" aria-hidden="true" />
                {pick('live status', 'लाइव स्थिति')}
              </span>
            </div>
            <div className="divide-y divide-line-soft px-4">
              <StatusRow
                label={pick('Content database', 'सामग्री डेटाबेस')}
                value={
                  counts
                    ? `${counts.services} ${pick('services', 'सेवाएँ')}, ${counts.schemes} ${pick('schemes', 'योजनाएँ')}, ${counts.templates} ${pick('templates', 'टेम्पलेट')}`
                    : pick('Not reported', 'रिपोर्ट नहीं हुआ')
                }
                status={counts && counts.services > 0 ? 'on' : 'off'}
              />
              <StatusRow
                label={
                  caps?.ai?.is_local
                    ? pick('AI assistant · local model', 'AI सहायक · स्थानीय मॉडल')
                    : pick('AI assistant', 'AI सहायक')
                }
                value={aiValue}
                status={aiStatus}
              />
              <StatusRow
                label={pick('OCR (reading scans)', 'OCR (स्कैन पढ़ना)')}
                value={caps?.ocr?.reason || pick('Not reported', 'रिपोर्ट नहीं हुआ')}
                status={caps?.ocr?.available ? 'on' : 'off'}
              />
              <StatusRow
                label={pick('Antivirus scan', 'एंटीवायरस स्कैन')}
                value={caps?.antivirus?.reason || pick('Not reported', 'रिपोर्ट नहीं हुआ')}
                status={caps?.antivirus?.available ? 'on' : 'off'}
              />
              <StatusRow
                label={pick('Hindi voice', 'हिंदी आवाज़')}
                value={caps?.speech ? `${caps.speech.stt} · ${caps.speech.tts}` : pick('Not reported', 'रिपोर्ट नहीं हुआ')}
                status={caps?.speech ? 'partial' : 'off'}
              />
            </div>
            <p className="border-t border-line-soft bg-paper-warm px-4 py-2.5 text-[11px] leading-relaxed text-slate-500">
              {pick(
                'Read from this machine at load time. Nothing is claimed that is not installed.',
                'लोड होते समय इसी मशीन से पढ़ा गया। जो नहीं है, उसका दावा नहीं किया जाता।',
              )}
            </p>
          </div>
        </aside>
      </section>

      {/* ------------------------------------------------------- counts strip */}
      {counts ? (
        <section className="grid grid-cols-2 divide-line border-y border-line sm:grid-cols-4 sm:divide-x">
          {[
            { n: counts.services, en: 'services with fees and offices', hi: 'सेवाएँ, शुल्क व कार्यालय सहित' },
            { n: counts.schemes, en: 'schemes with eligibility rules', hi: 'योजनाएँ, पात्रता नियमों सहित' },
            { n: counts.templates, en: 'document templates', hi: 'दस्तावेज़ टेम्पलेट' },
            { n: 22, en: 'domains on the safe-link list', hi: 'सुरक्षित-लिंक सूची के डोमेन' },
          ].map((s) => (
            <div key={s.en} className="px-1 py-5 sm:px-6 sm:py-6">
              <p className="font-display text-[1.85rem] font-semibold leading-none tabular text-slate-900">{s.n}</p>
              <p className="mt-1.5 text-[12px] leading-snug text-slate-500">{pick(s.en, s.hi)}</p>
            </div>
          ))}
        </section>
      ) : null}

      {/* ------------------------------------------------------- start here */}
      <section className="grid gap-10 py-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
        <div>
          <p className="eyebrow">{pick('Start here', 'यहाँ से शुरू करें')}</p>
          <h2 className="mt-2.5 text-[1.7rem] leading-tight tracking-display">
            {pick('Three things most people need first.', 'ज़्यादातर लोगों को पहले तीन चीज़ें चाहिए।')}
          </h2>
          <p className="mt-3 max-w-sm text-[13.5px] leading-relaxed text-slate-600">
            {pick(
              'Each one ends with the official link, the fee and the office — not an application form that pretends to submit itself.',
              'हर चीज़ अंत में आधिकारिक लिंक, शुल्क और कार्यालय दिखाती है — ऐसा फ़ॉर्म नहीं जो खुद जमा होने का दावा करे।',
            )}
          </p>
        </div>
        <div>
          <ActionRow
            to="/services"
            index="01"
            title={pick('Find the office and the fee', 'कार्यालय और शुल्क खोजें')}
            body={pick(
              'Search eight Rajasthan services by what you need, with the department, channel, fee and realistic waiting time.',
              'आठ राजस्थान सेवाएँ खोजें — विभाग, माध्यम, शुल्क और वास्तविक प्रतीक्षा समय के साथ।',
            )}
            cta={pick('Open the service finder', 'सेवा खोजक खोलें')}
          />
          <ActionRow
            to="/schemes"
            index="02"
            title={pick('See which schemes may apply', 'देखें कौन-सी योजनाएँ लागू हो सकती हैं')}
            body={pick(
              'Answer a few questions and get three answers per scheme: eligible, not eligible, or needs more information — never a guess.',
              'कुछ प्रश्नों के उत्तर दें और हर योजना पर तीन में से एक उत्तर पाएँ: पात्र, अपात्र, या अधिक जानकारी चाहिए — अनुमान कभी नहीं।',
            )}
            cta={pick('Check eligibility', 'पात्रता जाँचें')}
          />
          <ActionRow
            to="/assistant"
            index="03"
            title={pick('Ask in plain language', 'सरल भाषा में पूछें')}
            body={pick(
              'The assistant answers from the loaded content and shows its sources. If it does not know, it says so.',
              'सहायक लोड की गई सामग्री से उत्तर देता है और स्रोत दिखाता है। अगर नहीं जानता, तो साफ़ कहता है।',
            )}
            cta={pick('Open the assistant', 'सहायक खोलें')}
          />
        </div>
      </section>

      {/* ------------------------------------------------------------ tools */}
      <section className="border-t border-line pt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">{pick('The rest of the toolkit', 'बाकी टूलकिट')}</p>
            <h2 className="mt-2.5 text-[1.7rem] leading-tight tracking-display">
              {pick('When the paper needs to be produced or checked.', 'जब काग़ज़ बनाना या जाँचना ज़रूरी हो।')}
            </h2>
          </div>
          <p className="max-w-xs text-[12.5px] leading-relaxed text-slate-500">
            {pick(
              'Every check reports one of four states: verified, suspicious, failed, or unavailable.',
              'हर जाँच चार में से एक स्थिति बताती है: सत्यापित, संदिग्ध, विफल, या अनुपलब्ध।',
            )}
          </p>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <ToolCard
            to="/documents"
            icon="doc"
            title={pick('Draft a notice or affidavit', 'सूचना या शपथपत्र का मसौदा')}
            body={pick(
              'Fill a template, export a PDF or DOCX. Drafts carry a watermark until you finalise them.',
              'टेम्पलेट भरें, PDF या DOCX निर्यात करें। अंतिम रूप देने तक मसौदे पर वॉटरमार्क रहता है।',
            )}
          />
          <ToolCard
            to="/cybershield"
            icon="shield"
            title={pick('Check a link, QR or message', 'लिंक, QR या संदेश जाँचें')}
            body={pick(
              'See why a message looks like a scam. The checker never opens the link it is judging.',
              'देखें कोई संदेश ठगी क्यों लगता है। जाँचकर्ता जिस लिंक को जाँच रहा है, उसे कभी नहीं खोलता।',
            )}
          />
          <ToolCard
            to="/vault"
            icon="vault"
            title={pick('Keep documents in one locker', 'दस्तावेज़ एक लॉकर में रखें')}
            body={pick(
              'Encrypted on this machine, unlocked with your passphrase. Expiry reminders included.',
              'इसी मशीन पर एन्क्रिप्टेड, आपके पासफ़्रेज़ से खुलता है। समाप्ति अनुस्मारक सहित।',
            )}
          />
        </div>
      </section>

      {/* ---------------------------------------------------------- honesty */}
      <section className="mt-14 grid gap-10 border-t border-line pt-10 lg:grid-cols-[1fr_0.8fr] lg:gap-16">
        <div>
          <p className="eyebrow">{pick('Why you can trust the screen', 'स्क्रीन पर भरोसा क्यों करें')}</p>
          <h2 className="mt-2.5 max-w-lg text-[1.7rem] leading-tight tracking-display">
            {pick('The app is built to admit what it cannot do.', 'ऐप यह मानने के लिए बना है कि वह क्या नहीं कर सकता।')}
          </h2>

          <dl className="mt-7 space-y-6">
            {[
              {
                en: 'No invented results.',
                hi: 'कोई बनावटी परिणाम नहीं।',
                ben: 'A verification is never shown as successful unless a signature was actually checked. Missing tools are reported as unavailable.',
                bhi: 'जब तक हस्ताक्षर वास्तव में जाँचे न जाएँ, सत्यापन सफल नहीं दिखाया जाता। अनुपलब्ध टूल "अनुपलब्ध" बताए जाते हैं।',
              },
              {
                en: 'Nothing leaves this computer unless you say so.',
                hi: 'आपकी अनुमति के बिना कुछ बाहर नहीं जाता।',
                ben: 'Content, uploads and checks stay local. An external AI provider is off by default and asks before any text is sent.',
                bhi: 'सामग्री, अपलोड और जाँच स्थानीय रहते हैं। बाहरी AI प्रदाता डिफ़ॉल्ट रूप से बंद है और कोई पाठ भेजने से पहले पूछता है।',
              },
              {
                en: 'Drafts look like drafts.',
                hi: 'मसौदा मसौदा ही दिखता है।',
                ben: 'Generated documents are watermarked server-side and marked as drafts. Finalising is a separate, explicit step.',
                bhi: 'बने दस्तावेज़ सर्वर पर वॉटरमार्क और मसौदा चिह्नित होते हैं। अंतिम रूप देना अलग, स्पष्ट कदम है।',
              },
            ].map((p, i) => (
              <div key={p.en} className="flex gap-4">
                <span className="mt-0.5 font-display text-[12px] font-semibold tabular text-brand-700">
                  0{i + 1}
                </span>
                <div>
                  <dt className="text-[15px] font-semibold text-slate-900">{pick(p.en, p.hi)}</dt>
                  <dd className="mt-1 max-w-xl text-[13.5px] leading-relaxed text-slate-600">{pick(p.ben, p.bhi)}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>

        <aside className="h-fit rounded-2xl border border-line bg-white/60 p-5">
          <p className="eyebrow">{pick('Where things live', 'चीज़ें कहाँ रहती हैं')}</p>
          <dl className="mt-4 space-y-3.5 text-[13px]">
            {[
              [pick('Content', 'सामग्री'), pick('Local SQLite file', 'स्थानीय SQLite फ़ाइल')],
              [pick('Uploads', 'अपलोड'), pick('Local storage folder', 'स्थानीय संग्रहण फ़ोल्डर')],
              [pick('Locker', 'लॉकर'), pick('Encrypted on this machine', 'इसी मशीन पर एन्क्रिप्टेड')],
              [pick('AI provider', 'AI प्रदाता'), pick('Off by default', 'डिफ़ॉल्ट रूप से बंद')],
              [pick('Website checks', 'वेबसाइट जाँच'), pick('Analysed offline, never opened', 'ऑफ़लाइन विश्लेषण, कभी नहीं खोली जाती')],
            ].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 border-b border-line-soft pb-3 last:border-0 last:pb-0">
                <dt className="text-slate-500">{k}</dt>
                <dd className="text-right font-medium text-slate-800">{v}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </section>

      {/* -------------------------------------------------------------- CTA */}
      <section className="mt-14 overflow-hidden rounded-2xl bg-ink px-6 py-9 text-paper sm:px-10 sm:py-11">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-lg">
            <p className="text-[11px] font-semibold uppercase tracking-wider2 text-paper/60">
              {pick('Ready in one step', 'एक कदम में तैयार')}
            </p>
            <h2 className="mt-2 text-[1.65rem] leading-tight tracking-display text-paper">
              {pick('Start with your district, not a login.', 'लॉगिन से नहीं, अपने ज़िले से शुरू करें।')}
            </h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-paper/70">
              {pick(
                'Choose a state to load its services and offices. You only need an account to save anything.',
                'सेवाएँ और कार्यालय देखने के लिए राज्य चुनें। कुछ सहेजने के लिए ही खाता चाहिए।',
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link to="/state">
              <button
                type="button"
                className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-paper px-4 text-sm font-medium text-ink transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-paper focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
              >
                {pick('Choose your state', 'अपना राज्य चुनें')}
                <Icon name="arrow" size={15} />
              </button>
            </Link>
            <Link to="/login">
              <button
                type="button"
                className="inline-flex h-11 items-center rounded-[10px] border border-paper/25 px-4 text-sm font-medium text-paper transition hover:bg-paper/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-paper focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
              >
                {pick('Sign in', 'साइन इन')}
              </button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
