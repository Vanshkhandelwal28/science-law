import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useMeta } from '../lib/meta'
import { STATIC_DEMO } from '../lib/staticDemo'
import { Icon, type IconName } from './Icon'
import { Button } from './ui'

// The shell: skip link, header, navigation, content, footer.
// Navigation is grouped by what a citizen is trying to do, not by module name,
// and it collapses to a drawer on small screens.

type NavItem = { to: string; label: [string, string]; icon: IconName; auth?: boolean; roles?: string[] }

const GROUPS: { title: [string, string]; items: NavItem[] }[] = [
  {
    title: ['Find and apply', 'खोजें और आवेदन करें'],
    items: [
      { to: '/dashboard', label: ['Dashboard', 'डैशबोर्ड'], icon: 'home', auth: true },
      { to: '/services', label: ['Service finder', 'सेवा खोजक'], icon: 'search' },
      { to: '/schemes', label: ['Schemes & eligibility', 'योजनाएँ व पात्रता'], icon: 'scheme' },
      { to: '/assistant', label: ['Legal assistant', 'कानूनी सहायक'], icon: 'chat' },
      { to: '/voice', label: ['Voice assistant', 'वॉइस सहायक'], icon: 'mic' },
      { to: '/documents', label: ['Document generator', 'दस्तावेज़ जनरेटर'], icon: 'doc', auth: true },
      { to: '/vendors', label: ['Notary & vendors', 'नोटरी व विक्रेता'], icon: 'store' },
      { to: '/tracker', label: ['Application tracker', 'आवेदन ट्रैकर'], icon: 'tracker', auth: true },
    ],
  },
  {
    title: ['Check a document', 'दस्तावेज़ जाँचें'],
    items: [
      { to: '/verify', label: ['Stamp & QR check', 'स्टाम्प व QR जाँच'], icon: 'stamp' },
      { to: '/integrity', label: ['Integrity check', 'अखंडता जाँच'], icon: 'fingerprint' },
      { to: '/doctrace', label: ['DocTrace monitoring', 'DocTrace निगरानी'], icon: 'eye', auth: true },
      { to: '/misuse-report', label: ['Report misuse', 'दुरुपयोग की रिपोर्ट'], icon: 'report', auth: true },
    ],
  },
  {
    title: ['Stay safe online', 'ऑनलाइन सुरक्षित रहें'],
    items: [
      { to: '/cybershield', label: ['CyberShield', 'साइबरशील्ड'], icon: 'shield' },
      { to: '/website-checker', label: ['Website checker', 'वेबसाइट जाँच'], icon: 'globe' },
      { to: '/image-check', label: ['Document / image check', 'दस्तावेज़ / छवि जाँच'], icon: 'image' },
      { to: '/malware', label: ['Malware scan', 'मैलवेयर स्कैन'], icon: 'bug' },
    ],
  },
  {
    title: ['My space', 'मेरा स्थान'],
    items: [
      { to: '/vault', label: ['Document locker', 'दस्तावेज़ लॉकर'], icon: 'vault', auth: true },
      { to: '/notary', label: ['Notary panel', 'नोटरी पैनल'], icon: 'stamp', auth: true, roles: ['notary', 'admin'] },
      { to: '/vendor', label: ['Vendor panel', 'विक्रेता पैनल'], icon: 'store', auth: true, roles: ['vendor', 'admin'] },
      { to: '/admin', label: ['Admin', 'एडमिन'], icon: 'admin', auth: true, roles: ['admin'] },
    ],
  },
]

function visible(item: NavItem, user: { role: string } | null) {
  if (item.auth && !user) return false
  if (item.roles && (!user || !item.roles.includes(user.role))) return false
  return true
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
}

// The mark: a serif L in a dark square. Deliberately typographic rather than an
// abstract glyph, so it looks like a masthead and not an app icon.
function Mark({ size = 34 }: { size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-[9px] bg-ink text-paper"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <span className="font-display text-[19px] font-semibold leading-none" style={{ marginTop: '-2px' }}>
        L
      </span>
    </span>
  )
}

function NavList({ user, onNavigate }: { user: { role: string } | null; onNavigate?: () => void }) {
  const { pick } = useI18n()
  return (
    <>
      {GROUPS.map((g) => {
        const items = g.items.filter((i) => visible(i, user))
        if (items.length === 0) return null
        return (
          <div key={g.title[0]} className="mb-6 last:mb-0">
            <p className="eyebrow-muted mb-2 px-2.5">{pick(g.title[0], g.title[1])}</p>
            <ul className="space-y-0.5">
              {items.map((i) => (
                <li key={i.to}>
                  <NavLink
                    to={i.to}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] transition ${
                        isActive
                          ? 'bg-white font-semibold text-brand-900 shadow-line ring-1 ring-line'
                          : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          name={i.icon}
                          size={16}
                          className={isActive ? 'text-brand-700' : 'text-slate-400 group-hover:text-slate-600'}
                        />
                        <span className="truncate">{pick(i.label[0], i.label[1])}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </>
  )
}

// One honest strip on every screen of the published demo. It is not dismissible
// on purpose: a visitor who only sees the Pages URL should never mistake the
// canned responses for a running installation.
function StaticDemoBanner() {
  const { pick } = useI18n()
  return (
    <aside
      role="status"
      className="mb-6 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-[12.5px] leading-relaxed text-amber-900"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-amber-300 bg-white/70 px-2 py-[2px] text-[10.5px] font-semibold uppercase tracking-wider2 text-amber-800">
          {pick('Static demo', 'स्थिर डेमो')}
        </span>
        <span className="font-semibold">
          {pick('No server is running behind this page.', 'इस पृष्ठ के पीछे कोई सर्वर नहीं चल रहा।', )}
        </span>
      </div>
      <p className="mt-1.5">
        {pick(
          'Responses come from a snapshot of the seeded demo content, checks run in your browser, and anything you add disappears when you reload. Nothing is saved and nothing is official.',
          'उत्तर डेमो सामग्री की सहेजी प्रतिलिपि से आते हैं, जाँच आपके ब्राउज़र में होती है, और आप जो जोड़ते हैं वह पुनः लोड पर मिट जाता है। कुछ सहेजा नहीं जाता और कुछ आधिकारिक नहीं है।',
        )}
      </p>
      <p className="mt-1.5">
        <a
          className="font-medium underline decoration-amber-400 underline-offset-2 hover:text-amber-950"
          href="https://github.com/Vanshkhandelwal28/science-law/blob/main/docs/SETUP.md"
          target="_blank"
          rel="noreferrer noopener"
        >
          {pick('Run the real app on your computer', 'असली ऐप अपने कंप्यूटर पर चलाएँ')}
        </a>
        <span className="mx-1.5 text-amber-700/60" aria-hidden="true">
          ·
        </span>
        <span>
          {pick('Demo passwords are ignored here; any password signs you in.', 'यहाँ डेमो पासवर्ड नहीं जाँचे जाते; कोई भी पासवर्ड साइन इन कर देता है।')}
        </span>
      </p>
    </aside>
  )
}

export function Layout() {
  const { pick, lang, setLang } = useI18n()
  const { user, logout } = useAuth()
  const { meta, failed } = useMeta()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()

  // Close the drawer whenever the route changes.
  useEffect(() => setOpen(false), [location.pathname])

  // Lock body scroll while the drawer is open.
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  // In a static build the demo banner below the header already explains the
  // situation, so the "demo mode" strip would be a second, weaker version of it.
  const notice = STATIC_DEMO
    ? null
    : failed
    ? {
        tone: 'danger' as const,
        text: pick(
          'Cannot reach the local backend on port 8787. Start it with `make dev` (or `go run ./cmd/legalease`) and reload.',
          'पोर्ट 8787 पर स्थानीय बैकएंड से संपर्क नहीं हो रहा। `make dev` (या `go run ./cmd/legalease`) से चालू करें और पेज फिर लोड करें।',
        ),
      }
    : meta?.app?.demo_mode
      ? {
          tone: 'warning' as const,
          text: pick(
            'Demo mode: all content is synthetic and dated. Nothing here is a legal decision.',
            'डेमो मोड: सारी सामग्री कृत्रिम और दिनांकित है। यहाँ कुछ भी कानूनी निर्णय नहीं है।',
          ),
        }
      : null

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:shadow-pop"
      >
        {pick('Skip to content', 'मुख्य सामग्री पर जाएँ')}
      </a>

      <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-[68px] max-w-[1280px] items-center gap-3 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            className="-ml-2 grid h-10 w-10 place-items-center rounded-lg text-slate-700 hover:bg-white/80 lg:hidden"
            aria-label={pick('Open menu', 'मेन्यू खोलें')}
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <Icon name="menu" size={20} />
          </button>

          <Link to={user ? '/dashboard' : '/'} className="group flex items-center gap-2.5">
            <Mark />
            <span className="leading-none">
              <span className="block font-display text-[19px] font-semibold tracking-display text-slate-900">
                LegalEase<span className="text-brand-700">.</span>
              </span>
              <span className="mt-1 hidden text-[10.5px] font-medium uppercase tracking-wider2 text-slate-400 sm:block">
                {pick('Citizen services, on your computer', 'नागरिक सेवाएँ, आपके कंप्यूटर पर')}
              </span>
            </span>
          </Link>

          <div className="ml-auto flex items-center gap-2">
            {meta?.content?.verified_to ? (
              <span className="hidden items-center gap-1.5 rounded-full border border-line bg-white/70 px-2.5 py-1 text-[11px] text-slate-500 lg:inline-flex">
                <Icon name="check" size={12} className="text-brand-600" />
                {pick('Content checked', 'सामग्री जाँची')} {meta.content.verified_to}
              </span>
            ) : null}

            {/* Language: a segmented control, so the active state is unmistakable. */}
            <div
              role="group"
              aria-label={pick('Language', 'भाषा')}
              className="flex rounded-full border border-line bg-white/70 p-0.5 text-[11.5px] font-medium"
            >
              {(
                [
                  ['en', 'EN'],
                  ['hi', 'हिं'],
                ] as const
              ).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  aria-pressed={lang === code}
                  className={`rounded-full px-2.5 py-1 transition ${
                    lang === code ? 'bg-ink text-paper shadow-line' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/dashboard"
                  className="hidden items-center gap-2.5 rounded-full border border-line bg-white/70 py-1 pl-1 pr-3 transition hover:border-slate-300 hover:bg-white sm:flex"
                >
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-100 text-[11px] font-semibold text-brand-800">
                    {initials(user.display_name) || <Icon name="user" size={14} />}
                  </span>
                  <span className="leading-tight">
                    <span className="block max-w-[9rem] truncate text-[12.5px] font-medium text-slate-800">
                      {user.display_name}
                    </span>
                    <span className="block text-[10px] uppercase tracking-wider2 text-slate-400">{user.role}</span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={async () => {
                    await logout()
                    navigate('/')
                  }}
                  title={pick('Sign out', 'साइन आउट')}
                  aria-label={pick('Sign out', 'साइन आउट')}
                  className="grid h-9 w-9 place-items-center rounded-full text-slate-500 transition hover:bg-white hover:text-slate-800"
                >
                  <Icon name="logout" size={17} />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/login"
                  className="hidden rounded-[10px] px-3 py-2 text-[13px] font-medium text-slate-700 transition hover:bg-white sm:block"
                >
                  {pick('Sign in', 'साइन इन')}
                </Link>
                <Link to="/login?mode=register">
                  <Button size="sm">{pick('Create account', 'खाता बनाएँ')}</Button>
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* One honest line about the state of this installation. */}
        {notice ? (
          <div
            className={`border-t px-4 py-1.5 text-center text-[12px] ${
              notice.tone === 'danger'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            {notice.text}
          </div>
        ) : null}
      </header>

      <div className="mx-auto grid w-full max-w-[1280px] flex-1 gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[248px_minmax(0,1fr)] lg:px-8">
        <aside className="hidden lg:block">
          <div className="sticky top-[92px]">
            <nav aria-label={pick('Main navigation', 'मुख्य नेविगेशन')}>
              <NavList user={user} />
            </nav>

            <div className="mt-6 rounded-xl border border-line bg-white/60 px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-700">
                <Icon name="lock" size={13} className="text-brand-700" />
                {pick('Local only', 'केवल स्थानीय')}
              </p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
                {pick(
                  'Data stays in this computer’s storage. No account, no cloud.',
                  'डेटा इसी कंप्यूटर के संग्रहण में रहता है। न खाता, न क्लाउड।',
                )}
              </p>
            </div>
          </div>
        </aside>

        <main id="main" className="min-w-0">
          {STATIC_DEMO ? <StaticDemoBanner /> : null}
          <Outlet />
        </main>
      </div>

      <footer className="mt-6 border-t border-line bg-paper-deep/50">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-3 px-4 py-7 sm:px-6 lg:flex-row lg:items-start lg:justify-between lg:px-8">
          <div className="max-w-2xl">
            <p className="text-[12.5px] leading-relaxed text-slate-600">
              {pick(
                'LegalEase is a local tool, not a law firm. It does not notarise, certify or legalise documents, and nothing it produces is a legal decision. Fees and rules can change — confirm them on the government portal before paying.',
                'लीगलईज़ एक स्थानीय टूल है, वकील या कानूनी संस्था नहीं। यह किसी दस्तावेज़ को नोटरीकृत, प्रमाणित या वैध नहीं बनाता, और इसका बनाया कुछ भी कानूनी निर्णय नहीं है। शुल्क और नियम बदल सकते हैं — भुगतान से पहले सरकारी पोर्टल पर पुष्टि करें।',
              )}
            </p>
            <p className="mt-1.5 text-[12px] text-slate-500">
              {pick(
                'No telemetry. Uploaded files stay in this computer’s storage.',
                'कोई टेलीमेट्री नहीं। अपलोड की गई फ़ाइलें इसी कंप्यूटर के संग्रहण में रहती हैं।',
              )}
            </p>
          </div>
          <p className="text-[11px] uppercase tracking-wider2 text-slate-400">
            {pick('Rajasthan pilot', 'राजस्थान पायलट')} · {meta?.app?.version ?? '0.1.0'}
          </p>
        </div>
      </footer>

      {/* Mobile drawer */}
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="absolute inset-y-0 left-0 flex w-[86%] max-w-[340px] animate-rise flex-col overflow-y-auto bg-paper shadow-pop">
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <span className="flex items-center gap-2">
                <Mark size={28} />
                <span className="font-display text-[16px] font-semibold tracking-display">LegalEase</span>
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={pick('Close menu', 'मेन्यू बंद करें')}
                className="grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-white"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <nav className="flex-1 px-3 py-5" aria-label={pick('Main navigation', 'मुख्य नेविगेशन')}>
              <NavList user={user} onNavigate={() => setOpen(false)} />
            </nav>
            {!user ? (
              <div className="border-t border-line px-3 py-4">
                <Link to="/login" onClick={() => setOpen(false)}>
                  <Button full>{pick('Sign in', 'साइन इन')}</Button>
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
