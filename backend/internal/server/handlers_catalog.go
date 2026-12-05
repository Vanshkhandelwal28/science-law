package server

import (
	"database/sql"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/legalease-ai/legalease/backend/internal/httpx"
)

func (s *Server) handleListServices(c *gin.Context) {
	state := c.Query("state")
	term := strings.TrimSpace(c.Query("q"))
	category := c.Query("category")

	sqlStr := `SELECT id, slug, state_code, name_en, name_hi, summary_en, summary_hi, category,
	               COALESCE(department_en,''), COALESCE(department_hi,''), official_url, channel,
	               fee_summary_en, fee_summary_hi, COALESCE(days_min,0), COALESCE(days_max,0),
	               COALESCE(validity_months,0), verified_at
	        FROM services WHERE status = 'published'`
	args := []any{}
	if state != "" {
		sqlStr += ` AND state_code = ?`
		args = append(args, state)
	}
	if category != "" {
		sqlStr += ` AND category = ?`
		args = append(args, category)
	}
	if term != "" {
		// Bilingual search: match either language, case-insensitively.
		sqlStr += ` AND (LOWER(name_en) LIKE ? OR LOWER(name_hi) LIKE ? OR LOWER(summary_en) LIKE ? OR LOWER(summary_hi) LIKE ?)`
		like := "%" + strings.ToLower(term) + "%"
		args = append(args, like, like, like, like)
	}
	sqlStr += ` ORDER BY name_en`

	rows, err := s.Store.DB.Query(sqlStr, args...)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	defer rows.Close()

	out := []gin.H{}
	for rows.Next() {
		var (
			id, slug, stateCode, nameEN, nameHI, sumEN, sumHI, cat, deptEN, deptHI,
			url, channel, feeEN, feeHI, verified string
			daysMin, daysMax, validity             int
		)
		if err := rows.Scan(&id, &slug, &stateCode, &nameEN, &nameHI, &sumEN, &sumHI, &cat,
			&deptEN, &deptHI, &url, &channel, &feeEN, &feeHI, &daysMin, &daysMax, &validity, &verified); err != nil {
			httpx.Fail(c, httpx.ErrServer)
			return
		}
		out = append(out, gin.H{
			"id": id, "slug": slug, "state_code": stateCode,
			"name_en": nameEN, "name_hi": nameHI,
			"summary_en": sumEN, "summary_hi": sumHI,
			"category": cat, "department_en": deptEN, "department_hi": deptHI,
			"official_url": url, "channel": channel,
			"fee_summary_en": feeEN, "fee_summary_hi": feeHI,
			"days_min": daysMin, "days_max": daysMax, "validity_months": validity,
			"verified_at": verified,
		})
	}
	httpx.OK(c, gin.H{"services": out})
}

func (s *Server) handleGetService(c *gin.Context) {
	slug := c.Param("slug")
	var (
		id, stateCode, nameEN, nameHI, sumEN, sumHI, cat, deptEN, deptHI, url, channel,
		feeEN, feeHI, sourceURL, verified, reviewed string
		daysMin, daysMax, validity                    int
	)
	err := s.Store.DB.QueryRow(
		`SELECT id, state_code, name_en, name_hi, summary_en, summary_hi, category,
		        COALESCE(department_en,''), COALESCE(department_hi,''), official_url, channel,
		        COALESCE(fee_summary_en,''), COALESCE(fee_summary_hi,''),
		        COALESCE(days_min,0), COALESCE(days_max,0), COALESCE(validity_months,0),
		        source_url, verified_at, reviewed_by
		 FROM services WHERE slug = ? AND status = 'published'`, slug).
		Scan(&id, &stateCode, &nameEN, &nameHI, &sumEN, &sumHI, &cat, &deptEN, &deptHI, &url, &channel,
			&feeEN, &feeHI, &daysMin, &daysMax, &validity, &sourceURL, &verified, &reviewed)
	if err == sql.ErrNoRows {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}

	steps := []gin.H{}
	rows, err := s.Store.DB.Query(`SELECT step_no, title_en, title_hi, COALESCE(detail_en,''), COALESCE(detail_hi,''),
		COALESCE(tip_en,''), COALESCE(tip_hi,''), COALESCE(official_url,'')
		FROM service_steps WHERE service_id = ? ORDER BY step_no`, id)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var n int
			var tEN, tHI, dEN, dHI, tipEN, tipHI, stepURL string
			if err := rows.Scan(&n, &tEN, &tHI, &dEN, &dHI, &tipEN, &tipHI, &stepURL); err == nil {
				steps = append(steps, gin.H{"step_no": n, "title_en": tEN, "title_hi": tHI,
					"detail_en": dEN, "detail_hi": dHI, "tip_en": tipEN, "tip_hi": tipHI, "official_url": stepURL})
			}
		}
	}

	documents := []gin.H{}
	docRows, err := s.Store.DB.Query(`SELECT name_en, name_hi, requirement, COALESCE(notes_en,''), COALESCE(notes_hi,'')
		FROM service_documents WHERE service_id = ? ORDER BY sort_order`, id)
	if err == nil {
		defer docRows.Close()
		for docRows.Next() {
			var nEN, nHI, req, noEN, noHI string
			if err := docRows.Scan(&nEN, &nHI, &req, &noEN, &noHI); err == nil {
				documents = append(documents, gin.H{"name_en": nEN, "name_hi": nHI, "requirement": req, "notes_en": noEN, "notes_hi": noHI})
			}
		}
	}

	rejections := []gin.H{}
	rejRows, err := s.Store.DB.Query(`SELECT reason_en, reason_hi, COALESCE(fix_en,''), COALESCE(fix_hi,'')
		FROM service_rejections WHERE service_id = ?`, id)
	if err == nil {
		defer rejRows.Close()
		for rejRows.Next() {
			var rEN, rHI, fEN, fHI string
			if err := rejRows.Scan(&rEN, &rHI, &fEN, &fHI); err == nil {
				rejections = append(rejections, gin.H{"reason_en": rEN, "reason_hi": rHI, "fix_en": fEN, "fix_hi": fHI})
			}
		}
	}

	httpx.OK(c, gin.H{
		"service": gin.H{
			"id": id, "slug": slug, "state_code": stateCode,
			"name_en": nameEN, "name_hi": nameHI, "summary_en": sumEN, "summary_hi": sumHI,
			"category": cat, "department_en": deptEN, "department_hi": deptHI,
			"official_url": url, "channel": channel,
			"fee_summary_en": feeEN, "fee_summary_hi": feeHI,
			"days_min": daysMin, "days_max": daysMax, "validity_months": validity,
			"source_url": sourceURL, "verified_at": verified, "reviewed_by": reviewed,
			"steps": steps, "documents": documents, "common_rejections": rejections,
		},
	})
}

func (s *Server) handleListVendors(c *gin.Context) {
	state := c.Query("state")
	district := c.Query("district")
	kind := c.Query("kind")
	q := strings.TrimSpace(c.Query("q"))

	sqlStr := `SELECT id, name, kind, district, COALESCE(address_en,''), COALESCE(address_hi,''),
	                  COALESCE(phone,''), COALESCE(hours,''), COALESCE(licence_no,''),
	                  source_url, verified_at, officially_verified
	           FROM vendors WHERE 1=1`
	args := []any{}
	if state != "" {
		sqlStr += ` AND state_code = ?`
		args = append(args, state)
	}
	if district != "" {
		sqlStr += ` AND district = ?`
		args = append(args, district)
	}
	if kind != "" {
		sqlStr += ` AND kind = ?`
		args = append(args, kind)
	}
	if q != "" {
		sqlStr += ` AND (LOWER(name) LIKE ? OR LOWER(district) LIKE ?)`
		like := "%" + strings.ToLower(q) + "%"
		args = append(args, like, like)
	}
	sqlStr += ` ORDER BY district, name LIMIT 200`

	rows, err := s.Store.DB.Query(sqlStr, args...)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	defer rows.Close()
	out := []gin.H{}
	districts := map[string]bool{}
	for rows.Next() {
		var (
			id, name, kindV, district, addrEN, addrHI, phone, hours, licence, sourceURL, verified string
			official                                                                              int
		)
		if err := rows.Scan(&id, &name, &kindV, &district, &addrEN, &addrHI, &phone, &hours, &licence, &sourceURL, &verified, &official); err != nil {
			httpx.Fail(c, httpx.ErrServer)
			return
		}
		districts[district] = true
		out = append(out, gin.H{
			"id": id, "name": name, "kind": kindV, "district": district,
			"address_en": addrEN, "address_hi": addrHI, "phone": phone, "hours": hours,
			"licence_no": licence, "source_url": sourceURL, "verified_at": verified,
			"officially_verified": official == 1,
			// Stated on every single record, because this is the claim people
			// will try to make us responsible for.
			"verification_note_en": "Directory listing only. LegalEase has not verified this vendor with any authority. Confirm the notary's licence number yourself before paying.",
			"verification_note_hi": "यह केवल निर्देशिका प्रविष्टि है। लीगलईज़ ने किसी प्राधिकरण से इसकी पुष्टि नहीं की है। भुगतान से पहले नोटरी का लाइसेंस नंबर स्वयं जाँचें।",
		})
	}
	ds := []string{}
	for d := range districts {
		ds = append(ds, d)
	}
	httpx.OK(c, gin.H{"vendors": out, "districts": ds})
}

func (s *Server) handleAllowlist(c *gin.Context) {
	rows, err := s.Store.DB.Query(`SELECT domain, kind, COALESCE(note_en,''), COALESCE(note_hi,'') FROM domain_allowlist ORDER BY domain`)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	defer rows.Close()
	out := []gin.H{}
	for rows.Next() {
		var domain, kind, noteEN, noteHI string
		if err := rows.Scan(&domain, &kind, &noteEN, &noteHI); err == nil {
			out = append(out, gin.H{"domain": domain, "kind": kind, "note_en": noteEN, "note_hi": noteHI})
		}
	}
	httpx.OK(c, gin.H{"domains": out})
}
