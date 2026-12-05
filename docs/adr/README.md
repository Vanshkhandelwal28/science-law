# Architecture Decision Records

One file per decision that is **hard to reverse** or that a future maintainer would otherwise re-litigate. Keep them short: context, decision, consequences, alternatives, and when to revisit.

| ADR | Title | Status | Area |
|---|---|---|---|
| [001](001-modular-monolith.md) | Modular monolith, single binary | Accepted | Architecture |
| [002](002-sqlite-behind-repositories.md) | SQLite now, PostgreSQL later, behind repositories | Accepted | Data |
| [003](003-sessions-not-jwt.md) | Session cookies instead of JWT | Accepted | Security |
| [004](004-envelope-encryption.md) | Envelope encryption for the vault | Accepted | Security |
| [005](005-ai-provider-abstraction.md) | Provider-independent AI, off by default | Accepted | AI |
| [006](006-content-as-data.md) | Content as versioned data with provenance | Accepted | Content |
| [007](007-canonical-upload-pipeline.md) | One canonical upload pipeline | Accepted | Security |
| [008](008-no-fetch-url-analysis.md) | URL analysis without fetching by default | Accepted | Security |
| [009](009-banned-phrase-lint.md) | Enforce honesty claims with a CI lint | Accepted | Ethics/Process |
| [010](010-local-first-data-layout.md) | Local-first data layout in `~/.legalease/` | Accepted | Operations |

## Template

```markdown
# NNN — Title in the imperative

**Date:** YYYY-MM-DD
**Status:** Proposed | Accepted | Superseded by NNN | Deprecated
**Deciders:** names

## Context
What situation forces a decision? What constraints apply?

## Decision
What we will do, precisely enough to implement.

## Consequences
Positive and negative. Be honest about the negative — that is the useful part.

## Alternatives considered
What else was on the table, and why it lost.

## Review trigger
The concrete condition under which this decision should be reopened.
```

## Rules

1. Write the ADR **when the decision is made**, not retrospectively.
2. Never edit an accepted ADR to change the decision — write a new one that supersedes it, and update the status line here.
3. Two approvals required for ADRs touching security, crypto or data handling.
4. If a decision is too small to need an ADR, it belongs in a code comment or the PR description.
