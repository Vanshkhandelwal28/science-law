# LegalEase AI — Data Model

**Version:** 0.1 · **Date:** 5 December 2026
**Companion to:** [`ARCHITECTURE.md`](ARCHITECTURE.md) §7

This document is the column-level truth for the database. It is written to be **copy-pasteable into `db/migrations/0001_init.sql`** with minimal edits.

---

## Table of contents

1. [Conventions](#1-conventions)
2. [Domain map](#2-domain-map)
3. [ER diagrams](#3-er-diagrams)
4. [Table specifications](#4-table-specifications)
   - [4.1 Identity and access](#41-identity-and-access)
   - [4.2 Platform](#42-platform)
   - [4.3 Government content](#43-government-content)
   - [4.4 Schemes and eligibility](#44-schemes-and-eligibility)
   - [4.5 Documents and templates](#45-documents-and-templates)
   - [4.6 Files, scans, vault](#46-files-scans-vault)
   - [4.7 Application tracking](#47-application-tracking)
   - [4.8 CyberShield](#48-cybershield)
   - [4.9 DocTrace](#49-doctrace)
   - [4.10 AI knowledge and conversations](#410-ai-knowledge-and-conversations)
5. [Indexes that matter](#5-indexes-that-matter)
6. [Migration strategy](#6-migration-strategy)
7. [Data retention and deletion matrix](#7-data-retention-and-deletion-matrix)
8. [PostgreSQL portability notes](#8-postgresql-portability-notes)

---

## 1. Conventions

| Convention | Rule | Why |
|---|---|---|
| Primary keys | `id TEXT PRIMARY KEY` holding **UUID v7** | Sortable by time, safe in URLs, no integer enumeration, no SQLite autoincrement vs Postgres sequence mismatch |
| Timestamps | `created_at TEXT NOT NULL` in RFC3339 UTC (`2026-12-05T09:31:00Z`) | Human-readable in a DB browser; identical text ordering across SQLite and Postgres |
| Booleans | `INTEGER NOT NULL DEFAULT 0` with `CHECK (x IN (0,1))` | SQLite has no boolean; the check documents intent and ports cleanly |
| Money | `amount_paise INTEGER` | Never floats for currency |
| Enumerations | `TEXT` + `CHECK (col IN (...))` | Readable in the DB; a Postgres `CREATE TYPE` is a later refinement |
| JSON | `TEXT` holding JSON, validated in Go before write | SQLite JSON1 is available but we do not depend on Postgres-specific `jsonb` operators |
| Soft delete | `deleted_at TEXT NULL` + index | 30-day recovery, audit-friendly |
| Ownership | `owner_user_id TEXT NOT NULL REFERENCES users(id)` on every user-owned row | Makes the RBAC ownership check mechanical |
| Provenance | `source_url TEXT`, `verified_at TEXT`, `reviewed_by TEXT` on all content rows | The core trust mechanism |
| Case | `snake_case` columns, plural table names | Consistency |
| Bilingual | `*_en` + `*_hi` column pairs | Simpler than a translations table for content of this size, and it keeps search indexes straightforward |

**SQLite bootstrap PRAGMAs** (set once per connection):

```sql
PRAGMA journal_mode = WAL;          -- readers don't block the writer
PRAGMA foreign_keys = ON;           -- off by default in SQLite — must be set every connection
PRAGMA busy_timeout = 5000;         -- wait instead of failing on lock contention
PRAGMA synchronous = NORMAL;        -- safe with WAL, much faster than FULL
PRAGMA temp_store = MEMORY;
PRAGMA trusted_schema = OFF;
```

---

## 2. Domain map

| Domain | Table count | Owner package |
|---|---|---|
| Identity & access | 8 | `internal/auth` |
| Platform | 6 | `internal/platform`, `internal/audit` |
| Government content | 10 | `internal/catalog` |
| Schemes & eligibility | 7 | `internal/schemes` |
| Documents & templates | 6 | `internal/documents` |
| Files, scans, vault | 5 | `internal/scans`, `internal/vault` |
| Tracking | 3 | `internal/tracking` |
| CyberShield | 4 | `internal/cybershield` |
| DocTrace | 8 | `internal/doctrace` |
| AI | 7 | `internal/assistant`, `internal/ai` |

Total: **64 tables**. That number is high but each one is small and single-purpose. If you want to trim for the exhibition: drop `vendors_certifications`, `application_events`, `scam_rule_packs`, `ai_prompt_versions`, `trace_checks` (keep only matches) — but **do not** drop `audit_log`, `content_reviews`, or any provenance column.

---

## 3. ER diagrams

### 3.1 Identity + platform

```mermaid
erDiagram
    users {
        TEXT id PK
        TEXT email UK
        TEXT phone_hash
        TEXT password_hash
        TEXT display_name
        TEXT locale
        TEXT status
        TEXT created_at
        TEXT deleted_at
    }
    sessions {
        TEXT id PK
        TEXT user_id FK
        TEXT token_hash UK
        TEXT expires_at
        TEXT revoked_at
        TEXT ip_hash
        TEXT user_agent
    }
    roles { TEXT id PK  TEXT code UK  TEXT name_en  TEXT name_hi }
    permissions { TEXT id PK  TEXT code UK  TEXT description }
    role_permissions { TEXT role_id FK  TEXT permission_id FK }
    user_roles { TEXT user_id FK  TEXT role_id FK  TEXT granted_at  TEXT granted_by }
    delegations {
        TEXT id PK
        TEXT grantor_user_id FK
        TEXT grantee_user_id FK
        TEXT scope_json
        TEXT expires_at
        TEXT revoked_at
    }
    login_attempts { TEXT id PK  TEXT identifier_hash  TEXT ip_hash  INTEGER success  TEXT created_at }
    audit_log {
        INTEGER seq PK
        TEXT id UK
        TEXT actor_user_id FK
        TEXT action
        TEXT resource_type
        TEXT resource_id
        TEXT metadata_json
        TEXT prev_hash
        TEXT entry_hash
        TEXT created_at
    }
    users ||--o{ sessions : has
    users ||--o{ user_roles : has
    roles ||--o{ user_roles : granted
    roles ||--o{ role_permissions : maps
    permissions ||--o{ role_permissions : mapped
    users ||--o{ delegations : grants
    users ||--o{ delegations : receives
    users ||--o{ audit_log : acts
```

### 3.2 Content, schemes, documents

```mermaid
erDiagram
    states ||--o{ departments : has
    states ||--o{ services : offers
    states ||--o{ vendors : lists
    states ||--o{ schemes : funds
    departments ||--o{ services : issues
    departments ||--o{ schemes : administers
    document_types ||--o{ service_documents : types
    services ||--o{ service_steps : steps
    services ||--o{ service_fees : fees
    services ||--o{ service_documents : requires
    services ||--o{ applications : tracked_by
    vendors ||--o{ vendors_certifications : listed_with
    schemes ||--o{ scheme_rules : rules
    schemes ||--o{ scheme_documents : needs
    schemes ||--o{ scheme_windows : windows
    schemes ||--o{ eligibility_results : matched
    eligibility_sessions ||--o{ eligibility_answers : collects
    eligibility_sessions ||--o{ eligibility_results : yields
    templates ||--o{ template_versions : versions
    templates ||--o{ template_variables : variables
    templates ||--o{ generated_documents : instantiates
    generated_documents ||--o{ generated_document_versions : snapshots
    generated_documents ||--o{ document_exports : exports
    users ||--o{ generated_documents : creates
    users ||--o{ eligibility_sessions : runs
    content_reviews }o--|| services : reviews
```

### 3.3 Files, cyber, doctrace

```mermaid
erDiagram
    users ||--o{ files : owns
    files ||--o{ file_scans : scanned
    files ||--o{ vault_items : filed
    file_categories ||--o{ vault_items : groups
    files ||--o{ redactions : produces
    users ||--o{ cyber_scans : requests
    cyber_scans ||--o{ scan_indicators : explains
    users ||--o{ trace_watches : watches
    files ||--o{ trace_watches : source_of
    trace_watches ||--o{ trace_fingerprints : fingerprints
    trace_watches ||--o{ trace_checks : checked
    trace_checks ||--o{ trace_matches : yields
    trace_matches ||--o{ trace_evidence : proven_by
    trace_matches ||--o{ misuse_reports : reported
    users ||--o{ identity_markers : registers
    trace_checks }o--|| trace_sources : uses
```

---

## 4. Table specifications

Notation: `PK` primary key, `UK` unique, `FK` foreign key, `NN` not null, `→` references.

---

### 4.1 Identity and access

#### `users`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | TEXT | PK, NN | UUID v7 |
| email | TEXT | UK, NULL | nullable — phone-only registration is allowed |
| phone_hash | TEXT | UK, NULL | **never store the plain phone number**; HMAC-SHA256 with an app pepper |
| phone_last4 | TEXT | NULL | for display only |
| password_hash | TEXT | NN | Argon2id encoded string |
| display_name | TEXT | NN | |
| locale | TEXT | NN, `CHECK (locale IN ('en','hi'))`, default `'en'` | UI default language |
| status | TEXT | NN, `CHECK (status IN ('active','suspended','deleted'))`, default `'active'` | |
| totp_secret_enc | BLOB | NULL | AES-GCM with the app key |
| totp_enabled | INTEGER | NN default 0, `CHECK IN (0,1)` | |
| failed_logins | INTEGER | NN default 0 | reset on success |
| locked_until | TEXT | NULL | backoff escalation |
| last_login_at | TEXT | NULL | |
| created_at | TEXT | NN | |
| updated_at | TEXT | NN | |
| deleted_at | TEXT | NULL | soft delete; `purge_after` enforced by job |

Indexes: `UNIQUE(email) WHERE email IS NOT NULL`, `UNIQUE(phone_hash) WHERE phone_hash IS NOT NULL`.

#### `sessions`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | TEXT | PK, NN | |
| user_id | TEXT | FK → users(id), NN | `ON DELETE CASCADE` |
| token_hash | TEXT | UK, NN | SHA-256 of the 32-byte token; plaintext never stored |
| csrf_token_hash | TEXT | NN | |
| device_label | TEXT | NULL | "Chrome on Linux" |
| ip_hash | TEXT | NULL | hashed + peppered |
| user_agent | TEXT | NULL | truncated to 200 chars |
| created_at | TEXT | NN | |
| last_seen_at | TEXT | NN | sliding refresh |
| expires_at | TEXT | NN | absolute cap |
| revoked_at | TEXT | NULL | logout, logout-all, password change |

Index: `(user_id, expires_at)`; cleanup job deletes rows `expires_at < now - 7d`.

#### `roles`, `permissions`, `role_permissions`, `user_roles`

```sql
CREATE TABLE roles (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE
    CHECK (code IN ('citizen','facilitator','content_reviewer','security_analyst','admin')),
  name_en TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  is_system INTEGER NOT NULL DEFAULT 1 CHECK (is_system IN (0,1))
);

CREATE TABLE permissions (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,        -- e.g. 'vault:read', 'catalog:write'
  description TEXT NOT NULL
);

CREATE TABLE role_permissions (
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_roles (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES roles(id),
  granted_at TEXT NOT NULL,
  granted_by TEXT REFERENCES users(id),
  PRIMARY KEY (user_id, role_id)
);
```

#### `delegations`

Facilitator acting for a citizen. The `scope_json` is a whitelist of permission codes, e.g. `["vault:write","catalog:read"]`.

| Column | Type | Constraints |
|---|---|---|
| id | TEXT | PK |
| grantor_user_id | TEXT | FK → users(id), NN |
| grantee_user_id | TEXT | FK → users(id), NN |
| scope_json | TEXT | NN, JSON array of permission codes, validated on write |
| consent_text_version | TEXT | NN — which consent wording the grantor agreed to |
| created_at | TEXT | NN |
| expires_at | TEXT | NN, `CHECK (expires_at > created_at)`, max 7 days enforced in Go |
| revoked_at | TEXT | NULL |
| accepted_at | TEXT | NULL |

Constraint: `CHECK (grantor_user_id <> grantee_user_id)`.

#### `login_attempts`

`id, identifier_hash, ip_hash, success INTEGER, reason TEXT, created_at` — retention 30 days, used for throttling and abuse detection (never for content).

#### `audit_log` (hash-chained)

| Column | Type | Notes |
|---|---|---|
| seq | INTEGER | PK AUTOINCREMENT — the only autoincrement in the schema, deliberate: ordering must be monotonic |
| id | TEXT | UK, UUID |
| actor_user_id | TEXT | NULL for system actions |
| actor_role | TEXT | role at time of action |
| action | TEXT | `vault.download`, `document.export`, `auth.login_failed`, … |
| resource_type | TEXT | `file`, `document`, `application`, … |
| resource_id | TEXT | NULL allowed |
| outcome | TEXT | `CHECK IN ('success','denied','error')` |
| metadata_json | TEXT | scrubbed of PII; validated keys allowed (no free-form blobs) |
| prev_hash | TEXT | hash of the previous row's `entry_hash` (or `GENESIS`) |
| entry_hash | TEXT | SHA-256 over canonical JSON of the row minus `entry_hash` |
| request_id | TEXT | cross-reference to app logs |
| created_at | TEXT | |

Write path: single writer in `internal/audit` holds a mutex, reads the last `entry_hash` from an in-memory cache (rebuilt at boot), appends. A DB trigger forbids `UPDATE`/`DELETE`:

```sql
CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
```

---

### 4.2 Platform

| Table | Purpose | Key columns |
|---|---|---|
| `schema_migrations` | migration bookkeeping | `version INTEGER PK, name TEXT, applied_at TEXT, checksum TEXT` |
| `app_settings` | global config the admin edits at runtime | `key TEXT PK, value_json TEXT, updated_by, updated_at` — e.g. `strict_upload_mode`, `retention_days` |
| `user_settings` | per-user preferences | `user_id FK, key, value_json, PK(user_id,key)` — quiet hours, language, notification channels |
| `notifications` | in-app inbox | `id, user_id, kind, title_en, title_hi, body_en, body_hi, link, severity, read_at, created_at` |
| `jobs` | in-process scheduler state | `id, kind, payload_json, status ('pending','running','done','failed'), run_at, attempts, last_error, locked_until` |
| `idempotency_keys` | replay protection | `key TEXT PK, user_id, endpoint, request_hash, response_status, response_json, created_at` — 24h retention |

---

### 4.3 Government content

#### `states`

`id, code UK ('RJ','MH','UP'…), name_en, name_hi, is_active INT, sso_url, service_portal_url, service_portal_name, helpline, content_version, verified_at`

Rajasthan seed row:

```sql
INSERT INTO states (id, code, name_en, name_hi, is_active, sso_url,
                    service_portal_url, service_portal_name, content_version, verified_at)
VALUES ('st_rj_0001','RJ','Rajasthan','राजस्थान',1,
        'https://sso.rajasthan.gov.in',
        'https://emitra.rajasthan.gov.in','e-Mitra',
        '2026.12.1','2026-12-01T00:00:00Z');
```

#### `departments`

`id, state_id FK, code, name_en, name_hi, website_url, verified_at`

#### `document_types`

Canonical citizen document vocabulary — used by the vault categoriser, checklists and DocTrace markers.

`id, code UK, name_en, name_hi, category, typical_validity_months, contains_pii INT, example_number_pattern, description_en, description_hi`

Seed examples: `aadhaar`, `pan`, `jan_aadhaar`, `domicile_certificate` (mool niwas), `income_certificate`, `caste_certificate`, `ews_certificate`, `birth_certificate`, `death_certificate`, `ration_card`, `land_record` (jamabandi), `marksheet_10`, `marksheet_12`, `degree`, `bank_passbook`, `passport`, `driving_licence`, `marriage_certificate`, `disability_certificate`, `pension_order`.

#### `services`

The central content table. One row = one citizen-facing service.

| Column | Type | Notes |
|---|---|---|
| id | TEXT PK | |
| state_id | TEXT FK → states | |
| department_id | TEXT FK → departments | |
| slug | TEXT UK | `rajasthan-domicile-certificate` |
| name_en, name_hi | TEXT NN | |
| summary_en, summary_hi | TEXT NN | ≤ 240 chars, plain language |
| category | TEXT | `certificate`, `licence`, `land`, `social_welfare`, `pension`, `utility` |
| official_url | TEXT NN | must pass the government-domain allowlist at seed time |
| application_channel | TEXT | `online_sso`, `emitra_kiosk`, `offline_office`, `mixed` |
| fee_summary_en, fee_summary_hi | TEXT | human summary; exact amounts live in `service_fees` |
| processing_days_min, processing_days_max | INTEGER | |
| validity_months | INTEGER NULL | null = lifetime |
| eligibility_summary_en/_hi | TEXT | |
| common_rejections_json | TEXT | array of `{reason_en, reason_hi, fix_en, fix_hi}` — high value, rarely documented elsewhere |
| source_url | TEXT NN | where we verified it |
| verified_at | TEXT NN | |
| reviewed_by | TEXT NN | governance: real name or role |
| version | INTEGER NN | bump on material change |
| status | TEXT | `draft`, `published`, `archived` |
| created_at, updated_at | TEXT | |

#### `service_steps`

`id, service_id FK, step_no INT, title_en, title_hi, detail_en, detail_hi, channel, estimated_days, required_at_step_json, official_url, tip_en, tip_hi`
Unique `(service_id, step_no)`.

#### `service_fees`

`id, service_id FK, label_en, label_hi, amount_paise INT, is_government_fee INT, channel, effective_from TEXT, effective_to TEXT NULL, source_url, verified_at`
Money in paise; kiosk service charges stored as separate rows so we never conflate them.

#### `service_documents`

`id, service_id FK, document_type_id FK, requirement ('mandatory','conditional','optional'), condition_json NULL, notes_en, notes_hi, sort_order`

#### `vendors`

Notary / stamp vendor / CSC / e-Mitra kiosk directory.

| Column | Type | Notes |
|---|---|---|
| id | TEXT PK | |
| state_id FK, district, tehsil, address_en, address_hi | | free-text address |
| name | TEXT | as listed in the source |
| kind | TEXT | `notary`, `stamp_vendor`, `csc`, `emitra_kiosk`, `advocate` |
| phone | TEXT NULL | public business number only |
| hours_json | TEXT NULL | |
| lat, lon | REAL NULL | optional, only if a source provides them |
| source_url | TEXT NN | the directory page we transcribed |
| verified_at | TEXT NN | |
| is_officially_verified | INTEGER NN DEFAULT 0 | **hardcoded 0 unless an official API confirms it** — nothing sets this to 1 in v1 |
| licence_no | TEXT NULL | notary registration number if published |
| notes_en, notes_hi | TEXT | |

`vendors_certifications`: `id, vendor_id FK, authority, certificate_no, valid_from, valid_to, source_url, verified_at` — for entries where an official list publishes credentials.

#### `content_reviews`

The gate between "data exists" and "data is published".

`id, entity_type ('service','scheme','template','vendor','rulepack'), entity_id, entity_version, reviewer_user_id, decision ('approved','changes_requested','rejected'), comments, reviewed_at, next_review_due`

A publish action fails if there is no `approved` row for the current `entity_version`. This is what stops an unverified fee reaching a citizen.

---

### 4.4 Schemes and eligibility

#### `schemes`

| Column | Type | Notes |
|---|---|---|
| id, slug UK, level ('central','state'), state_id NULL (null for central) | | |
| department_id FK NULL | | |
| name_en, name_hi, short_name | | |
| description_en/_hi | | plain language, 3–6 sentences |
| benefit_summary_en/_hi | TEXT | what the citizen actually gets |
| category | `scholarship`, `pension`, `subsidy`, `insurance`, `housing`, `health`, `employment`, `agriculture`, `girl_child` |
| beneficiary_tags_json | array | e.g. `["student","sc","female"]` — search facets only, never used for eligibility |
| application_mode | `online`, `offline`, `both` | |
| official_url NN, application_url | | |
| helpline, email | | |
| documents_required_summary_en/_hi | | |
| income_limit_paise INT NULL | | denormalised for display + search; **authoritative value is in `scheme_rules`** |
| is_renewable INT | | |
| source_url NN, verified_at NN, reviewed_by NN, version, status | | same governance as `services` |
| valid_from, valid_to | | scheme lifetime, distinct from application windows |

#### `scheme_rules`

| Column | Type | Notes |
|---|---|---|
| id, scheme_id FK, group_key, sort_order | | |
| logic | `all`/`any`/`none` | how clauses in this group combine |
| field | TEXT | e.g. `age`, `annual_family_income_paise`, `state_code`, `education_level`, `category`, `gender`, `is_bpl`, `land_holding_hectares`, `has_bank_account`, `is_government_employee` |
| op | `eq,neq,in,not_in,lt,lte,gt,gte,between,exists` | |
| value_json | TEXT | literal or array |
| parent_rule_id | TEXT NULL | supports nesting |
| label_en, label_hi | TEXT | human explanation of the clause |
| is_hard_requirement INT | | soft rules produce warnings rather than exclusion |
| source_url, verified_at | | a rule can be verified separately from the scheme |

Validation at seed time: every `field` must exist in the profile field registry; every `op` must be supported by the field's type (no `gt` on an enum).

#### `scheme_documents`, `scheme_windows`

`scheme_documents: id, scheme_id, document_type_id, requirement, notes_en, notes_hi`
`scheme_windows: id, scheme_id, opens_on, closes_on, label_en, label_hi, source_url, verified_at`

#### `eligibility_sessions`, `eligibility_answers`, `eligibility_results`

```sql
CREATE TABLE eligibility_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),      -- NULL for guest evaluations
  state_code TEXT,
  status TEXT NOT NULL CHECK (status IN ('open','completed','abandoned')),
  answers_hash TEXT,
  engine_version TEXT NOT NULL,           -- reproducibility
  ruleset_version TEXT NOT NULL,
  created_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE TABLE eligibility_answers (
  session_id TEXT NOT NULL REFERENCES eligibility_sessions(id) ON DELETE CASCADE,
  field TEXT NOT NULL,
  value_json TEXT NOT NULL,
  answered_at TEXT NOT NULL,
  PRIMARY KEY (session_id, field)
);

CREATE TABLE eligibility_results (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES eligibility_sessions(id) ON DELETE CASCADE,
  scheme_id TEXT NOT NULL REFERENCES schemes(id),
  outcome TEXT NOT NULL
    CHECK (outcome IN ('likely_eligible','needs_more_info','likely_not_eligible')),
  score REAL NOT NULL,                 -- 0..1, ordering only, never shown as a guarantee
  matched_json TEXT NOT NULL,          -- [{rule_id, field, op, expected, actual, result}]
  missing_fields_json TEXT NOT NULL,   -- drives the "answer these 2 more questions" prompt
  explanation_en TEXT, explanation_hi TEXT,
  evaluated_at TEXT NOT NULL
);
```

Note the `outcome` CHECK constraint: `'eligible'` is not a legal value at the storage layer. The database itself refuses the dishonest answer. Cheap, effective, and a great line for the exhibition poster.

---

### 4.5 Documents and templates

#### `templates`

| Column | Type | Notes |
|---|---|---|
| id, slug UK | | `affidavit-name-change` |
| kind | `affidavit`, `agreement`, `declaration`, `undertaking`, `application`, `notice`, `power_of_attorney` |
| state_id NULL | | null = central/generic |
| language | `en`, `hi` | separate rows per language, not one row with two bodies |
| title_en/_hi, description_en/_hi | | |
| body_source | TEXT NN | template text with `{{placeholders}}` |
| engine | TEXT default `go_text_template` | allows a future different renderer |
| legal_review_status | `draft`, `in_review`, `approved`, `retired` | **only `approved` may generate** |
| legal_reviewer | TEXT NULL | |
| law_reference_json | TEXT | e.g. `{"act":"Indian Stamp Act, 1899","notes":"stamp duty varies"}` |
| attestation_json | TEXT NN | `{"required":true,"by":["notary_public"],"witnesses":2}` — drives the attestation block |
| stamp_duty_guidance_en/_hi | TEXT | guidance text, never a computed amount |
| current_version | INTEGER NN | |
| source_url, verified_at, reviewed_by, created_at, updated_at | | |

#### `template_versions`

Immutable snapshot on every edit: `id, template_id, version, body_source, variables_hash, change_note, created_by, created_at`. Rendering always references a version, so an exported PDF can be reproduced exactly.

#### `template_variables`

`id, template_id, name, label_en, label_hi, type ('text','date','number','enum','address','money_placeholder'), required INT, pattern, enum_values_json, help_en, help_hi, sort_order`

#### `generated_documents`

| Column | Type | Notes |
|---|---|---|
| id, owner_user_id FK | | |
| template_id, template_version | | reproduction |
| title | TEXT | user-editable |
| language | `en`,`hi` | |
| fields_json | TEXT NN | snapshot of user inputs |
| content_markdown | TEXT NN | rendered output |
| content_hash | TEXT NN | SHA-256 |
| status | `draft`, `finalized`, `exported`, `archived` | **no `executed` value exists in the CHECK** |
| disclaimer_ack | INTEGER NN default 0 | user must tick before finalize |
| created_at, updated_at, deleted_at | | |

`generated_document_versions`: `id, generated_document_id, version, fields_json, content_markdown, content_hash, reason ('initial','edit','regenerate'), created_at`

`document_exports`: `id, generated_document_id, format ('pdf','docx'), file_id FK, watermark_applied INT (always 1), exported_by, created_at` — every export is audited in `audit_log` too.

---

### 4.6 Files, scans, vault

#### `files` — the one table every uploaded byte passes through

| Column | Type | Notes |
|---|---|---|
| id | TEXT PK | |
| owner_user_id | TEXT FK NN | |
| original_name | TEXT | sanitised, stored for display only |
| mime_declared | TEXT | what the client claimed |
| mime_detected | TEXT | from magic bytes — **authoritative** |
| size_bytes | INTEGER | |
| sha256 | TEXT NN | exact integrity fingerprint |
| blake3 | TEXT NULL | optional fast second fingerprint |
| phash | TEXT NULL | 64-bit perceptual hash for images / page-1 rasters |
| minhash_json | TEXT NULL | text near-duplicate signature |
| blob_path | TEXT NN | relative path in the vault store |
| blob_iv | BLOB NN | AES-GCM nonce |
| wrapped_dek | BLOB NN | DEK encrypted by the KEK |
| dek_wrap_version | INTEGER NN | allows KEK rotation |
| encryption_algo | TEXT NN default `AES-256-GCM` | |
| ocr_status | `pending`,`done`,`skipped`,`failed` | |
| ocr_text_enc | BLOB NULL | extracted text, encrypted (same DEK) |
| ocr_lang | TEXT NULL | `eng`, `hin`, `eng+hin` |
| scan_status | `unscanned`,`clean`,`infected`,`error` | |
| av_signature_date | TEXT NULL | what the scanner knew at the time |
| quarantine_path | TEXT NULL | only while infected |
| created_at, deleted_at, purge_after | | |

Indexes: `(owner_user_id, created_at DESC)`, `UNIQUE(sha256, owner_user_id)` for dedupe within a user's locker (not global — a global unique index would leak "someone else has this file"), `(phash)` for near-duplicate candidate lookup.

#### `file_scans`

`id, file_id FK, scanner ('clamav','magic','ocr','heuristic'), engine_version, signature_version, verdict ('clean','infected','unscanned','error'), detail_json, duration_ms, created_at` — a full history, so you can answer "was this file scanned when you uploaded it?" months later.

#### `file_categories`

`id, code UK, name_en, name_hi, icon, sort_order, is_system`

Seed: `identity`, `certificates`, `education`, `property`, `financial`, `medical`, `legal`, `employment`, `other`.

#### `vault_items`

`id, owner_user_id, file_id FK, document_type_id FK NULL, category_id FK, title, notes, issued_on, expires_on, expiry_confidence ('high','medium','low','user_set'), tags_json, is_favourite, created_at, updated_at, deleted_at`

`expires_on` + `expiry_confidence` is the honest way to handle OCR-extracted dates: a low-confidence guess is displayed as "suggested, please confirm", never as a fact.

#### `redactions`

`id, owner_user_id, source_file_id FK, output_file_id FK, findings_json, findings_count, confidence_summary, options_json, created_at`
`findings_json` retains only masked context (`"XXXX XXXX 1234"`), never the raw sensitive value.

---

### 4.7 Application tracking

```sql
CREATE TABLE applications (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  service_id TEXT REFERENCES services(id),      -- nullable: user may track an unlisted service
  service_name_snapshot TEXT NOT NULL,          -- survives content edits
  state_code TEXT NOT NULL,
  reference_no_enc BLOB,                        -- encrypted; reference numbers are personal data
  reference_last4 TEXT,
  channel TEXT,                                 -- sso_online, emitra_kiosk, office
  status TEXT NOT NULL CHECK (status IN
    ('draft','submitted','under_verification','additional_docs_required',
     'approved','rejected','certificate_ready','collected','cancelled')),
  status_source TEXT NOT NULL CHECK (status_source IN ('user_reported','self_tracked')),
  submitted_on TEXT, expected_by TEXT, closed_on TEXT,
  fee_paid_paise INTEGER,
  notes_enc BLOB,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE application_events (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  event_at TEXT NOT NULL,
  status TEXT NOT NULL,
  note_enc BLOB,
  attachment_file_id TEXT REFERENCES files(id),
  created_at TEXT NOT NULL
);

CREATE TABLE reminders (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN
    ('application_followup','document_expiry','scheme_window','custom')),
  ref_type TEXT, ref_id TEXT,
  title_en TEXT NOT NULL, title_hi TEXT NOT NULL,
  due_at TEXT NOT NULL,
  offset_days INTEGER,
  status TEXT NOT NULL CHECK (status IN ('pending','sent','snoozed','dismissed')),
  snoozed_until TEXT, sent_at TEXT,
  created_at TEXT NOT NULL
);
```

`status_source = 'self_tracked'` is not cosmetic: the UI renders different wording ("status you entered" vs "we detected") so no one believes we are polling a government portal.

---

### 4.8 CyberShield

#### `cyber_scans`

| Column | Type | Notes |
|---|---|---|
| id, owner_user_id | | null owner = guest scan |
| scan_type | `qr`, `url`, `website`, `message`, `file`, `image_document`, `sensitive_info` | |
| input_hash | TEXT | SHA-256 of the input; the raw input is **not** stored for URL/message types beyond a short redacted preview |
| input_preview_redacted | TEXT | ≤ 500 chars, PII masked |
| source_file_id | FK NULL | for `file`/`image_document` scans |
| verdict | `no_indicators`, `low`, `medium`, `high`, `critical`, `unknown` | note: not `safe` |
| risk_score | INTEGER 0–100 | |
| indicators_json | TEXT | `[{code, weight, evidence_masked, explain_en, explain_hi}]` |
| explanation_en, explanation_hi | TEXT | plain language, generated from indicators, not prose blobs |
| recommended_actions_json | TEXT | e.g. `["do not pay","verify payee name in your UPI app","report to cybercrime.gov.in"]` |
| limitations_en, limitations_hi | TEXT | must be non-empty — a NOT NULL constraint with a length check |
| engine_versions_json | TEXT | reproducibility |
| created_at | TEXT | |

`limitations_en` having a `CHECK (length(limitations_en) > 20)` is the kind of constraint that keeps a product honest when a developer is in a hurry. Recommended.

#### `scan_indicators`

Normalised indicator dictionary so the analyst can tune weights and see false-positive rates:
`id, code UK, name_en, name_hi, scan_type, default_weight, explain_en, explain_hi, is_enabled, created_by, updated_at`

#### `domain_allowlist`

`id, domain UK, kind ('government','official_partner','blocked_lookalike'), state_code NULL, source_url, verified_at, added_by, is_enabled`
Seed: `gov.in`, `nic.in`, `rajasthan.gov.in`, `india.gov.in`, `uidai.gov.in`, `incometax.gov.in`, `passportindia.gov.in`, `cybercrime.gov.in`, `digilocker.gov.in`, `nsp.gov.in`, `scholarships.gov.in`, `epfindia.gov.in`, plus a curated list of ~80 subdomains. A `blocked_lookalike` row lets the analyst mark a confirmed phishing domain for instant high-risk scoring.

#### `scam_rule_packs`

`id, name, version UK, language ('en','hi','translit'), rules_json, is_enabled, effective_from, created_by, reviewed_by, created_at`
`rules_json` holds weighted patterns: regex, keyword sets, URL heuristics, urgency markers. Versioned so a scan result can name the exact pack used.

---

### 4.9 DocTrace

```sql
CREATE TABLE trace_sources (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,                    -- 'public_web', 'user_report', 'manual_checklist'
  name_en TEXT NOT NULL, name_hi TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('search_api','self_hosted_search','user_supplied','offline')),
  covers_private_accounts INTEGER NOT NULL DEFAULT 0,   -- always 0 for v1 adapters
  requires_opt_in INTEGER NOT NULL DEFAULT 1,
  endpoint_config_json TEXT,
  is_enabled INTEGER NOT NULL DEFAULT 0,
  limitations_en TEXT NOT NULL, limitations_hi TEXT NOT NULL,
  last_checked_at TEXT
);

CREATE TABLE trace_watches (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  file_id TEXT NOT NULL REFERENCES files(id),
  document_type_id TEXT REFERENCES document_types(id),
  sensitivity TEXT NOT NULL CHECK (sensitivity IN ('low','medium','high')),
  check_frequency TEXT NOT NULL CHECK (check_frequency IN ('manual','weekly','monthly')),
  notify_channels_json TEXT,
  status TEXT NOT NULL CHECK (status IN ('active','paused','stopped')),
  created_at TEXT NOT NULL, last_run_at TEXT, next_run_at TEXT
);

CREATE TABLE trace_fingerprints (
  id TEXT PRIMARY KEY,
  watch_id TEXT NOT NULL REFERENCES trace_watches(id) ON DELETE CASCADE,
  fp_type TEXT NOT NULL CHECK (fp_type IN ('sha256','phash','minhash','text_tokens')),
  value TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE trace_checks (
  id TEXT PRIMARY KEY,
  watch_id TEXT NOT NULL REFERENCES trace_watches(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES trace_sources(id),
  started_at TEXT NOT NULL, finished_at TEXT,
  status TEXT NOT NULL CHECK (status IN ('ok','rate_limited','failed','skipped_disabled')),
  candidates_found INTEGER NOT NULL DEFAULT 0,
  error_detail TEXT,
  query_used TEXT                           -- masked query actually sent, for auditability
);

CREATE TABLE trace_matches (
  id TEXT PRIMARY KEY,
  check_id TEXT NOT NULL REFERENCES trace_checks(id) ON DELETE CASCADE,
  watch_id TEXT NOT NULL REFERENCES trace_watches(id),
  match_type TEXT NOT NULL CHECK (match_type IN ('exact_hash','near_image','near_text','pii_exposure')),
  confidence REAL NOT NULL,                  -- 0..1
  found_url TEXT,                            -- reference only; we do not mirror content
  found_domain TEXT,
  found_title TEXT,
  similarity_score REAL,
  status TEXT NOT NULL CHECK (status IN ('new','confirmed','dismissed','reported','resolved')),
  user_note_enc BLOB,
  detected_at TEXT NOT NULL, reviewed_at TEXT
);

CREATE TABLE trace_evidence (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES trace_matches(id) ON DELETE CASCADE,
  evidence_type TEXT NOT NULL CHECK (evidence_type IN
    ('page_snapshot_text','http_headers','screenshot_file','hash_record')),
  content_ref TEXT,                          -- file_id or inline text ref
  content_hash TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  captured_by TEXT NOT NULL CHECK (captured_by IN ('system','user'))
);

CREATE TABLE misuse_reports (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  match_id TEXT REFERENCES trace_matches(id),
  report_kind TEXT NOT NULL CHECK (report_kind IN
    ('platform_abuse','cybercrime_portal','police_complaint','draft_only')),
  draft_file_id TEXT REFERENCES files(id),
  draft_markdown TEXT,
  filed_reference TEXT,                      -- user-provided, after they actually file
  status TEXT NOT NULL CHECK (status IN ('drafted','downloaded','filed_by_user','closed')),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);

CREATE TABLE identity_markers (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  marker_type TEXT NOT NULL,                 -- 'aadhaar_last4','pan_masked','name','dob','phone_hash'
  value_enc BLOB NOT NULL,
  value_hash TEXT NOT NULL,                  -- for matching without decryption
  label TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
```

`misuse_reports.status = 'filed_by_user'` matters: LegalEase never claims to have filed anything on the citizen's behalf.

---

### 4.10 AI knowledge and conversations

```sql
CREATE TABLE ai_providers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,                 -- 'null','ollama_local','openai_compatible','groq'
  name TEXT NOT NULL,
  base_url TEXT,
  model TEXT,
  is_local INTEGER NOT NULL,                 -- controls PII redaction requirement
  requires_api_key INTEGER NOT NULL,
  api_key_ref TEXT,                          -- env var NAME or keyring key, never the secret
  context_window INTEGER,
  max_output_tokens INTEGER,
  temperature REAL DEFAULT 0.2,
  is_enabled INTEGER NOT NULL DEFAULT 0,
  last_health_at TEXT, last_health_ok INTEGER,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);

CREATE TABLE ai_prompt_versions (
  id TEXT PRIMARY KEY,
  task TEXT NOT NULL,                        -- 'assistant.answer','docgen.explain','cyber.scam_classify'
  version INTEGER NOT NULL,
  system_prompt TEXT NOT NULL,
  guardrail_version TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0,
  created_by TEXT, created_at TEXT NOT NULL,
  UNIQUE (task, version)
);

CREATE TABLE ai_conversations (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT,
  locale TEXT NOT NULL CHECK (locale IN ('en','hi')),
  provider_code TEXT,
  model TEXT,
  message_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  expires_at TEXT,                           -- retention
  deleted_at TEXT
);

CREATE TABLE ai_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system')),
  content TEXT NOT NULL,
  citations_json TEXT,                       -- [{chunk_id, source_url, title, verified_at}]
  guardrail_flags_json TEXT,                 -- e.g. ["no_official_source","blocked_intent:notarise"]
  provider_code TEXT, model TEXT,
  tokens_in INTEGER, tokens_out INTEGER, latency_ms INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE knowledge_sources (
  id TEXT PRIMARY KEY,
  title_en TEXT NOT NULL, title_hi TEXT,
  publisher TEXT NOT NULL,
  source_url TEXT NOT NULL,
  doc_type TEXT,                             -- 'act','rule','faq','scheme_page','portal_help'
  state_code TEXT,
  language TEXT,
  published_on TEXT, verified_at TEXT NOT NULL,
  fetched_at TEXT, content_hash TEXT,
  licence_note TEXT,                         -- many gov docs are not openly licensed; note it
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE knowledge_chunks (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES knowledge_sources(id) ON DELETE CASCADE,
  chunk_no INTEGER NOT NULL,
  heading TEXT,
  body TEXT NOT NULL,
  tokens INTEGER,
  embedding BLOB,                            -- optional, only when a local embedding model exists
  UNIQUE (source_id, chunk_no)
);

CREATE VIRTUAL TABLE knowledge_chunks_fts USING fts5(
  heading, body, content='knowledge_chunks', content_rowid='rowid',
  tokenize='unicode61 remove_diacritics 2'
);

CREATE TABLE ai_usage_logs (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT REFERENCES users(id),
  provider_code TEXT NOT NULL, model TEXT NOT NULL,
  task TEXT NOT NULL,
  request_hash TEXT,                         -- hash of the prompt, never the prompt
  tokens_in INTEGER, tokens_out INTEGER,
  latency_ms INTEGER, status TEXT, error_code TEXT,
  created_at TEXT NOT NULL
);
```

Two things worth defending here:

1. **`request_hash`, not the prompt.** We can debug "same question asked 40 times" without storing what the citizen asked.
2. **`knowledge_sources.licence_note`.** Government documents are frequently *not* openly licensed. Storing a note prevents "we scraped a whole portal into our repo and published it" from becoming a legal problem later.

---

## 5. Indexes that matter

```sql
-- the hot paths, in order of expected load
CREATE INDEX idx_files_owner_created   ON files(owner_user_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_files_sha256          ON files(sha256);
CREATE INDEX idx_files_phash           ON files(phash) WHERE phash IS NOT NULL;
CREATE INDEX idx_vault_owner_cat       ON vault_items(owner_user_id, category_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_vault_expiry          ON vault_items(owner_user_id, expires_on) WHERE expires_on IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX idx_services_state_cat    ON services(state_id, category, status);
CREATE INDEX idx_services_slug         ON services(slug) UNIQUE;
CREATE INDEX idx_schemes_status        ON schemes(status, level, state_id);
CREATE INDEX idx_scheme_rules_scheme   ON scheme_rules(scheme_id, group_key, sort_order);
CREATE INDEX idx_trace_matches_watch   ON trace_matches(watch_id, status, detected_at DESC);
CREATE INDEX idx_trace_watches_due     ON trace_watches(next_run_at) WHERE status = 'active';
CREATE INDEX idx_reminders_due         ON reminders(due_at) WHERE status = 'pending';
CREATE INDEX idx_jobs_due              ON jobs(run_at) WHERE status = 'pending';
CREATE INDEX idx_audit_actor_time      ON audit_log(actor_user_id, created_at DESC);
CREATE INDEX idx_audit_resource        ON audit_log(resource_type, resource_id);
CREATE INDEX idx_sessions_lookup       ON sessions(token_hash) WHERE revoked_at IS NULL;
```

`knowledge_chunks_fts` is maintained by triggers on insert/update/delete of `knowledge_chunks` (standard FTS5 external-content pattern).

---

## 6. Migration strategy

**Tooling:** `goose` (or `tern`) embedded via `//go:embed migrations/*.sql`, run at startup inside a transaction, with `schema_migrations` bookkeeping and a checksum column.

**Rules**
1. **Forward-only.** No `down` migrations in production. Recovery = restore the pre-migration backup, which the server takes automatically before applying anything > `0001`.
2. **One concern per migration.** `0007_add_trace_matches.sql`, not `0007_misc_changes.sql`.
3. **Never edit an applied migration.** CI compares checksums against `main` and fails if an existing file changed.
4. **Expand → migrate → contract** for renames: add the new column, dual-write, backfill in a job, switch reads, drop the old column in a later release. Never a single destructive step.
5. **Seed data is separate from schema.** Migrations create structure; `content/` seeding is idempotent (upsert by natural key) and versioned by `content_version`.
6. **Backups before risky work.** Any migration that drops or rewrites data triggers an automatic online backup via `VACUUM INTO`.

**Numbering plan for v1**

| Migration | Contents |
|---|---|
| `0001_init_core.sql` | users, sessions, roles, permissions, settings, audit, migrations |
| `0002_content.sql` | states, departments, document_types, services + children, vendors, content_reviews |
| `0003_schemes.sql` | schemes, rules, windows, eligibility |
| `0004_documents.sql` | templates, versions, variables, generated documents, exports |
| `0005_files_vault.sql` | files, file_scans, categories, vault_items, redactions |
| `0006_tracking.sql` | applications, events, reminders, notifications |
| `0007_cyber.sql` | cyber_scans, indicators, allowlist, rule packs |
| `0008_doctrace.sql` | traces, evidence, reports, identity markers |
| `0009_ai.sql` | providers, prompts, conversations, knowledge, usage logs |
| `0010_indexes_fts.sql` | performance indexes + FTS + triggers |

Ten migrations, each small enough to review in ten minutes. That is the point.

---

## 7. Data retention and deletion matrix

| Data | Default retention | Deletable by user | Purge mechanism |
|---|---|---|---|
| Vault files | until deleted | yes (soft 30 d, then purge) | nightly purge job |
| Generated drafts | until deleted | yes | same |
| AI conversations | 90 days | yes | `expires_at` sweep |
| Cyber scans (metadata) | 180 days | yes | sweep; input content never stored |
| DocTrace matches | 1 year after resolution | yes | sweep |
| Evidence bundles | until report closed + 90 d | yes | sweep |
| Application records | until deleted | yes | purge job |
| Audit log | **kept indefinitely** | no (legal/security need) | never; documented in privacy note |
| Login attempts | 30 days | no | sweep |
| Quarantined files | 24 hours | n/a | purge job |
| Backups | 90 days rolling | yes (delete backup dir) | operator |
| Deleted-user remnants | 30 days then hard delete | n/a | purge job |

The audit log exception must be **stated in the privacy note in both languages**, because "we keep a permanent record of security actions, but never of document contents" is a sentence a citizen deserves to read.

---

## 8. PostgreSQL portability notes

Written now so the switch is a week, not a quarter.

| SQLite pattern | PostgreSQL equivalent | Action needed |
|---|---|---|
| `TEXT` timestamps RFC3339 | `TIMESTAMPTZ` | repo layer converts; keep the text format in the API layer |
| `INTEGER` 0/1 booleans | `BOOLEAN` | scan conversion in the repo layer |
| `TEXT` JSON | `JSONB` | only in `queries_pg/`; do not use `->>` in shared queries |
| `INTEGER PRIMARY KEY AUTOINCREMENT` for `audit_log.seq` | `BIGSERIAL` | separate dialect file |
| FTS5 | `tsvector` + GIN | put retrieval behind a `Searcher` interface now |
| `VACUUM INTO` backups | `pg_dump` | backup command branches on driver |
| `BLOB` | `BYTEA` | driver handles it |
| `LIKE` case-insensitivity | `ILIKE` | use a normalised lowercase shadow column instead — works on both |
| `CURRENT_TIMESTAMP` | same | fine |

The discipline that makes this real: `db/queries/*.sql` may only use the intersection, and a CI job runs the full query suite against Postgres in Docker once per week from Phase 2 onward. Testing portability continuously is what prevents "we'll fix it later" from becoming "we rewrote the data layer".
