package store

// schema is applied on every start. Every statement is idempotent
// (CREATE TABLE IF NOT EXISTS), so this doubles as the migration for v0.1.
//
// When the data model grows, move these statements into db/migrations/NNNN_*.sql
// and run them with a version table. Until then, one readable file beats
// pretending we have a migration system.
var schema = []string{
	`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,

	// ------------------------------------------------------------------ users
	`CREATE TABLE IF NOT EXISTS users (
		id            TEXT PRIMARY KEY,
		email         TEXT NOT NULL UNIQUE,
		password_hash TEXT NOT NULL,
		display_name  TEXT NOT NULL,
		locale        TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en','hi')),
		role          TEXT NOT NULL DEFAULT 'citizen'
		              CHECK (role IN ('citizen','admin','notary','vendor')),
		phone_last4   TEXT,
		created_at    TEXT NOT NULL,
		updated_at    TEXT NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)`,

	`CREATE TABLE IF NOT EXISTS sessions (
		id         TEXT PRIMARY KEY,
		user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		token_hash TEXT NOT NULL UNIQUE,
		csrf_hash  TEXT NOT NULL,
		created_at TEXT NOT NULL,
		expires_at TEXT NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,

	// ------------------------------------------------------------------ audit
	// Hash-chained and append-only: triggers below reject UPDATE and DELETE.
	`CREATE TABLE IF NOT EXISTS audit_log (
		seq         INTEGER PRIMARY KEY AUTOINCREMENT,
		id          TEXT NOT NULL UNIQUE,
		actor_id    TEXT,
		actor_role  TEXT,
		action      TEXT NOT NULL,
		outcome     TEXT NOT NULL CHECK (outcome IN ('success','denied','error')),
		resource    TEXT,
		detail_json TEXT,
		prev_hash   TEXT NOT NULL,
		entry_hash  TEXT NOT NULL,
		created_at  TEXT NOT NULL
	)`,
	`CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit_log
	 BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END`,
	`CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit_log
	 BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END`,

	// --------------------------------------------------------------- catalog
	`CREATE TABLE IF NOT EXISTS states (
		code           TEXT PRIMARY KEY,
		name_en        TEXT NOT NULL,
		name_hi        TEXT NOT NULL,
		sso_url        TEXT,
		portal_url     TEXT,
		portal_name    TEXT,
		verified_at    TEXT
	)`,
	`CREATE TABLE IF NOT EXISTS services (
		id             TEXT PRIMARY KEY,
		state_code     TEXT NOT NULL REFERENCES states(code),
		slug           TEXT NOT NULL UNIQUE,
		name_en        TEXT NOT NULL,
		name_hi        TEXT NOT NULL,
		summary_en     TEXT NOT NULL,
		summary_hi     TEXT NOT NULL,
		category       TEXT NOT NULL,
		department_en  TEXT,
		department_hi  TEXT,
		official_url   TEXT NOT NULL,
		channel        TEXT NOT NULL,
		fee_summary_en TEXT,
		fee_summary_hi TEXT,
		days_min       INTEGER,
		days_max       INTEGER,
		validity_months INTEGER,
		source_url     TEXT NOT NULL,
		verified_at    TEXT NOT NULL,
		reviewed_by    TEXT NOT NULL,
		status         TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived'))
	)`,
	`CREATE INDEX IF NOT EXISTS idx_services_state ON services(state_code, category)`,

	`CREATE TABLE IF NOT EXISTS service_steps (
		id          TEXT PRIMARY KEY,
		service_id  TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
		step_no     INTEGER NOT NULL,
		title_en    TEXT NOT NULL,
		title_hi    TEXT NOT NULL,
		detail_en   TEXT,
		detail_hi   TEXT,
		tip_en      TEXT,
		tip_hi      TEXT,
		official_url TEXT
	)`,
	`CREATE INDEX IF NOT EXISTS idx_steps_service ON service_steps(service_id, step_no)`,

	`CREATE TABLE IF NOT EXISTS service_documents (
		id         TEXT PRIMARY KEY,
		service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
		name_en    TEXT NOT NULL,
		name_hi    TEXT NOT NULL,
		requirement TEXT NOT NULL CHECK (requirement IN ('mandatory','conditional','optional')),
		notes_en   TEXT,
		notes_hi   TEXT,
		sort_order INTEGER NOT NULL DEFAULT 0
	)`,
	`CREATE INDEX IF NOT EXISTS idx_servicedocs_service ON service_documents(service_id, sort_order)`,

	`CREATE TABLE IF NOT EXISTS service_rejections (
		id         TEXT PRIMARY KEY,
		service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
		reason_en  TEXT NOT NULL,
		reason_hi  TEXT NOT NULL,
		fix_en     TEXT,
		fix_hi     TEXT
	)`,

	`CREATE TABLE IF NOT EXISTS vendors (
		id             TEXT PRIMARY KEY,
		state_code     TEXT NOT NULL REFERENCES states(code),
		name           TEXT NOT NULL,
		kind           TEXT NOT NULL CHECK (kind IN ('notary','stamp_vendor','csc','emitra_kiosk')),
		district       TEXT NOT NULL,
		address_en     TEXT,
		address_hi     TEXT,
		phone          TEXT,
		hours          TEXT,
		licence_no     TEXT,
		source_url     TEXT NOT NULL,
		verified_at    TEXT NOT NULL,
		officially_verified INTEGER NOT NULL DEFAULT 0 CHECK (officially_verified IN (0,1)),
		owner_user_id  TEXT REFERENCES users(id)
	)`,
	`CREATE INDEX IF NOT EXISTS idx_vendors_state ON vendors(state_code, district, kind)`,

	// --------------------------------------------------------------- schemes
	`CREATE TABLE IF NOT EXISTS schemes (
		id             TEXT PRIMARY KEY,
		slug           TEXT NOT NULL UNIQUE,
		level          TEXT NOT NULL CHECK (level IN ('central','state')),
		state_code     TEXT REFERENCES states(code),
		name_en        TEXT NOT NULL,
		name_hi        TEXT NOT NULL,
		description_en TEXT NOT NULL,
		description_hi TEXT NOT NULL,
		benefit_en     TEXT,
		benefit_hi     TEXT,
		category       TEXT NOT NULL,
		official_url   TEXT NOT NULL,
		apply_url      TEXT,
		helpline       TEXT,
		documents_en   TEXT,
		documents_hi   TEXT,
		source_url     TEXT NOT NULL,
		verified_at    TEXT NOT NULL,
		reviewed_by    TEXT NOT NULL,
		status         TEXT NOT NULL DEFAULT 'published'
	)`,

	`CREATE TABLE IF NOT EXISTS scheme_rules (
		id          TEXT PRIMARY KEY,
		scheme_id   TEXT NOT NULL REFERENCES schemes(id) ON DELETE CASCADE,
		group_logic TEXT NOT NULL DEFAULT 'all' CHECK (group_logic IN ('all','any','none')),
		field       TEXT NOT NULL,
		op          TEXT NOT NULL CHECK (op IN ('eq','neq','in','gte','lte','lt','gt','between','truthy','falsy')),
		value_json  TEXT NOT NULL,
		label_en    TEXT NOT NULL,
		label_hi    TEXT NOT NULL,
		hard        INTEGER NOT NULL DEFAULT 1
	)`,
	`CREATE INDEX IF NOT EXISTS idx_rules_scheme ON scheme_rules(scheme_id)`,

	`CREATE TABLE IF NOT EXISTS scheme_windows (
		id        TEXT PRIMARY KEY,
		scheme_id TEXT NOT NULL REFERENCES schemes(id) ON DELETE CASCADE,
		opens_on  TEXT,
		closes_on TEXT,
		label_en  TEXT,
		label_hi  TEXT
	)`,

	// ------------------------------------------------------------- templates
	`CREATE TABLE IF NOT EXISTS templates (
		id            TEXT PRIMARY KEY,
		slug          TEXT NOT NULL UNIQUE,
		kind          TEXT NOT NULL,
		title_en      TEXT NOT NULL,
		title_hi      TEXT NOT NULL,
		description_en TEXT NOT NULL,
		description_hi TEXT NOT NULL,
		body_en       TEXT NOT NULL,
		body_hi       TEXT NOT NULL,
		attestation_en TEXT NOT NULL,
		attestation_hi TEXT NOT NULL,
		stamp_guidance_en TEXT,
		stamp_guidance_hi TEXT,
		legal_review_status TEXT NOT NULL DEFAULT 'approved'
		              CHECK (legal_review_status IN ('draft','in_review','approved')),
		reviewed_by   TEXT NOT NULL,
		verified_at   TEXT NOT NULL
	)`,

	`CREATE TABLE IF NOT EXISTS template_variables (
		id          TEXT PRIMARY KEY,
		template_id TEXT NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
		name        TEXT NOT NULL,
		label_en    TEXT NOT NULL,
		label_hi    TEXT NOT NULL,
		type        TEXT NOT NULL CHECK (type IN ('text','date','number','textarea','enum')),
		required    INTEGER NOT NULL DEFAULT 1,
		options_json TEXT,
		help_en     TEXT,
		help_hi     TEXT,
		sort_order  INTEGER NOT NULL DEFAULT 0
	)`,
	`CREATE INDEX IF NOT EXISTS idx_tplvars_template ON template_variables(template_id, sort_order)`,

	`CREATE TABLE IF NOT EXISTS documents (
		id            TEXT PRIMARY KEY,
		owner_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		template_slug TEXT NOT NULL,
		title         TEXT NOT NULL,
		language      TEXT NOT NULL CHECK (language IN ('en','hi')),
		fields_json   TEXT NOT NULL,
		content_md    TEXT NOT NULL,
		content_hash  TEXT NOT NULL,
		version       INTEGER NOT NULL DEFAULT 1,
		status        TEXT NOT NULL DEFAULT 'draft'
		              CHECK (status IN ('draft','finalized','archived')),
		disclaimer_ack INTEGER NOT NULL DEFAULT 0,
		created_at    TEXT NOT NULL,
		updated_at    TEXT NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS idx_docs_owner ON documents(owner_id, created_at DESC)`,

	// ----------------------------------------------------------------- vault
	`CREATE TABLE IF NOT EXISTS vault_items (
		id           TEXT PRIMARY KEY,
		owner_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		title        TEXT NOT NULL,
		category     TEXT NOT NULL,
		original_name TEXT NOT NULL,
		mime         TEXT NOT NULL,
		size_bytes   INTEGER NOT NULL,
		sha256       TEXT NOT NULL,
		blob_path    TEXT NOT NULL,
		dek_wrapped  BLOB NOT NULL,
		nonce        BLOB NOT NULL,
		issued_on    TEXT,
		expires_on   TEXT,
		expiry_source TEXT CHECK (expiry_source IN ('user','suggested','none')) DEFAULT 'none',
		scan_status  TEXT NOT NULL DEFAULT 'unavailable'
		             CHECK (scan_status IN ('clean','infected','unscanned','unavailable')),
		created_at   TEXT NOT NULL,
		deleted_at   TEXT
	)`,
	`CREATE INDEX IF NOT EXISTS idx_vault_owner ON vault_items(owner_id, deleted_at)`,

	`CREATE TABLE IF NOT EXISTS integrity_records (
		id         TEXT PRIMARY KEY,
		owner_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		label      TEXT NOT NULL,
		sha256     TEXT NOT NULL,
		size_bytes INTEGER NOT NULL,
		file_name  TEXT,
		created_at TEXT NOT NULL
	)`,

	// ----------------------------------------------------------------- cyber
	`CREATE TABLE IF NOT EXISTS cyber_scans (
		id           TEXT PRIMARY KEY,
		owner_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
		scan_type    TEXT NOT NULL,
		input_preview TEXT,
		verdict      TEXT NOT NULL,
		risk_score   INTEGER NOT NULL,
		indicators_json TEXT NOT NULL,
		limitations_en TEXT NOT NULL,
		limitations_hi TEXT NOT NULL,
		engine_json  TEXT,
		created_at   TEXT NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS idx_scans_owner ON cyber_scans(owner_id, created_at DESC)`,

	`CREATE TABLE IF NOT EXISTS domain_allowlist (
		domain      TEXT PRIMARY KEY,
		kind        TEXT NOT NULL CHECK (kind IN ('government','blocked_lookalike')),
		note_en     TEXT,
		note_hi     TEXT
	)`,

	// --------------------------------------------------------------- doctrace
	`CREATE TABLE IF NOT EXISTS trace_watches (
		id           TEXT PRIMARY KEY,
		owner_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		vault_item_id TEXT REFERENCES vault_items(id) ON DELETE SET NULL,
		label        TEXT NOT NULL,
		sha256       TEXT NOT NULL,
		phash        TEXT,
		sensitivity  TEXT NOT NULL DEFAULT 'medium' CHECK (sensitivity IN ('low','medium','high')),
		status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','stopped')),
		created_at   TEXT NOT NULL,
		last_check_at TEXT
	)`,

	`CREATE TABLE IF NOT EXISTS trace_checks (
		id         TEXT PRIMARY KEY,
		watch_id   TEXT NOT NULL REFERENCES trace_watches(id) ON DELETE CASCADE,
		source_code TEXT NOT NULL,
		found      INTEGER NOT NULL DEFAULT 0,
		message_en TEXT,
		message_hi TEXT,
		checked_at TEXT NOT NULL
	)`,

	`CREATE TABLE IF NOT EXISTS misuse_reports (
		id         TEXT PRIMARY KEY,
		owner_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		watch_id   TEXT REFERENCES trace_watches(id) ON DELETE SET NULL,
		kind       TEXT NOT NULL,
		body_md    TEXT NOT NULL,
		found_url  TEXT,
		status     TEXT NOT NULL DEFAULT 'drafted'
		           CHECK (status IN ('drafted','downloaded','filed_by_user')),
		created_at TEXT NOT NULL
	)`,

	// -------------------------------------------------------------- tracking
	`CREATE TABLE IF NOT EXISTS applications (
		id           TEXT PRIMARY KEY,
		owner_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		service_slug TEXT,
		service_name TEXT NOT NULL,
		state_code   TEXT NOT NULL,
		reference_no TEXT,
		channel      TEXT,
		status       TEXT NOT NULL CHECK (status IN
		             ('submitted','under_verification','documents_required','approved','rejected','ready','collected')),
		status_source TEXT NOT NULL DEFAULT 'user_reported',
		submitted_on TEXT,
		expected_by  TEXT,
		notes        TEXT,
		created_at   TEXT NOT NULL,
		updated_at   TEXT NOT NULL
	)`,

	`CREATE TABLE IF NOT EXISTS reminders (
		id         TEXT PRIMARY KEY,
		owner_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		title      TEXT NOT NULL,
		kind       TEXT NOT NULL DEFAULT 'custom',
		due_on     TEXT NOT NULL,
		ref_type   TEXT,
		ref_id     TEXT,
		status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','snoozed','dismissed')),
		created_at TEXT NOT NULL
	)`,

	// ------------------------------------------------------- assistant + ai
	`CREATE TABLE IF NOT EXISTS knowledge (
		id          TEXT PRIMARY KEY,
		topic       TEXT NOT NULL,
		lang        TEXT NOT NULL CHECK (lang IN ('en','hi')),
		title       TEXT NOT NULL,
		body        TEXT NOT NULL,
		source_url  TEXT NOT NULL,
		law_reference TEXT,
		verified_at TEXT NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS idx_knowledge_topic ON knowledge(topic, lang)`,

	`CREATE TABLE IF NOT EXISTS chat_messages (
		id         TEXT PRIMARY KEY,
		user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		role       TEXT NOT NULL CHECK (role IN ('user','assistant')),
		content    TEXT NOT NULL,
		mode       TEXT,
		flags_json TEXT,
		created_at TEXT NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS idx_chat_user ON chat_messages(user_id, created_at DESC)`,

	`CREATE TABLE IF NOT EXISTS ai_settings (
		id             INTEGER PRIMARY KEY CHECK (id = 1),
		provider       TEXT NOT NULL DEFAULT 'none',
		model          TEXT,
		base_url       TEXT,
		api_key_enc    BLOB,
		allow_remote   INTEGER NOT NULL DEFAULT 0,
		updated_at     TEXT NOT NULL,
		updated_by     TEXT
	)`,
}
