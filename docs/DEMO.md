# Exhibition demonstration workflow

A 10-minute run for a judge at a table, plus a 3-minute version for a passing
visitor, and the answers to the questions this demo always gets.

Everything below runs on the presentation laptop. No internet is required except
for the handful of "open the official portal" clicks, which are optional.

---

## Pre-flight (the night before, then again 10 minutes before)

```bash
cd science-law
cp .env.example .env
# edit .env:
#   LEGALEASE_DEMO_MODE=true
#   LEGALEASE_DEMO_PASSWORD=demo-admin-1234
#   LEGALEASE_MASTER_KEY=$(openssl rand -hex 32)   # fixed, so vault items survive a restart
#   LEGALEASE_VAULT_PASSPHRASE=demo-locker-1234    # so the locker opens without typing
#   LEGALEASE_AI_PROVIDER=none                     # or ollama, if you have a model pulled

make build          # React build + Go binary, verify it compiles on THIS laptop
make run            # http://127.0.0.1:8787
```

Then check, in this order (5 minutes):

1. Landing page loads, the capability panel shows what is actually on.
2. Sign in as `admin@legalease.local`.
3. **Service finder → Domicile certificate** opens with steps and documents.
4. **Schemes → Check my eligibility** returns results (blank fields → "needs more
   information").
5. **CyberShield** → paste `http://rajasthan-gov-scheme.xyz/apply` → high risk.
6. **Locker** opens without a prompt (only because `LEGALEASE_VAULT_PASSPHRASE`
   is set) and shows at least one document.
7. **Admin → Overview** shows an intact audit chain.

Seed the records so the demo is not empty. One command, and it is safe to run
again (it reports "present" instead of making duplicates):

```bash
# with the app already running (make run or make dev)
make demo-data
# or, without make:
LEGALEASE_VAULT_PASSPHRASE=demo-locker-1234 node scripts/seed-demo.mjs
```

That creates: a citizen, notary and vendor account; a draft consumer complaint; a
tracked domicile application (status "user reported") with a reminder; a locker
item with an integrity fingerprint and a DocTrace watch; two scan results in the
history; and directory listings linked to the two provider accounts. Everything
is synthetic and labelled as such.

The locker item needs `LEGALEASE_VAULT_PASSPHRASE` set in the environment running
the script — that is how the vault is unlocked to write the file. Without it the
script skips the locker and says so.

Keep a folder of **sample files** on the desktop: `sample.pdf`, `sample.jpg`,
`edited-sample.jpg` (one pixel changed), `sample.exe` (to show rejection).

**Offline fallback:** everything except the optional "official portal" links works
with the network cable unplugged. Say so, and demo it that way if the venue Wi-Fi
is bad — it is a stronger demo.

---

## Know your content limits before someone asks

Say these plainly if asked, and mention them anyway in the intro:

* Content is a **synthetic Rajasthan demo pack**, dated `2026-12-01`. Fees and
  rules are illustrative and come from public portals; they are not a guarantee.
* Only **Rajasthan** has services. The architecture is multi-state, the content
  is not.
* Vendor listings are **placeholders**, not real businesses, and none are marked
  officially verified.
* Stamp/QR verification **cannot reach any government registry** in this build.
  The app says so on the page.
* DocTrace does **not** crawl the web.

Being the first to say this is what makes the rest credible.

---

## The 10-minute run

### 0:00 — Frame it in one sentence

> "People lose money and weeks because government paperwork is scattered, and the
> tools that claim to help either guess or charge. This runs entirely on the
> citizen's own computer: services, eligibility, documents, scam checks, a
> verification page that refuses to lie, and an encrypted locker."

Point at the laptop, not the slides: **"There is no server behind this table."**

### 0:45 — The honest landing page

Open <http://127.0.0.1:8787>. The capability panel says AI off, antivirus off, OCR
off, telemetry none.

> "This panel is generated from the backend. When something isn't installed, the
> UI says so. That is the design principle for the whole app."

Switch to **हिंदी** in the header — the entire UI changes, including content
labels fetched from the API.

### 1:30 — Service finder (the everyday problem)

**Service finder → search "domicile" → open it.**

> "Steps, documents, real timeline, and — this is the part people actually need —
> the two reasons this application gets rejected, and how to fix each one."

Scroll to *Why applications get rejected*. Point at **Checked on 1 Dec 2026**.

> "Every record carries its source URL, the date a human checked it, and who
> checked it. The database refuses to store a service without all three."

### 3:00 — Eligibility, without false hope

**Schemes → Check my eligibility.** Answer only *category = SC*, press the button.

> "Every scheme lands in 'needs more information', because we won't guess an
> income or an age. A tool that says 'you are eligible' from three answers is
> lying."

Now fill age 17, income ₹1,80,000, student = yes, education = class 12, and press
again.

> "Now it says *may be eligible*, with a percentage and the exact rule that
> failed or passed. The word 'eligible' alone never appears — a department
> decides, not us."

Open the amber disclaimer box and read it aloud.

### 5:00 — A scam, caught offline

**CyberShield** → paste `http://rajasthan-gov-scheme.xyz/apply` → check.

> "Lookalike words, `.xyz`, insecure scheme, a payment request. Everything scored
> and explained. The link was never opened and nothing was fetched — the browser
> didn't touch it."

Then paste an SMS: *"Dear customer your electricity will be disconnected, share
OTP with officer 98xxxxxx"*.

> "OTP request is weighted highest. The stored preview masks the phone number —
> we keep evidence, not personal data."

**Then the important bit.** Paste a normal `https://` link and show the result:

> "It says *no indicators found*, not *safe*. We cannot prove a site is safe
> without visiting it, so we don't claim it."

### 6:30 — The verification page that refuses

**Stamp & QR check.**

> "This is the page most apps get wrong. It opens with a warning: we cannot reach
> any government registry from here, so we cannot say a stamp is genuine."

Paste a UPI collect payload (`upi://pay?pa=...&am=499`):

> "Suspicious: it is a *collect* request, so approving it takes money out. Four
> states only — verified, suspicious, failed, unavailable. This build can never
> produce 'verified', and it says why."

### 7:30 — Documents and the locker

**Documents → Consumer Complaint Notice** → fill two fields → save → export TXT.

> "The export starts with DRAFT — NOT LEGALLY VALID, added server-side so a
> modified client can't drop it. Finalizing requires ticking the acknowledgement.
> There is no status called 'executed' anywhere in the database."

**Locker** → show the item, its fingerprint, its scan badge, then lock it.

> "AES-GCM per file, keys wrapped with Argon2id from the passphrase, key only in
> memory. Lock it and the key is wiped — that's why 'unlock' is a real step and
> not theatre."

### 8:30 — Trust, provable

**Admin → Overview** → audit chain "Intact".

> "Every action is hash-chained. The database triggers reject UPDATE and DELETE on
> the audit table, so tampering shows up as a broken chain. Try it live if you
> like: `sqlite3 … 'UPDATE audit_log …'` — it errors."

**Admin → AI settings** (30 seconds):

> "Provider switch, no API-key field. A key typed into a web page can be read by
> the page. Keys live in the environment, and the browser only ever learns
> whether one exists."

### 9:30 — Close

> "23 screens, one binary, no cloud, no key needed. Every claim on screen is
> either dated content, a local computation, or an explicit 'we could not check
> this'."

---

## The 3-minute version (passing visitor)

1. **Service finder → domicile** — "steps, documents, and why it gets rejected."
2. **Schemes** with only the category answered — "it refuses to guess."
3. **CyberShield** with the phishing link — "scored offline, link never opened."
4. **Stamp & QR** — "and here it says it *cannot* verify a stamp. That's the
   point."
5. **Locker** — "encrypted on this laptop, key in memory only."

Skip admin unless they ask about security.

---

## Questions you will be asked

**"Is this AI?"**
> "Only optionally. The assistant works from a reviewed knowledge base with no
> model at all; a local Ollama model improves phrasing. Nothing about eligibility,
> verification or encryption depends on AI. If a model can't be trusted with a
> citizen's documents — and it can't — it shouldn't be on the critical path."

**"How do you stop it giving wrong legal advice?"**
> "It doesn't give advice. Templates are drafts with attestation guidance; the
> assistant explains the general position and cites the Act; guardrails catch
> 'can you notarise this' and answer with what the tool cannot do. And a legal
> reviewer signs off each template before it can be rendered — the API refuses
> unapproved ones."

**"What stops someone forging a 'verified' stamp?"**
> "Nothing in the UI can produce 'verified' — there is no code path for it without
> an official check. Today that check doesn't exist, so the page says
> 'unavailable'. When a state e-stamp API appears, it plugs in behind the same
> four states."

**"Where does the data go?"**
> "Nowhere. SQLite, encrypted blobs and logs under `~/.legalease`. No telemetry.
> A remote AI provider is the one possible exception, and it needs a key *and* an
> explicit consent flag, with a warning in the UI before you type."

**"What about DPDP?"**
> "Local-only single-user installations aren't data fiduciaries. If this is ever
> deployed for a panchayat, the deployment becomes one, and the notice, consent,
> retention and breach rules apply — that's in `docs/SECURITY.md`. The design
> keeps consent explicit and retention short so that step is possible."

**"How much of this is finished?"**
> "The frontend is built and type-checked. The backend is complete in design and
> code but was written without a Go toolchain, so it needs one compile pass on a
> machine with Go before the demo. We'd rather tell you that than show you a
> screen that silently falls back to mock data."

---

## If something breaks mid-demo

| Problem | Say this | Do this |
| --- | --- | --- |
| Backend not running | "The local server stopped; one command brings it back." | `make run`, refresh |
| Session expired | "Sessions are 24 hours; let me sign in again." | sign in, continue |
| Vault asks for a passphrase | "It's set to lock after each use; here's the demo passphrase." | type `demo-locker-1234` |
| No antivirus | "This laptop doesn't have ClamAV, so uploads are marked 'not scanned' — as designed." | show the badge |
| Hindi font looks broken | "This venue laptop lacks Devanagari fonts; the data is fine." | switch to English |
| Wi-Fi down | "Nothing here needs the internet — watch." | demo offline; it's a stronger demo |

Never fill a gap by claiming a check passed. The one sentence that recovers any
of these: **"That check didn't run, so the app says so instead of guessing."**
