import { createContext, useCallback, useContext, useId, useMemo, useState, type ReactNode } from 'react'
import { ApiError } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { Icon, type IconName } from './Icon'

// ----------------------------------------------------------------- small kit
// One file, boring components, consistent spacing. Pages should not invent
// their own button or input styling — that is how a UI starts to drift.
//
// The visual rules, for anyone adding a component:
//   * surfaces are white with a hairline border and an almost invisible shadow
//   * controls are 44px tall, 10px radius, and get a 4px brand-tinted focus ring
//   * colour carries meaning only through the semantic tones; the chrome is neutral
//   * headings are the serif (Fraunces), body copy is the grotesque (Inter Tight)

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`surface ${className}`}>{children}</div>
}

export function CardHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-soft px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-[16px] leading-snug text-slate-900">{title}</h2>
        {subtitle ? <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-slate-500">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export function CardBody({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`px-5 py-4 ${className}`}>{children}</div>
}

type ButtonProps = {
  children: ReactNode
  onClick?: () => void
  type?: 'button' | 'submit'
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
  disabled?: boolean
  loading?: boolean
  full?: boolean
  title?: string
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

// Shared so an <a> that should look like a button cannot drift from Button.
export function buttonClasses(variant: ButtonVariant = 'primary', size: 'sm' | 'md' = 'md', full = false) {
  return `btn btn-${size} btn-${variant}${full ? ' btn-full' : ''}`
}

export function Button({
  children,
  onClick,
  type = 'button',
  variant = 'primary',
  size = 'md',
  disabled,
  loading,
  full,
  title,
}: ButtonProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      title={title}
      className={buttonClasses(variant, size, full)}
    >
      {loading ? <Spinner size={14} /> : null}
      {children}
    </button>
  )
}

// External links (government portals) open in a new tab. They look like a
// secondary button, but carry the ↗ affordance so nobody expects an in-app page.
export function ButtonLink({
  href,
  children,
  variant = 'secondary',
  size = 'md',
}: {
  href: string
  children: ReactNode
  variant?: ButtonVariant
  size?: 'sm' | 'md'
}) {
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className={buttonClasses(variant, size)}>
      {children}
      <span aria-hidden="true" className="text-[0.9em] opacity-70">
        ↗
      </span>
    </a>
  )
}

export function Spinner({ size = 18, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      className={`animate-spin ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.22" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

// A skeleton, not a spinner in a box: the page keeps its shape while data
// arrives, so nothing jumps when it lands.
export function Loading({ label, rows = 3 }: { label?: string; rows?: number }) {
  const { pick } = useI18n()
  return (
    <div className="surface px-5 py-5" role="status" aria-live="polite">
      <div className="flex items-center gap-2">
        <Spinner size={14} className="text-brand-600" />
        <span className="text-[13px] font-medium text-slate-500">{label ?? pick('Loading…', 'लोड हो रहा है…')}</span>
      </div>
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="skeleton h-3" style={{ width: `${88 - i * 14}%` }} />
        ))}
      </div>
    </div>
  )
}

export function ErrorNote({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  const { lang, pick } = useI18n()
  return (
    <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50/80 px-5 py-4">
      <div className="flex gap-3">
        <Icon name="warning" size={18} className="mt-0.5 shrink-0 text-rose-600" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-rose-900">{pick('Something went wrong', 'कुछ गड़बड़ हुई')}</p>
          <p className="mt-1 text-sm leading-relaxed text-rose-800">{error.text(lang)}</p>
          {error.code !== 'NETWORK' ? (
            <p className="mt-1 font-mono text-[11px] text-rose-700/80">
              {error.code}
              {error.requestId ? ` · ${pick('request', 'अनुरोध')} ${error.requestId}` : ''}
            </p>
          ) : null}
          {onRetry ? (
            <div className="mt-3">
              <Button size="sm" variant="secondary" onClick={onRetry}>
                {pick('Try again', 'फिर कोशिश करें')}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

type AlertTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral'

export function Alert({ tone = 'info', title, children }: { tone?: AlertTone; title?: ReactNode; children?: ReactNode }) {
  const tones: Record<AlertTone, { box: string; icon: string; glyph: IconName }> = {
    info: { box: 'border-brand-200 bg-brand-50/70 text-brand-900', icon: 'text-brand-600', glyph: 'info' },
    success: { box: 'border-emerald-200 bg-emerald-50/70 text-emerald-900', icon: 'text-emerald-600', glyph: 'check' },
    warning: { box: 'border-amber-200 bg-amber-50/80 text-amber-900', icon: 'text-amber-600', glyph: 'warning' },
    danger: { box: 'border-rose-200 bg-rose-50/80 text-rose-900', icon: 'text-rose-600', glyph: 'warning' },
    neutral: { box: 'border-line bg-slate-50 text-slate-800', icon: 'text-slate-400', glyph: 'info' },
  }
  const t = tones[tone]
  return (
    <div
      role={tone === 'danger' ? 'alert' : undefined}
      className={`rounded-xl border px-4 py-3.5 text-sm ${t.box}`}
    >
      <div className="flex gap-3">
        <Icon name={t.glyph} size={17} className={`mt-0.5 shrink-0 ${t.icon}`} />
        <div className="min-w-0 flex-1">
          {title ? <p className="font-semibold leading-snug">{title}</p> : null}
          {children ? <div className={title ? 'mt-1 leading-relaxed' : 'leading-relaxed'}>{children}</div> : null}
        </div>
      </div>
    </div>
  )
}

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode
  tone?: 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'violet'
  className?: string
}) {
  const tones = {
    neutral: 'bg-slate-100 text-slate-700 border-line',
    green: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    amber: 'bg-amber-50 text-amber-900 border-amber-200',
    red: 'bg-rose-50 text-rose-800 border-rose-200',
    blue: 'bg-brand-50 text-brand-800 border-brand-200',
    violet: 'bg-accent-50 text-accent-700 border-accent-200',
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-[3px] text-[11.5px] font-medium leading-4 ${tones[tone]} ${className}`}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-80" aria-hidden="true" />
      {children}
    </span>
  )
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="max-w-3xl">
        {eyebrow ? <p className="eyebrow mb-2">{eyebrow}</p> : null}
        <h1 className="text-[1.9rem] leading-[1.1] tracking-display text-slate-900 sm:text-[2.3rem]">{title}</h1>
        {description ? (
          <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}

export function EmptyState({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line-strong bg-white/60 px-6 py-12 text-center">
      <span className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-400">
        <Icon name="doc" size={18} />
      </span>
      <p className="text-[15px] font-semibold text-slate-800">{title}</p>
      {description ? <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">{description}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  )
}

export function Stat({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  tone?: 'default' | 'attention'
}) {
  return (
    <div className="surface px-5 py-4">
      <p className="eyebrow-muted">{label}</p>
      <p
        className={`mt-2 text-[1.9rem] font-semibold leading-none tracking-display tabular ${
          tone === 'attention' ? 'text-accent-600' : 'text-slate-900'
        }`}
      >
        {value}
      </p>
      {hint ? <p className="mt-2 text-[12.5px] leading-snug text-slate-500">{hint}</p> : null}
    </div>
  )
}

// ------------------------------------------------------------------- inputs

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
}: {
  label: ReactNode
  htmlFor?: string
  hint?: ReactNode
  error?: ReactNode
  required?: boolean
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium text-slate-700">
        {label}
        {required ? (
          <span className="ml-1 text-rose-600" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint && !error ? <p className="mt-1.5 text-[12px] leading-snug text-slate-500">{hint}</p> : null}
      {error ? (
        <p className="mt-1.5 flex items-start gap-1.5 text-[12px] font-medium text-rose-700" role="alert">
          <Icon name="warning" size={13} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  )
}

const inputBase =
  'w-full rounded-[10px] border bg-white px-3.5 text-[15px] text-slate-900 shadow-line transition placeholder:text-slate-500 focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500'

const inputTone = (error?: boolean) =>
  error
    ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/10'
    : 'border-line-strong hover:border-slate-400 focus:border-brand-600 focus:ring-brand-600/10'

export function TextInput({
  id,
  value,
  onChange,
  placeholder,
  type = 'text',
  error,
  autoComplete,
  disabled,
  min,
  max,
  step,
  inputMode,
}: {
  id?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
  error?: boolean
  autoComplete?: string
  disabled?: boolean
  min?: number | string
  max?: number | string
  step?: number | string
  inputMode?: 'text' | 'numeric' | 'decimal' | 'url' | 'email' | 'search' | 'tel'
}) {
  return (
    <input
      id={id}
      type={type}
      value={value}
      placeholder={placeholder}
      autoComplete={autoComplete}
      disabled={disabled}
      min={min}
      max={max}
      step={step}
      inputMode={inputMode}
      aria-invalid={error || undefined}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputBase} h-11 ${inputTone(error)}`}
    />
  )
}

export function TextArea({
  id,
  value,
  onChange,
  placeholder,
  rows = 4,
  error,
}: {
  id?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  rows?: number
  error?: boolean
}) {
  return (
    <textarea
      id={id}
      value={value}
      rows={rows}
      placeholder={placeholder}
      aria-invalid={error || undefined}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputBase} resize-y py-2.5 leading-relaxed ${inputTone(error)}`}
    />
  )
}

export function Select({
  id,
  value,
  onChange,
  options,
  placeholder,
  error,
  disabled,
}: {
  id?: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  placeholder?: string
  error?: boolean
  disabled?: boolean
}) {
  return (
    <div className="relative">
      <select
        id={id}
        value={value}
        disabled={disabled}
        aria-invalid={error || undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputBase} h-11 cursor-pointer appearance-none pr-10 ${inputTone(error)}`}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        <path d="M5 7.5 10 12.5 15 7.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  )
}

export function Checkbox({
  id,
  checked,
  onChange,
  children,
}: {
  id?: string
  checked: boolean
  onChange: (v: boolean) => void
  children: ReactNode
}) {
  return (
    <label htmlFor={id} className="group flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-slate-800">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-[18px] w-[18px] shrink-0 cursor-pointer rounded-[5px] border-slate-400 text-brand-700 accent-brand-700 focus:ring-brand-600 focus:ring-offset-1"
      />
      <span className="group-hover:text-slate-900">{children}</span>
    </label>
  )
}

export function useFieldId(prefix: string) {
  const uid = useId()
  return `${prefix}-${uid}`
}

// ------------------------------------------------------------------- toasts

type Toast = { id: number; tone: 'success' | 'error' | 'info'; text: string }
const ToastCtx = createContext<{ push: (tone: Toast['tone'], text: string) => void }>({ push: () => {} })

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])

  const push = useCallback((tone: Toast['tone'], text: string) => {
    const id = Date.now() + Math.random()
    setItems((prev) => [...prev, { id, tone, text }])
    window.setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 5000)
  }, [])

  const value = useMemo(() => ({ push }), [push])

  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex flex-col items-center gap-2 px-4 sm:items-end sm:pr-6">
        {items.map((t) => {
          const tones = {
            success: { bar: 'bg-emerald-600', glyph: 'check' as IconName, icon: 'text-emerald-600' },
            error: { bar: 'bg-rose-600', glyph: 'warning' as IconName, icon: 'text-rose-600' },
            info: { bar: 'bg-brand-600', glyph: 'info' as IconName, icon: 'text-brand-600' },
          }[t.tone]
          return (
            <div
              key={t.id}
              role="status"
              className="pointer-events-auto flex w-full max-w-sm animate-rise items-start gap-3 overflow-hidden rounded-xl border border-line bg-white px-4 py-3 text-sm text-slate-800 shadow-pop"
            >
              <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${tones.bar}`} aria-hidden="true" />
              <Icon name={tones.glyph} size={16} className={`mt-0.5 shrink-0 ${tones.icon}`} />
              <span className="leading-relaxed">{t.text}</span>
            </div>
          )
        })}
      </div>
    </ToastCtx.Provider>
  )
}

export function useToast() {
  return useContext(ToastCtx)
}

// --------------------------------------------------------------- misc pieces

export function CopyButton({ value, label }: { value: string; label?: string }) {
  const { pick } = useI18n()
  const [copied, setCopied] = useState(false)
  return (
    <Button
      size="sm"
      variant="secondary"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied(true)
          window.setTimeout(() => setCopied(false), 2000)
        } catch {
          /* clipboard blocked; the text is visible anyway */
        }
      }}
    >
      {copied ? pick('Copied', 'कॉपी हुआ') : (label ?? pick('Copy', 'कॉपी करें'))}
    </Button>
  )
}

export function Mono({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <code className={`break-all rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11.5px] text-slate-700 ${className}`}>
      {children}
    </code>
  )
}

export function Facts({ items }: { items: { label: ReactNode; value: ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map((it, i) => (
        <div key={i}>
          <dt className="eyebrow-muted">{it.label}</dt>
          <dd className="mt-1 text-sm leading-relaxed text-slate-800">{it.value}</dd>
        </div>
      ))}
    </dl>
  )
}
