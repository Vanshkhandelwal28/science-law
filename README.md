# LegalEase AI

**An AI-powered government documentation, legal assistance and cybersecurity platform for Indian citizens — starting with Rajasthan.**

> Understand government paperwork. Prepare drafts. Verify what you are being shown. Track what you applied for.
> Never pretend to be a lawyer, a notary, or an authority.

**Status:** 🏗️ **Design phase complete — no application code yet.** This repository currently contains the architecture and planning set for a college science-exhibition project intended to grow into a public platform.

---

## Read this first

| Document | What it is |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | **Start here.** System architecture, 12 explained technical decisions, module breakdown, roles, API design, security summary, local deployment, roadmap summary, glossary. |
| [`docs/diagrams/architecture.png`](docs/diagrams/architecture.png) | Poster-ready architecture diagram. |
| [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) | Column-level data model: 64 tables, ER diagrams, indexes, migrations, retention matrix, PostgreSQL portability. |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Threat model, cryptographic design, upload hardening, AI safety, DPDP/Aadhaar compliance, verification checklist. |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | 16-week plan for 3–4 developers, effort budget, cut list, exhibition script. |
| [`docs/adr/`](docs/adr/) | Ten Architecture Decision Records — why the hard-to-reverse choices were made. |

---

## What it does

| Module | For the citizen |
|---|---|
| **Government & legal services** | Find the right certificate or procedure for Rajasthan, see the real steps, fees, documents and official links — in Hindi or English, with the date each fact was verified. |
| **Scheme & eligibility finder** | Answer a few questions, see schemes you are *possibly* eligible for, why, and what to do next. Three states, never a guarantee. |
| **Legal document generator** | Produce *drafts* of affidavits, agreements, declarations and undertakings from human-reviewed templates, with attestation requirements stated plainly and a permanent DRAFT watermark. |
| **CyberShield** | Check a QR code, a suspicious URL, a fake government site, a scam SMS or an uploaded file; detect and redact Aadhaar/PAN/account numbers before you share a document. |
| **DocTrace** | Register a document, monitor the public sources you enable for copies, and get an evidence bundle plus a pre-filled misuse complaint draft if something is found. |
| **Digital citizen assistant** | An encrypted local document locker with categories, expiry reminders, application tracking and a Hindi/English voice interface. |

## What it deliberately does **not** do

- It does **not** give legal advice, represent anyone, or predict case outcomes.
- It does **not** claim any AI-generated document is legally valid. Every draft must be signed and attested as the law requires.
- It **cannot** notarise, attest, register or verify a document, stamp or signature.
- It **cannot** confirm that a stamp or vendor is genuine — directory entries are listings, not verifications.
- It **never guarantees** eligibility; results are indicative and dated.
- It **cannot** find every copy of a document on the internet. Private accounts, WhatsApp, email, paywalled and unindexed sites are out of reach, and the app says so on every result.
- It does **not** scrape government portals behind logins.

These limits are enforced in code, not just in this README: three-state eligibility values, a `legal_review_status` gate on templates, NOT NULL "limitations" fields on scan results, a hardcoded draft watermark, and a CI lint that fails on banned marketing phrases.

## Principles

1. **Privacy first** — everything runs on your own computer. Data lives in one folder (`~/.legalease/`), documents are encrypted per file with a passphrase we never store.
2. **Free and open source** — no paid APIs, no paid cloud services, no telemetry. AI is pluggable and **off by default**; when off, every feature degrades to a rule-based or template-based version.
3. **Provenance over confidence** — every fee, form, deadline and scheme rule carries a source URL and a "verified on" date that is shown to the user.
4. **Bilingual by construction** — Hindi and English are both first-class in the UI, the content model and the AI prompts.
5. **Rajasthan first, India next** — state content is versioned data in `content/`, so adding a state is a content pack, not a rewrite.

## Architecture in one image

![LegalEase AI architecture](docs/diagrams/architecture.png)

Stack: **React 18 + TypeScript + Tailwind** · **Go + Gin** (one binary, SPA embedded) · **SQLite** now, **PostgreSQL** later behind repositories · **Tesseract** OCR · **ClamAV** · **Go crypto/sha256 + AES-256-GCM + Argon2id**.

## Planned repository layout

```
cmd/            single binary + ops CLI
internal/       auth, catalog, schemes, assistant, documents, vault,
                tracking, cybershield, doctrace, scans, ai, crypto, storage
db/             migrations, sqlc queries, generated code
content/        versioned bilingual content packs (services, schemes, templates, allowlists)
web/            React SPA (compiled into the Go binary)
api/            openapi.yaml — the contract
docs/           architecture, data model, security, roadmap, ADRs
```

## Getting started

Nothing to install yet. When Phase 0 lands, it will be:

```bash
make build        # → ./bin/legalease
./bin/legalease serve
# open http://127.0.0.1:8787
```

Optional but recommended: `tesseract-ocr` + `tesseract-ocr-hin` for OCR, `clamav-daemon` for malware scanning, and a local LLM (e.g. Ollama) if you want AI features.

## Licence

Planned: **Apache-2.0** for code, **CC-BY-4.0** for the content packs. Government material is referenced by link and attributed to its source; it is not relicensed by us. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) §14 for the open questions (including licence choice) that the team must confirm before code is written.
