# 002 — SQLite now, PostgreSQL later, behind repositories

**Date:** 5 December 2026
**Status:** Accepted
**Deciders:** A, D

## Context

The first version must run locally on student laptops with no database server. The platform may later be hosted for many users. The data model is relational (services, schemes, rules, audits, relationships).

## Decision

1. **SQLite** (`modernc.org/sqlite`, pure Go, no CGO) for v1, in WAL mode.
2. All SQL lives in `db/queries/*.sql`; **sqlc** generates typed Go functions; those are wrapped by hand-written repository interfaces per module.
3. Handlers and domain logic never see `database/sql` — only repository interfaces.
4. Portability rules (documented in `DATA_MODEL.md` §8): no SQLite-only functions in shared queries, no `ROWID` assumptions, RFC3339 text timestamps, integer booleans with repo-layer conversion, full-text search behind a `Searcher` interface.
5. From Phase 2, CI runs the query suite against PostgreSQL weekly so drift is caught early.

## Consequences

**Positive**
- Zero-install local deployment; a single file the user can back up.
- Compile-time-checked SQL without an ORM's hidden behaviour; beginners see the real SQL.
- Migration to Postgres becomes an adapter task, not a rewrite.

**Negative**
- Two code paths eventually (`db/queries/` vs `db/queries_pg/`) — real maintenance cost, accepted knowingly.
- sqlc adds a code-generation step; `db/generated/` is committed so builds work without the tool installed.
- SQLite's single-writer model limits concurrency. Fine for one user; a bottleneck in a hosted deployment — which is precisely why Postgres is the planned successor.

## Alternatives considered

- **GORM** — rejected: hides SQL, produces surprising queries, and debugging N+1 problems is harder for a learning team.
- **PostgreSQL from day one** — rejected: breaks the "runs on any laptop in 3 commands" requirement and adds an install step for every judge and teammate.
- **Postgres-compatible embedded (e.g. embedded-postgres)** — rejected: binary bloat and platform-specific downloads.

## Review trigger

Revisit when: concurrent writers > 1, or row counts make SQLite FTS5/aggregate queries slow, or a hosted pilot begins.
