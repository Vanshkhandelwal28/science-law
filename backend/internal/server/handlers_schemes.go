package server

import (
	"database/sql"
	"encoding/json"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/legalease-ai/legalease/backend/internal/httpx"
	"github.com/legalease-ai/legalease/backend/internal/schemes"
)

func (s *Server) handleListSchemes(c *gin.Context) {
	state := c.Query("state")
	level := c.Query("level")
	q := strings.TrimSpace(c.Query("q"))
	category := c.Query("category")

	query := `SELECT id, slug, level, COALESCE(state_code,''), name_en, name_hi, description_en, description_hi,
	                 COALESCE(benefit_en,''), COALESCE(benefit_hi,''), category, official_url, COALESCE(apply_url,''),
	                 COALESCE(helpline,''), COALESCE(documents_en,''), COALESCE(documents_hi,''), verified_at
	          FROM schemes WHERE status = 'published'`
	args := []any{}
	if state != "" {
		query += ` AND (state_code = ? OR level = 'central')`
		args = append(args, state)
	}
	if level != "" {
		query += ` AND level = ?`
		args = append(args, level)
	}
	if category != "" {
		query += ` AND category = ?`
		args = append(args, category)
	}
	if q != "" {
		query += ` AND (LOWER(name_en) LIKE ? OR LOWER(name_hi) LIKE ? OR LOWER(description_en) LIKE ? OR LOWER(description_hi) LIKE ?)`
		like := "%" + strings.ToLower(q) + "%"
		args = append(args, like, like, like, like)
	}
	query += ` ORDER BY level, name_en`

	rows, err := s.Store.DB.Query(query, args...)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	defer rows.Close()
	out := []gin.H{}
	for rows.Next() {
		var (
			id, slug, lvl, stateCode, nameEN, nameHI, descEN, descHI, benEN, benHI,
			cat, url, applyURL, helpline, docsEN, docsHI, verified string
		)
		if err := rows.Scan(&id, &slug, &lvl, &stateCode, &nameEN, &nameHI, &descEN, &descHI, &benEN, &benHI,
			&cat, &url, &applyURL, &helpline, &docsEN, &docsHI, &verified); err != nil {
			httpx.Fail(c, httpx.ErrServer)
			return
		}
		out = append(out, gin.H{
			"id": id, "slug": slug, "level": lvl, "state_code": stateCode,
			"name_en": nameEN, "name_hi": nameHI, "description_en": descEN, "description_hi": descHI,
			"benefit_en": benEN, "benefit_hi": benHI, "category": cat,
			"official_url": url, "apply_url": applyURL, "helpline": helpline,
			"documents_en": docsEN, "documents_hi": docsHI, "verified_at": verified,
		})
	}
	httpx.OK(c, gin.H{"schemes": out})
}

func (s *Server) handleGetScheme(c *gin.Context) {
	slug := c.Param("slug")
	var (
		id, lvl, nameEN, nameHI, descEN, descHI, benEN, benHI, cat, url, applyURL,
		helpline, docsEN, docsHI, sourceURL, verified, reviewed string
		stateCode                                              sql.NullString
	)
	err := s.Store.DB.QueryRow(
		`SELECT id, level, name_en, name_hi, description_en, description_hi, COALESCE(benefit_en,''), COALESCE(benefit_hi,''),
		        category, official_url, COALESCE(apply_url,''), COALESCE(helpline,''),
		        COALESCE(documents_en,''), COALESCE(documents_hi,''), source_url, verified_at, reviewed_by, state_code
		 FROM schemes WHERE slug = ?`, slug).
		Scan(&id, &lvl, &nameEN, &nameHI, &descEN, &descHI, &benEN, &benHI, &cat, &url, &applyURL,
			&helpline, &docsEN, &docsHI, &sourceURL, &verified, &reviewed, &stateCode)
	if err == sql.ErrNoRows {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}

	rules := []gin.H{}
	rr, err := s.Store.DB.Query(`SELECT label_en, label_hi, field, op, hard FROM scheme_rules WHERE scheme_id = ?`, id)
	if err == nil {
		defer rr.Close()
		for rr.Next() {
			var lEN, lHI, field, op string
			var hard int
			if err := rr.Scan(&lEN, &lHI, &field, &op, &hard); err == nil {
				rules = append(rules, gin.H{"label_en": lEN, "label_hi": lHI, "field": field, "op": op, "hard": hard == 1})
			}
		}
	}

	httpx.OK(c, gin.H{"scheme": gin.H{
		"id": id, "slug": slug, "level": lvl, "state_code": stateCode.String,
		"name_en": nameEN, "name_hi": nameHI, "description_en": descEN, "description_hi": descHI,
		"benefit_en": benEN, "benefit_hi": benHI, "category": cat,
		"official_url": url, "apply_url": applyURL, "helpline": helpline,
		"documents_en": docsEN, "documents_hi": docsHI,
		"source_url": sourceURL, "verified_at": verified, "reviewed_by": reviewed,
		"rules": rules,
	}})
}

// handleEvaluate runs the three-valued rule engine over every published scheme.
func (s *Server) handleEvaluate(c *gin.Context) {
	var profile schemes.Profile
	if err := c.ShouldBindJSON(&profile); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the answers."))
		return
	}

	type schemeRow struct {
		ID, Slug, NameEN, NameHI, Level, Category, OfficialURL, ApplyURL, DocumentsEN, DocumentsHI string
		VerifiedAt                                                                                string
	}
	rows, err := s.Store.DB.Query(
		`SELECT id, slug, name_en, name_hi, level, category, official_url, COALESCE(apply_url,''),
		        COALESCE(documents_en,''), COALESCE(documents_hi,''), verified_at
		 FROM schemes WHERE status = 'published'`)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	all := []schemeRow{}
	for rows.Next() {
		var r schemeRow
		if err := rows.Scan(&r.ID, &r.Slug, &r.NameEN, &r.NameHI, &r.Level, &r.Category, &r.OfficialURL,
			&r.ApplyURL, &r.DocumentsEN, &r.DocumentsHI, &r.VerifiedAt); err == nil {
			all = append(all, r)
		}
	}
	rows.Close()

	// Load rules per scheme in one pass.
	rulesByScheme := map[string][]schemes.Rule{}
	ruleRows, err := s.Store.DB.Query(
		`SELECT scheme_id, id, field, op, value_json, label_en, label_hi, hard FROM scheme_rules ORDER BY scheme_id`)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	for ruleRows.Next() {
		var schemeID string
		var r schemes.Rule
		var hard int
		if err := ruleRows.Scan(&schemeID, &r.ID, &r.Field, &r.Op, &r.ValueJSON, &r.LabelEN, &r.LabelHI, &hard); err == nil {
			r.Hard = hard == 1
			rulesByScheme[schemeID] = append(rulesByScheme[schemeID], r)
		}
	}
	ruleRows.Close()

	results := []gin.H{}
	eligible, needsInfo, notEligible := 0, 0, 0
	for _, sc := range all {
		t, matches := schemes.Evaluate(rulesByScheme[sc.ID], "all", profile)
		outcome := schemes.Outcome(t)
		score := 0.0
		if len(matches) > 0 {
			trueCount := 0
			for _, m := range matches {
				if m.Result == "true" {
					trueCount++
				}
			}
			score = float64(trueCount) / float64(len(matches))
		} else {
			score = 1
		}
		switch outcome {
		case "likely_eligible":
			eligible++
		case "needs_more_info":
			needsInfo++
		default:
			notEligible++
		}

		// Explain in plain language: what matched, what failed, what is missing.
		explainEN, explainHI := buildExplanation(matches, outcome)
		results = append(results, gin.H{
			"scheme_slug": sc.Slug, "name_en": sc.NameEN, "name_hi": sc.NameHI,
			"level": sc.Level, "category": sc.Category,
			"official_url": sc.OfficialURL, "apply_url": sc.ApplyURL,
			"documents_en": sc.DocumentsEN, "documents_hi": sc.DocumentsHI,
			"verified_at": sc.VerifiedAt,
			"outcome":    outcome,
			"score":      score,
			"matched":    matches,
			"missing":    schemes.MissingFields(matches),
			"explanation_en": explainEN,
			"explanation_hi": explainHI,
		})
	}

	body, _ := json.Marshal(gin.H{
		"results": results,
		"summary": gin.H{"likely_eligible": eligible, "needs_more_info": needsInfo, "likely_not_eligible": notEligible},
		// The disclaimer is part of the payload, not just the UI, so any client
		// that renders this data must carry it.
		"disclaimer_en": "These results are indicative only. Eligibility is confirmed by the concerned department after you apply, never by this tool.",
		"disclaimer_hi": "ये परिणाम केवल सांकेतिक हैं। पात्रता की पुष्टि आवेदन के बाद संबंधित विभाग करता है, यह टूल नहीं।",
	})
	c.Data(200, "application/json", body)
}

func buildExplanation(matches []schemes.Match, outcome string) (string, string) {
	en := map[string]string{
		"likely_eligible":      "Every listed requirement matches the answers you gave.",
		"needs_more_info":      "Some answers are missing, so this cannot be decided yet.",
		"likely_not_eligible":  "At least one requirement is not met with the answers you gave.",
	}
	hi := map[string]string{
		"likely_eligible":     "आपके दिए उत्तरों से सभी सूचीबद्ध शर्तें मेल खाती हैं।",
		"needs_more_info":     "कुछ उत्तर छूट गए हैं, इसलिए अभी निर्णय नहीं हो सकता।",
		"likely_not_eligible": "आपके दिए उत्तरों से कम से कम एक शर्त पूरी नहीं होती।",
	}
	return en[outcome], hi[outcome]
}
