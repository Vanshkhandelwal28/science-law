# 006 — Content as versioned data with provenance

**Date:** 5 December 2026
**Status:** Accepted
**Deciders:** B (owner), A

## Context

The platform's value is that a fee, a document list, a processing time or an income limit is **correct and dated**. Government rules change. Some of the team are not Go or React developers, and after the exhibition the project may be maintained by students who did not write it.

Two options: encode content in Go/TS (fast to write, terrible to maintain) or keep it as structured data (more upfront design, far better in the long run).

## Decision

All factual content lives in **versioned YAML under `content/`**, validated at load, seeded idempotently into SQLite, with mandatory provenance fields.

```yaml
# content/services/rajasthan/domicile-certificate.yaml  (excerpt)
slug: rajasthan-domicile-certificate
name_en: Domicile Certificate (Mool Niwas Praman Patra)
name_hi: मूल निवास प्रमाण पत्र
official_url: https://emitra.rajasthan.gov.in
application_channel: mixed
fee_summary_en: "₹30 government fee when applying online yourself; kiosk service charge extra"
fees:
  - { label_en: "Government fee (online)", amount_paise: 3000, is_government_fee: true, channel: online_sso }
processing_days_min: 7
processing_days_max: 15
validity_months: 60
source_url: https://emitra.rajasthan.gov.in/...
verified_at: 2026-12-01
reviewed_by: "content-owner: B"
steps: [...]
```

Rules:
1. `source_url`, `verified_at`, `reviewed_by` are **required** on every content record. A missing field fails validation with a clear message and blocks seeding.
2. `content_reviews` is the publish gate: a record with `status = published` must have an `approved` review row for its current version.
3. Content packs are per-state (`content/services/<state>/`), so adding a state is a folder plus a review, not a code change.
4. `verified_at` is displayed in the UI on every card. Staleness is visible, never hidden.
5. Templates live in `content/templates/` as markdown with a typed variable schema, and require `legal_review_status = approved`.

## Consequences

**Positive**
- Non-developers (a law student, an NGO volunteer) can own and correct content via pull request.
- Every fact is dated, sourced and diffable; "when did we last check this?" has a one-command answer.
- Adding states is a content task, matching the "expand to all India" requirement.
- Bad content fails the build instead of reaching a citizen.

**Negative**
- Upfront schema design takes ~2 days before anything visible ships.
- YAML typos are a real failure mode — mitigated by strict validation with line numbers and a JSON Schema in the editor.
- Duplication between the YAML and SQLite requires an idempotent, versioned seeder (upsert by natural key) that must be maintained.

## Alternatives considered

- **Content in Go constants** — rejected: unmaintainable, unreviewable by non-developers, and invisible provenance.
- **Content in a CMS/admin UI only** — rejected for v1: harder to review in PRs, and we want the content in git as a public good (CC-BY).
- **Scraping government portals** — rejected: ToS violations, breakage, and no human verification of accuracy.

## Review trigger

Revisit if: content volume exceeds what PR review can handle (then a moderated web CMS with the same provenance fields), or if official APIs publish machine-readable fee/service data we can consume directly.
