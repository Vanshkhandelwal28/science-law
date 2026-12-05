# 004 — Envelope encryption for the vault

**Date:** 5 December 2026
**Status:** Accepted
**Deciders:** A, D

## Context

Citizens will store Aadhaar copies, income certificates, land records and medical documents. A stolen laptop must not expose them. The app must also be able to serve a file to the user quickly, after an explicit unlock.

## Decision

**Envelope encryption with a passphrase-derived KEK.**

- Each file gets a fresh random 256-bit **DEK**; the blob is encrypted with **AES-256-GCM** (unique 12-byte nonce per encryption).
- The DEK is wrapped (also AES-256-GCM) by a **KEK** derived from the user's passphrase using **Argon2id** (m=64 MiB, t=3, p=2) with a 16-byte random salt stored in `keys/kdf-salt.bin`.
- The KEK exists **only in memory**, only while the vault is unlocked. `POST /vault/lock` zeroes it.
- A **recovery key** (256-bit, shown once, printable) wraps the KEK a second time, so a forgotten passphrase is recoverable without us holding anything.
- A `keycheck` blob (KEK-encrypted known plaintext) verifies the passphrase without storing it.
- Passphrase changes re-wrap DEKs (fast); DEK rotation re-encrypts blobs (background job); both tracked by `dek_wrap_version`.
- Backups use a separate passphrase → separate KEK, so a leaked backup is not decryptable with the vault passphrase.

## Consequences

**Positive**
- Disk theft yields ciphertext only; "lock the vault" is real and instant.
- Per-file keys limit blast radius: one leaked DEK exposes one file.
- KEK rotation does not require rewriting gigabytes of blobs.

**Negative**
- Losing both the passphrase and the recovery key means permanent data loss. Mitigated by mandatory recovery-key display + acknowledgement at setup, and by stating it plainly in the UI.
- Argon2id costs ~50–100 ms per unlock — acceptable, and it is the point.
- Metadata (filenames, sizes, dates, MIME types) remains visible unless full-disk encryption is used. Documented in the privacy note; FDE is recommended in the install guide.

## Alternatives considered

- **No encryption (rely on OS file permissions)** — rejected: any process running as the user can read the files; a stolen disk exposes everything.
- **SQLCipher for the whole DB** — rejected for v1: the key must be present whenever the app runs, so it only protects against offline theft (which FDE already covers) while adding a CGO build dependency. Per-file encryption gives a stronger, more granular guarantee and enables "lock" without stopping the app.
- **OS keyring only** — rejected as the default: keyring access is available to any process running as that user, which is exactly the malware threat. Offered as an opt-in convenience mode with a visible warning.
- **A single app-wide data key** — rejected: one leak exposes every document.

## Review trigger

Revisit if: we add multi-device sync (then key exchange and conflict handling are needed), or a hosted deployment (server-side keys need their own threat model and KMS story).
