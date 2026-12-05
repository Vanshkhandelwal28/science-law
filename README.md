# LegalEase AI

**An AI-powered government documentation, legal assistance and cybersecurity platform for Indian citizens — starting with Rajasthan.**

> Understand government paperwork. Prepare drafts. Verify what you are being shown. Track what you applied for.
> Never pretend to be a lawyer, a notary, or an authority.

**Status:** 🟡 **Working application — frontend built and verified; backend written, needs one compile on a machine with Go.**

The React frontend (23 screens, bilingual) is complete, type-checks clean and produces a production build. The Go backend is complete in design and code but was written in an environment without a Go toolchain, so `go build` has not been run yet. Read [Verified vs. unverified](#verified-vs-unverified) below before you trust either claim.

---

## Read this first

| Document | What it is |
|---|---|
| [`docs/SETUP.md`](docs/SETUP.md) | **Start here.** Install, run, where data lives, troubleshooting. Includes the no-Go path. |
| [`docs/TESTING.md`](docs/TESTING.md) | Automated checks, per-module manual walkthroughs, `curl` proofs, and the honesty checklist. |
| [`docs/DEMO.md`](docs/DEMO.md) | The 10-minute exhibition script, pre-flight list, and answers to the questions judges ask. |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System architecture, 12 explained technical decisions, module breakdown, roles, API design, local deployment. |
| [`docs/diagrams/architecture.png`](docs/diagrams/architecture.png) | Poster-ready architecture diagram. |
| [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) | Column-level data model: tables, ER diagrams, indexes, retention matrix. |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Threat model, cryptographic design, upload hardening, AI safety, DPDP/Aadhaar compliance. |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | 16-week plan, effort budget, cut list. |
| [`docs/adr/`](docs/adr/) | Ten Architecture Decision Records — why the hard-to-reverse choices were made. |
| [`api/openapi.yaml`](api/openapi.yaml) | The HTTP contract. The frontend and backend are both written against it. |

---

## Quick start

There are two ways to see the app. Both start from a clone; neither needs an account, a cloud service or an API key.

### A. The real thing (Go + Node)

```bash
make setup        # installs frontend deps, copies .env.example -> .env
make build        # React build, then compiles the Go binary
make run          # single binary on http://127.0.0.1:8787
make demo-data    # optional: synthetic exhibition data (safe to run twice)
```

On a machine where Go modules have never been fetched, run `make tidy` once first (there is no `go.sum` in the repo — by design, so it is not a stale lockfile).

For development with hot reload:

```bash
make dev          # Go API on :8787, Vite on :5173 — open :5173
```

### B. No Go installed (frontend + dev stub)

```bash
make deps         # npm install
make e2e-stub     # dev stub API + Vite — open http://localhost:5173
```

`devstub/server.mjs` is a ~2,000-line, dependency-free Node server that implements the same routes and response envelopes as `api/openapi.yaml` over in-memory data. It exists so the UI can be reviewed without a Go toolchain, and it is the same server the sandbox preview runs on. It is **not** a second backend: no database, no encryption, no antivirus, no OCR, and it forgets everything on restart. See [Verified vs. unverified](#verified-vs-unverified).

Demo accounts (development and stub only):

| Email | Password | Role |
|---|---|---|
| `admin@legalease.local` | `demo-admin-1234` | admin — all tabs |
| `citizen@legalease.local` | `demo-citizen-1234` | citizen — documents, locker, tracker |
| `notary@legalease.local` | `demo-notary-1234` | notary — provider panel |
| `vendor@legalease.local` | `demo-vendor-1234` | vendor — provider panel (Hindi) |

These are seeded only when `LEGALEASE_DEMO_MODE=true` (the default in `.env.example`) and are refused in production.

---

## What it does

| Module | For the citizen |
|---|---|
| **Government & legal services** | Find the right certificate or procedure for Rajasthan: real steps, fees, documents, rejection reasons and official links — in Hindi or English, each fact dated. |
| **Scheme & eligibility finder** | Answer a few questions, see schemes you are *possibly* eligible for and exactly which rule passed, failed or could not be checked. Three states, never a guarantee. |
| **Legal document generator** | Draft a consumer notice, RTI application, police complaint, rent notice, affidavit or grievance letter from human-reviewed templates, with attestation and stamp guidance stated plainly and a permanent DRAFT watermark. |
| **CyberShield** | Check an SMS, a website, a QR/UPI payload, an image or a file. Every verdict carries what it could not check. |
| **Verify** | Stamp and QR verification with four states only — and an honest "unavailable" when no official registry can be reached. |
| **DocTrace** | Fingerprint a document from your locker, record links you report as timestamped evidence, and draft a misuse complaint you file yourself. |
| **Digital citizen assistant** | An encrypted local locker with expiry reminders, an application tracker that labels statuses "source: user reported", and a Hindi/English voice interface. |

## What it deliberately does **not** do

- It does **not** give legal advice, represent anyone, or predict outcomes.
- It does **not** claim any generated document is legally valid. Every draft must be printed, signed and attested as the law requires.
- It **cannot** notarise, attest, register or verify a document, stamp or signature.
- It **cannot** reach a government registry to confirm a stamp or certificate is genuine.
- It **never guarantees** eligibility; results are indicative and dated.
- It **cannot** find every copy of a document on the internet, and says so on every result.
- It **does not scrape** portals behind logins and **never files anything** on your behalf.

These limits are enforced in code, not just in this file: three-state eligibility values (`'eligible'` is not a valid value), a `legal_review_status` gate on templates, NOT NULL `limitations_*` columns on scan results, a server-side draft watermark that a modified client cannot remove, and a `public_web` trace source that reports itself as `enabled: false`.

## Principles

1. **Privacy first** — everything runs on your computer. Data lives in `~/.legalease/`; files are encrypted per item with a key that exists only in memory while unlocked.
2. **Free and open source** — no paid APIs, no cloud, no telemetry. AI is pluggable, and **off by default**; with it off every feature still works.
3. **Provenance over confidence** — every fee, form, deadline and scheme rule carries a source URL and a "verified on" date that is shown to the user.
4. **Bilingual by construction** — Hindi and English are both first-class in the UI and the content model.
5. **Rajasthan first, India next** — state content is versioned data, so adding a state is a content pack.

## Architecture in one image

![LegalEase AI architecture](docs/diagrams/architecture.png)

**Stack:** React 18 + TypeScript + Tailwind + React Router · Go 1.22 + Gin (one binary serving the built SPA) · SQLite (`modernc.org/sqlite`, pure Go) · Argon2id + AES-256-GCM · optional Tesseract OCR, ClamAV, Ollama.

One process, one database file, one data folder. There is no server behind the app: in production the Go binary serves `web/dist` from the same origin, so there is no CORS, no CDN and no third-party script.

## Repository layout

```
backend/
  cmd/legalease/       single entrypoint: -addr, -spa, graceful shutdown
  internal/
    config/  store/    env parsing, SQLite schema and queries
    auth/    audit/    sessions, Argon2id, CSRF, hash-chained audit log
    contentseed/       the demo content pack (services, schemes, templates, vendors, knowledge)
    schemes/           three-valued eligibility rule engine
    documents/         template rendering + draft watermark (in server handlers)
    vault/   scans/    encryption at rest, ClamAV/Tesseract adapters
    cyber/             message, website, QR and file analysis (no network access)
    ai/                provider interface, guardrails, redaction
    server/            routes, handlers_*.go, dev CORS, middleware
web/
  src/pages/           23 screens
  src/components/      ui kit, layout, guards, provider panel, scan result view
  src/lib/             api client, types, i18n, auth, meta, hooks
devstub/server.mjs     dev-only stand-in API for machines without Go
devstub/smoke.mjs      ~78-assertion contract test, stub or Go
scripts/seed-demo.mjs  synthetic exhibition data, written through the API
api/openapi.yaml       the HTTP contract
docs/                  setup, testing, demo, architecture, data model, security, roadmap, ADRs
Makefile               every command above, plus tidy/fmt/vet/clean/reset-data
```

## The interface

The front end is a design system with one opinion: it should read like a printed
public-service document, not a dashboard template. Warm paper rather than
blue-grey, deep pine for actions, one clay accent, hairline borders instead of
drop shadows, and an editorial serif for headings.

**Type.** Fraunces (variable, self-hosted via `@fontsource-variable/fraunces`) for
headings, Inter Tight for interface text, Noto Sans Devanagari for Hindi body copy
and Tiro Devanagari Hindi as the Hindi display face. All four are npm packages, so
the app makes **no request to a font CDN** and renders correctly offline.

**Where to change what.**

| File | Owns |
| --- | --- |
| `web/tailwind.config.js` | colour ramps (`paper`, `ink`, `line`, `brand` pine, `accent` clay), font stacks, radii, shadows, motion |
| `web/src/index.css` | font imports, base type scale, focus ring, `.surface` / `.btn` / `.eyebrow` recipes, print and reduced-motion rules |
| `web/src/components/ui.tsx` | Button, Card, Field, inputs, Badge, Alert, Stat, PageHeader, EmptyState, Toast |
| `web/src/components/Layout.tsx` | header, grouped sidebar, mobile drawer, honest status banner, footer |

**Rules for new screens.** Use the primitives rather than new colours; use the
semantic tones on `Badge`/`Alert` (verified / needs attention / failed /
unavailable) and nothing else; keep controls at 44px so they are usable on a
phone at a CSC desk; keep the light theme (there is no dark mode by design);
and keep every Hindi string next to its English one through `pick(en, hi)`.

## The published demo (GitHub Pages)

**<https://vanshkhandelwal28.github.io/science-law/>** is the interface, not the
installed app. GitHub Pages serves static files only, so that URL cannot run the
Go backend. It is built with `VITE_STATIC_DEMO=1`, which answers every
`/api/v1/*` call in the browser from a captured snapshot of the seeded demo
content (`web/src/lib/staticDemo/fixtures.json`, produced by
`scripts/export-static-demo.mjs`).

What that means, stated on the page itself:

- A banner on every screen says there is no server, nothing is saved, and
  nothing shown is official.
- Content, eligibility samples and the assistant answer are **recorded**, and
  the pages that use them say so (`disclaimer_en` / `limitations_en`).
- Link, message, QR and file-name checks **actually run** in your browser using
  the same rules as the stub — no request is made, and a clean result still says
  "nothing suspicious found", never "safe".
- Hash comparison is **real**: it computes SHA-256 in the tab and compares it to
  the recorded fingerprint. Antivirus and OCR are reported as unavailable,
  because a static page has neither.
- Anything the demo cannot do returns an explicit `STATIC_DEMO` error instead of
  pretending to succeed.

Build it locally exactly as the workflow does:

```bash
make pages-build        # VITE_STATIC_DEMO=1 VITE_BASE=/<repo>/ vite build
make check-demo         # 51 assertions against the demo data layer
make fixtures           # re-capture the snapshot from a seeded stub on :8787
```

The deployment lives in `.github/workflows/pages.yml`. **One-time setup:**
Settings → Pages → Source = **GitHub Actions**. Refreshing the snapshot means
running the stub + `make fixtures`, then committing the new `fixtures.json`.

## Verified vs. unverified

Stated plainly, because a demo that hides this is worse than one that shows it.

**Verified in this repository**

- `npm run build` succeeds: TypeScript clean, 71 modules, ~355 kB JS (114 kB gzip) + 25 kB CSS.
- Every route the UI calls returns the shape it expects: `node devstub/smoke.mjs` runs ~70 assertions against a live API (the dev stub, or the Go backend) and exits non-zero on the first mismatch. It is the fastest way to tell whether a handler still matches the frontend.
- All 27 routes render without throwing: `npm run check:routes` renders each one with `react-dom/server` (a first-paint crash detector for bugs types cannot see).
- Content is internally consistent: rules reference real fields, templates reference real variables, every record has a source URL and a review date.

**Not yet verified**

- **The Go code has never been compiled.** There was no Go toolchain available while it was written. `make tidy && make build` is the first thing to run on a machine with Go; expect to fix typos, not to redesign anything.
- Runtime behaviour that only a browser or a real database can show: the vault's actual AES-GCM round trip, the audit trigger, ClamAV/Tesseract paths, and gin's route-conflict check at startup.
- Accessibility and layout at real device sizes — `docs/TESTING.md` §5 has the pass to run.

## Roadmap

`docs/ROADMAP.md` has the 16-week plan (114 developer-days against a ~96-day budget, with an explicit cut list). Five open questions remain for the team: work split, demo machine capacity, legal-review capacity, licence choice, and whether a kiosk/assisted mode is in v1.

## Licence

Planned: **Apache-2.0** for code, **CC-BY-4.0** for the content packs. Government material is referenced by link and attributed to its source; it is not relicensed here. The licence choice is still listed as an open question in `docs/ARCHITECTURE.md` §14 and must be confirmed before a public release.
