import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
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
  TextInput,
  useFieldId,
} from '../components/ui'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { EvalResponse, EvalResult, Profile, SchemeSummary } from '../lib/types'
import { useAsync, useSubmit } from '../lib/useAsync'

// Two ways to use the same data:
//  - Browse the scheme list (what exists).
//  - Answer the eligibility questions (what might apply to me).
//
// The questionnaire sends only the answers the person actually gave. Leaving a
// field blank is meaningful: the backend returns "needs more information"
// instead of guessing a default and calling someone ineligible.

const OUTCOME_TONE: Record<string, 'green' | 'amber' | 'neutral'> = {
  likely_eligible: 'green',
  needs_more_info: 'amber',
  likely_not_eligible: 'neutral',
}

export default function SchemeFinder() {
  const { pick } = useI18n()
  const [tab, setTab] = useState<'browse' | 'check'>('check')

  return (
    <div>
      <PageHeader
        eyebrow={pick('Welfare schemes', 'कल्याणकारी योजनाएँ')}
        title={pick('Scheme and eligibility finder', 'योजना और पात्रता खोजक')}
        description={pick(
          'Answer a few questions to see which schemes might apply. The result is indicative only — the department decides after checking your documents.',
          'कुछ प्रश्नों के उत्तर दें और देखें कौन-सी योजनाएँ लागू हो सकती हैं। परिणाम केवल सांकेतिक है — आपके दस्तावेज़ जाँचने के बाद निर्णय विभाग करता है।',
        )}
      />

      <div className="mb-5 inline-flex rounded-[10px] border border-line bg-paper-warm p-1 text-[13px]">
        <button
          type="button"
          onClick={() => setTab('check')}
          className={`rounded-[7px] px-3 py-1.5 transition ${tab === 'check' ? 'bg-white text-slate-900 shadow-line ring-1 ring-line' : 'text-slate-500 hover:text-slate-800'}`}
        >
          {pick('Check my eligibility', 'मेरी पात्रता जाँचें')}
        </button>
        <button
          type="button"
          onClick={() => setTab('browse')}
          className={`rounded-[7px] px-3 py-1.5 transition ${tab === 'browse' ? 'bg-white text-slate-900 shadow-line ring-1 ring-line' : 'text-slate-500 hover:text-slate-800'}`}
        >
          {pick('Browse all schemes', 'सभी योजनाएँ देखें')}
        </button>
      </div>

      {tab === 'browse' ? <Browse /> : <Eligibility />}
    </div>
  )
}

// ------------------------------------------------------------------- browse

function Browse() {
  const { pick, date } = useI18n()
  const [term, setTerm] = useState('')
  const [level, setLevel] = useState('')
  const searchId = useFieldId('scheme-search')

  const { data, loading, error, reload } = useAsync(() => {
    const p = new URLSearchParams()
    if (term.trim()) p.set('q', term.trim())
    if (level) p.set('level', level)
    return api.get<{ schemes: SchemeSummary[] }>(`/schemes?${p.toString()}`)
  }, [term, level])

  return (
    <div>
      <Card className="mb-4">
        <CardBody className="grid gap-3 sm:grid-cols-[2fr_1fr]">
          <Field label={pick('Search schemes', 'योजनाएँ खोजें')} htmlFor={searchId}>
            <TextInput id={searchId} value={term} onChange={setTerm} inputMode="search" placeholder={pick('scholarship, pension, farmer…', 'छात्रवृत्ति, पेंशन, किसान…')} />
          </Field>
          <Field label={pick('Level', 'स्तर')}>
            <Select
              value={level}
              onChange={setLevel}
              placeholder={pick('Central and state', 'केंद्र और राज्य')}
              options={[
                { value: 'central', label: pick('Central government', 'केंद्र सरकार') },
                { value: 'state', label: pick('State government', 'राज्य सरकार') },
              ]}
            />
          </Field>
        </CardBody>
      </Card>

      {loading ? <Loading /> : null}
      {error ? <ErrorNote error={error} onRetry={reload} /> : null}
      {data && data.schemes.length === 0 ? (
        <EmptyState title={pick('No scheme matches', 'कोई योजना नहीं मिली')} description={pick('Try a shorter search word.', 'छोटा खोज शब्द आज़माएँ।')} />
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {data?.schemes.map((s) => (
          <Card key={s.slug} className="h-full">
            <CardBody>
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-[18px] leading-snug text-slate-900">{pick(s.name_en, s.name_hi)}</h2>
                <Badge tone={s.level === 'central' ? 'violet' : 'blue'}>
                  {s.level === 'central' ? pick('Central', 'केंद्र') : pick('State', 'राज्य')}
                </Badge>
              </div>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600">{pick(s.description_en, s.description_hi)}</p>
              {s.benefit_en || s.benefit_hi ? (
                <div className="mt-3 border-l-2 border-accent-300 bg-accent-50/50 py-2 pl-3 pr-2">
                  <p className="eyebrow-muted text-accent-700">{pick('Benefit', 'लाभ')}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-slate-800">{pick(s.benefit_en, s.benefit_hi)}</p>
                </div>
              ) : null}
              {s.documents_en || s.documents_hi ? (
                <p className="mt-3 text-[12px] leading-relaxed text-slate-600">
                  <span className="font-semibold text-slate-700">{pick('Documents', 'दस्तावेज़')}: </span>
                  {pick(s.documents_en, s.documents_hi)}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line-soft pt-2.5 text-[11.5px] text-slate-500">
                <a
                  href={s.official_url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"
                >
                  {pick('Official page', 'आधिकारिक पेज')} <Icon name="globe" size={12} />
                </a>
                {s.helpline ? (
                  <span>
                    {pick('Helpline', 'हेल्पलाइन')}: <span className="tabular">{s.helpline}</span>
                  </span>
                ) : null}
                <span>
                  {pick('Checked', 'जाँचा')} {date(s.verified_at)}
                </span>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  )
}

// --------------------------------------------------------------- eligibility

type FormState = {
  age: string
  gender: string
  category: string
  education_level: string
  annual_family_income: string
  area_type: string
  is_bpl: string
  is_student: string
  is_government_employee: string
  disability_percent: string
  occupation: string
  has_bank_account: string
  land_hectares: string
}

const EMPTY: FormState = {
  age: '',
  gender: '',
  category: '',
  education_level: '',
  annual_family_income: '',
  area_type: '',
  is_bpl: '',
  is_student: '',
  is_government_employee: '',
  disability_percent: '',
  occupation: '',
  has_bank_account: '',
  land_hectares: '',
}

function Eligibility() {
  const { pick } = useI18n()
  const [form, setForm] = useState<FormState>(EMPTY)
  const [result, setResult] = useState<EvalResponse | null>(null)
  const [touched, setTouched] = useState(false)
  const { busy, error, submit } = useSubmit()
  const state = localStorage.getItem('legalease.state') ?? ''

  const set = (k: keyof FormState) => (v: string) => setForm((f) => ({ ...f, [k]: v }))

  const ageNum = form.age ? Number(form.age) : undefined
  const ageError =
    touched && form.age !== '' && (!Number.isFinite(ageNum) || (ageNum as number) < 0 || (ageNum as number) > 120)
      ? pick('Enter an age between 0 and 120', '0 से 120 के बीच आयु भरें')
      : undefined

  const onEvaluate = async () => {
    setTouched(true)
    if (ageError) return

    const profile: Profile = {}
    if (state) profile.state = state
    if (form.age !== '') profile.age = Number(form.age)
    if (form.gender) profile.gender = form.gender
    if (form.category) profile.category = form.category
    if (form.education_level) profile.education_level = form.education_level
    if (form.annual_family_income !== '') profile.annual_family_income = Number(form.annual_family_income)
    if (form.area_type) profile.area_type = form.area_type
    if (form.is_bpl) profile.is_bpl = form.is_bpl === 'yes'
    if (form.is_student) profile.is_student = form.is_student === 'yes'
    if (form.is_government_employee) profile.is_government_employee = form.is_government_employee === 'yes'
    if (form.disability_percent !== '') profile.disability_percent = Number(form.disability_percent)
    if (form.occupation) profile.occupation = form.occupation
    if (form.has_bank_account) profile.has_bank_account = form.has_bank_account === 'yes'
    if (form.land_hectares !== '') profile.land_hectares = Number(form.land_hectares)

    const res = await submit(() => api.post<EvalResponse>('/eligibility/evaluate', profile))
    if (res) setResult(res)
  }

  const grouped = useMemo(() => {
    const g: Record<string, EvalResult[]> = { likely_eligible: [], needs_more_info: [], likely_not_eligible: [] }
    result?.results.forEach((r) => g[r.outcome]?.push(r))
    return g
  }, [result])

  const yesNo = [
    { value: 'yes', label: pick('Yes', 'हाँ') },
    { value: 'no', label: pick('No', 'नहीं') },
  ]

  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
      <Card>
        <CardHeader
          title={pick('Answer what you know', 'जो जानते हैं वह भरें')}
          subtitle={pick(
            'Leave anything blank if you are unsure. A blank answer is treated as unknown, not as "no".',
            'जो पता न हो उसे खाली छोड़ें। खाली उत्तर "अज्ञात" माना जाता है, "नहीं" नहीं।',
          )}
        />
        <CardBody className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={pick('Age', 'आयु')} error={ageError}>
              <TextInput value={form.age} onChange={set('age')} type="number" min={0} max={120} inputMode="numeric" error={!!ageError} />
            </Field>
            <Field label={pick('Gender', 'लिंग')}>
              <Select
                value={form.gender}
                onChange={set('gender')}
                placeholder={pick('Prefer not to say', 'नहीं बताना')}
                options={[
                  { value: 'female', label: pick('Female', 'महिला') },
                  { value: 'male', label: pick('Male', 'पुरुष') },
                  { value: 'other', label: pick('Other', 'अन्य') },
                ]}
              />
            </Field>
            <Field label={pick('Category', 'वर्ग')}>
              <Select
                value={form.category}
                onChange={set('category')}
                placeholder={pick('Select', 'चुनें')}
                options={[
                  { value: 'general', label: pick('General', 'सामान्य') },
                  { value: 'obc', label: 'OBC' },
                  { value: 'sc', label: 'SC' },
                  { value: 'st', label: 'ST' },
                  { value: 'ews', label: 'EWS' },
                ]}
              />
            </Field>
            <Field label={pick('Education level', 'शिक्षा स्तर')}>
              <Select
                value={form.education_level}
                onChange={set('education_level')}
                placeholder={pick('Select', 'चुनें')}
                options={[
                  { value: 'class_9', label: pick('Class 9', 'कक्षा 9') },
                  { value: 'class_10', label: pick('Class 10', 'कक्षा 10') },
                  { value: 'class_11', label: pick('Class 11', 'कक्षा 11') },
                  { value: 'class_12', label: pick('Class 12', 'कक्षा 12') },
                  { value: 'iti', label: 'ITI' },
                  { value: 'diploma', label: pick('Diploma', 'डिप्लोमा') },
                  { value: 'graduate', label: pick('Graduate', 'स्नातक') },
                  { value: 'post_graduate', label: pick('Post graduate', 'स्नातकोत्तर') },
                ]}
              />
            </Field>
            <Field label={pick('Annual family income (₹)', 'वार्षिक पारिवारिक आय (₹)')}>
              <TextInput value={form.annual_family_income} onChange={set('annual_family_income')} type="number" min={0} inputMode="numeric" />
            </Field>
            <Field label={pick('Area', 'क्षेत्र')}>
              <Select
                value={form.area_type}
                onChange={set('area_type')}
                placeholder={pick('Select', 'चुनें')}
                options={[
                  { value: 'rural', label: pick('Rural', 'ग्रामीण') },
                  { value: 'urban', label: pick('Urban', 'शहरी') },
                ]}
              />
            </Field>
            <Field label={pick('Occupation', 'व्यवसाय')}>
              <Select
                value={form.occupation}
                onChange={set('occupation')}
                placeholder={pick('Select', 'चुनें')}
                options={[
                  { value: 'farmer', label: pick('Farmer', 'किसान') },
                  { value: 'student', label: pick('Student', 'विद्यार्थी') },
                  { value: 'salaried', label: pick('Salaried', 'वेतनभोगी') },
                  { value: 'self_employed', label: pick('Self employed', 'स्वरोज़गार') },
                  { value: 'unemployed', label: pick('Unemployed', 'बेरोज़गार') },
                  { value: 'retired', label: pick('Retired', 'सेवानिवृत्त') },
                ]}
              />
            </Field>
            <Field label={pick('Land holding (hectares)', 'भूमि जोत (हेक्टेयर)')}>
              <TextInput value={form.land_hectares} onChange={set('land_hectares')} type="number" min={0} step="0.1" inputMode="decimal" />
            </Field>
            <Field label={pick('Disability percentage', 'दिव्यांगता प्रतिशत')}>
              <TextInput value={form.disability_percent} onChange={set('disability_percent')} type="number" min={0} max={100} inputMode="numeric" />
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={pick('Is the family below the poverty line?', 'क्या परिवार गरीबी रेखा से नीचे है?')}>
              <Select value={form.is_bpl} onChange={set('is_bpl')} placeholder={pick('Not sure', 'पता नहीं')} options={yesNo} />
            </Field>
            <Field label={pick('Currently studying?', 'अभी अध्ययनरत?')}>
              <Select value={form.is_student} onChange={set('is_student')} placeholder={pick('Not sure', 'पता नहीं')} options={yesNo} />
            </Field>
            <Field label={pick('Any government employee in the family?', 'परिवार में कोई सरकारी कर्मचारी?')}>
              <Select value={form.is_government_employee} onChange={set('is_government_employee')} placeholder={pick('Not sure', 'पता नहीं')} options={yesNo} />
            </Field>
            <Field label={pick('Has a bank account?', 'बैंक खाता है?')}>
              <Select value={form.has_bank_account} onChange={set('has_bank_account')} placeholder={pick('Not sure', 'पता नहीं')} options={yesNo} />
            </Field>
          </div>

          {error ? <ErrorNote error={error} /> : null}

          <div className="flex flex-wrap gap-2 pt-1">
            <Button onClick={onEvaluate} loading={busy}>
              {pick('See which schemes fit', 'देखें कौन-सी योजनाएँ बैठती हैं')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setForm(EMPTY)
                setResult(null)
                setTouched(false)
              }}
            >
              {pick('Reset answers', 'उत्तर मिटाएँ')}
            </Button>
          </div>
          <p className="text-xs text-slate-500">
            {pick(
              'These answers are not saved anywhere. They are used once to calculate the result on this computer.',
              'ये उत्तर कहीं सहेजे नहीं जाते। इनका उपयोग इसी कंप्यूटर पर एक बार परिणाम निकालने के लिए होता है।',
            )}
          </p>
        </CardBody>
      </Card>

      <div className="space-y-4">
        {!result ? (
          <Card>
            <CardBody>
              <p className="text-sm text-slate-600">
                {pick(
                  'Fill in what you know and press the button. Nothing appears here until you ask for a result.',
                  'जो जानते हैं वह भरें और बटन दबाएँ। परिणाम माँगने तक यहाँ कुछ नहीं दिखेगा।',
                )}
              </p>
            </CardBody>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader title={pick('Summary', 'सारांश')} />
              <CardBody className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-emerald-50 px-2 py-3">
                  <p className="text-2xl font-semibold text-emerald-700">{result.summary.likely_eligible}</p>
                  <p className="text-xs text-emerald-800">{pick('may fit', 'बैठ सकती हैं')}</p>
                </div>
                <div className="rounded-xl bg-amber-50 px-2 py-3">
                  <p className="text-2xl font-semibold text-amber-700">{result.summary.needs_more_info}</p>
                  <p className="text-xs text-amber-800">{pick('need more info', 'और जानकारी चाहिए')}</p>
                </div>
                <div className="rounded-xl bg-slate-100 px-2 py-3">
                  <p className="text-2xl font-semibold text-slate-700">{result.summary.likely_not_eligible}</p>
                  <p className="text-xs text-slate-600">{pick('unlikely', 'संभव नहीं')}</p>
                </div>
              </CardBody>
            </Card>

            {(['likely_eligible', 'needs_more_info', 'likely_not_eligible'] as const).map((key) =>
              grouped[key].length === 0 ? null : (
                <div key={key} className="space-y-3">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                    {key === 'likely_eligible'
                      ? pick('May be eligible', 'पात्र हो सकते हैं')
                      : key === 'needs_more_info'
                        ? pick('Needs more information', 'और जानकारी चाहिए')
                        : pick('Likely not eligible', 'संभवतः पात्र नहीं')}
                  </h2>
                  {grouped[key].map((r) => (
                    <Card key={r.scheme_slug}>
                      <CardBody>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900">{pick(r.name_en, r.name_hi)}</h3>
                          <Badge tone={OUTCOME_TONE[r.outcome]}>{Math.round(r.score * 100)}%</Badge>
                        </div>
                        <p className="mt-2 text-sm text-slate-700">{pick(r.explanation_en, r.explanation_hi)}</p>
                        {r.missing.length > 0 ? (
                          <p className="mt-2 text-xs text-amber-800">
                            {pick('Missing', 'अनुपलब्ध')}: {r.missing.map((m) => m.replace(/_/g, ' ')).join(', ')}
                          </p>
                        ) : null}
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs text-slate-500">
                            {pick('How this was calculated', 'यह कैसे निकाला गया')}
                          </summary>
                          <ul className="mt-2 space-y-1 text-xs">
                            {r.matched.map((m, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <span
                                  className={`mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full ${
                                    m.result === 'true' ? 'bg-emerald-500' : m.result === 'false' ? 'bg-rose-500' : 'bg-amber-500'
                                  }`}
                                />
                                <span className="text-slate-600">
                                  {pick(m.label_en, m.label_hi)} — {m.result === 'true' ? pick('met', 'पूरा') : m.result === 'false' ? pick('not met', 'पूरा नहीं') : pick('unknown', 'अज्ञात')}
                                  {m.actual ? ` (${m.actual})` : ''}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </details>
                        <div className="mt-3 flex flex-wrap gap-2 text-xs">
                          <a href={r.apply_url || r.official_url} target="_blank" rel="noreferrer noopener" className="text-brand-700 hover:underline">
                            {pick('Official application page', 'आधिकारिक आवेदन पेज')}
                          </a>
                          <Link to="/tracker" className="text-slate-500 hover:underline">
                            {pick('Track after applying', 'आवेदन के बाद ट्रैक करें')}
                          </Link>
                        </div>
                      </CardBody>
                    </Card>
                  ))}
                </div>
              ),
            )}

            <Alert tone="warning" title={pick('Read this before you apply', 'आवेदन से पहले यह पढ़ें')}>
              <p>{pick(result.disclaimer_en, result.disclaimer_hi)}</p>
            </Alert>
          </>
        )}
      </div>
    </div>
  )
}
