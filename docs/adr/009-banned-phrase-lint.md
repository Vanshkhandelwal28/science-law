# 009 — Enforce honesty claims with a CI lint

**Date:** 5 December 2026
**Status:** Accepted
**Deciders:** All

## Context

Our hard constraints are: never imply an AI document is legally valid, never claim notarisation, never claim stamp authenticity, never guarantee eligibility, never claim complete internet coverage. These are easy to state and easy to violate — in a tooltip, an error message, a marketing line, a commit made at 2 a.m. before the exhibition.

Human review does not scale to hundreds of strings in two languages.

## Decision

A CI check (`scripts/lint-copy.sh` + a Go test) that scans `web/src/i18n/*.json`, `content/**`, `docs/**` (public-facing docs), and rendered template outputs against a banned-phrase list.

Banned (English), case-insensitive, with allowed exceptions documented:

| Banned pattern | Why | Allowed alternative |
|---|---|---|
| `guaranteed`, `100% accurate`, `assured eligibility` | H4 | `likely eligible`, `indicative` |
| `legally valid`, `valid document` (about our output) | H1 | `draft`, `requires attestation` |
| `notarise`/`notarize`/`notarised` as *our* action | H2 | `must be notarised by a Notary Public` |
| `verified stamp`, `genuine stamp`, `stamp verified` | H3 | `stamp vendor listing (not verified)` |
| `find every copy`, `complete coverage`, `we scan the entire internet` | H5 | `checked N public sources; cannot check private accounts` |
| `deepfake detection`, `detects fake images` (as a capability) | Technical overclaim | `metadata and compression signals` |
| `safe` as a scan verdict | False reassurance | `no indicators found` |
| `legal advice`, `we will win`, `case outcome` | Practice-of-law boundary | `general information` |

Hindi equivalents are maintained in the same file (`content/i18n/banned_phrases_hi.txt`), including common transliterations ("गारंटी", "puri tarah surakshit", "notarij").

Also enforced structurally (not by lint):
- `eligibility_results.outcome` CHECK constraint has no `'eligible'` value
- `templates` may only generate with `legal_review_status = 'approved'`
- the DRAFT watermark is hardcoded in the renderer with a golden-file test
- `cyber_scans.limitations_*` have a minimum-length CHECK

## Consequences

**Positive**
- Honesty becomes a build property, not a virtue. A well-meaning teammate cannot ship an overclaim by accident.
- The banned list doubles as a style guide and as the answer to "how do you ensure you don't overclaim?" — a judge question we can answer with a file.
- Cheap: ~80 lines of shell plus a phrase list.

**Negative**
- False positives on legitimate uses (e.g. quoting a scam message that says "guaranteed returns"). Mitigation: inline allow-annotations (`<!-- copy-lint-allow: reason -->`) that are visible in review, plus a narrow set of quoted-content paths excluded from the scan.
- Provokes "why can't I say that?" friction. That friction is the feature.

## Alternatives considered

- **Human review only** — rejected: does not scale to two languages and dozens of screens, and reviewers get tired.
- **Runtime output filtering only** — rejected: misses static UI copy, which is where most overclaims appear.
- **LLM-based copy review** — deferred: non-deterministic, and a build that fails intermittently is a build people learn to ignore.

## Review trigger

Revisit if: false positives exceed ~5 per sprint (then narrow the patterns), or if we add languages beyond Hindi/English.
