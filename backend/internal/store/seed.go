package store

import (
	"context"
	"fmt"
	"strings"

	"github.com/legalease-ai/legalease/backend/internal/contentseed"
)

// SeedContent loads the demo content pack when the database is empty.
//
// The content lives in one Go package (internal/contentseed) rather than YAML so
// the exhibition demo can run from a single binary with no extra files. When the
// content team takes over, the same structs get parsed from content/*.yaml — the
// shape is already right.
func (s *Store) SeedContent(ctx context.Context) error {
	var existing int
	if err := s.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM states`).Scan(&existing); err != nil {
		return err
	}
	if existing > 0 {
		return nil
	}

	tx, err := s.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	for _, st := range contentseed.States() {
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO states (code, name_en, name_hi, sso_url, portal_url, portal_name, verified_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`,
			st.Code, st.NameEN, st.NameHI, st.SSOURL, st.PortalURL, st.PortalName, st.VerifiedAt); err != nil {
			return fmt.Errorf("seed state %s: %w", st.Code, err)
		}
	}

	for _, sv := range contentseed.Services() {
		if err := validateSource(sv.SourceURL, sv.VerifiedAt, sv.ReviewedBy); err != nil {
			return fmt.Errorf("service %s: %w", sv.Slug, err)
		}
		id := NewID()
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO services (id, state_code, slug, name_en, name_hi, summary_en, summary_hi, category,
			   department_en, department_hi, official_url, channel, fee_summary_en, fee_summary_hi,
			   days_min, days_max, validity_months, source_url, verified_at, reviewed_by, status)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')`,
			id, sv.StateCode, sv.Slug, sv.NameEN, sv.NameHI, sv.SummaryEN, sv.SummaryHI, sv.Category,
			sv.DepartmentEN, sv.DepartmentHI, sv.OfficialURL, sv.Channel, sv.FeeEN, sv.FeeHI,
			sv.DaysMin, sv.DaysMax, sv.ValidityMonths, sv.SourceURL, sv.VerifiedAt, sv.ReviewedBy); err != nil {
			return fmt.Errorf("seed service %s: %w", sv.Slug, err)
		}
		for i, step := range sv.Steps {
			if _, err := tx.ExecContext(ctx,
				`INSERT INTO service_steps (id, service_id, step_no, title_en, title_hi, detail_en, detail_hi, tip_en, tip_hi, official_url)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				NewID(), id, i+1, step.TitleEN, step.TitleHI, step.DetailEN, step.DetailHI,
				step.TipEN, step.TipHI, step.OfficialURL); err != nil {
				return err
			}
		}
		for i, d := range sv.Documents {
			if _, err := tx.ExecContext(ctx,
				`INSERT INTO service_documents (id, service_id, name_en, name_hi, requirement, notes_en, notes_hi, sort_order)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
				NewID(), id, d.NameEN, d.NameHI, d.Requirement, d.NotesEN, d.NotesHI, i); err != nil {
				return err
			}
		}
		for _, r := range sv.Rejections {
			if _, err := tx.ExecContext(ctx,
				`INSERT INTO service_rejections (id, service_id, reason_en, reason_hi, fix_en, fix_hi)
				 VALUES (?, ?, ?, ?, ?, ?)`, NewID(), id, r.ReasonEN, r.ReasonHI, r.FixEN, r.FixHI); err != nil {
				return err
			}
		}
	}

	for _, v := range contentseed.Vendors() {
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO vendors (id, state_code, name, kind, district, address_en, address_hi, phone, hours,
			   licence_no, source_url, verified_at, officially_verified)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
			NewID(), v.StateCode, v.Name, v.Kind, v.District, v.AddressEN, v.AddressHI,
			v.Phone, v.Hours, v.LicenceNo, v.SourceURL, v.VerifiedAt); err != nil {
			return err
		}
	}

	for _, sc := range contentseed.Schemes() {
		if err := validateSource(sc.SourceURL, sc.VerifiedAt, sc.ReviewedBy); err != nil {
			return fmt.Errorf("scheme %s: %w", sc.Slug, err)
		}
		id := NewID()
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO schemes (id, slug, level, state_code, name_en, name_hi, description_en, description_hi,
			   benefit_en, benefit_hi, category, official_url, apply_url, helpline, documents_en, documents_hi,
			   source_url, verified_at, reviewed_by, status)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')`,
			id, sc.Slug, sc.Level, nullIfEmpty(sc.StateCode), sc.NameEN, sc.NameHI, sc.DescEN, sc.DescHI,
			sc.BenefitEN, sc.BenefitHI, sc.Category, sc.OfficialURL, sc.ApplyURL, sc.Helpline,
			sc.DocumentsEN, sc.DocumentsHI, sc.SourceURL, sc.VerifiedAt, sc.ReviewedBy); err != nil {
			return fmt.Errorf("seed scheme %s: %w", sc.Slug, err)
		}
		for _, r := range sc.Rules {
			if _, err := tx.ExecContext(ctx,
				`INSERT INTO scheme_rules (id, scheme_id, group_logic, field, op, value_json, label_en, label_hi, hard)
				 VALUES (?, ?, 'all', ?, ?, ?, ?, ?, ?)`,
				NewID(), id, r.Field, r.Op, r.ValueJSON, r.LabelEN, r.LabelHI, boolToInt(r.Hard)); err != nil {
				return err
			}
		}
	}

	for _, t := range contentseed.Templates() {
		id := NewID()
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO templates (id, slug, kind, title_en, title_hi, description_en, description_hi,
			   body_en, body_hi, attestation_en, attestation_hi, stamp_guidance_en, stamp_guidance_hi,
			   legal_review_status, reviewed_by, verified_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?)`,
			id, t.Slug, t.Kind, t.TitleEN, t.TitleHI, t.DescEN, t.DescHI, t.BodyEN, t.BodyHI,
			t.AttestationEN, t.AttestationHI, t.StampEN, t.StampHI, t.ReviewedBy, t.VerifiedAt); err != nil {
			return fmt.Errorf("seed template %s: %w", t.Slug, err)
		}
		for i, v := range t.Variables {
			opts := ""
			if len(v.Options) > 0 {
				opts = `["` + strings.Join(v.Options, `","`) + `"]`
			}
			if _, err := tx.ExecContext(ctx,
				`INSERT INTO template_variables (id, template_id, name, label_en, label_hi, type, required, options_json, help_en, help_hi, sort_order)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				NewID(), id, v.Name, v.LabelEN, v.LabelHI, v.Type, boolToInt(v.Required),
				nullIfEmpty(opts), v.HelpEN, v.HelpHI, i); err != nil {
				return err
			}
		}
	}

	for _, k := range contentseed.Knowledge() {
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO knowledge (id, topic, lang, title, body, source_url, law_reference, verified_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
			NewID(), k.Topic, k.Lang, k.Title, k.Body, k.SourceURL, k.LawRef, k.VerifiedAt); err != nil {
			return err
		}
	}

	for _, d := range contentseed.Allowlist() {
		if _, err := tx.ExecContext(ctx,
			`INSERT OR IGNORE INTO domain_allowlist (domain, kind, note_en, note_hi) VALUES (?, 'government', ?, ?)`,
			d.Domain, d.NoteEN, d.NoteHI); err != nil {
			return err
		}
	}

	// Mark the content version so we can tell humans when it was loaded.
	_, _ = tx.ExecContext(ctx,
		`INSERT INTO meta (key, value) VALUES ('content_version', ?)
		 ON CONFLICT(key) DO UPDATE SET value = excluded.value`, contentseed.Version)

	return tx.Commit()
}

// validateSource is the provenance gate: no source URL, no verified date, no
// reviewer means the record is not allowed into the database at all.
func validateSource(sourceURL, verifiedAt, reviewedBy string) error {
	if strings.TrimSpace(sourceURL) == "" {
		return fmt.Errorf("missing source_url (provenance is mandatory)")
	}
	if !strings.HasPrefix(sourceURL, "https://") {
		return fmt.Errorf("source_url must be https")
	}
	if len(strings.TrimSpace(verifiedAt)) < 10 {
		return fmt.Errorf("missing verified_at")
	}
	if strings.TrimSpace(reviewedBy) == "" {
		return fmt.Errorf("missing reviewed_by")
	}
	return nil
}

func nullIfEmpty(s string) any {
	if strings.TrimSpace(s) == "" {
		return nil
	}
	return s
}

func boolToInt(b bool) int {
	if b {
		return 1
	}
	return 0
}
