import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Alert, Button, Card, CardBody, Field, TextInput, useFieldId } from '../components/ui'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useSubmit } from '../lib/useAsync'
import { ErrorNote } from '../components/ui'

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
    <div className="mx-auto max-w-md">
      <Card>
        <CardBody className="p-6 sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {mode === 'signin' ? pick('Sign in', 'साइन इन करें') : pick('Create your account', 'अपना खाता बनाएँ')}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {mode === 'signin'
              ? pick('Your account is stored on this computer only.', 'आपका खाता केवल इसी कंप्यूटर पर रहता है।')
              : pick('Free, local, and no phone number needed.', 'मुफ़्त, स्थानीय, और फ़ोन नंबर की आवश्यकता नहीं।')}
          </p>

          <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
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
            </Button>
          </form>

          <div className="mt-5 text-sm text-slate-600">
            {mode === 'signin' ? (
              <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => setMode('register')}>
                {pick('I do not have an account yet', 'मेरा खाता नहीं है')}
              </button>
            ) : (
              <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => setMode('signin')}>
                {pick('I already have an account', 'मेरा खाता पहले से है')}
              </button>
            )}
          </div>
        </CardBody>
      </Card>

      <div className="mt-4">
        <Alert tone="neutral" title={pick('For the exhibition demo', 'प्रदर्शनी डेमो के लिए')}>
          <p>
            {pick('An administrator account is created on first start:', 'पहली बार चालू होने पर एडमिन खाता बनता है:')}{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">admin@legalease.local</code>{' '}
            {pick('with the password from', 'पासवर्ड जो है')}{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">LEGALEASE_DEMO_PASSWORD</code>{' '}
            {pick('(default demo-admin-1234). The server log warns about it.', '(डिफ़ॉल्ट demo-admin-1234)। सर्वर लॉग चेतावनी देता है।')}
          </p>
        </Alert>
      </div>

      <p className="mt-4 text-center text-xs text-slate-500">
        <Link to="/" className="hover:underline">
          {pick('Back to home', 'मुख्य पेज पर लौटें')}
        </Link>
      </p>
    </div>
  )
}
