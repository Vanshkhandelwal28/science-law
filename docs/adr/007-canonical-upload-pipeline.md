# 007 — One canonical upload pipeline

**Date:** 5 December 2026
**Status:** Accepted
**Deciders:** D (owner), A

## Context

Four modules accept files (vault storage, DocTrace sources, CyberShield file scans, misuse-report attachments). If each implements its own validation, we get four inconsistent security postures and four places to fix a bug found the night before the exhibition.

## Decision

**All uploads pass through `scans.Ingest(ctx, ownerID, reader, opts)`.** No handler writes to the filesystem directly.

Pipeline (fixed order):

1. size cap (25 MB; 10 MB for QR/message inputs)
2. stream to `quarantine/` with a random name, `0600`
3. detect MIME from magic bytes — the client's declared type is recorded but never trusted
4. extension/MIME allowlist check → `415` on mismatch
5. reject macro-enabled Office formats; strip PDF JavaScript, launch actions, embedded files
6. ClamAV `INSTREAM` (if available) → infected files quarantined 24 h and never stored
7. image: check dimensions **before** decode, cap at 50 MP, decode + re-encode (destroys polyglots, strips GPS EXIF by default)
8. PDF: page cap (100), per-page timeout, text extraction limits
9. OCR in a temp dir with a 60 s timeout and `eng`/`hin` only
10. SHA-256 + pHash + MinHash over the **normalised** bytes
11. encrypt (envelope), write blob, insert `files` + `file_scans` rows
12. delete temp file (or keep in quarantine on infection)

Enforcement: `storage.Write` is only reachable from `internal/scans` (package-private constructor pattern), asserted by an import-graph test in CI.

## Consequences

**Positive**
- One policy, one audit trail, one place to patch a vulnerability.
- Re-encoding means a returned file is always something our decoder understood — appended payloads and polyglots are destroyed.
- Every stored file has a complete scan history (`file_scans`), so we can answer "was this scanned, with which signatures, when?".

**Negative**
- Re-encoding changes bytes, so the stored SHA-256 is of the normalised file, not the user's original. Mitigated by recording both (`files` row keeps the original filename and both hashes where needed) — and documented, because a user comparing hashes with their original file would otherwise be confused.
- A single gate is a single point of failure; test coverage for it must be the highest in the codebase (dedicated fuzz + fixture suite).
- Slightly slower uploads (decode/re-encode) — acceptable at 25 MB.

## Alternatives considered

- **Per-module validation** — rejected: inconsistency is guaranteed, and the weakest module becomes the attack surface.
- **Trust `Content-Type`** — rejected: trivially spoofed.
- **Store originals untouched for fidelity** — rejected for the default path; an opt-in "keep original bytes" mode for legal evidence is a possible later feature, with its own warning.

## Review trigger

Revisit if: we need byte-exact preservation for court evidence (then: store encrypted original alongside the normalised copy, clearly labelled), or if upload latency becomes a UX problem.
