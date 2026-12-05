# 001 — Use a modular monolith with one deployable binary

**Date:** 5 December 2026
**Status:** Accepted
**Deciders:** A (backend lead), D (security)

## Context

We are 3–4 student developers building a platform with five large modules (services, CyberShield, DocTrace, assistant, vault). The deployment target is a single laptop, with a possible later public deployment. The team has limited operational experience.

Two credible options:

1. **Microservices** — one service per module, communicating over HTTP/queue.
2. **Modular monolith** — one process, module boundaries enforced in code.

## Decision

Build a **modular monolith**: one Go binary containing all modules, with strict internal boundaries:

- `internal/<module>` may import `internal/shared`, `internal/platform`, and *interfaces* of other modules — never another module's concrete repository.
- Enforced mechanically by `depguard` in `.golangci.yml` and an import-graph test in CI.
- Cross-module calls go through small interfaces declared by the *consumer* (Go idiom: accept interfaces, return structs).

The React SPA is compiled into the same binary via `//go:embed`, so deployment is one file.

## Consequences

**Positive**
- One process to run, debug and demo; no network boundaries to misconfigure.
- Transactions can span modules (e.g. create file + vault item atomically).
- A single `go test ./...` exercises the whole system.
- Beginner-friendly: one repo, one build, one log stream.

**Negative**
- Modules can share a process memory space, so a crash in one affects all — acceptable at this scale.
- Splitting a module out later requires discipline that only exists if the boundaries are real. Hence the depguard rule; without enforcement this decision silently degrades.
- No independent scaling of e.g. OCR-heavy work. Mitigation: the scheduler already isolates CPU-heavy work into its own worker pool, which is the part we would extract first.

## Alternatives considered

- **Microservices** — rejected: 4 developers cannot afford service discovery, distributed tracing, and 5 CI pipelines. The failure mode (integration bugs across network boundaries) is exactly what students have least experience debugging.
- **A single package with no boundaries** — rejected: at ~15 000 lines it becomes unmaintainable and the "future platform" story dies.

## Review trigger

Revisit if: (a) a module needs a different runtime (e.g. ML inference), (b) the hosted deployment needs to scale OCR separately, or (c) build times exceed 2 minutes.
