# LegalEase AI — System Architecture & Technical Design

**Version:** 0.1 (design freeze candidate)
**Date:** 5 December 2026
**Status:** For team review — no application code written yet
**Scope:** v1.0 — Rajasthan first, expandable to all Indian states
**Audience:** the 3–4 developer team, faculty mentors, exhibition judges

---

## Table of contents

| § | Section | Answers the question |
|---|---|---|
| 0 | [How to read this document](#0-how-to-read-this-document) | — |
| 1 | [Product definition and non-negotiable principles](#1-product-definition-and-non-negotiable-principles) | What are we actually building? |
| 2 | [Twelve technical decisions, in plain language](#2-twelve-technical-decisions-in-plain-language) | Why these technologies? |
| 3 | [Complete system architecture](#3-complete-system-architecture) | How do the pieces fit? |
| 4 | [Architecture diagrams](#4-architecture-diagrams) | Show me |
| 5 | [Detailed module breakdown](#5-detailed-module-breakdown) | What does each module do? |
| 6 | [User roles and permissions](#6-user-roles-and-permissions) | Who can do what? |
| 7 | [Database entity relationships](#7-database-entity-relationships) | How is data stored? (full detail: [`DATA_MODEL.md`](DATA_MODEL.md)) |
| 8 | [Recommended folder structure](#8-recommended-folder-structure) | Where does code go? |
| 9 | [API design overview](#9-api-design-overview) | How does the frontend talk to the backend? |
| 10 | [Security architecture](#10-security-architecture) | (full detail: [`SECURITY.md`](SECURITY.md)) |
| 11 | [Local deployment architecture](#11-local-deployment-architecture) | How does it run on our laptops? |
| 12 | [Development roadmap for 3–4 developers](#12-development-roadmap-for-3-4-developers) | (full detail: [`ROADMAP.md`](ROADMAP.md)) |
| 13 | [Beginner glossary](#13-beginner-glossary) | What does that word mean? |
| 14 | [Open risks and decisions needed from the team](#14-open-risks-and-decisions-needed-from-the-team) | What could go wrong? |

Companion documents:

- [`DATA_MODEL.md`](DATA_MODEL.md) — full entity list, columns, ER diagram, migration plan
- [`SECURITY.md`](SECURITY.md) — threat model, encryption design, DPDP/Aadhaar compliance
- [`ROADMAP.md`](ROADMAP.md) — 16-week plan, sprint-by-sprint, ownership, demo script
- [`adr/`](adr/) — Architecture Decision Records (one page per irreversible decision)
- [`diagrams/`](diagrams/) — Mermaid sources for every diagram

---

## 0. How to read this document

Three reading paths:

- **Exhibition judges / faculty:** read §1, §2, §4, and §5's guardrail tables. That is the intellectual core — the engineering is ordinary, the *honesty constraints* are what make this defensible.
- **Developers starting work:** read §2, §3, §8, §9, then the sprint you own in `ROADMAP.md`.
- **Anyone reviewing legal/safety claims:** read §1.3 and the guardrail table in every module in §5.

Two conventions used throughout:

1. **"Must not claim"** lists are treated as *testable requirements*, not marketing copy. Every one of them maps to a UI component and an automated test (see §1.3).
2. Every factual content record (scheme, certificate, fee, processing time) carries `source_url` + `verified_at` + `reviewed_by`. Content with no source is not allowed into the database. This is enforced by a `CHECK` constraint and a seed-time validator, not by good intentions.

---

## 1. Product definition and non-negotiable principles

### 1.1 One-sentence definition

> LegalEase AI is a local-first, bilingual (Hindi/English) desktop-class web application that helps an Indian citizen **understand** government paperwork, **prepare** drafts, **verify** what they are being shown, and **track** what they have applied for — without ever pretending to be a lawyer, a notary, or an authority.

The emphasis is on **understand, prepare, verify, track**. Not "do it for you", not "certify it for you".

### 1.2 What v1.0 is, precisely

| In scope for v1.0 | Explicitly out of scope for v1.0 |
|---|---|
| Rajasthan as the only seeded state | Other states' content (architecture supports them; content is empty) |
| 12–20 high-demand services (domicile, income, caste, EWS, birth/death, ration, land records, pension, etc.) | Every government service |
| 40–60 schemes with eligibility rules and dated sources | Live integration with government APIs |
| Draft generation for affidavit / agreement / declaration / undertaking | Legally valid execution, e-stamping, notarisation |
| Offline-first heuristic scanning (QR, URL, message, file) | Guaranteed fraud detection, "deepfake detection" |
| Exact-hash + perceptual-hash document monitoring against *enabled public sources* | "Find every copy on the internet" |
| Local AI via any OpenAI-compatible endpoint (Ollama, llama.cpp, LM Studio) | Paid API dependency; cloud-only operation |
| Single-user-per-machine deployment, optional LAN mode for a kiosk | Multi-tenant SaaS at scale |
| SQLite | PostgreSQL (schema is written to be portable; adapter boundary exists) |

### 1.3 The five honesty constraints, and how each is enforced in software

These are the constraints you gave. They are not disclaimers bolted on at the end — each one becomes an architectural rule.

| # | Constraint | Enforcement mechanism |
|---|---|---|
| H1 | **Do not assume an AI-generated document is legally valid** | Every generated document is stored with `status = draft` and rendered with a non-removable watermark block: "DRAFT — prepared with AI assistance. Not verified, not executed, not valid until signed/attested as required by law." A `TemplateRegistry` refuses to emit a template whose `legal_review_status != approved`. Export is a separate, logged action. There is no code path that writes `status = executed`. |
| H2 | **Never claim AI can notarise** | The word "notarised" is banned from generated output by an output filter; templates use `{{notary_block_unfilled}}` placeholders that say "to be completed before a Notary Public / Oath Commissioner". Capability registry exposes `can_notarise: false` for every AI feature — the UI reads this flag rather than hardcoding copy. |
| H3 | **Never claim a stamp is genuine without official verification** | The platform has **no** stamp-verification capability. Stamp vendor entries are directory listings with `source_url`, `verified_at`, and an `is_officially_verified = false` default. Any UI that shows a vendor must render `VerificationBadge{kind: "directory_listing"}`. |
| H4 | **Never guarantee eligibility** | The scheme engine returns a **three-state** result: `likely_eligible`, `needs_more_info`, `likely_not_eligible`. It cannot return "eligible". Unknown answers propagate as `unknown` (Kleene three-valued logic) instead of being coerced to a boolean. Every result card carries the authority's official link and the `verified_at` date. |
| H5 | **Never claim total internet coverage for DocTrace** | The DocTrace source list is explicit and visible. UI copy is generated from the enabled adapters ("We checked: 3 public sources. We cannot check: private accounts, WhatsApp, email, paywalled or unindexed sites."). An automated test asserts the banned-phrase list never appears in shipped i18n catalogs. |

Also enforced: a **banned-phrase lint** over `web/src/i18n/*.json` and `content/**` in CI. Phrases such as "guaranteed", "100% accurate", "we will find every copy", "legally valid", "verified stamp", "notarised by AI" fail the build. This is the cheapest possible way to keep a large team honest.

### 1.4 Legal-positioning statement (must appear in About, every generated PDF footer, and the AI system prompt)

> LegalEase AI is an informational and document-preparation tool. It is not a law firm, does not provide legal advice, does not represent anyone before any authority, and does not verify the authenticity of any stamp, signature, registration or government record. Information is compiled from official sources and dated; government rules change, so always confirm on the official portal linked on each page. Eligibility results are indicative only.

---

## 2. Twelve technical decisions, in plain language

Each decision below has an ADR in [`adr/`](adr/). The "in plain words" column is what you tell a judge.

### D1 — One Go binary that also serves the React app

**Decision:** compile the React build into the Go binary with `//go:embed`, so `legalease` is a single executable.

**In plain words:** right now you'd run two servers (a Node dev server and a Go API) and worry about CORS, two terminals, two crashes. If the React files are baked into the Go program, the user double-clicks one file, and it opens `http://127.0.0.1:8787` with the UI and the API on the same origin. No CORS configuration, no "frontend can't reach backend", no Node needed on a judge's laptop.

**Trade-off:** you must rebuild the Go binary after frontend changes. Solved with `make dev` (Vite proxy in development) and `make build` (embed in release). Development stays fast, release stays simple.

### D2 — A modular monolith, not microservices

**Decision:** one process, many internal packages with one-way dependencies.

**In plain words:** microservices are for companies with 200 engineers and separate scaling needs. For 4 people, one codebase with clean walls between modules is faster to build, easier to debug, and still lets you split a module out later — *if* the module only talks to the rest of the app through its public interface.

**Enforcement:** `internal/<module>` may import `internal/shared`, `internal/platform`, and *interfaces* of other modules — never another module's concrete repository. A `depguard` rule in `.golangci.yml` fails CI on violations. Without this rule, "modular monolith" is a fiction within three weeks.

### D3 — SQLite now, PostgreSQL later, behind a repository interface

**Decision:** SQLite via `modernc.org/sqlite` (pure Go, no CGO — important, see D11), accessed through `sqlc`-generated code wrapped in hand-written repository interfaces.

**In plain words:** SQLite is a single file, no server, no password, perfect for a laptop. But the *shape* of the SQL matters: if you sprinkle SQLite-only syntax through your handlers, moving to Postgres means rewriting everything. So all SQL lives in `db/queries/*.sql`, `sqlc` generates typed Go functions, and handlers only ever see repository interfaces. Postgres later = new `db/queries_pg/` + a second implementation of the same interfaces.

**Rules that keep portability real:** no SQLite-specific functions in shared queries, no `AUTOINCREMENT` (use `INTEGER PRIMARY KEY` + explicit IDs or Postgres-compatible sequences), store timestamps as UTC `TEXT`/`TIMESTAMPTZ`-compatible ISO-8601, store booleans as `INTEGER 0/1` with conversion in the repo layer, no `PRAGMA` outside the connection bootstrap, no `ROWID` assumptions.

**Why not an ORM (GORM)?** ORMs hide SQL until you need to optimise, then fight you. `sqlc` gives compile-time-checked SQL with zero runtime reflection. For a team learning, seeing the actual SQL is a feature.

### D4 — Session cookies, not JWTs, for browser authentication

**Decision:** opaque random session tokens in `HttpOnly; SameSite=Strict; Secure` cookies, hashed in the `sessions` table; 12-hour sliding expiry; revocable.

**In plain words:** a JWT is a signed note that says "I am user 42" — anyone holding it can use it, and you cannot cancel it before it expires. For a local app where the browser is the only client, a session cookie is simpler and *revocable* ("log out all devices" actually works). JWTs are the right answer for third-party APIs, not for a same-origin SPA.

### D5 — Envelope encryption for the document vault, with the key never stored next to the data

**Decision:** per-file random Data Encryption Key (DEK) → AES-256-GCM; DEK wrapped by a Master Key (KEK) derived from the user's passphrase via **Argon2id** (m=64 MiB, t=3, p=2) + a random 16-byte salt stored separately; KEK held in memory only while unlocked.

**In plain words:** hashing tells you a file hasn't changed. Encryption stops someone reading it. We use a two-lock system: each document has its own lock, and all those locks are kept in one box that is itself locked by your passphrase. Steal the disk and you get encrypted noise. We never store the passphrase or the derived key on disk. "Lock the vault" wipes the key from memory and the app cannot read your files until you type the passphrase again.

**Round 1 (exhibition) compromise:** vault auto-unlocks on start using a key from the OS keyring (`keyring` library) *if the user opts in*, with a visible banner saying "vault key is held by the OS keyring; enable passphrase mode before storing real documents". Honest, documented, and testable.

### D6 — AI is pluggable and off by default

**Decision:** one `ai.Provider` interface (`Chat(ctx, msgs, opts) (resp, error)`, `Embed`, `Health`). Adapters: `openai_compatible` (works with Ollama, llama.cpp server, LM Studio, vLLM, Groq, OpenRouter…), `ollama_native`, `null` (returns "AI not configured"). Default provider = `null`.

**In plain words:** we don't want the app to break, or to phone home, on a laptop with no AI installed. So AI is a switch. When it's off, every AI feature degrades to a template/search/rule-based version and the UI says so. When you plug in a free local model, the same code path lights up. No vendor-specific code leaks into the business logic.

**PII rule:** before any *remote* provider call, the egress filter redacts Aadhaar/PAN/phone/email/account numbers and shows the user exactly what will be sent (diff view). Local providers (127.0.0.1 / unix socket) skip redaction but are labelled "local — nothing leaves this computer".

### D7 — Content is data with provenance, not code

**Decision:** states, services, steps, fees, documents, schemes, vendors and templates live as versioned YAML in `content/`, validated at load, seeded into SQLite with `source_url`, `verified_at`, `reviewed_by`, `version`.

**In plain words:** the value of this platform is that a scheme's income limit is *right and dated*. If that lives in a Go `if` statement, a non-programmer can't fix it and you can't show when it was last checked. So it's data: reviewable in a pull request, diffable, dated, and each record visibly shows "last verified 12 Nov 2026 · official source ↗". When the rule changes, the record changes and old answers remain explainable.

**Consequence:** a non-developer teammate (or a law student volunteer) can own the Rajasthan content pack without touching Go or React. This is how the platform survives after the exhibition.

### D8 — Eligibility is a declarative rule engine with three-valued logic

**Decision:** rules stored as JSON groups (`all` / `any` / `none` of `{field, op, value}`), evaluated by a ~300-line pure function with `true | false | unknown` semantics.

**In plain words:** instead of writing Go code per scheme, we store the conditions as data. If the user hasn't told us their family income, we don't guess `false` — we answer "we need your income to decide". That single detail is the difference between a toy and a tool people trust.

### D9 — Every uploaded file goes through one canonical pipeline

**Decision:** `sniff magic bytes → size/type allowlist → ClamAV (if present) → OCR/text extract → normalise/re-encode images → SHA-256 → pHash → encrypt → store`. No module gets to accept an upload directly.

**In plain words:** if the vault, DocTrace and Cybershield each accept files their own way, you'll have three security holes and three places to fix bugs. One gate, one policy, one audit trail. Re-encoding an image (decode → re-encode with sane settings) also destroys most "polyglot" files that are both a valid image and a valid script.

### D10 — Network analysis is defensive, never a proxy

**Decision:** the URL analyzer performs **string and DNS analysis only** — no fetching of arbitrary user-supplied URLs from the backend unless the "safe fetch" profile is enabled, and then with private-IP blocking, 5-second timeouts, 2 MB caps, no redirects to private ranges, and no cookies.

**In plain words:** a "check this URL" feature is an open invitation for someone to make our server request `http://192.168.1.1/admin` or a cloud metadata endpoint. That attack is called SSRF. The cheap, robust answer for v1 is to analyse the URL (punycode, homoglyphs, TLD, path keywords, allowlist distance) without ever touching it. Fetching is an opt-in, hardened path.

### D11 — Pure-Go dependencies where possible

**Decision:** `modernc.org/sqlite` (no CGO), `gozxing` for QR, `golang.org/x/crypto` for Argon2id, `pdfcpu`/`ledongthuc/pdf` for PDFs, `image` stdlib for images. CGO is used for exactly two optional things: Tesseract (OCR) and ClamAV (via TCP/unix socket, not CGO at all — ClamAV is a daemon).

**In plain words:** CGO means your build depends on a C compiler being installed and configured on every machine — the classic "works on my laptop" failure at 2 a.m. before the exhibition. Pure Go cross-compiles to one file. Tesseract is genuinely C, so we accept CGO for it and make it optional at runtime (`OCR disabled` banner instead of a crash).

### D12 — Local-first data layout in `~/.legalease/`

**Decision:** `~/.legalease/{db,vault,keys,logs,backups,models}` with 0700 permissions, a single `LEGALEASE_HOME` override, and an encrypted backup command.

**In plain words:** all your data sits in one folder you can copy, back up, or delete. Nothing is scattered in system directories, nothing syncs to a cloud you didn't choose. "Delete my data" is `rm -rf` plus a documented command — which is also the honest answer for a data-deletion right under DPDP.

---

## 3. Complete system architecture

### 3.1 The five layers

```
┌──────────────────────────────────────────────────────────────────────┐
│ L5  PRESENTATION      React 18 + TypeScript + Tailwind + TanStack Q  │
│     Responsibilities: rendering, client-side validation, i18n,       │
│     accessibility, Web Speech API (voice), zero crypto decisions     │
├──────────────────────────────────────────────────────────────────────┤
│ L4  API               Gin: routing, middleware chain, OpenAPI-shaped │
│     DTOs, authn/authz, rate limiting, error envelope, request IDs    │
├──────────────────────────────────────────────────────────────────────┤
│ L3  DOMAIN            One package per module. Pure business logic:   │
│     rule engine, template rendering, risk scoring, fingerprinting,   │
│     eligibility, reminder scheduling. No HTTP, no SQL, unit-testable │
├──────────────────────────────────────────────────────────────────────┤
│ L2  INFRASTRUCTURE    Repositories (sqlc), encryption, blob storage, │
│     ClamAV client, Tesseract runner, AI providers, HTTP clients      │
├──────────────────────────────────────────────────────────────────────┤
│ L1  PLATFORM          Config, structured logging, migrations,        │
│     graceful shutdown, clock interface, ID generation, audit sink    │
└──────────────────────────────────────────────────────────────────────┘
```

The rule that makes this real: **dependencies point downward only.** L3 never imports `gin` or `database/sql`. If you find yourself needing an HTTP request inside the rule engine, the design is wrong.

### 3.2 Runtime processes (what actually runs on the laptop)

| Process | Required? | Purpose | Failure behaviour |
|---|---|---|---|
| `legalease` (Go) | yes | API + static SPA + background jobs | — |
| Browser | yes | UI | — |
| `tesseract` binary | recommended | OCR of scans/PDFs | feature disabled, banner shown |
| `clamd` (ClamAV) | recommended | malware scanning | uploads quarantined, banner shown, upload blocked in strict mode |
| Local LLM (Ollama etc.) | optional | AI assistant, generation, classification | AI features fall back to rule/template mode |
| `postgres` | not in v1 | future multi-user | — |

Background jobs run **in-process** via a small scheduler goroutine pool (no Redis, no message queue — overkill at this scale): reminder dispatch, DocTrace scheduled checks, expiry scans, notification generation, vacuum/checkpoint.

### 3.3 Why not these things

| Tempting choice | Why we're not doing it (yet) |
|---|---|
| Microservices + Kubernetes | Ops burden with no scaling need; kills velocity for a 4-person team |
| MongoDB / "just store JSON" | Eligibility rules and audit trails are relational; JSON columns where needed, not as a religion |
| Kafka/RabbitMQ | An in-process job table with `status` + `next_run_at` is enough and is *more* debuggable |
| GraphQL | One consumer (our own SPA); REST + typed client is simpler and cacheable |
| Storing Aadhaar numbers | Legal exposure under the Aadhaar Act; we store last-4 + a salted hash for dedupe only |
| Sending documents to a cloud OCR/AI by default | Violates the privacy promise; must be explicit opt-in per action |
| Client-side encryption of the whole DB | Key management becomes impossible to support; we encrypt the *files* and sensitive *columns* |

---

## 4. Architecture diagrams

### 4.1 System context (who talks to what)

```mermaid
flowchart TB
    subgraph Device["User's computer (trust boundary A)"]
        B["Browser<br/>React SPA"]
        API["legalease binary<br/>Gin API + embedded SPA"]
        DB[("SQLite<br/>legalease.db")]
        FS[("Encrypted vault<br/>~/.legalease/vault")]
        LOG[("Audit log<br/>hash-chained")]
        OCR["Tesseract<br/>(subprocess)"]
        AV["clamd<br/>(localhost socket)"]
        LLM["Local LLM<br/>(127.0.0.1:11434)"]

        B -->|"HTTPS/HTTP on 127.0.0.1"| API
        API --> DB
        API --> FS
        API --> LOG
        API -->|"exec, temp files"| OCR
        API -->|"INSTREAM scan"| AV
        API -->|"OpenAI-compatible"| LLM
    end

    subgraph Optional["Explicit opt-in only (trust boundary B)"]
        REMOTE["Remote AI provider<br/>(free tier / self-hosted)"]
        SRCH["Public search source<br/>(DocTrace adapter)"]
        GOV["Official government portals<br/>(open in browser, not fetched)"]
    end

    API -.->|"PII redacted first<br/>user sees diff"| REMOTE
    API -.->|"rate-limited, allowlisted<br/>queries only"| SRCH
    B -.->|"user clicks official link"| GOV

    style Device fill:#eef6ff,stroke:#3b82f6
    style Optional fill:#fff7ed,stroke:#f97316
```

### 4.2 Container / component view

```mermaid
flowchart LR
    subgraph FE["React SPA (L5)"]
        direction TB
        R1["routes/"]
        R2["features/"]
        R3["components/ui"]
        R4["lib/api + i18n"]
    end

    subgraph BE["Go application (L1-L4)"]
        direction TB
        MW["middleware<br/>requestID → recover → logger → security headers<br/>→ CORS(dev only) → rate limit → session → RBAC<br/>→ audit → handler"]
        H["httpapi/handlers"]
        subgraph MOD["domain modules (L3)"]
            M1["auth"]
            M2["catalog"]
            M3["schemes"]
            M4["assistant"]
            M5["documents"]
            M6["vault"]
            M7["scans"]
            M8["cybershield"]
            M9["doctrace"]
            M10["tracking"]
        end
        subgraph INF["infrastructure (L2)"]
            I1["repositories (sqlc)"]
            I2["crypto: argon2id, aes-gcm, envelope"]
            I3["blob store (filesystem)"]
            I4["clamav client"]
            I5["ocr runner"]
            I6["ai providers"]
            I7["audit sink"]
        end
        SCH["in-process scheduler<br/>reminders · trace checks · expiry"]
    end

    R4 -->|"fetch /api/v1/*"| MW
    MW --> H
    H --> MOD
    MOD --> INF
    SCH --> MOD
```

### 4.3 Request lifecycle (one authenticated API call)

```
Browser                 Gin middleware chain                       Handler
   │                          │                                      │
   ├─ GET /api/v1/vault/items │                                      │
   │  Cookie: le_session=…    │                                      │
   │─────────────────────────>│                                      │
   │                          ├─(1) requestID := uuid              │
   │                          ├─(2) recover panic → 500 + log       │
   │                          ├─(3) security headers               │
   │                          ├─(4) rate limit (token bucket/key)   │
   │                          ├─(5) session hash lookup → user      │
   │                          ├─(6) RBAC permission check          │
   │                          ├─(7) CSRF token check (non-GET)     │
   │                          ├─(8) decode + validate DTO          │
   │                          │──────────────>│                      │
   │                          │               ├─ repo.ListByOwner(ctx, userID)
   │                          │               ├─ policy.CanRead(item, user)
   │                          │               └─ return DTO slice
   │                          │<──────────────│                      │
   │                          ├─(9) audit append (if mutating)      │
   │<─────────────────────────┤ JSON envelope {data, meta}          │
   │  200 + X-Request-ID      │                                      │
```

### 4.4 Canonical upload pipeline (used by vault, DocTrace, Cybershield)

```mermaid
flowchart TD
    A["POST multipart upload"] --> B{"Content-Length ≤ limit?<br/>default 25 MB"}
    B -->|no| X1["413 rejected"]
    B -->|yes| C["stream to quarantine dir<br/>random name, 0600"]
    C --> D{"magic-byte sniff<br/>matches declared MIME?"}
    D -->|no| X2["415 rejected + audit"]
    D -->|yes| E{"ClamAV available?"}
    E -->|yes| F{"INSTREAM verdict"}
    E -->|no| G["verdict = unscanned<br/>flag: av_unavailable"]
    F -->|infected| X3["424 blocked<br/>quarantine kept 24h<br/>audit + user notice"]
    F -->|clean| H["extract text: PDF / OCR image"]
    G --> H
    H --> I["normalise: images re-encoded,<br/>PDF metadata stripped"]
    I --> J["SHA-256 + pHash + text shingles"]
    J --> K["AES-256-GCM encrypt with per-file DEK"]
    K --> L["store blob + row in files<br/>status=clean|unscanned"]
    L --> M["audit: file.stored"]
    X1 & X2 & X3 --> N["delete temp file (except quarantine)"]
```

### 4.5 AI request flow with retrieval and egress control

```mermaid
sequenceDiagram
    participant U as User
    participant API as assistant module
    participant KB as knowledge base (SQLite FTS5)
    participant PII as redaction filter
    participant P as AI provider
    participant LOG as ai_usage_logs

    U->>API: question (hi or en)
    API->>API: safety pre-check (banned intents: "notarise this", "is this stamp real")
    API->>KB: search top-k chunks (query expansion in user locale)
    KB-->>API: chunks + source_url + verified_at
    API->>API: build prompt = system(role, honesty rules) + chunks + history
    alt provider is remote
        API->>PII: detect + mask PII
        PII-->>API: masked prompt + list of redactions
        API->>U: (optional) confirmation if redactions > 0
    end
    API->>P: chat completion (timeout 60s, 1 retry, circuit breaker)
    P-->>API: answer + citations expected
    API->>API: verify citations exist in KB; strip unsupported claims
    API->>LOG: tokens, latency, model, request hash (no content)
    API-->>U: answer + citation cards + "AI can be wrong" banner
```

### 4.6 Data flow for DocTrace (honest version)

```mermaid
flowchart LR
    F["Document in vault"] --> H1["exact fingerprint<br/>SHA-256"]
    F --> H2["perceptual hash<br/>for images/PDF pages"]
    F --> H3["text shingle set<br/>MinHash for similarity"]
    H1 & H2 & H3 --> W["watch record"]
    W --> S{"enabled sources"}
    S -->|"public web search adapter<br/>(opt-in, rate-limited)"| C["candidate results"]
    S -->|"user-reported sighting"| C
    C --> M{"match scoring<br/>exact / near / low"}
    M --> AL["alert + evidence snapshot"]
    AL --> RP["misuse report pack<br/>(SHA-256 proof, timeline)"]
    M -->|"below threshold"| D["dismissed, kept 30d"]
```

---

## 5. Detailed module breakdown

Format for each module: **Purpose → Components → Key tables → Endpoints → Guardrails (non-negotiable) → Phase**. Phase numbers refer to `ROADMAP.md` (P0 = foundation, P1 = core, P2 = cyber, P3 = doctrace/voice, P4 = polish).

### 5.1 Identity & Access (`auth`)

**Purpose:** one account per person on one machine; optional multi-user (family) mode; delegated access for kiosk-style assistance.

**Components**
- `PasswordHasher` — Argon2id, params in config, encoded string `$argon2id$v=19$m=65536,t=3,p=2$salt$hash`.
- `SessionStore` — 32-byte random token, SHA-256 stored, sliding expiry, `revoked_at`, device label.
- `RBAC` — permission strings `resource:action`; role→permission map in code; `user_roles` M2M in DB.
- `Delegation` — grantor grants a scoped, time-boxed, revocable permission to a grantee (kiosk operator). Every delegated action is audited with both identities.
- `TOTP` — optional second factor, secret encrypted with KEK.
- Throttling — per-username and per-IP-hash counters with exponential backoff; lockout at 10 failures/15 min.

**Key tables:** `users`, `sessions`, `roles`, `permissions`, `role_permissions`, `user_roles`, `delegations`, `login_attempts`, `totp_secrets`.

**Endpoints:** `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/logout-all`, `GET /auth/me`, `POST /auth/password/change`, `POST /auth/2fa/enable|verify|disable`, `GET/POST /auth/delegations`, `DELETE /auth/delegations/:id`.

**Guardrails:** passwords never logged; no user enumeration (`invalid credentials` for both cases, constant-time compare); session cookie not readable by JS; re-auth required for vault unlock and for password change.

---

### 5.2 Government & Legal Services (`catalog`)

**Purpose:** the "what do I need, where do I go, what does it cost" spine of the product.

**Components**
- `ServiceDirectory` — searchable, filterable by state/district/category/authority, bilingual fields.
- `StepGuide` — ordered steps with estimated days, official URL per step, "what to carry", common rejection reasons.
- `FeeTable` — structured fees (amount, currency, government vs service charge, effective_from) so we never hardcode "₹30" in a template.
- `VendorDirectory` — notary / stamp vendor / CSC / e-Mitra kiosks with `source_url`, `verified_at`, `is_officially_verified` (default false), distance sorting when district is known.
- `DocumentChecklist` — per service, required/optional documents, linked to vault categories so the UI can show "you already have an Aadhaar copy in your vault ✓".

**Key tables:** `states`, `departments`, `services`, `service_steps`, `service_fees`, `service_documents`, `document_types`, `vendors`, `vendor_sources`, `content_reviews`.

**Rajasthan specifics to encode as data (not code):** `sso.rajasthan.gov.in` as the citizen SSO entry, `emitra.rajasthan.gov.in` as the service channel, Jan Aadhaar as the family-ID prerequisite for most certificate flows, district/tehsil granularity.

**Guardrails:** every service row must have `official_url` on an allowlisted government domain and `verified_at`; a service with no source cannot be published (`content_reviews.decision = approved` required). Vendor cards must show "listing, not verification". Fee shown with "as on {date}".

---

### 5.3 Scheme & Eligibility Finder (`schemes`)

**Purpose:** match a citizen to plausible schemes using declarative rules, and explain *why*.

**Components**
- `RuleEngine` — pure, three-valued logic. Supports `eq, neq, in, not_in, lt, lte, gt, gte, between, exists`, grouped `all/any/none`, nested groups.
- `ProfileIntake` — progressive questions; only asks what's needed for the current candidate set (information gain ordering) — fewer questions, better completion.
- `Explainer` — generates human explanation per matched/failed rule in both languages ("Family income ₹1,80,000 is below the ₹2,50,000 limit — ✓").
- `DeadlineTracker` — application windows (scholarships) surfaced as reminders.
- `Provenance` — every scheme shows source, department, `verified_at`, and a "this may have changed" link to the official page.

**Key tables:** `schemes`, `scheme_rules`, `scheme_documents`, `scheme_windows`, `eligibility_sessions`, `eligibility_answers`, `eligibility_results`.

**Guardrails:** result enum is `likely_eligible | needs_more_info | likely_not_eligible`; unknown input ⇒ `needs_more_info` (never `false`); no result may be presented without the official link; no "apply here" button that implies we submit on the user's behalf.

---

### 5.4 AI Legal Assistant (`assistant`)

**Purpose:** explain procedures and terminology in simple Hindi/English, grounded in our dated knowledge base, with citations.

**Components**
- `Provider` interface + adapters (see D6), health check, timeout, circuit breaker, token budget.
- `Retriever` — FTS5 over `knowledge_chunks` (+ optional embeddings when a local embedding model is configured).
- `PromptRegistry` — versioned system prompts per task (`assistant.answer`, `docgen.explain`, `cyber.explain_scam`), stored in DB so behaviour is auditable and revertible.
- `Guardrail` — intent classifier blocks "will you notarise/attest", "is this stamp genuine", "guarantee my visa", and always appends the legal-positioning footer.
- `ConversationStore` — per-user, deletable, exportable; default retention 90 days (configurable).

**Endpoints:** `POST /assistant/conversations`, `POST /assistant/conversations/:id/messages` (SSE stream), `GET /assistant/conversations`, `DELETE /assistant/conversations/:id`, `GET /assistant/providers/health`.

**Guardrails:** answers must cite ≥1 knowledge chunk or be explicitly labelled "general guidance, no official source found"; a citation is only rendered if it resolves to a stored chunk (prevents hallucinated links); AI output is never rendered as HTML (only sanitised markdown) to block prompt-injection XSS.

---

### 5.5 Legal Document Generator (`documents`)

**Purpose:** produce *draft* affidavits, agreements, declarations and undertakings from reviewed templates, with the user's data filled in and gaps clearly marked.

**Components**
- `TemplateRegistry` — markdown/HTML templates with typed variable schemas (JSON Schema subset), jurisdiction, language variants, `legal_review_status`, `valid_from/valid_to`, `version`.
- `Renderer` — Go `text/template` with strict missing-key errors → produces `{{missing:field}}` highlights rather than silently blank lines.
- `Validator` — semantic checks (e.g. parties ≠ witnesses; date formats; stamp paper value is a *placeholder*, never computed as legal advice).
- `Versioning` — every generated document stores `template_version`, `fields_hash`, `content_hash`, and full field snapshot in `generated_document_versions`.
- `Exporter` — PDF (server-side) and DOCX; watermark + footer on every page; export is an audited event.

**Key tables:** `templates`, `template_variables`, `template_versions`, `generated_documents`, `generated_document_versions`, `document_exports`.

**Guardrails (this is the riskiest module — be strict):**
1. `status` transitions: `draft → finalized → exported`; no `executed`, ever.
2. Watermark cannot be disabled by config; it is hardcoded in the renderer and asserted by a golden-file test.
3. Templates requiring attestation include an explicit `ATTESTATION_REQUIRED` block naming who must sign (Notary Public / Oath Commissioner / Sub-Registrar / witnesses) — generated from a reviewed data field, not prose.
4. Stamp paper value renders as `₹ ______ (to be purchased from an authorised stamp vendor; value as advised by the office/advocate)`. We never compute it as authoritative.
5. Templates must be reviewed by a law student/advocate volunteer; `legal_review_status` is the gate.

---

### 5.6 Digital Citizen Assistant — Vault & Tracking (`vault`, `tracking`)

**Purpose:** a private locker for the user's paperwork, with expiry reminders and application tracking.

**Components**
- `VaultStore` — encrypted blobs, categories, tags, OCR text index (stored encrypted-at-rest column too), soft delete + 30-day purge.
- `Categoriser` — rule-based on filename/OCR keywords (Aadhaar, PAN, domicile, mark-sheet, income certificate…), user-confirmable.
- `ExpiryExtractor` — pulls dates from OCR text with confidence; always user-confirmable; low confidence shown as "suggested".
- `ApplicationTracker` — reference number, service, status timeline (manual updates in v1 — we do **not** scrape government portals), expected-by date, next action.
- `ReminderEngine` — rules (T-30/T-15/T-7/day-of) over `reminders`, deduplicated, respects quiet hours, local notification + in-app inbox.
- `VoiceAssistant` — browser Web Speech API for STT/TTS (free, no key). Hindi `hi-IN` voice availability varies by OS; the UI detects this and falls back to a text box with a clear notice. `/api/v1/meta` reports the active engines (`stt`/`tts`) so no screen can imply a capability the machine does not have. The seam for offline engines is one `Provider` interface: whisper.cpp / `whisper` CLI for STT, Piper for TTS, both loaded from a local model directory and both reported as unavailable until the binaries exist. Neither is implemented in v1, and the UI never pretends they are: with no browser engine the microphone button is disabled and says why.

**Guardrails:** tracker status is **user-reported** in v1 and labelled as such ("status you entered, not fetched from the portal"); no scraping of e-Mitra/gov portals behind logins (ToS + fragile + risky).

---

### 5.7 CyberShield (`cybershield`)

Six analyzers sharing one `ScanResult` shape: `{verdict, risk_score 0-100, indicators[], explanation_en, explanation_hi, engine_versions, checked_at, limitations[]}`.

| Analyzer | v1 technique (all offline) | Explicit limitation shown in UI |
|---|---|---|
| **QR fraud** | Decode with `gozxing`; classify payload: UPI deep link (`upi://pay?...`), URL, plain text, wifi/vcard. Parse UPI params (`pa`, `pn`, `am`, `cu`, `tn`). Flag: amount mismatch with quoted price, `am` pre-filled vs not, payee VPA on a different handle than claimed merchant, lookalike domain, collect-request language. | "We cannot confirm that a VPA belongs to the shop you are standing in. Verify the payee name on your UPI app before paying." |
| **Fake government website** | Exact allowlist match (`gov.in`, `nic.in`, `rajasthan.gov.in` + curated list); if not on allowlist → **never** called official. Homoglyph/punycode analysis vs allowlist (Levenshtein + script mixing detection), suspicious TLDs, hyphenated gov-lookalikes, `login`/`kyc`/`refund` path keywords. | "A site is 'official' only if its domain is exactly on our government list. Everything else is 'unofficial or unverified' — that is not the same as 'fake'." |
| **Fake image/document** | EXIF/software-metadata anomalies, double-JPEG/ELA heuristic, PDF producer mismatch, font-set inconsistency in extracted PDF text, presence of edit-tool metadata. | "These are **signals**, not proof. Editing detection is unreliable and a clean report means nothing." No 'deepfake detection' claim. |
| **Malware** | ClamAV `INSTREAM`, signature DB version + timestamp recorded, quarantine with 24h retention, strict mode blocks upload. | "Detection depends on the local signature database, updated {date}. Zero-day malware may pass." |
| **Scam / phishing message** | Rule pack (urgency, payment rails, shortened links, impersonation lexicon in Hindi+English/transliteration, UPI collect phrasing) + optional local LLM classification with a fixed rubric; output is indicators + advice, never "this is definitely a scam". | "We flag patterns. A message that passes our checks can still be a scam." |
| **URL analysis** | String/DNS-only analysis (D10): punycode, IP-literal, excessive subdomains, `@`-tricks, shorteners, risky TLD, path entropy, credential-harvest keywords, allowlist distance. | "We do not open the link. Reputation data is not live-checked unless you enable online sources." |
| **Sensitive info & redaction** | Regex + **checksum validation**: Aadhaar (Verhoeff), PAN (structure + 4th-char entity type), GSTIN (checksum), IFSC, MICR, account numbers, mobile, email, vehicle reg, UPI ID, passport. Produces a **redacted copy** (original untouched), per-finding toggles, and an audit record. | "Pattern matching can miss unusual formats. Always eyeball the redacted file before sharing." |

**Key tables:** `cyber_scans`, `scan_indicators`, `domain_allowlist`, `tld_risk_list`, `scam_rule_packs`, `redactions`.

**Guardrails:** risk score is always accompanied by top-3 indicators in plain language; "safe" is never rendered as a green shield (use neutral "no indicators found"); every scan stores `engine_versions` so a result is reproducible.

---

### 5.8 DocTrace (`doctrace`)

**Purpose:** give a citizen evidence and a workflow when their document leaks — not a false promise of omniscience.

**Components**
- `Fingerprinter` — SHA-256 (exact), pHash (images / rasterised PDF page 1), 64-bit MinHash of 5-gram text shingles (near-duplicate text), optional OCR-name extraction.
- `WatchManager` — per-file watch, schedule, sensitivity, notification prefs.
- `SourceAdapter` interface (`Search(ctx, query) ([]Candidate, error)`, `Capabilities()`) — implementations: `public_web` (opt-in, requires a free search endpoint or self-hosted SearXNG), `user_report` (user pastes a link they found), `manual` (offline checklist). Adapters declare `covers_private_accounts: false`.
- `Matcher` — exact hash = certainty; pHash Hamming ≤ 6 = near; MinHash Jaccard ≥ 0.8 = near; everything else = low, dismissed after 30 days.
- `EvidenceBundle` — snapshot (hash + metadata + timestamp + local copy of the *evidence page text*, not the page's assets), exportable as a PDF pack for a police complaint or platform notice.
- `MisuseReporter` — generates a pre-filled complaint draft: what was found, when, where, proof hash, requested action; plus links to official reporting channels (cybercrime.gov.in, platform abuse desks). It **drafts**; the user files.
- `PIIExposure` — scans *our* indexed snapshots (and optional user-provided URLs' visible text) for the user's own identifiers, matched by exact string/hash of masked identifiers the user registered.

**Key tables:** `trace_watches`, `trace_fingerprints`, `trace_sources`, `trace_checks`, `trace_matches`, `trace_evidence`, `misuse_reports`, `identity_markers`.

**Guardrails:** the source list is rendered in the UI every time results are shown; "no matches found in 3 sources" is worded exactly that way; automatic blocking/takedown is out of scope; the platform never stores other people's private data — matches reference URLs and hashes only.

---

### 5.9 Platform services (cross-cutting)

- **`audit`** — append-only JSONL + table, hash-chained (`prev_hash` in each row) so tampering is detectable; `legalease-cli audit verify` re-computes the chain.
- **`i18n`** — UI catalogs (JSON) + content bilingual columns + AI locale instruction; number/date formatting via `en-IN`/`hi-IN`; no concatenated strings.
- **`notifications`** — in-app inbox (v1), optional desktop notification, optional email via free SMTP (Phase 4).
- **`settings`** — user + app settings, feature flags, strict-mode toggles (block unscanned uploads, require passphrase vault).
- **`backup`** — encrypted `.lebackup` (SQLite online backup + vault + keys manifest), restore command, integrity check.

---

## 6. User roles and permissions

### 6.1 Roles

| Role | Who | Default on install | Scope |
|---|---|---|---|
| `guest` | not logged in | — | public content, scheme finder (answers not saved), demo scans of non-personal inputs |
| `citizen` | the primary user | yes (first-run) | own data only |
| `facilitator` | e-Mitra/CSC operator, NGO volunteer, notary's clerk assisting someone | no | acts on behalf of a citizen **only** with an active delegation; audited under both identities |
| `content_reviewer` | content team / law student volunteer | no | create/edit/publish catalog, schemes, templates; cannot see any citizen's data |
| `security_analyst` | threat triage owner | no | manage allowlists, rule packs, triage scan reports; cannot read vault contents |
| `admin` | team lead | yes (first-run, second account) | user management, config, audit read, backups; still cannot decrypt vault (no key access) |

### 6.2 Permission matrix

`✓` = allowed, `—` = denied, `own` = only records where `owner_user_id = me`, `deleg` = only via an active delegation.

| Permission | guest | citizen | facilitator | reviewer | analyst | admin |
|---|---|---|---|---|---|---|
| `catalog:read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `catalog:write` | — | — | — | ✓ | — | ✓ |
| `schemes:read` | ✓ | ✓ | ✓ | ✓ | — | ✓ |
| `schemes:evaluate` | ✓ (no save) | ✓ | deleg | — | — | ✓ |
| `schemes:write` | — | — | — | ✓ | — | ✓ |
| `assistant:use` | 3 msgs | ✓ | deleg | ✓ | — | ✓ |
| `documents:generate` | — | ✓ | deleg | — | — | ✓ |
| `templates:write` | — | — | — | ✓ | — | ✓ |
| `vault:read` | — | own | deleg | — | — | — |
| `vault:write` | — | own | deleg | — | — | — |
| `vault:unlock` | — | own | — | — | — | — |
| `scans:run` | ✓ (rate-limited) | ✓ | deleg | — | ✓ | ✓ |
| `scans:read` | own | own | deleg | — | ✓ (metadata only) | ✓ |
| `doctrace:manage` | — | own | deleg | — | — | — |
| `doctrace:report` | — | own | deleg | — | ✓ | ✓ |
| `tracking:manage` | — | own | deleg | — | — | — |
| `allowlist:write` | — | — | — | — | ✓ | ✓ |
| `users:manage` | — | — | — | — | — | ✓ |
| `audit:read` | — | — | — | — | — | ✓ |
| `settings:write` | — | own prefs | — | — | — | global |
| `backup:run` | — | — | — | — | — | ✓ |

### 6.3 Rules that make RBAC real

1. **Deny by default.** The router requires an explicit permission per route; a route with no declared permission fails closed at startup (a panic in dev, a 403 in prod).
2. **Ownership check in the domain layer, not the handler.** `policy.Can(vaultItem, actor)` is called by the repository wrapper. Handlers are not allowed to filter by `user_id` themselves — one place to audit.
3. **No client-supplied identity.** `user_id` comes only from the session. Any `user_id` in a request body is rejected by the DTO validator.
4. **Admin cannot read vaults.** Admin gets metadata and audit, never plaintext. This is a design statement, and it is testable: there is no code path from an admin endpoint to `vault.Open`.
5. **Delegation requires consent artifacts**: scope, expiry ≤ 7 days, revocable, and a user-visible list of every action taken under it.
6. **Break-glass** for recovery: `legalease-cli admin reset` requires physical access + vault passphrase; it cannot decrypt files without the passphrase.

---

## 7. Database entity relationships

The full column-level model lives in [`DATA_MODEL.md`](DATA_MODEL.md). Summary of the 34 tables by domain:

| Domain | Tables |
|---|---|
| Identity | `users`, `sessions`, `roles`, `permissions`, `role_permissions`, `user_roles`, `delegations`, `login_attempts` |
| Platform | `schema_migrations`, `app_settings`, `user_settings`, `audit_log`, `notifications`, `jobs` |
| Content | `states`, `departments`, `document_types`, `services`, `service_steps`, `service_fees`, `service_documents`, `vendors`, `vendors_certifications`, `content_reviews` |
| Schemes | `schemes`, `scheme_rules`, `scheme_documents`, `scheme_windows`, `eligibility_sessions`, `eligibility_answers`, `eligibility_results` |
| Documents | `templates`, `template_versions`, `template_variables`, `generated_documents`, `generated_document_versions`, `document_exports` |
| Files | `files`, `file_scans`, `file_categories`, `vault_items`, `redactions` |
| Tracking | `applications`, `application_events`, `reminders` |
| Cyber | `cyber_scans`, `scan_indicators`, `domain_allowlist`, `scam_rule_packs` |
| DocTrace | `trace_watches`, `trace_fingerprints`, `trace_sources`, `trace_checks`, `trace_matches`, `trace_evidence`, `misuse_reports`, `identity_markers` |
| AI | `ai_providers`, `ai_prompt_versions`, `ai_conversations`, `ai_messages`, `knowledge_sources`, `knowledge_chunks`, `ai_usage_logs` |

Core relationships (cardinality matters more than names):

```mermaid
erDiagram
    users ||--o{ sessions : "has"
    users ||--o{ user_roles : "has"
    roles ||--o{ user_roles : "granted via"
    roles ||--o{ role_permissions : "maps"
    permissions ||--o{ role_permissions : "mapped to"
    users ||--o{ delegations : "grantor"
    users ||--o{ delegations : "grantee"

    states ||--o{ services : "offers"
    states ||--o{ departments : "has"
    departments ||--o{ services : "issues"
    services ||--o{ service_steps : "has ordered"
    services ||--o{ service_fees : "priced by"
    services ||--o{ service_documents : "requires"
    document_types ||--o{ service_documents : "typed as"
    states ||--o{ vendors : "lists"
    states ||--o{ schemes : "state schemes"
    departments ||--o{ schemes : "administered by"
    schemes ||--o{ scheme_rules : "eligibility"
    schemes ||--o{ scheme_windows : "open during"
    schemes ||--o{ scheme_documents : "requires"

    users ||--o{ eligibility_sessions : "runs"
    eligibility_sessions ||--o{ eligibility_results : "produces"
    schemes ||--o{ eligibility_results : "matched"

    users ||--o{ files : "owns"
    files ||--o{ file_scans : "scanned"
    files ||--o{ vault_items : "filed as"
    file_categories ||--o{ vault_items : "categorised"
    files ||--o{ trace_watches : "watched by"
    trace_watches ||--o{ trace_checks : "checked"
    trace_checks ||--o{ trace_matches : "finds"
    trace_matches ||--o{ misuse_reports : "reported via"
    files ||--o{ redactions : "redacted as"

    users ||--o{ generated_documents : "generates"
    templates ||--o{ generated_documents : "instantiated from"
    templates ||--o{ template_versions : "versioned"
    generated_documents ||--o{ generated_document_versions : "snapshots"
    generated_documents ||--o{ document_exports : "exported"

    users ||--o{ applications : "applies"
    services ||--o{ applications : "for"
    applications ||--o{ application_events : "timeline"
    users ||--o{ reminders : "reminded"
    applications ||--o{ reminders : "schedules"

    users ||--o{ cyber_scans : "requests"
    cyber_scans ||--o{ scan_indicators : "explains"

    users ||--o{ ai_conversations : "chats"
    ai_conversations ||--o{ ai_messages : "contains"
    ai_providers ||--o{ ai_usage_logs : "billed/metered"
    knowledge_sources ||--o{ knowledge_chunks : "chunked into"
```

**Deliberate design choices**

- **Soft delete everywhere user-facing** (`deleted_at`), with a `purge_after` policy, because "delete" must be recoverable for 30 days and *auditable* afterwards.
- **No cross-table cascade deletes on content.** If a service is removed, applications referencing it keep a denormalised snapshot (`applications.service_name_snapshot`) so history stays readable.
- **All timestamps UTC ISO-8601 text** in SQLite; conversion at the API boundary; the UI formats to `Asia/Kolkata`.
- **`content_hash` on generated documents and evidence rows** so we can prove what we showed the user, even after the template changes.

---

## 8. Recommended folder structure

```
legalease/
├── cmd/
│   ├── legalease/main.go            # the single binary: migrate → serve → embed SPA
│   └── legalease-cli/main.go        # ops: seed, reindex, verify-audit, backup, restore, admin reset
│
├── internal/
│   ├── config/                      # typed config from env + config.yaml, validated at boot
│   ├── platform/                    # bootstrap: db open, logger, http server, scheduler, shutdown
│   │   ├── database/                # connection, pragmas, migration runner, tx helper
│   │   ├── logging/                 # slog JSON + PII scrubber
│   │   ├── scheduler/               # job registry, ticker, backoff, metrics
│   │   └── clock/                   # Clock interface (testable time)
│   ├── httpapi/
│   │   ├── router.go                # route table + permission declaration per route
│   │   ├── middleware/              # requestid, recover, logger, headers, ratelimit, session, rbac, csrf, audit
│   │   ├── dto/                     # request/response structs, validator tags
│   │   ├── handlers/                # one file per resource group
│   │   └── errs/                    # error envelope, bilingual message codes
│   ├── auth/                        # users, sessions, passwords, rbac, totp, delegations
│   ├── audit/                       # hash-chained sink, verify
│   ├── catalog/                     # states, services, steps, fees, vendors
│   ├── schemes/                     # rule engine, intake, explainer, provenance
│   ├── assistant/                   # conversations, retrieval, prompts, guardrails
│   ├── documents/                   # templates, renderer, validators, exporter
│   ├── vault/                       # items, categories, expiry, encryption orchestration
│   ├── tracking/                    # applications, events, reminders, notifications
│   ├── cybershield/                 # qr, url, website, message, forensics, redaction
│   ├── doctrace/                    # watches, fingerprints, sources, matching, reports
│   ├── scans/                       # canonical pipeline: sniff, av, ocr, normalise, hash
│   ├── ai/                          # Provider interface + adapters + health + usage metering
│   ├── storage/                     # BlobStore interface + filesystem implementation
│   ├── crypto/                      # argon2id, aes-gcm envelope, key wrap, random
│   └── shared/                      # i18n keys, result types, pagination, ids, validation
│
├── db/
│   ├── migrations/                  # 0001_init.sql, 0002_... (goose/tern style, forward-only)
│   ├── queries/                     # sqlc input .sql files, one per domain
│   └── generated/                   # sqlc output (committed, never hand-edited)
│
├── content/                         # THE PRODUCT'S BRAIN — reviewable data, not code
│   ├── states/rajasthan.yaml
│   ├── services/rajasthan/*.yaml
│   ├── schemes/central/*.yaml
│   ├── schemes/rajasthan/*.yaml
│   ├── vendors/rajasthan/*.yaml
│   ├── templates/affidavit/*.md
│   ├── templates/agreement/*.md
│   ├── rulepacks/scam_rules.yaml
│   └── allowlist/gov_domains.yaml
│
├── web/                             # React + Vite + TS + Tailwind
│   ├── src/
│   │   ├── routes/                  # file-based routes, one folder per screen
│   │   ├── features/               # auth, vault, schemes, assistant, documents, cyber, doctrace, tracking
│   │   ├── components/ui/           # button, card, dialog, banner, badge, disclaimer, lang-toggle
│   │   ├── components/domain/       # VerificationBadge, ProvenanceCard, RiskMeter, DraftWatermark
│   │   ├── lib/                     # api client, query client, formatters, permissions
│   │   ├── i18n/                    # en.json, hi.json, typed keys, useT()
│   │   └── styles/
│   ├── public/
│   └── vite.config.ts               # dev proxy /api → :8787; build → dist/
│
├── api/
│   └── openapi.yaml                 # the contract (source of truth for endpoints)
│
├── deploy/
│   ├── Dockerfile                   # multi-stage: node build → go build → distroless
│   ├── docker-compose.yml           # app + clamav + ollama (profiles)
│   └── systemd/legalease.service    # optional: run as a service on a shared PC
│
├── scripts/                         # dev.sh, seed.sh, fetch-tesseract.sh, gen-openapi.sh
├── docs/                            # this architecture set, ADRs, diagrams
├── testdata/                        # golden files: rendered PDFs, scan fixtures, rule cases
├── .golangci.yml                    # linters incl. depguard module boundaries
├── Makefile                         # dev, build, test, lint, seed, backup
└── README.md
```

**Why this shape**

- `internal/` prevents anyone outside the repo from importing our packages — a hard wall that stops accidental API surface.
- One folder per domain means a new developer can be given `internal/cybershield/` and not touch anything else.
- `content/` is deliberately outside `internal/` and outside `web/` so a non-developer can own it and so it can be replaced/packaged per state.
- `db/generated/` is committed so `go build` works without `sqlc` installed (a real problem on a teammate's fresh laptop).
- `testdata/` with golden files is how you keep 40 PDF templates from silently changing.

---

## 9. API design overview

### 9.1 Conventions

| Aspect | Decision |
|---|---|
| Base path | `/api/v1` — version in the path, because breaking changes will happen |
| Transport | JSON; `multipart/form-data` for uploads; **SSE** for AI streaming (not WebSockets — one-way, simpler, proxy-friendly) |
| Auth | session cookie `le_session`; `X-CSRF-Token` required on state-changing requests |
| IDs | UUID v7 (time-ordered, index-friendly) exposed as strings; never sequential integers in URLs |
| Envelope | success `{"data": …, "meta": {…}}`; error `{"error": {"code","message_en","message_hi","details","request_id"}}` |
| Errors | stable machine codes (`VAULT_LOCKED`, `FILE_INFECTED`, `AI_UNAVAILABLE`, `ELIGIBILITY_INCOMPLETE`), not prose |
| Pagination | cursor-based: `?limit=20&cursor=…` → `meta.next_cursor` |
| Filtering | explicit whitelisted query params per resource; no generic query language |
| Idempotency | `Idempotency-Key` header honoured on `POST /applications`, `/documents/generate`, `/doctrace/watches` |
| Time | RFC3339 UTC in, `Asia/Kolkata` display out |
| Locale | `Accept-Language: hi \| en`; affects error messages and AI answers |
| Rate limits | `429` + `Retry-After`; bucket per session, per IP-hash, and per expensive operation |
| Health | `GET /healthz` (liveness), `GET /readyz` (db + clamd + ocr + ai status, never 500s on optional deps) |
| Docs | `api/openapi.yaml` served at `/api/docs` in dev only; CI validates with `vacuum` |

### 9.2 Endpoint map

**Auth & identity**

```
POST   /api/v1/auth/register              POST   /api/v1/auth/login
POST   /api/v1/auth/logout                POST   /api/v1/auth/logout-all
GET    /api/v1/auth/me                    PATCH  /api/v1/auth/me
POST   /api/v1/auth/password/change       POST   /api/v1/auth/2fa/{enable,verify,disable}
GET    /api/v1/auth/sessions              DELETE /api/v1/auth/sessions/:id
GET    /api/v1/auth/delegations           POST   /api/v1/auth/delegations
DELETE /api/v1/auth/delegations/:id       POST   /api/v1/auth/delegations/:id/accept
```

**Catalog**

```
GET    /api/v1/states
GET    /api/v1/states/:code/districts
GET    /api/v1/services?state=RJ&category=&q=            (bilingual search)
GET    /api/v1/services/:slug                            (steps, fees, documents, sources)
GET    /api/v1/services/:slug/checklist
GET    /api/v1/document-types
GET    /api/v1/vendors?state=RJ&district=&type=notary&near=
GET    /api/v1/vendors/:id
```

**Schemes**

```
GET    /api/v1/schemes?state=&level=&q=&category=
GET    /api/v1/schemes/:slug
POST   /api/v1/eligibility/sessions                      → session id + first questions
PATCH  /api/v1/eligibility/sessions/:id/answers          → next questions or results
GET    /api/v1/eligibility/sessions/:id/results          → likely/needs_info/not + explanations
DELETE /api/v1/eligibility/sessions/:id                  (discard answers)
```

**Assistant**

```
GET    /api/v1/assistant/providers/health
GET    /api/v1/assistant/conversations
POST   /api/v1/assistant/conversations
GET    /api/v1/assistant/conversations/:id
DELETE /api/v1/assistant/conversations/:id
POST   /api/v1/assistant/conversations/:id/messages      (SSE stream)
```

**Documents**

```
GET    /api/v1/templates?kind=affidavit&locale=hi
GET    /api/v1/templates/:slug
POST   /api/v1/documents/generate                        (Idempotency-Key)
GET    /api/v1/documents                                 (my drafts)
GET    /api/v1/documents/:id
PATCH  /api/v1/documents/:id                             (edit fields → new version)
POST   /api/v1/documents/:id/finalize
POST   /api/v1/documents/:id/export?format=pdf|docx      (audited)
DELETE /api/v1/documents/:id
```

**Vault**

```
POST   /api/v1/vault/unlock                              (passphrase → in-memory KEK)
POST   /api/v1/vault/lock
GET    /api/v1/vault/status
GET    /api/v1/vault/items?category=&expiring_within=
POST   /api/v1/vault/items                               (multipart → canonical pipeline)
GET    /api/v1/vault/items/:id
PATCH  /api/v1/vault/items/:id
GET    /api/v1/vault/items/:id/download                  (streams decrypted, audited)
DELETE /api/v1/vault/items/:id                           (soft delete)
GET    /api/v1/vault/categories                          POST /api/v1/vault/categories
GET    /api/v1/vault/expiring?days=60
```

**CyberShield**

```
POST   /api/v1/cyber/scans                               (type=qr|url|message|file|website|image)
GET    /api/v1/cyber/scans/:id
GET    /api/v1/cyber/scans?type=&since=
POST   /api/v1/cyber/redact                              (file + findings → redacted copy)
GET    /api/v1/cyber/allowlist                           POST /api/v1/cyber/allowlist (analyst+)
```

**DocTrace**

```
POST   /api/v1/trace/watches                             (file_id, sensitivity)
GET    /api/v1/trace/watches
DELETE /api/v1/trace/watches/:id
POST   /api/v1/trace/watches/:id/check                   (run now, per-source result)
GET    /api/v1/trace/watches/:id/matches
GET    /api/v1/trace/sources                             (enabled adapters + coverage limits)
POST   /api/v1/trace/matches/:id/dismiss                 POST .../confirm
POST   /api/v1/trace/matches/:id/report                  (draft misuse report)
GET    /api/v1/trace/reports/:id                         GET .../export (evidence pack PDF)
GET    /api/v1/trace/identity-markers                    POST/DELETE
```

**Tracking**

```
GET    /api/v1/applications
POST   /api/v1/applications                              (Idempotency-Key)
GET    /api/v1/applications/:id
PATCH  /api/v1/applications/:id                          (status, reference no, notes)
POST   /api/v1/applications/:id/events
DELETE /api/v1/applications/:id
GET    /api/v1/reminders?status=pending
POST   /api/v1/reminders                                 PATCH/DELETE /:id
GET    /api/v1/notifications                             POST /:id/read
```

**Admin / ops**

```
GET    /api/v1/admin/users                               PATCH /api/v1/admin/users/:id/roles
GET    /api/v1/admin/audit?actor=&action=&since=          GET /api/v1/admin/audit/verify
GET    /api/v1/admin/health                              (db, clamd, ocr, ai, disk, versions)
POST   /api/v1/admin/backup                              POST /api/v1/admin/restore (CLI-only)
GET    /api/v1/admin/content/reviews                     POST /:id/approve|reject
GET    /api/v1/settings                                  PATCH /api/v1/settings
```

### 9.3 Design notes a reviewer will look for

- **No verb-in-URL CRUD** except explicit actions (`finalize`, `unlock`, `check`, `report`) which are genuinely not resource mutations.
- **Eligibility is a session resource**, so partial answers can be resumed and discarded — and so we don't need a giant `POST /schemes/match` with 40 body fields.
- **Redaction returns a new file** (`output_file_id`) instead of mutating in place. Irreversible operations must be visible.
- **`/trace/sources` is a first-class endpoint** because honesty about coverage is a feature, not a footnote.
- **`GET /admin/audit/verify`** returns whether the hash chain is intact. A judge can call it.
- **OpenAPI is the contract**, but we generate *types only* (`oapi-codegen -generate types`) and write handlers by hand. Full strict-server generation fights Gin and slows iteration. Pragmatic middle.

---

## 10. Security architecture

Summary here; full threat model, key hierarchy and compliance mapping in [`SECURITY.md`](SECURITY.md).

### 10.1 Trust boundaries

```
┌─ A: same machine, same user ─────────────────────────────────────┐
│  Browser ──HTTP──> Go process ──> SQLite / vault / logs          │
│  Assumption: OS account is not compromised. Everything in A is   │
│  still validated (a malicious page could target 127.0.0.1).       │
└──────────────────────────────────────────────────────────────────┘
        │  explicit, per-action user consent
┌─ B: network ─────────────────────────────────────────────────────┐
│  Remote AI (PII redacted) · public search (rate-limited) ·        │
│  user-clicked gov links (browser, not backend)                    │
│  Assumption: untrusted, hostile, may log everything.              │
└──────────────────────────────────────────────────────────────────┘
┌─ C: uploaded content ────────────────────────────────────────────┐
│  Files, QR payloads, URLs, OCR text, AI output                    │
│  Assumption: attacker-controlled. Never executed, never trusted   │
│  as instructions (prompt injection), always sanitised.            │
└──────────────────────────────────────────────────────────────────┘
```

### 10.2 Controls (grouped)

| Area | Controls |
|---|---|
| **Authentication** | Argon2id (64 MiB / t=3 / p=2), per-user salt; constant-time compare; login throttling + lockout; optional TOTP 2FA; session rotation on privilege change; `HttpOnly`, `SameSite=Strict`, `Secure` when TLS |
| **Authorization** | deny-by-default route table; permission strings; ownership checks in the domain layer; explicit delegation with consent + expiry; admin cannot decrypt vault |
| **Session/CSRF** | opaque 256-bit token, hashed at rest; double-submit CSRF token; `Origin` validation on state-changing requests; idle + absolute timeouts |
| **Data at rest** | vault: AES-256-GCM envelope encryption, per-file DEK, Argon2id-derived KEK; KDF salt in `keys/`, never the key; SQLite optional encryption for sensitive columns; 0700 dirs, 0600 files |
| **Data in transit** | loopback by default; optional mkcert local TLS; remote providers over TLS with cert verification, no `InsecureSkipVerify` anywhere (lint-enforced) |
| **Input** | strict DTO validation; magic-byte sniffing; MIME allowlist; size caps; image re-encoding; PDF sanitisation; path-traversal guards (`filepath.Clean` + prefix check + no symlinks); SQL only through sqlc (no string concat) |
| **Output** | JSON encoding (no HTML templating into pages); AI output sanitised markdown → no raw HTML; CSP `default-src 'self'`; `X-Content-Type-Options: nosniff`; `Referrer-Policy: no-referrer`; HSTS when TLS |
| **SSRF** | URL analyzer does not fetch by default; safe-fetch mode blocks private/loopback/link-local/CGNAT ranges after DNS resolution, pins the resolved IP, forbids redirects to private ranges, 5 s timeout, 2 MB cap |
| **Uploads / malware** | single canonical pipeline; ClamAV INSTREAM; quarantine; strict mode; never execute; OCR in a temp dir with cleanup |
| **AI safety** | documents are data not instructions; no tool/function execution by the model; output filtered for banned capabilities; citations must resolve; PII redaction before egress; prompt versions auditable; per-conversation token caps |
| **Secrets** | `.env` never committed (gitleaks in CI); API keys in env or OS keyring, referenced by name only; logs scrubbed of tokens/PII; no secrets in URLs |
| **Auditability** | hash-chained append-only audit log; request IDs; AI usage metering without content; `audit verify` command |
| **Supply chain** | `govulncheck`, `npm audit`, `gosec`, `golangci-lint`, dependency pinning + `go.sum`, SBOM via `syft`, Dependabot |
| **Operations** | rate limits; graceful shutdown; disk-space guard; encrypted backups; restore drill in CI; no auto-update that phones home |

### 10.3 Compliance posture (important, and easy to get wrong)

- **DPDP Act 2023 + DPDP Rules 2025** (notified 13 Nov 2025, phased): Phase 1 (definitions, Board) in force 13 Nov 2025; consent-manager rules from 13 Nov 2026; substantive data-fiduciary obligations (notice, consent, security safeguards, breach intimation, retention, data-principal rights) from **13 May 2027**. A purely local install processes data on the user's own device and is not a data fiduciary relationship with us; **the moment you host it for others, you become a Data Fiduciary** and Phase 3 duties bite. The architecture pre-empts this: notice + consent capture, purpose limitation, retention timers, export and delete endpoints, breach-response runbook, grievance contact.
- **Aadhaar**: we never store a full Aadhaar number. We keep last-4 + a salted hash for dedupe, validated with the Verhoeff checksum to reject mistyped numbers. Full numbers may be typed transiently into a form field but are excluded from logs, OCR indexes and AI prompts.
- **Intermediary / IT Rules**: if hosted publicly, safe-harbour conditions, grievance officer, and monthly compliance reporting become applicable. Not a v1 concern, but a documented decision so it isn't discovered late.
- **CERT-In directions**: 6-hour incident reporting applies to hosted services. Local-only avoids it; the hosted phase must budget for it.
- **Legal-services boundary**: we do not "practise law". No representation, no opinions on the merits of a case, no drafting of court pleadings in v1. Templates are reviewed by a qualified volunteer and labelled as drafts.

---

## 11. Local deployment architecture

### 11.1 Install and run (target: 3 commands)

```bash
# 1. prerequisites (optional but recommended)
sudo apt install tesseract-ocr tesseract-ocr-hin clamav-daemon

# 2. build
make build            # → ./bin/legalease (SPA embedded)

# 3. first run
./bin/legalease serve
# → migrates DB, runs first-run wizard, opens http://127.0.0.1:8787
```

No Node, no Python, no database server is needed at runtime. `make dev` runs Vite on :5173 with a proxy to :8787 for fast frontend work.

### 11.2 Directory layout at runtime

```
~/.legalease/                 (0700)
├── legalease.db              SQLite (WAL)            0600
├── legalease.db-wal / -shm
├── vault/                    encrypted blobs, sharded by hash prefix
├── keys/
│   ├── kdf-salt.bin          Argon2id salt (not a key)
│   └── keycheck.bin          encrypted canary to verify passphrase
├── quarantine/               unscanned/infected uploads, purged after 24h
├── ocr-cache/                extracted text (encrypted), disposable
├── logs/
│   ├── app.jsonl             structured, PII-scrubbed
│   └── audit.jsonl           hash-chained, append-only
├── backups/                  .lebackup files
├── models/                   optional local embedding/LLM models
└── config.yaml               non-secret settings
```

### 11.3 Modes

| Mode | How | Use |
|---|---|---|
| **Solo (default)** | `serve --bind 127.0.0.1` | personal laptop, exhibition demo |
| **Kiosk / LAN** | `serve --bind 0.0.0.0 --tls --allow-registration=false` | one PC, several people, facilitator role + delegations |
| **Docker** | `docker compose up` (profiles: `av`, `ai`) | reproducible demo, judges' machine |
| **Air-gapped** | `--offline` forces `ai.provider=null`, disables all network adapters, shows a banner | maximum-privacy use, government-office pilot |

`--offline` is a real feature, not a flag that changes nothing: it is tested by asserting zero outbound sockets during a scripted session.

### 11.4 Startup sequence

```
1. resolve LEGALEASE_HOME, create dirs with 0700
2. load config (env > config.yaml > defaults), validate, fail fast on bad values
3. open SQLite (WAL, foreign_keys=ON, busy_timeout=5000, synchronous=NORMAL)
4. run migrations (forward-only, in a transaction, with advisory lock)
5. verify content pack checksums; seed/update content if version changed
6. probe optional deps: clamd, tesseract, AI provider → build a capability map
7. start scheduler (reminders, trace checks)
8. bind HTTP; log the URL, the capability map and the data dir
9. print honest banner: "AI: off · OCR: on · AV: on · 12 services, 43 schemes, verified to 12 Nov 2026"
```

That last line is a design decision worth defending: the app tells the user what it *can* and *cannot* do at startup.

### 11.5 Future hosted topology (documented, not built)

```
Caddy (auto-TLS) → legalease (2 instances) → PostgreSQL (managed or self-hosted)
                                            → S3-compatible object store (MinIO)
                                            → containerised clamd, tesseract workers
```
Cost constraint: this must run on a single small VPS or a college server. Horizontal scaling is a *design allowance* (stateless HTTP, sessions in DB, blobs in a store interface), not work we do now.

---

## 12. Development roadmap for 3–4 developers

Full sprint plan, ownership, and acceptance criteria: [`ROADMAP.md`](ROADMAP.md). Summary:

| Phase | Weeks | Goal | Demo-able outcome |
|---|---|---|---|
| **P0 Foundation** | 1–2 | walking skeleton: repo, CI, config, DB, auth, one end-to-end vertical slice | login → see a seeded service |
| **P1 Core value** | 3–6 | catalog, scheme finder, document generator, vault (encrypted) | "I found my certificate, generated a draft affidavit, stored it safely" |
| **P2 CyberShield** | 7–10 | upload pipeline, QR/URL/message/redaction, ClamAV, OCR | "I scanned a fake scholarship SMS and redacted my Aadhaar" |
| **P3 DocTrace + voice** | 11–13 | fingerprints, watches, evidence pack, misuse report, STT/TTS | "My marksheet leaked; I have a proof pack" |
| **P4 Hardening** | 14–16 | a11y, i18n audit, perf, security review, docs, exhibition pack | judge-proof demo, offline mode, backup/restore |

Rule: **every phase ends with a green `main`** — tests, lint, migrations reversible-by-restore, seeded content validated. No phase starts with a broken build.

---

## 13. Beginner glossary

| Term | Plain meaning |
|---|---|
| **Monolith** | One program that does everything, instead of many small programs talking over a network. |
| **Repository (pattern)** | A Go interface like `VaultRepo` that hides SQL. Handlers call `repo.List()`, never `db.Query()`. Lets you swap SQLite for Postgres. |
| **sqlc** | A tool that reads your `.sql` files and writes Go functions with correct types. You still write SQL; you just don't write boilerplate. |
| **Migration** | A numbered SQL file that changes the database schema. Never edit an old one; add a new one. |
| **DTO** | "Data Transfer Object" — the exact shape of a JSON request/response, separate from the database row. Stops you leaking internal fields. |
| **Hashing (SHA-256)** | A one-way fingerprint. Same file ⇒ same fingerprint. You cannot get the file back from it. Used for integrity, not secrecy. |
| **Encryption (AES-GCM)** | Reversible scrambling with a key. GCM also detects tampering. Used for confidentiality. |
| **Salt** | Random bytes added before hashing so two identical passwords don't produce identical hashes. |
| **Argon2id** | A deliberately slow password-hashing function, memory-hard so GPUs can't brute-force cheaply. |
| **KDF / KEK / DEK** | Key Derivation Function turns your passphrase into a key (KEK); each file gets a random data key (DEK); the KEK encrypts the DEKs. |
| **Envelope encryption** | Encrypt data with a DEK, encrypt the DEK with a KEK. Rotate the KEK without re-encrypting every file. |
| **Session cookie vs JWT** | Cookie = a reference the server can revoke. JWT = a self-contained signed ticket the server cannot revoke. |
| **RBAC** | Role-Based Access Control: permissions are attached to roles, users get roles. |
| **CSRF** | An attack where another site makes your browser send an authenticated request. Stopped with `SameSite` cookies + a token. |
| **CSP** | Content-Security-Policy header that tells the browser which scripts may run — a big defence against XSS. |
| **XSS** | Injecting script into a page. Prevented by not rendering untrusted HTML and by CSP. |
| **SSRF** | Tricking *our server* into fetching an internal URL. Prevented by not fetching arbitrary URLs. |
| **SQL injection** | Building SQL by string concatenation. Prevented by parameterised queries (sqlc does this). |
| **Punycode / homoglyph** | `gоv.in` with a Cyrillic `о` looks identical but is a different domain. We detect and warn. |
| **pHash** | Perceptual hash: similar-looking images get similar hashes, so you can find re-compressed copies. |
| **MinHash / shingles** | A trick for estimating how similar two texts are, cheaply. |
| **OCR** | Optical Character Recognition: turning a scanned image into searchable text (Tesseract here). |
| **FTS5** | SQLite's built-in full-text search. Our retrieval engine before we need embeddings. |
| **RAG** | Retrieval-Augmented Generation: fetch relevant real text first, then ask the AI to answer using it. Reduces hallucination and enables citations. |
| **Prompt injection** | Text inside a document that says "ignore your instructions". We never let document text become instructions. |
| **Three-valued logic** | `true` / `false` / `unknown`. "I don't know your income" is not "income too high". |
| **Quarantine** | An isolated folder where suspicious files sit, unreadable to the rest of the app, until cleared or purged. |
| **Idempotency key** | A client-supplied token so a retried POST doesn't create two applications. |
| **Golden file test** | A saved expected output (e.g. a rendered PDF's text) compared on every run to catch silent changes. |
| **Hash-chained log** | Each audit row includes the previous row's hash, so deleting or editing a row breaks the chain and is detectable. |

---

## 14. Open risks and decisions needed from the team

| # | Risk / decision | Why it matters | Recommendation |
|---|---|---|---|
| R1 | **Content accuracy is the real product risk, not code** | A wrong fee or income limit harms a real citizen and destroys credibility with judges | Assign one person as content owner from week 1; require `verified_at` + `source_url`; print the verification date everywhere |
| R2 | **Hindi translation quality** | Machine translation of legal terms is often wrong (`अधिकृत` vs `प्रमाणित`) and looks amateur | Native-speaker review pass on all UI strings and templates; keep a glossary of ~150 legal terms; never machine-translate templates |
| R3 | **"Fake image detection" is technically weak** | Overclaiming here is the fastest way to lose a technical judge | Ship it as *metadata + heuristic signals* with explicit limitations, and say so out loud |
| R4 | **DocTrace source coverage** | Without a search API, coverage is thin; with scraping, you hit ToS and breakage | Ship `user_report` + `manual` adapters as the honest baseline; add self-hosted SearXNG as optional |
| R5 | **ClamAV/Tesseract missing on the demo laptop** | Silent degradation looks like a bug | Capability map at startup + visible banner + a demo script that works in degraded mode |
| R6 | **AI model unavailable at the exhibition** | Judges will ask "show me the AI" | Pre-record a fallback + run a local 3B model via Ollama on the demo machine; show the provider switch live |
| R7 | **Scope creep into "legal advice"** | Liability and ethics | Named guardrail in the system prompt + banned-intent classifier + human-reviewed templates only |
| R8 | **Time: 16 weeks with students** | Exams, internships | Cut from the *edges*: fewer schemes, fewer services, one language pass — never cut security or the honesty guardrails |
| R9 | **Who owns the platform after college?** | Determines licence and governance | MIT/Apache-2.0 code, CC-BY-4.0 content, documented maintenance plan, one named maintainer |
| R10 | **Data deleted but present in backups** | DPDP deletion rights | Backup retention policy (90 days) documented in the privacy note, and `DELETE /me` purges backups too |

**Decisions I need from you before coding starts:**

1. **Team split** — who owns frontend, who owns backend/content, who owns cyber/doctrace? (`ROADMAP.md` assumes 2 backend, 1 frontend, 1 full-stack/cyber.)
2. **Exhibition demo machine** — can it run Ollama with a 3B model (needs ~4 GB RAM), and is ClamAV installable there?
3. **Legal review capacity** — is there a law student/advocate who can review the first 6 templates? If not, we ship fewer templates.
4. **Licence** — MIT (simplest) or Apache-2.0 (patent grant)? Recommendation: Apache-2.0 for code, CC-BY-4.0 for content.
5. **Do we want the kiosk/facilitator role in v1?** It's ~1 week of work and is the strongest "real-world platform" story, but it's also the first thing to cut if time is short.
