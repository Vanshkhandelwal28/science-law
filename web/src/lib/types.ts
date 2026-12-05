// Response shapes, written to match the Go handlers in backend/internal/server.
// Keeping them here (rather than inline in pages) means a backend rename shows
// up as one type error instead of twenty silent `undefined` values.

export type Lang = 'en' | 'hi'

export type User = {
  id: string
  email: string
  display_name: string
  locale: Lang | string
  role: 'citizen' | 'admin' | 'notary' | 'vendor'
  phone_last4?: string
  created_at: string
}

export type Capability = { available: boolean; reason?: string; languages?: string[] }

export type Meta = {
  app: { name: string; version: string; env: string; demo_mode: boolean }
  capabilities: {
    ai: { enabled: boolean; provider: string; model: string; is_local: boolean; remote_requires_consent: boolean; reason: string }
    ocr: Capability
    antivirus: Capability
    speech: { stt: string; tts: string; note: string }
  }
  content: { services: number; schemes: number; templates: number; verified_to: string }
}

export type GovState = {
  code: string
  name_en: string
  name_hi: string
  sso_url: string
  portal_url: string
  portal_name: string
  verified_at: string
}

export type ServiceSummary = {
  id: string
  slug: string
  state_code: string
  name_en: string
  name_hi: string
  summary_en: string
  summary_hi: string
  category: string
  department_en: string
  department_hi: string
  official_url: string
  channel: string
  fee_summary_en: string
  fee_summary_hi: string
  days_min: number
  days_max: number
  validity_months: number
  verified_at: string
}

export type ServiceStep = {
  step_no: number
  title_en: string
  title_hi: string
  detail_en: string
  detail_hi: string
  tip_en: string
  tip_hi: string
  official_url: string
}

export type ServiceDoc = {
  name_en: string
  name_hi: string
  requirement: 'mandatory' | 'conditional' | 'optional'
  notes_en: string
  notes_hi: string
}

export type ServiceDetail = ServiceSummary & {
  steps: ServiceStep[]
  documents: ServiceDoc[]
  common_rejections: { reason_en: string; reason_hi: string; fix_en: string; fix_hi: string }[]
  source_url: string
  reviewed_by: string
}

export type Vendor = {
  id: string
  name: string
  kind: 'notary' | 'stamp_vendor' | 'csc' | 'emitra_kiosk'
  district: string
  address_en: string
  address_hi: string
  phone: string
  hours: string
  licence_no: string
  source_url: string
  verified_at: string
  officially_verified: boolean
  verification_note_en: string
  verification_note_hi: string
}

export type SchemeSummary = {
  id: string
  slug: string
  level: 'central' | 'state'
  state_code: string
  name_en: string
  name_hi: string
  description_en: string
  description_hi: string
  benefit_en: string
  benefit_hi: string
  category: string
  official_url: string
  apply_url: string
  helpline: string
  documents_en: string
  documents_hi: string
  verified_at: string
}

export type SchemeDetail = SchemeSummary & {
  source_url: string
  reviewed_by: string
  rules: { label_en: string; label_hi: string; field: string; op: string; hard: boolean }[]
}

export type RuleMatch = {
  rule_id: string
  field: string
  op: string
  expected: string
  actual: string
  result: 'true' | 'false' | 'unknown'
  label_en: string
  label_hi: string
  hard: boolean
}

export type EvalOutcome = 'likely_eligible' | 'needs_more_info' | 'likely_not_eligible'

export type EvalResult = {
  scheme_slug: string
  name_en: string
  name_hi: string
  level: string
  category: string
  official_url: string
  apply_url: string
  documents_en: string
  documents_hi: string
  verified_at: string
  outcome: EvalOutcome
  score: number
  matched: RuleMatch[]
  missing: string[]
  explanation_en: string
  explanation_hi: string
}

export type EvalResponse = {
  results: EvalResult[]
  summary: { likely_eligible: number; needs_more_info: number; likely_not_eligible: number }
  disclaimer_en: string
  disclaimer_hi: string
}

export type Profile = {
  state?: string
  age?: number
  gender?: string
  category?: string
  education_level?: string
  annual_family_income?: number
  area_type?: string
  is_bpl?: boolean
  is_student?: boolean
  is_government_employee?: boolean
  disability_percent?: number
  occupation?: string
  has_bank_account?: boolean
  land_hectares?: number
}

export type ChatCitation = { title: string; source_url: string; verified_at: string; law_reference: string }

export type ChatResponse = {
  reply: string
  mode: 'ai' | 'knowledge_base' | 'guardrail'
  provider: string
  model?: string
  is_local?: boolean
  citations: ChatCitation[]
  flags: string[]
  limitations: string
}

export type TemplateSummary = {
  slug: string
  kind: string
  title_en: string
  title_hi: string
  description_en: string
  description_hi: string
  legal_review_status: string
  reviewed_by: string
  verified_at: string
}

export type TemplateVariable = {
  name: string
  label_en: string
  label_hi: string
  type: 'text' | 'date' | 'number' | 'textarea' | 'enum'
  required: boolean
  options: string[] | null
  help_en: string
  help_hi: string
}

export type TemplateDetail = TemplateSummary & {
  body_en: string
  body_hi: string
  attestation_en: string
  attestation_hi: string
  stamp_guidance_en: string
  stamp_guidance_hi: string
  variables: TemplateVariable[]
  draft_notice_en: string
  draft_notice_hi: string
}

export type DocumentRow = {
  id: string
  template_slug: string
  title: string
  language: Lang
  status: 'draft' | 'finalized' | 'archived'
  version: number
  content_hash: string
  created_at: string
  updated_at: string
}

export type DocumentDetail = DocumentRow & {
  content_md: string
  fields: Record<string, string>
  disclaimer_ack: boolean
}

export type VaultItem = {
  id: string
  title: string
  category: string
  file_name: string
  mime: string
  size_bytes: number
  sha256: string
  issued_on?: string
  expires_on?: string
  expiry_source: string
  scan_status: 'clean' | 'infected' | 'unscanned' | 'unavailable'
  created_at: string
  days_to_expiry?: number
}

export type VaultCategory = { code: string; en: string; hi: string }

export type IntegrityRecord = {
  id: string
  label: string
  sha256: string
  size_bytes: number
  file_name: string
  created_at: string
}

export type Indicator = {
  code: string
  weight: number
  title_en: string
  title_hi: string
  detail_en?: string
  detail_hi?: string
}

export type ScanResult = {
  scan_type: string
  verdict: 'no_indicators_found' | 'low' | 'medium' | 'high' | 'critical' | 'unknown'
  risk_score: number
  indicators: Indicator[]
  summary_en: string
  summary_hi: string
  limitations_en: string
  limitations_hi: string
  facts?: Record<string, string>
  actions_en?: string[]
  actions_hi?: string[]
  unavailable?: string[]
}

export type ScanResponse = { scan_id: string; result: ScanResult }

export type ScanRow = {
  id: string
  scan_type: string
  input_preview: string
  verdict: string
  risk_score: number
  created_at: string
}

export type TraceSource = {
  code: string
  enabled: boolean
  covers_private_accounts: boolean
  name_en: string
  name_hi: string
  description_en: string
  description_hi: string
  limitations_en: string
  limitations_hi: string
}

export type Watch = {
  id: string
  vault_item_id: string
  label: string
  sha256: string
  phash: string
  sensitivity: 'low' | 'medium' | 'high'
  status: 'active' | 'paused' | 'stopped'
  created_at: string
  last_check_at: string
  sightings: number
}

export type TraceCheck = {
  id: string
  source: string
  found: boolean
  message_en: string
  message_hi: string
  checked_at: string
}

export type MisuseReport = {
  id: string
  body_md: string
  status: string
  next_steps_en: string[]
  next_steps_hi: string[]
}

export type Application = {
  id: string
  service_slug: string
  service_name: string
  state_code: string
  reference_no: string
  channel: string
  status: 'submitted' | 'under_verification' | 'documents_required' | 'approved' | 'rejected' | 'ready' | 'collected'
  status_source: string
  submitted_on: string
  expected_by: string
  notes: string
  created_at: string
  updated_at: string
}

export type Reminder = {
  id: string
  title: string
  kind: string
  due_on: string
  ref_type: string
  ref_id: string
  status: 'pending' | 'snoozed' | 'dismissed'
  created_at: string
}

export type AdminOverview = {
  counts: Record<string, number>
  audit: { chain_ok: boolean; broken_at_seq: number; entries: number }
  capabilities: {
    antivirus: Capability
    ocr: Capability
    ai: { provider: string; model: string; enabled: boolean; has_key: boolean; allow_remote: boolean; is_local: boolean }
  }
  content: { verified_to: string }
}

export type AdminUser = {
  id: string
  email: string
  display_name: string
  locale: string
  role: string
  created_at: string
}

export type AuditRow = {
  seq: number
  actor_id: string
  actor_role: string
  action: string
  outcome: string
  resource: string
  created_at: string
  entry_hash: string
}

export type AISettings = {
  settings: {
    provider: string
    model: string
    base_url: string
    allow_remote: boolean
    has_key: boolean
    enabled: boolean
    is_local: boolean
    timeout_seconds: number
  }
  providers: { code: string; name_en: string; name_hi: string; local: boolean; needs_key: boolean }[]
  note_en: string
  note_hi: string
}
