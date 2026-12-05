package server

import (
	"database/sql"
	"encoding/json"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/legalease-ai/legalease/backend/internal/audit"
	"github.com/legalease-ai/legalease/backend/internal/cyber"
	"github.com/legalease-ai/legalease/backend/internal/httpx"
)

func (s *Server) handleScanQR(c *gin.Context) {
	var req struct {
		Payload string `json:"payload"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Payload) == "" {
		httpx.Fail(c, httpx.ErrBadRequest("Paste or scan a QR code first."))
		return
	}
	s.finishScan(c, cyber.AnalyzeQRPayload(req.Payload), strings.TrimSpace(req.Payload))
}

func (s *Server) handleScanURL(c *gin.Context) {
	var req struct {
		URL string `json:"url"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.URL) == "" {
		httpx.Fail(c, httpx.ErrBadRequest("Enter a link to check."))
		return
	}
	s.finishScan(c, cyber.AnalyzeURL(req.URL), req.URL)
}

func (s *Server) handleScanWebsite(c *gin.Context) {
	var req struct {
		URL string `json:"url"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.URL) == "" {
		httpx.Fail(c, httpx.ErrBadRequest("Enter a website address."))
		return
	}
	s.finishScan(c, cyber.AnalyzeWebsite(req.URL), req.URL)
}

func (s *Server) handleScanMessage(c *gin.Context) {
	var req struct {
		Text string `json:"text"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Text) == "" {
		httpx.Fail(c, httpx.ErrBadRequest("Paste the message you want to check."))
		return
	}
	// Only a redacted preview is kept; the full message is never persisted.
	preview := cyber.AnalyzeText(req.Text)
	s.finishScan(c, cyber.AnalyzeMessage(req.Text), preview.RedactedText)
}

// handleScanFile runs the honest file pipeline: hash, sniff, malware scan if
// available, and optional OCR. Missing tools are reported, never faked.
func (s *Server) handleScanFile(c *gin.Context) {
	data, name, e := readUpload(c)
	if e != nil {
		httpx.Fail(c, e)
		return
	}
	facts := cyber.InspectFile(name, c.PostForm("declared_mime"), data)
	result := cyber.AnalyzeFile(facts)

	// Malware scan.
	av := s.Scans.ScanBytes(c.Request.Context(), data)
	result.Facts["malware_scan"] = av.Status
	if av.Available {
		if av.Status == "infected" {
			result.Indicators = append(result.Indicators, cyber.Indicator{
				Code: "malware_detected", Weight: 60,
				TitleEN: "Malware detected by the local antivirus", TitleHI: "स्थानीय एंटीवायरस ने मालवेयर पाया",
				DetailEN: av.Signature, DetailHI: av.Signature,
			})
			result.RiskScore = 100
			result.Verdict = "critical"
			result.SummaryEN = "This file contains malware. Do not open it. Delete it and run a full antivirus scan."
			result.SummaryHI = "इस फ़ाइल में मालवेयर है। इसे न खोलें। हटाएँ और पूरा एंटीवायरस स्कैन चलाएँ।"
		} else {
			result.Facts["antivirus_signature"] = "checked"
		}
	} else {
		result.Unavailable = append(result.Unavailable, "antivirus")
		result.LimitationsEN += " Malware scanning is unavailable on this computer (" + av.Reason + "), so a virus would not have been detected."
		result.LimitationsHI += " इस कंप्यूटर पर मालवेयर स्कैन उपलब्ध नहीं है, इसलिए वायरस पकड़ में नहीं आएगा।"
	}

	// Optional OCR so the citizen can read text out of a scan.
	if ocrOK, _, _ := s.Scans.OCRAvailable(); ocrOK && strings.HasPrefix(facts.DetectedMime, "image/") {
		if text, err := s.Scans.OCR(c.Request.Context(), data, extFor(facts.DetectedMime)); err == nil && text != "" {
			if len(text) > 4000 {
				text = text[:4000]
			}
			result.Facts["ocr_text"] = text
			// Run identifier detection over the OCR output too.
			red := cyber.AnalyzeText(text)
			if red.Count > 0 {
				result.Indicators = append(result.Indicators, cyber.Indicator{
					Code: "personal_data_in_image", Weight: 0,
					TitleEN: "This image contains personal identifiers", TitleHI: "इस छवि में व्यक्तिगत पहचान जानकारी है",
					DetailEN: "We found " + itoa(red.Count) + " identifier(s) in the text inside the image. Use the redaction tool before sharing it.",
					DetailHI: "छवि के पाठ में " + itoa(red.Count) + " पहचान जानकारी मिली। साझा करने से पहले लाल-छिपाने वाला टूल इस्तेमाल करें।",
				})
				result.Facts["identifiers_found"] = itoa(red.Count)
			}
		}
	} else if strings.HasPrefix(facts.DetectedMime, "image/") {
		result.Unavailable = append(result.Unavailable, "ocr")
	}

	s.finishScan(c, result, facts.FileName)
}

func (s *Server) handleRedact(c *gin.Context) {
	var req struct {
		Text string `json:"text"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.Text == "" {
		httpx.Fail(c, httpx.ErrBadRequest("Paste the text you want to clean."))
		return
	}
	res := cyber.AnalyzeText(req.Text)
	if uid := c.GetString("user_id"); uid != "" {
		s.Audit.FromContext(c, audit.Entry{Action: "cyber.redact", Detail: map[string]any{"count": res.Count}})
	}
	httpx.OK(c, res)
}

// finishScan saves the scan (when signed in) and returns it with a warning about
// what was not checked.
func (s *Server) finishScan(c *gin.Context, res cyber.Result, preview string) {
	if len(preview) > 500 {
		preview = preview[:500] + "…"
	}
	indicatorsJSON, _ := json.Marshal(res.Indicators)
	id := ""
	if uid := c.GetString("user_id"); uid != "" {
		id = newID()
		_, err := s.Store.DB.Exec(
			`INSERT INTO cyber_scans (id, owner_id, scan_type, input_preview, verdict, risk_score,
			    indicators_json, limitations_en, limitations_hi, engine_json, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			id, uid, res.ScanType, preview, res.Verdict, res.RiskScore,
			string(indicatorsJSON), res.LimitationsEN, res.LimitationsHI,
			`{"analysers":"legalease-v0.1"}`, nowUTC())
		if err == nil {
			s.Audit.FromContext(c, audit.Entry{Action: "cyber.scan", Resource: id, Detail: map[string]any{"type": res.ScanType, "verdict": res.Verdict}})
		} else {
			id = ""
		}
	}
	httpx.OK(c, gin.H{"scan_id": id, "result": res})
}

func (s *Server) handleScanHistory(c *gin.Context) {
	rows, err := s.Store.DB.Query(
		`SELECT id, scan_type, COALESCE(input_preview,''), verdict, risk_score, created_at
		 FROM cyber_scans WHERE owner_id = ? ORDER BY created_at DESC LIMIT 100`, c.GetString("user_id"))
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	defer rows.Close()
	out := []gin.H{}
	for rows.Next() {
		var id, typ, preview, verdict, created string
		var score int
		if err := rows.Scan(&id, &typ, &preview, &verdict, &score, &created); err == nil {
			out = append(out, gin.H{"id": id, "scan_type": typ, "input_preview": preview,
				"verdict": verdict, "risk_score": score, "created_at": created})
		}
	}
	httpx.OK(c, gin.H{"scans": out})
}

func (s *Server) handleScanGet(c *gin.Context) {
	var (
		id, typ, preview, verdict, limEN, limHI, created string
		score                                            int
		indicatorsJSON                                   string
	)
	err := s.Store.DB.QueryRow(
		`SELECT id, scan_type, COALESCE(input_preview,''), verdict, risk_score, indicators_json,
		        limitations_en, limitations_hi, created_at
		 FROM cyber_scans WHERE id = ? AND owner_id = ?`, c.Param("id"), c.GetString("user_id")).
		Scan(&id, &typ, &preview, &verdict, &score, &indicatorsJSON, &limEN, &limHI, &created)
	if err == sql.ErrNoRows {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	var inds []cyber.Indicator
	_ = json.Unmarshal([]byte(indicatorsJSON), &inds)
	httpx.OK(c, gin.H{"scan": gin.H{
		"id": id, "scan_type": typ, "input_preview": preview, "verdict": verdict,
		"risk_score": score, "indicators": inds,
		"limitations_en": limEN, "limitations_hi": limHI, "created_at": created,
	}})
}

func (s *Server) handleScanDelete(c *gin.Context) {
	res, err := s.Store.DB.Exec(`DELETE FROM cyber_scans WHERE id = ? AND owner_id = ?`, c.Param("id"), c.GetString("user_id"))
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "cyber.scan_delete", Resource: c.Param("id")})
	httpx.OK(c, gin.H{"ok": true})
}

func extFor(mime string) string {
	switch mime {
	case "image/jpeg":
		return ".jpg"
	case "image/png":
		return ".png"
	case "image/webp":
		return ".webp"
	case "image/tiff":
		return ".tiff"
	case "application/pdf":
		return ".pdf"
	}
	return ".png"
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	digits := ""
	for n > 0 {
		digits = string(rune('0'+n%10)) + digits
		n /= 10
	}
	return digits
}
