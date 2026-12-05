# LegalEase AI — Development Roadmap

**Version:** 0.1 · **Date:** 5 December 2026
**Team assumed:** 4 developers (2 backend, 1 frontend, 1 full-stack/security) · 16 weeks · ~12 h/week each ≈ **770 developer-hours**
**Companion to:** [`ARCHITECTURE.md`](ARCHITECTURE.md) §12

---

## Table of contents

1. [How to use this plan](#1-how-to-use-this-plan)
2. [Team, roles and ownership](#2-team-roles-and-ownership)
3. [Effort budget — the honest arithmetic](#3-effort-budget--the-honest-arithmetic)
4. [Phase P0 — Foundation (weeks 1–2)](#4-phase-p0--foundation-weeks-12)
5. [Phase P1 — Core value (weeks 3–6)](#5-phase-p1--core-value-weeks-36)
6. [Phase P2 — CyberShield (weeks 7–10)](#6-phase-p2--cybershield-weeks-710)
7. [Phase P3 — DocTrace and voice (weeks 11–13)](#7-phase-p3--doctrace-and-voice-weeks-1113)
8. [Phase P4 — Hardening and exhibition (weeks 14–16)](#8-phase-p4--hardening-and-exhibition-weeks-1416)
9. [Definition of Done](#9-definition-of-done)
10. [Exhibition plan](#10-exhibition-plan)
11. [Cut list — what to drop first](#11-cut-list--what-to-drop-first)
12. [Beyond the exhibition: the real-platform path](#12-beyond-the-exhibition-the-real-platform-path)
13. [Weekly rhythm and rituals](#13-weekly-rhythm-and-rituals)

---

## 1. How to use this plan

Three rules:

1. **Every phase ends with a green `main`** — tests passing, migrations applied, seeded content valid, no known-broken flows. Never carry a broken build into a new phase.
2. **Every phase ends with something you can demo to a non-technical person in under 3 minutes.** If you can't, the phase isn't done, regardless of how much code exists.
3. **Vertical slices, not horizontal layers.** Build "upload a file → scan it → show a result", not "build all repositories, then all handlers, then all screens".

Estimates below are in **developer-days (DD)** for the whole team, not calendar days. The team has ~770 DD-hours ≈ 96 DD total across 16 weeks at ~6 productive hours per developer-day.

---

## 2. Team, roles and ownership

| Handle | Role | Primary ownership | Secondary |
|---|---|---|---|
| **A** | Backend lead | `auth`, `platform`, `db`, `vault`, `crypto`, migrations | code review gate for security-sensitive code |
| **B** | Backend / content | `catalog`, `schemes`, `documents`, `content/`, seeding, provenance | Hindi content quality |
| **C** | Frontend lead | `web/`, design system, i18n, accessibility, voice UI | API client, OpenAPI types |
| **D** | Full-stack / security | `scans`, `cybershield`, `doctrace`, `ai` providers, CI/CD, deployment | demo machine, threat review |

**Why this split:** A and D overlap deliberately on security-critical paths (two pairs of eyes), B is the only person allowed to publish content (single accountable owner), and C owns everything the judges actually see.

**Bus factor rule:** every module has a named owner *and* a named reviewer. No module has one reader.

---

## 3. Effort budget — the honest arithmetic

| Phase | Weeks | Focus | Estimate (DD) | Cumulative |
|---|---|---|---|---|
| P0 Foundation | 1–2 | skeleton, CI, auth, one vertical slice | 14 | 14 |
| P1 Core value | 3–6 | catalog, schemes, documents, vault | 32 | 46 |
| P2 CyberShield | 7–10 | pipeline, QR/URL/message/redaction, AV, OCR | 28 | 74 |
| P3 DocTrace + voice | 11–13 | fingerprints, watches, evidence, voice | 20 | 94 |
| P4 Hardening | 14–16 | a11y, i18n QA, perf, security review, demo | 20 | **114** |

**Reality check:** the plan totals **114 DD** against a budget of ~96 DD. That is a deliberate ~19 % overrun buffer, which historically is not enough. Expect to use the [cut list](#11-cut-list--what-to-drop-first) — that is what it exists for. A plan that fits exactly is a plan that will be late.

**Non-negotiable allocations** (do not cut these to buy features):
- 3 DD of testing spread through P1–P3 (not a "testing phase" at the end)
- 2 DD of documentation (README, install guide, ADRs, demo script)
- 2 DD of security verification using [`SECURITY.md`](SECURITY.md) §12
- 1.5 DD of content verification and source-checking

If features must go, they go before these do.

---

## 4. Phase P0 — Foundation (weeks 1–2)

**Goal:** a walking skeleton. One person can register, log in, see one seeded service page, and log out — deployed as a single binary. Everything after this is adding meat to a working frame.

| # | Task | Owner | DD | Acceptance criteria |
|---|---|---|---|---|
| P0.1 | Repo scaffolding, `Makefile`, `.golangci.yml` with `depguard` boundaries, `.editorconfig` | A | 1 | `make build`, `make test`, `make lint` all work from a clean clone |
| P0.2 | `cmd/legalease` with config loading, slog JSON logger, graceful shutdown, `//go:embed` of a placeholder SPA | A | 1 | `./bin/legalease` serves `index.html` and `/healthz` |
| P0.3 | SQLite bootstrap (PRAGMAs), migration runner, `0001_init_core.sql` | A | 1.5 | Migrations apply twice idempotently; foreign keys enforced |
| P0.4 | `internal/auth`: register, login, logout, sessions, Argon2id, RBAC tables seeded | A | 2.5 | Permission-matrix test passes; no plaintext token in DB |
| P0.5 | Middleware chain: request ID, recover, logger, security headers, rate limit, session, RBAC, CSRF | A | 1.5 | Every header asserted in tests; a route without a permission fails to boot |
| P0.6 | React + Vite + TS + Tailwind + Router + TanStack Query skeleton; design tokens; `lib/api` client; error envelope handling | C | 2 | Login page talks to the real API; 401 redirects cleanly |
| P0.7 | i18n framework: `en.json`, `hi.json`, typed keys, language switcher, `en-IN`/`hi-IN` formatters | C | 1 | Every string on screen switches language; a missing key fails the build |
| P0.8 | CI pipeline: build + test + lint + `gitleaks` + `govulncheck` + banned-phrase lint + migration checksum | D | 1.5 | A PR with a banned phrase or a secret fails |
| P0.9 | `content/` loader + validator + `0002` seed for 3 services in Rajasthan | B | 1.5 | Bad content (missing `source_url`) fails to seed with a clear error |
| P0.10 | ADRs 001–006 written; README with quickstart | A + all | 1 | A newcomer can run the app from the README alone |

**P0 demo:** "Register → login → see the Rajasthan domicile certificate page with real, sourced steps → switch to Hindi → log out."

**P0 risks:** CI/Docker friction on Windows laptops; decide early whether the team standardises on WSL2 or Linux.

---

## 5. Phase P1 — Core value (weeks 3–6)

**Goal:** the three things that make this a *product* and not a demo: a real service catalog, a defensible eligibility engine, and a document generator that is honest about being a draft.

### Sprint 1 (weeks 3–4)

| # | Task | Owner | DD | Acceptance criteria |
|---|---|---|---|---|
| P1.1 | Catalog schema + repository + endpoints (`/states`, `/services`, `/services/:slug`, `/vendors`) | A | 2.5 | Bilingual search returns Hindi and English results; cursor pagination |
| P1.2 | Seed Rajasthan pack: **10 services** with steps, fees, documents, common rejections, `verified_at` | B | 3 | Every service has `official_url` on an allowlisted gov domain + `verified_at` |
| P1.3 | Service detail UI: steps timeline, fee table, document checklist, "official link" button, provenance card | C | 2.5 | Reads well in Hindi; mobile-width usable; source + date always visible |
| P1.4 | Scheme schema + rule engine (three-valued logic) + unit tests | B + A | 3 | 40+ rule-engine test cases; `unknown` never becomes `false` |
| P1.5 | Eligibility session endpoints (start, answer, results) + explanation generation | B | 2 | Partial answers resume; results include matched/missing rules |
| P1.6 | Scheme finder UI: progressive questions, results with three states, "why" panel | C | 3 | A judge can complete it in 90 seconds without instructions |
| P1.7 | Seed **20 schemes** (central + Rajasthan) with rules, documents, windows, official links | B | 2.5 | Rule validator passes; every rule has `source_url` |
| P1.8 | `content_reviews` gate + publish workflow + admin screen | A + C | 1.5 | A service with no approval cannot be published |

**Sprint 1 demo:** "I'm a Rajasthan student from a low-income family — the finder tells me 5 schemes I probably qualify for, why, and where to apply."

### Sprint 2 (weeks 5–6)

| # | Task | Owner | DD | Acceptance criteria |
|---|---|---|---|---|
| P1.9 | Template engine: registry, variable schemas, strict rendering, watermark, attestation block | B | 2.5 | Golden-file tests; missing field renders as a visible gap, not blank |
| P1.10 | **6 reviewed templates**: name-change affidavit, income affidavit, residence declaration, rent agreement, no-dues undertaking, self-declaration | B | 3 | Each has `legal_review_status = approved`, EN + HI variants, attestation metadata |
| P1.11 | Generated-document endpoints, versioning, finalize flow with disclaimer acknowledgement | A | 2 | You cannot finalize without acknowledging the draft notice |
| P1.12 | PDF export with hardcoded watermark + footer, DOCX export, export audit | A | 2 | Watermark cannot be disabled by config; asserted by a test |
| P1.13 | Document generator UI: form from schema, live preview, gap highlighting, language switch | C | 3 | Preview updates as you type; gaps are obvious |
| P1.14 | `internal/crypto` + `internal/storage`: envelope encryption, blob store, key files | A + D | 3 | Copied DB+vault is unreadable elsewhere; wrong passphrase is a clear error |
| P1.15 | Vault: unlock/lock, upload through a *simplified* pipeline (magic bytes + size + hash + encrypt), list, download, soft delete | D | 3 | Symlink/path-traversal tests pass; 423 when locked |
| P1.16 | Vault UI: unlock dialog, category grid, document cards, expiry badges, drag-and-drop upload | C | 2.5 | Works without a passphrase cached across reloads |
| P1.17 | Application tracker + reminders (schema, CRUD, in-app notification inbox) | A | 2 | `status_source` renders as "status you entered" |
| P1.18 | Accessibility pass 1 (labels, focus, contrast, keyboard nav) | C | 1.5 | Axe reports zero critical issues on the 6 main screens |

**Sprint 2 demo:** "I generated a bilingual rent-agreement draft, exported it with a DRAFT watermark, and stored my documents in an encrypted vault that asks for my passphrase."

**P1 risks:** the crypto work is underestimated by most teams — hence two people on P1.14. Templates take longer than expected because of legal review, not code.

---

## 6. Phase P2 — CyberShield (weeks 7–10)

**Goal:** the module that will win the exhibition. Every analyzer must be honest about what it can and cannot see.

### Sprint 3 (weeks 7–8)

| # | Task | Owner | DD | Acceptance criteria |
|---|---|---|---|---|
| P2.1 | **Full canonical upload pipeline**: quarantine, magic sniff, allowlist, ClamAV INSTREAM, image re-encode, PDF sanitise, size/zip-bomb guards | D | 3.5 | EICAR detected; polyglot rejected; zip bomb rejected; no temp leak |
| P2.2 | Tesseract runner: subprocess, timeouts, `eng`/`hin`, temp dir cleanup, OCR text encrypted at rest | D | 2 | Hindi scan produces usable text; 100-page PDF capped |
| P2.3 | `CyberScan` model + `scan_indicators` dictionary + one shared `ScanResult` shape + repository | A | 2 | Every result carries non-empty `limitations_*` (DB check) |
| P2.4 | **QR analyzer**: `gozxing` decode, payload classification, UPI deep-link parsing, amount/payee mismatch flags | D | 2.5 | `upi://pay` parsed correctly; collect-vs-pay explained in plain words |
| P2.5 | **URL analyzer** (offline, string/DNS only): punycode, homoglyph/script-mixing, IP literal, shorteners, risky TLD, credential keywords, allowlist distance | D | 3 | `gоv.in` (Cyrillic о) flagged; no outbound fetch in default mode |
| P2.6 | **Fake-government-site detector**: exact allowlist matching + "unofficial ≠ fake" messaging | B + D | 1.5 | A `.gov.in` subdomain is "official"; a lookalike is "unofficial/unverified" + high risk |
| P2.7 | **Scam/phishing message analyzer**: bilingual rule pack (urgency, payment rails, shorten links, impersonation lexicon, transliteration) with weighted indicators | B | 3 | 30 labelled test messages; precision/recall recorded honestly in docs |
| P2.8 | CyberShield UI: scan type chooser, result card with risk meter + top-3 indicators + limitations + recommended actions | C | 3 | Never shows "safe"; always shows what was not checked |

### Sprint 4 (weeks 9–10)

| # | Task | Owner | DD | Acceptance criteria |
|---|---|---|---|---|
| P2.9 | **Sensitive-information detection + redaction**: Aadhaar (Verhoeff), PAN, GSTIN, IFSC, phone, email, UPI VPA, account, vehicle reg, passport, DOB | D | 3 | Checksums validated (fake Aadhaar rejected); redacted output is a new file |
| P2.10 | Redaction UI: per-finding toggles, preview of the redacted page, download, audit entry | C | 2 | Original file never modified in place |
| P2.11 | **Malware scan flow** user-facing: upload → progress → verdict → quarantine notice → strict-mode behaviour | A + C | 2 | Unscanned uploads are blocked in strict mode with a clear reason |
| P2.12 | **Image/document forensics** (honest version): EXIF/software metadata, double-compression heuristic, PDF producer/font mismatch | D | 2.5 | Result says "these are signals, not proof"; no deepfake claims anywhere |
| P2.13 | `domain_allowlist` management UI + analyst role + audit | A | 1.5 | Only analyst/admin can edit; changes are audited |
| P2.14 | CyberShield scan history, filters, delete-my-scans | C | 1.5 | Deleting a scan really removes input previews |
| P2.15 | Rule-pack versioning + a documented false-positive review of 50 sample messages | B | 2 | Findings written into `docs/cyber-evaluation.md` |

**P2 demo:** "I paste a fake scholarship SMS — it shows 5 indicators and what not to do. I upload a marksheet — it is scanned for malware, OCR'd, and I redact my Aadhaar number before sharing it."

**P2 risks:** over-promising on image forensics (mitigated by wording + limitations columns); ClamAV absent on the demo machine (capability banner + graceful degradation).

---

## 7. Phase P3 — DocTrace and voice (weeks 11–13)

**Goal:** the "my document leaked, what now?" workflow — with evidence, and with an honest statement of coverage.

| # | Task | Owner | DD | Acceptance criteria |
|---|---|---|---|---|
| P3.1 | Fingerprinting: SHA-256, 64-bit pHash (images + PDF page 1), 64-bit MinHash of text shingles | D | 2.5 | Re-compressed image matches its original; 90 %-similar text is near-matched |
| P3.2 | `SourceAdapter` interface + `trace_sources` seed + `user_report` and `manual_checklist` adapters | D | 2 | UI displays exactly which sources ran and which cannot be checked |
| P3.3 | Optional `public_web` adapter (self-hosted SearXNG or a free search endpoint), rate-limited, opt-in, query masking | D | 2 | Disabled by default; enabling requires an explicit coverage-limits acknowledgement |
| P3.4 | Watch manager, scheduling job, check history, next-run computation | A | 2 | Manual "check now" and scheduled runs both write `trace_checks` rows |
| P3.5 | Matcher + confidence scoring + match review (confirm/dismiss) | D | 2 | Exact hash = exact; pHash ≤ 6 = near; everything else labelled low |
| P3.6 | **Evidence bundle**: snapshot text, headers, hashes, timestamps → hashed, exportable PDF pack | A | 2.5 | Bundle export is audited; hashes verifiable with `sha256sum` |
| P3.7 | **Misuse report drafting**: pre-filled complaint (what/when/where/proof/requested action) + official reporting links (cybercrime.gov.in, platform abuse) | B | 2 | Status is `drafted` until the user marks it filed; we never claim to file |
| P3.8 | Identity markers + PII-exposure check against our indexed snapshots | D | 2 | Values encrypted; matching via hash; no other people's data stored |
| P3.9 | DocTrace UI: watch list, timeline, match cards, evidence viewer, report wizard | C | 3 | A judge understands "we found 1 sighting on a public site; we cannot check WhatsApp" |
| P3.10 | **Voice assistant**: Web Speech API STT/TTS, `hi-IN`/`en-IN`, graceful fallback when no Hindi voice exists, push-to-talk, transcript editable before send | C | 3 | Works in Chrome/Edge; fallback message is clear and non-blaming |

**P3 demo:** "I registered my marksheet. DocTrace found it on one public listing. Here is the hash-proven evidence bundle and a pre-filled complaint draft — and here is exactly what it could *not* check."

**P3 risks:** search API availability; expect to ship with `user_report` + `manual` only and present that as the honest baseline. Voice quality depends on the OS (demo on a known machine).

---

## 8. Phase P4 — Hardening and exhibition (weeks 14–16)

**Goal:** nothing new. Make what exists fast, accessible, bilingual, secure and demonstrable.

| # | Task | Owner | DD | Acceptance criteria |
|---|---|---|---|---|
| P4.1 | Full [`SECURITY.md`](SECURITY.md) §12 checklist run; fix findings; write `docs/security-review.md` | A + D | 2 | Every checklist line has a pass/fail with evidence |
| P4.2 | Hindi QA pass on all UI strings + legal glossary; native-speaker review | B + C | 2.5 | No machine-translated legal terminology; glossary committed |
| P4.3 | Accessibility pass 2: screen-reader walkthrough, reduced motion, large text, contrast AA | C | 1.5 | A keyboard-only user completes all core flows |
| P4.4 | Performance: query plans reviewed, indexes added, list virtualisation, first-load budget | A + C | 1.5 | Cold start < 2 s; service list < 300 ms on 5 000 rows |
| P4.5 | Offline mode (`--offline`) + zero-egress test | D | 1 | Test asserts no non-loopback dials |
| P4.6 | Backup/restore CLI + a rehearsed restore drill | A | 1.5 | Restore produces a working app with an intact audit chain |
| P4.7 | Export-my-data + delete-my-account (30-day soft delete, purge job) | A | 1.5 | DPDP-style rights are real, not aspirational |
| P4.8 | Install guide, user guide (EN + HI), demo script, poster, 3-minute video | All | 2 | A stranger can install it from the guide |
| P4.9 | Exhibition pack: seeded demo data, synthetic fixtures, degraded-mode script, FAQ answers to hostile questions | All | 1.5 | Demo works with AI off, AV off, and OCR off |
| P4.10 | Code freeze + final review + tag `v0.1.0-exhibition` | A | 1 | Green CI, signed tag, changelog |

**P4 demo:** the full exhibition run, in both languages, in offline mode, followed by the honest-limits slide.

---

## 9. Definition of Done

A task is done when **all** of these are true. No exceptions, no "will fix later" — that is how a codebase becomes unmaintainable in week 8.

- [ ] Code reviewed by the module's named reviewer
- [ ] Unit tests for domain logic; integration test for the endpoint
- [ ] Permission added to the route and to the matrix in `ARCHITECTURE.md` §6
- [ ] Audit event added if the action touches confidential data or changes the trust surface
- [ ] Both languages have strings; no hardcoded user-facing text
- [ ] Error cases return a stable code + bilingual message
- [ ] OpenAPI updated if the contract changed
- [ ] ADR written if a decision was made that is hard to reverse
- [ ] Docs touched (README, install guide, or module README)
- [ ] Works in degraded mode (AI off, ClamAV off, OCR off)

---

## 10. Exhibition plan

### 10.1 The 3-minute story (rehearse this, not the features)

| Time | Beat | What the judge sees |
|---|---|---|
| 0:00–0:25 | Problem | One slide: a real-looking fake `gov.in` link and a UPI collect QR; "which one is real?" |
| 0:25–0:50 | Scope honesty | "Rajasthan, 10 services, 20 schemes, verified and dated. Here is the date on every card." |
| 0:50–1:30 | Core flow | Student asks in Hindi → scheme finder → 5 likely schemes with reasons and official links |
| 1:30–2:00 | Document | Generate a rent-agreement draft → show the DRAFT watermark and why it exists |
| 2:00–2:30 | CyberShield | Scan the fake SMS from the opening slide → 5 indicators → redact Aadhaar from a marksheet |
| 2:30–2:50 | DocTrace | Watch a document → one public sighting → evidence bundle with SHA-256 |
| 2:50–3:00 | The honest close | "What we can't do: notarise, verify stamps, guarantee eligibility, or find every copy. Here is the list, in the app." |

### 10.2 Judge-question preparation

| Question | Answer (say it in one breath) |
|---|---|
| "Is this legal advice?" | "No. It is an information and document-drafting tool. We do not represent anyone, and every draft is watermarked as a draft requiring the legally prescribed signing and attestation." |
| "Can it detect deepfakes?" | "No, and it doesn't claim to. We report metadata and compression inconsistencies as *signals*, and the UI says they are not proof." |
| "How do you know the fee is ₹30?" | "That value is a dated, sourced data record with a link to the official portal and the date we verified it. If it changes, we change one record and every screen updates." |
| "What if your AI makes something up?" | "It can only cite chunks from our reviewed knowledge base; citations that don't resolve are not shown. Without a citation it must say it has no official source. And AI is off by default." |
| "Can it find my Aadhaar on the internet?" | "It can search the public sources you enable and tell you exactly which ones it checked. It cannot see private accounts, WhatsApp, email, or unindexed pages, and the app says so on every result." |
| "Where is my data stored?" | "In one folder on this laptop, encrypted per file with a passphrase we never store. Nothing is sent anywhere unless you explicitly turn it on — there is an offline mode you can watch me demonstrate." |
| "How is this different from a Google search?" | "Structure, provenance and workflow: dated sources, three-state eligibility logic, draft generation with attestation requirements, and a tamper-evident audit trail." |
| "What happens after the exhibition?" | "MIT/Apache code, CC-BY content pack, per-state content packs so other colleges can contribute their state. Roadmap is in the repo." |

### 10.3 Demo machine checklist

- [ ] Laptop with ≥ 8 GB RAM, Ollama + a 3B model pre-pulled (if available), ClamAV installed with fresh signatures, Tesseract `eng+hin`
- [ ] `.lebackup` restore rehearsed on the demo machine, not just the dev machine
- [ ] Offline demo path tested with Wi-Fi **off** (the most convincing 30 seconds of the whole presentation)
- [ ] Synthetic documents only in the vault; a printed fallback script if the laptop dies
- [ ] Second laptop with the same build, in case of hardware failure

---

## 11. Cut list — what to drop first

Cut in this order. Never cut items from the "protected" list in §3.

| Order | Cut | Why it's safe to cut |
|---|---|---|
| 1 | `vendors_certifications`, vendor directory beyond 30 entries | Directory completeness is not the innovation |
| 2 | Voice assistant TTS (keep STT or keep neither; text always works) | OS-dependent, high demo risk |
| 3 | Image/document forensics module | Weakest technical claim; the honesty cost is high, the value low |
| 4 | `public_web` DocTrace adapter | Ship `user_report` + `manual` and be explicit |
| 5 | 2FA (TOTP) | Nice for a hosted product, unnecessary for local single-user |
| 6 | Facilitator/delegation role | Strong story, but ~1 week |
| 7 | Scheme count 20 → 12 | Quality over quantity; fewer, better-verified schemes |
| 8 | Service count 10 → 6 | Same |
| 9 | Templates 6 → 3 | Only if legal review capacity is the bottleneck |
| 10 | DOCX export (keep PDF) | One export path is enough |

**Never cut:** vault encryption, audit chain, upload pipeline hardening, bilingual UI, provenance dates, the honesty guardrails, the security checklist, working tests.

---

## 12. Beyond the exhibition: the real-platform path

If the project continues, this is the order that preserves the architecture instead of fighting it.

| Stage | What changes | What must be true first |
|---|---|---|
| **v0.2 — community content** | Per-state content packs as separate folders; contribution guide; review workflow with named reviewers | Content schema is stable; validator is strict |
| **v0.3 — hosted pilot** | PostgreSQL adapter, object-storage adapter, HTTPS, multi-user, DPO + grievance officer, DPDP compliance work, CERT-In logging | Full threat model re-review; DPDP readiness checklist signed off |
| **v0.4 — integrations** | DigiLocker (official API, with consent), UMANG-style deep links, SMS reminders via a free-tier gateway | Only official APIs; never scraping behind logins |
| **v0.5 — accessibility & reach** | Offline PWA install, low-bandwidth mode, IVR/voice for low-literacy users, kiosk build | Hindi voice quality proven with real users |
| **v1.0 — public platform** | Partner with an NGO/college legal-aid cell; published impact metrics; independent security audit | Funding and a named maintainer (see `ARCHITECTURE.md` R9) |

**Monetisation stance for now:** free and open source. If hosting costs appear, the honest options are donations, institutional sponsorship, or a paid *hosted* tier while the self-hosted version stays free and complete. Never paywall the citizen-facing safety features.

---

## 13. Weekly rhythm and rituals

| Ritual | When | Duration | Purpose |
|---|---|---|---|
| Standup | 2×/week | 10 min | What's done, what's blocked, what's next — nothing else |
| Sprint planning | Start of each 2-week sprint | 45 min | Pick tasks from this document; re-estimate honestly |
| Demo | End of each sprint | 15 min | Show it working to the whole team; show it in Hindi at least once |
| Retro | End of each sprint | 20 min | One thing to keep, one to change, one to stop |
| Content review | Weekly, from week 3 | 30 min | The content owner walks through every new/changed record and its source |
| Security review | Weekly, from week 7 | 20 min | One module's STRIDE pass using the checklist |
| Bug triage | Weekly | 15 min | Anything older than 2 weeks is either fixed or explicitly dropped |

**Tracking:** a single board with columns `Backlog / This sprint / In review / Done`, plus one label per phase. No story points theatre — use DD estimates from this document and adjust as you learn.

**One habit that will save the project:** at the end of every week, one person runs the app from a clean clone following only the README, on a machine that isn't theirs. Every week you skip this, the "works on my laptop" debt grows.
