// Render every route outside a browser and fail if any of them throws.
//
// WHY: `tsc` proves types, `vite build` proves the bundle compiles, and neither
// proves a page can render. A missing field, a context used outside its
// provider, or a hook called conditionally only shows up when React runs the
// component — normally in a browser, which CI may not have. react-dom/server
// runs the render pass without one.
//
// WHAT IT DOES NOT COVER: effects never run here, so no data is fetched and no
// interaction is exercised. This is a crash detector for the first paint, not a
// replacement for clicking through the app (see docs/TESTING.md).
//
// Usage:  npm run check:routes

import { execFileSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const webRoot = path.resolve(here, '..')
const bundle = path.join(webRoot, '.route-check.cjs')
const require = createRequire(import.meta.url)

const routes = [
  '/',
  '/login',
  '/state',
  '/dashboard',
  '/services',
  '/services/domicile-certificate',
  '/schemes',
  '/assistant',
  '/documents',
  '/documents/new?template=rti-application',
  '/vendors',
  '/verify',
  '/cyber',
  '/cyber/website',
  '/cyber/image',
  '/cyber/file',
  '/integrity',
  '/doctrace',
  '/misuse',
  '/vault',
  '/tracker',
  '/voice',
  '/notary',
  '/vendor',
  '/admin',
  '/admin?tab=health',
  '/this-route-does-not-exist',
]

// Bundle the shell so React can be required from Node. External React means the
// check runs against the same copy the app uses.
execFileSync(
  path.join(webRoot, 'node_modules', '.bin', 'esbuild'),
  [
    path.join(here, 'ssr-shell.tsx'),
    '--bundle',
    '--format=cjs',
    '--platform=node',
    '--jsx=automatic',
    '--loader:.tsx=tsx',
    '--external:react',
    '--external:react-dom',
    '--external:react-router-dom',
    // Vite replaces import.meta.env at build time; Node has no such object, so
    // the check pins the static-demo flag off instead of crashing on it.
    '--define:import.meta.env.VITE_STATIC_DEMO="0"',
    `--outfile=${bundle}`,
    '--log-level=error',
  ],
  { cwd: webRoot, stdio: 'inherit' },
)

// The minimum browser surface the components touch while rendering.
const store = new Map()
globalThis.window = globalThis
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
}
Object.defineProperty(globalThis, 'navigator', {
  value: { language: 'en-IN', languages: ['en-IN'], userAgent: 'route-render-check' },
  configurable: true,
})
globalThis.matchMedia = () => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
})
globalThis.scrollTo = () => {}
globalThis.fetch = () => Promise.reject(new Error('no network during the render check'))

const React = require('react')
const { renderToString } = require('react-dom/server')
const { MemoryRouter } = require('react-router-dom')
const mod = require(bundle)
const App = mod.default
const { Shell } = mod

// React warns that useLayoutEffect does nothing on the server. True, expected,
// and not what this check is looking for — so it is filtered out.
const realError = console.error
console.error = (msg, ...rest) => {
  if (typeof msg === 'string' && msg.includes('useLayoutEffect does nothing on the server')) return
  realError(msg, ...rest)
}

let failed = 0
for (const route of routes) {
  try {
    const html = renderToString(
      React.createElement(Shell, null, React.createElement(MemoryRouter, { initialEntries: [route] }, React.createElement(App))),
    )
    if (!html || html.length < 50) {
      console.error(`EMPTY  ${route} — rendered nothing`)
      failed++
    } else {
      console.log(`ok     ${route}`)
    }
  } catch (e) {
    console.error(`CRASH  ${route} — ${e && e.message}`)
    failed++
  }
}

if (existsSync(bundle)) rmSync(bundle)

if (failed > 0) {
  console.error(`\n${failed} of ${routes.length} routes failed to render`)
  process.exit(1)
}
console.log(`\nAll ${routes.length} routes render. Effects did not run — this is a first-paint check.`)
