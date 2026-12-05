# 010 — Local-first data layout in `~/.legalease/`

**Date:** 5 December 2026
**Status:** Accepted
**Deciders:** A, D

## Context

The first version must run locally so the team controls privacy. That means every byte the app creates needs a predictable, documented home — one that a user can back up, inspect, move or delete without a sysadmin.

## Decision

All runtime data lives under a single directory, overridable by `LEGALEASE_HOME`:

```
~/.legalease/            (0700)
├── legalease.db          SQLite, WAL mode          (0600)
├── vault/                encrypted blobs, sharded by hash prefix
├── keys/                 kdf-salt.bin, keycheck.bin, recovery.enc, audit-head
├── quarantine/           unscanned/infected uploads, purged after 24h
├── ocr-cache/            encrypted extracted text, disposable
├── logs/                 app.jsonl (scrubbed), audit.jsonl (hash-chained)
├── backups/              *.lebackup (separately encrypted)
├── models/               optional local models
└── config.yaml           non-secret settings only
```

Rules:
1. No data in the system temp directory, no data in the repo, no writes outside this tree (except OS temp for OCR subprocess work, cleaned up).
2. `0700` on directories, `0600` on files, enforced at creation (not fixed afterwards).
3. Secrets never in `config.yaml` — env vars or OS keyring only.
4. `legalease-cli doctor` verifies permissions, disk space, WAL size and orphaned blobs.
5. `--data-dir` for portable/kiosk use, so the whole tree can live on a USB drive or a shared kiosk account.
6. "Delete all my data" = documented command that removes the tree, plus correct behaviour if the app is running (refuse, or stop cleanly first).

## Consequences

**Positive**
- Backups, migration to a new laptop, and privacy audits are trivial: one folder.
- Containerisation is straightforward (mount one volume).
- Makes the privacy claim verifiable — a judge can open the folder and see that documents are encrypted noise.
- Simplifies DPDP obligations: export = zip the tree; erasure = delete the tree.

**Negative**
- Users may accidentally delete the folder. Mitigated by the backup command, a first-run notice, and a "last backup" indicator in the UI.
- A single directory is a single failure domain (disk full, permissions changed). Mitigated by `doctor` checks and a disk-space guard in the upload path.
- On shared machines, multiple OS users each get their own tree — which is correct, but must be explained for kiosk deployments (use `--data-dir` deliberately).

## Alternatives considered

- **XDG split (`~/.config`, `~/.local/share`, `~/.cache`)** — rejected for v1: three locations confuse users and complicate backup/delete. Can be added later as a `--xdg` option.
- **Data next to the binary** — rejected: breaks on read-only install directories and makes upgrades risky.
- **Database plus cloud sync** — rejected: contradicts the privacy premise and introduces sync conflicts before we have any users.

## Review trigger

Revisit if: a hosted/multi-device mode requires syncing, or if OS packaging (Debian/Flatpak) demands XDG compliance.
