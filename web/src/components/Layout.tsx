import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useMeta } from '../lib/meta'
import { Icon, type IconName } from './Icon'
import { Badge, Button } from './ui'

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

export function Layout() {
  const { pick, lang, setLang } = useI18n()
  const { user, logout } = useAuth()
  const { meta, failed } = useMeta()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()

  // Close the drawer whenever the route changes.
  useEffect(() => setOpen(false), [location.pathname])

  return (
    <div className="min-h-screen bg-slate-50">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:shadow"
      >
        {pick('Skip to content', 'मुख्य सामग्री पर जाएँ')}
      </a>

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <button
            type="button"
            className="-ml-2 rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
            aria-label={pick('Open menu', 'मेन्यू खोलें')}
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <Icon name="menu" size={22} />
          </button>

          <Link to="/" className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white">
              <Icon name="shield" size={20} />
            </span>
            <span className="leading-tight">
              <span className="block text-base font-semibold tracking-tight text-slate-900">LegalEase AI</span>
              <span className="hidden text-[11px] text-slate-500 sm:block">
                {pick('Runs on your own computer', 'आपके अपने कंप्यूटर पर चलता है')}
              </span>
            </span>
          </Link>

          <div className="ml-auto flex items-center gap-2">
            {meta?.content?.verified_to ? (
              <span className="hidden rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600 md:inline">
                {pick('Content checked', 'सामग्री जाँची')} {meta.content.verified_to}
              </span>
            ) : null}
            <div
              role="group"
              aria-label={pick('Language', 'भाषा')}
              className="flex overflow-hidden rounded-xl border border-slate-300 text-xs"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2.5 py-1.5 ${lang === 'en' ? 'bg-brand-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                aria-pressed={lang === 'en'}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('hi')}
                className={`px-2.5 py-1.5 ${lang === 'hi' ? 'bg-brand-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                aria-pressed={lang === 'hi'}
              >
                हिं
              </button>
            </div>

            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  to="/dashboard"
                  className="hidden items-center gap-2 rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-800 hover:bg-slate-50 sm:flex"
                >
                  <Icon name="user" size={16} />
                  <span className="max-w-[10rem] truncate">{user.display_name}</span>
                  <Badge tone="blue">{user.role}</Badge>
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    await logout()
                    navigate('/')
                  }}
                  title={pick('Sign out', 'साइन आउट')}
                >
                  <Icon name="logout" size={16} />
                  <span className="hidden sm:inline">{pick('Sign out', 'साइन आउट')}</span>
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login" className="rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                  {pick('Sign in', 'साइन इन')}
                </Link>
                <Link
                  to="/login?mode=register"
                  className="rounded-xl bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700"
                >
                  {pick('Create account', 'खाता बनाएँ')}
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* A single honest line about this installation's state. */}
        {failed ? (
          <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">
            {pick(
              'Cannot reach the local backend on port 8787. Start it with `make dev` (or `go run ./cmd/legalease`) and reload.',
              'पोर्ट 8787 पर स्थानीय बैकएंड से संपर्क नहीं हो रहा। `make dev` (या `go run ./cmd/legalease`) से चालू करें और पेज फिर लोड करें।',
            )}
          </div>
        ) : meta?.app?.demo_mode ? (
          <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">
            {pick(
              'Demo mode: all content is synthetic and dated. Nothing here is a legal decision.',
              'डेमो मोड: सारी सामग्री कृत्रिम और दिनांकित है। यहाँ कुछ भी कानूनी निर्णय नहीं है।',
            )}
          </div>
        ) : null}
      </header>

      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6">
        <aside className="hidden w-64 shrink-0 lg:block">
          <nav aria-label={pick('Main navigation', 'मुख्य नेविगेशन')} className="sticky top-20 space-y-6">
            {GROUPS.map((g) => {
              const items = g.items.filter((i) => visible(i, user))
              if (items.length === 0) return null
              return (
                <div key={g.title[0]}>
                  <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    {pick(g.title[0], g.title[1])}
                  </p>
                  <ul className="space-y-1">
                    {items.map((i) => (
                      <li key={i.to}>
                        <NavLink
                          to={i.to}
                          className={({ isActive }) =>
                            `flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm ${
                              isActive
                                ? 'bg-brand-50 font-semibold text-brand-800'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`
                          }
                        >
                          <Icon name={i.icon} size={18} />
                          {pick(i.label[0], i.label[1])}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </nav>
        </aside>

        <main id="main" className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>

      <footer className="mt-8 border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-6 text-xs leading-relaxed text-slate-500">
          <p>
            {pick(
              'LegalEase AI is a local tool, not a law firm. It does not notarise, certify or legalise documents, and nothing it produces is a legal decision. Official fees and rules can change — confirm them on the government portal before paying.',
              'लीगलईज़ AI एक स्थानीय टूल है, वकील या कानूनी संस्था नहीं। यह किसी दस्तावेज़ को नोटरीकृत, प्रमाणित या वैध नहीं बनाता, और इसका बनाया कुछ भी कानूनी निर्णय नहीं है। आधिकारिक शुल्क और नियम बदल सकते हैं — भुगतान से पहले सरकारी पोर्टल पर पुष्टि करें।',
            )}
          </p>
          <p className="mt-2">
            {pick(
              'No telemetry. Uploaded files stay in this computer’s storage.',
              'कोई टेलीमेट्री नहीं। अपलोड की गई फ़ाइलें इसी कंप्यूटर के संग्रहण में रहती हैं।',
            )}
          </p>
        </div>
      </footer>

      {/* Mobile drawer */}
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="absolute inset-y-0 left-0 flex w-80 max-w-[85%] flex-col overflow-y-auto bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <span className="text-sm font-semibold">{pick('Menu', 'मेन्यू')}</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={pick('Close menu', 'मेन्यू बंद करें')}
                className="rounded-lg p-2 hover:bg-slate-100"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <nav className="space-y-5 px-3 py-4" aria-label={pick('Main navigation', 'मुख्य नेविगेशन')}>
              {GROUPS.map((g) => {
                const items = g.items.filter((i) => visible(i, user))
                if (items.length === 0) return null
                return (
                  <div key={g.title[0]}>
                    <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      {pick(g.title[0], g.title[1])}
                    </p>
                    <ul>
                      {items.map((i) => (
                        <li key={i.to}>
                          <NavLink
                            to={i.to}
                            className={({ isActive }) =>
                              `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm ${
                                isActive ? 'bg-brand-50 font-semibold text-brand-800' : 'text-slate-700 hover:bg-slate-100'
                              }`
                            }
                          >
                            <Icon name={i.icon} size={18} />
                            {pick(i.label[0], i.label[1])}
                          </NavLink>
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })}
              {!user ? (
                <Link to="/login" className="block rounded-xl bg-brand-600 px-3 py-2.5 text-center text-sm font-medium text-white">
                  {pick('Sign in', 'साइन इन')}
                </Link>
              ) : null}
            </nav>
          </div>
        </div>
      ) : null}
    </div>
  )
}
