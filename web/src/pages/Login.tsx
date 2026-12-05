import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Alert, Button, ErrorNote, Field, TextInput, useFieldId } from '../components/ui'
import { Icon } from '../components/Icon'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useSubmit } from '../lib/useAsync'
import { STATIC_DEMO } from '../lib/staticDemo'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export default function Login() {
  const { pick } = useI18n()
  const { login, register } = useAuth()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'signin' | 'register'>(params.get('mode') === 'register' ? 'register' : 'signin')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [confirm, setConfirm] = useState('')
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const { busy, error, submit } = useSubmit()

  const emailId = useFieldId('email')
  const passId = useFieldId('password')
  const nameId = useFieldId('name')
  const confirmId = useFieldId('confirm')

  const errors: Record<string, string> = {}
  if (touched.email || email) {
    if (!email.trim()) errors.email = pick('Enter your email address', 'अपना ईमेल पता भरें')
    else if (!EMAIL_RE.test(email.trim())) errors.email = pick('That does not look like an email address', 'यह ईमेल पते जैसा नहीं लगता')
  }
  if (touched.password || password) {
    if (!password) errors.password = pick('Enter your password', 'अपना पासवर्ड भरें')
    else if (mode === 'register' && password.length < 10)
      errors.password = pick('Use at least 10 characters', 'कम से कम 10 अक्षर रखें')
  }
  if (mode === 'register') {
    if (touched.name || name) {
      if (!name.trim()) errors.name = pick('Enter your name', 'अपना नाम भरें')
    }
    if (touched.confirm || confirm) {
      if (confirm !== password) errors.confirm = pick('Passwords do not match', 'पासवर्ड मेल नहीं खाते')
    }
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setTouched({ email: true, password: true, name: true, confirm: true })
    if (Object.keys(errors).length > 0) return

    const next = params.get('next') || '/dashboard'
    const result = await submit(async () => {
      if (mode === 'signin') return login({ email: email.trim(), password })
      return register({ email: email.trim(), password, display_name: name.trim() })
    })
    if (result) navigate(next, { replace: true })
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_460px] lg:gap-16">
      {/* Editorial side: what an account is for, and what it never unlocks. */}
      <section className="max-w-lg lg:pt-4">
        <p className="eyebrow">{pick('Your account', 'आपका खाता')}</p>
        <h1 className="mt-3 text-[2.1rem] leading-[1.08] tracking-display sm:text-[2.5rem]">
          {pick('Your papers.', 'आपके दस्तावेज़।')}
          <br />
          <em className="font-display italic text-brand-800">{pick('Your machine.', 'आपकी मशीन।')}</em>
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-slate-600">
          {pick(
            'An account keeps your drafts, tracked applications and locker passphrase in one place. It exists only in this installation’s database.',
            'खाता आपके मसौदे, ट्रैक किए आवेदन और लॉकर पासफ़्रेज़ एक जगह रखता है। यह केवल इसी इंस्टॉलेशन के डेटाबेस में रहता है।',
          )}
        </p>

        <ul className="mt-7 space-y-3 border-t border-line pt-6">
          {[
            {
              en: 'No phone number, no OTP, no email verification loop.',
              hi: 'न फ़ोन नंबर, न OTP, न ईमेल सत्यापन की लंबी प्रक्रिया।',
            },
            {
              en: 'Administrators can read the audit trail, but they cannot decrypt your locker.',
              hi: 'एडमिन ऑडिट लॉग पढ़ सकते हैं, पर आपका लॉकर डिक्रिप्ट नहीं कर सकते।',
            },
            {
              en: 'Deleting the local data folder deletes the account — there is no copy elsewhere.',
              hi: 'स्थानीय डेटा फ़ोल्डर हटाने पर खाता भी हट जाता है — कहीं और प्रतिलिपि नहीं है।',
            },
          ].map((item) => (
            <li key={item.en} className="flex gap-2.5 text-[13.5px] leading-relaxed text-slate-600">
              <Icon name="check" size={15} className="mt-0.5 shrink-0 text-brand-600" />
              <span>{pick(item.en, item.hi)}</span>
            </li>
          ))}
        </ul>

        <p className="mt-6 text-[12px] text-slate-500">
          <Link to="/" className="link">
            {pick('Back to the home page', 'मुख्य पेज पर लौटें')}
          </Link>
        </p>
      </section>

      {/* The form */}
      <section className="surface p-6 sm:p-8">
        <div className="grid grid-cols-2 rounded-[10px] border border-line bg-paper-warm p-1 text-[13px] font-medium">
          {(
            [
              ['signin', pick('Sign in', 'साइन इन')],
              ['register', pick('Create account', 'खाता बनाएँ')],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              aria-pressed={mode === value}
              className={`rounded-[7px] py-2 transition ${
                mode === value ? 'bg-white text-slate-900 shadow-line ring-1 ring-line' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <p className="mt-4 text-[13px] leading-relaxed text-slate-500">
          {mode === 'signin'
            ? pick('Use the account created on this computer.', 'इसी कंप्यूटर पर बनाया गया खाता इस्तेमाल करें।')
            : pick('Free, local, and no phone number needed.', 'मुफ़्त, स्थानीय, और फ़ोन नंबर की आवश्यकता नहीं।')}
        </p>

        <form className="mt-5 space-y-4" onSubmit={onSubmit} noValidate>
          {mode === 'register' ? (
            <Field label={pick('Your name', 'आपका नाम')} htmlFor={nameId} required error={errors.name}>
              <TextInput
                id={nameId}
                value={name}
                onChange={setName}
                placeholder={pick('e.g. Sunita Sharma', 'जैसे सुनीता शर्मा')}
                autoComplete="name"
                error={!!errors.name}
              />
            </Field>
          ) : null}

          <Field label={pick('Email', 'ईमेल')} htmlFor={emailId} required error={errors.email}>
            <TextInput
              id={emailId}
              value={email}
              onChange={setEmail}
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              error={!!errors.email}
            />
          </Field>

          <Field
            label={pick('Password', 'पासवर्ड')}
            htmlFor={passId}
            required
            error={errors.password}
            hint={mode === 'register' ? pick('At least 10 characters.', 'कम से कम 10 अक्षर।') : undefined}
          >
            <TextInput
              id={passId}
              value={password}
              onChange={setPassword}
              type="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              error={!!errors.password}
            />
          </Field>

          {mode === 'register' ? (
            <Field label={pick('Confirm password', 'पासवर्ड दोबारा')} htmlFor={confirmId} required error={errors.confirm}>
              <TextInput
                id={confirmId}
                value={confirm}
                onChange={setConfirm}
                type="password"
                autoComplete="new-password"
                error={!!errors.confirm}
              />
            </Field>
          ) : null}

          {error ? <ErrorNote error={error} /> : null}

          <Button type="submit" full loading={busy}>
            {mode === 'signin' ? pick('Sign in', 'साइन इन करें') : pick('Create account', 'खाता बनाएँ')}
            <Icon name="arrow" size={15} />
          </Button>
        </form>

        <p className="mt-4 text-center text-[12px] leading-relaxed text-slate-500">
          {pick(
            'Passwords are hashed with Argon2id. There is no password reset email in a local install — keep a note of it.',
            'पासवर्ड Argon2id से हैश होते हैं। स्थानीय इंस्टॉल में रीसेट ईमेल नहीं होता — इसे लिखकर रखें।',
          )}
        </p>
      </section>

      <div className="lg:col-span-2 lg:mt-2">
        <Alert tone="neutral" title={pick('For the exhibition demo', 'प्रदर्शनी डेमो के लिए')}>
          <p>
            {pick('An administrator account is created on first start:', 'पहली बार चालू होने पर एडमिन खाता बनता है:')}{' '}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[12px] text-slate-700 ring-1 ring-line">
              admin@legalease.local
            </code>{' '}
            {pick('with the password from', 'पासवर्ड जो है')}{' '}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[12px] text-slate-700 ring-1 ring-line">
              LEGALEASE_DEMO_PASSWORD
            </code>{' '}
            {pick('(default demo-admin-1234). The server log warns about it.', '(डिफ़ॉल्ट demo-admin-1234)। सर्वर लॉग चेतावनी देता है।')}
          </p>
          {STATIC_DEMO ? (
            <p className="mt-2">
              {pick(
                'In this static demo any password is accepted. Use admin@, notary@ or vendor@legalease.local to see those panels, or any other address for a citizen account.',
                'इस स्थिर डेमो में कोई भी पासवर्ड स्वीकार होता है। एडमिन, नोटरी या विक्रेता पैनल के लिए admin@, notary@ या vendor@legalease.local इस्तेमाल करें; नागरिक खाते के लिए कोई भी अन्य पता।',
              )}
            </p>
          ) : null}
        </Alert>
      </div>
    </div>
  )
}
