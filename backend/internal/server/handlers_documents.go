package server

import (
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/legalease-ai/legalease/backend/internal/audit"
	"github.com/legalease-ai/legalease/backend/internal/httpx"
)

func (s *Server) handleListTemplates(c *gin.Context) {
	rows, err := s.Store.DB.Query(
		`SELECT slug, kind, title_en, title_hi, description_en, description_hi, legal_review_status, reviewed_by, verified_at
		 FROM templates WHERE legal_review_status = 'approved' ORDER BY kind, slug`)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	defer rows.Close()
	out := []gin.H{}
	for rows.Next() {
		var slug, kind, tEN, tHI, dEN, dHI, status, reviewed, verified string
		if err := rows.Scan(&slug, &kind, &tEN, &tHI, &dEN, &dHI, &status, &reviewed, &verified); err == nil {
			out = append(out, gin.H{
				"slug": slug, "kind": kind, "title_en": tEN, "title_hi": tHI,
				"description_en": dEN, "description_hi": dHI,
				"legal_review_status": status, "reviewed_by": reviewed, "verified_at": verified,
			})
		}
	}
	httpx.OK(c, gin.H{"templates": out})
}

func (s *Server) handleGetTemplate(c *gin.Context) {
	slug := c.Param("slug")
	var (
		id, kind, tEN, tHI, dEN, dHI, bodyEN, bodyHI, attEN, attHI, stampEN, stampHI, status, reviewed, verified string
	)
	err := s.Store.DB.QueryRow(
		`SELECT id, kind, title_en, title_hi, description_en, description_hi, body_en, body_hi,
		        attestation_en, attestation_hi, COALESCE(stamp_guidance_en,''), COALESCE(stamp_guidance_hi,''),
		        legal_review_status, reviewed_by, verified_at
		 FROM templates WHERE slug = ?`, slug).
		Scan(&id, &kind, &tEN, &tHI, &dEN, &dHI, &bodyEN, &bodyHI, &attEN, &attHI, &stampEN, &stampHI, &status, &reviewed, &verified)
	if err == sql.ErrNoRows {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}

	vars := []gin.H{}
	rows, err := s.Store.DB.Query(
		`SELECT name, label_en, label_hi, type, required, COALESCE(options_json,''), COALESCE(help_en,''), COALESCE(help_hi,'')
		 FROM template_variables WHERE template_id = ? ORDER BY sort_order`, id)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var name, lEN, lHI, typ, options, helpEN, helpHI string
			var required int
			if err := rows.Scan(&name, &lEN, &lHI, &typ, &required, &options, &helpEN, &helpHI); err == nil {
				var opts []string
				if options != "" {
					_ = json.Unmarshal([]byte(options), &opts)
				}
				vars = append(vars, gin.H{
					"name": name, "label_en": lEN, "label_hi": lHI, "type": typ,
					"required": required == 1, "options": opts, "help_en": helpEN, "help_hi": helpHI,
				})
			}
		}
	}

	httpx.OK(c, gin.H{"template": gin.H{
		"slug": slug, "kind": kind, "title_en": tEN, "title_hi": tHI,
		"description_en": dEN, "description_hi": dHI, "body_en": bodyEN, "body_hi": bodyHI,
		"attestation_en": attEN, "attestation_hi": attHI,
		"stamp_guidance_en": stampEN, "stamp_guidance_hi": stampHI,
		"legal_review_status": status, "reviewed_by": reviewed, "verified_at": verified,
		"variables": vars,
		"draft_notice_en": "This is a DRAFT prepared with AI assistance. It is not legally valid until it is printed on the required stamp paper, signed by the parties and attested by the officer named below.",
		"draft_notice_hi": "यह AI सहायता से तैयार एक ड्राफ्ट है। जब तक आवश्यक स्टांप पेपर पर छपाई, पक्षकारों के हस्ताक्षर और नीचे बताए अधिकारी का सत्यापन न हो, यह कानूनी रूप से मान्य नहीं है।",
	}})
}

func (s *Server) handleListDocuments(c *gin.Context) {
	uid := c.GetString("user_id")
	rows, err := s.Store.DB.Query(
		`SELECT id, template_slug, title, language, status, version, content_hash, created_at, updated_at
		 FROM documents WHERE owner_id = ? ORDER BY created_at DESC`, uid)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	defer rows.Close()
	out := []gin.H{}
	for rows.Next() {
		var id, slug, title, lang, status, hash, created, updated string
		var version int
		if err := rows.Scan(&id, &slug, &title, &lang, &status, &version, &hash, &created, &updated); err == nil {
			out = append(out, gin.H{"id": id, "template_slug": slug, "title": title, "language": lang,
				"status": status, "version": version, "content_hash": hash, "created_at": created, "updated_at": updated})
		}
	}
	httpx.OK(c, gin.H{"documents": out})
}

type createDocRequest struct {
	TemplateSlug string            `json:"template_slug"`
	Fields       map[string]string `json:"fields"`
	Language     string            `json:"language"`
	Title        string            `json:"title"`
}

func (s *Server) handleCreateDocument(c *gin.Context) {
	uid := c.GetString("user_id")
	var req createDocRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the form."))
		return
	}
	if req.Language != "hi" {
		req.Language = "en"
	}

	rendered, title, e := s.renderTemplate(c, req.TemplateSlug, req.Fields, req.Language, req.Title)
	if e != nil {
		httpx.Fail(c, e)
		return
	}

	sum := sha256.Sum256([]byte(rendered))
	hash := hex.EncodeToString(sum[:])
	fieldsJSON, _ := json.Marshal(req.Fields)
	id := newID()
	now := nowUTC()
	_, err := s.Store.DB.Exec(
		`INSERT INTO documents (id, owner_id, template_slug, title, language, fields_json, content_md, content_hash,
		    version, status, disclaimer_ack, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'draft', 0, ?, ?)`,
		id, uid, req.TemplateSlug, title, req.Language, string(fieldsJSON), rendered, hash, now, now)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "document.create", Resource: id})
	httpx.Created(c, gin.H{"id": id, "title": title, "content_md": rendered, "content_hash": hash, "status": "draft", "version": 1})
}

func (s *Server) handleGetDocument(c *gin.Context) {
	uid := c.GetString("user_id")
	var (
		id, slug, title, lang, content, hash, status, created, updated string
		version                                                       int
		fieldsJSON                                                    string
		ack                                                           int
	)
	err := s.Store.DB.QueryRow(
		`SELECT id, template_slug, title, language, content_md, content_hash, status, version, fields_json, disclaimer_ack, created_at, updated_at
		 FROM documents WHERE id = ? AND owner_id = ?`, c.Param("id"), uid).
		Scan(&id, &slug, &title, &lang, &content, &hash, &status, &version, &fieldsJSON, &ack, &created, &updated)
	if err == sql.ErrNoRows {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	fields := map[string]string{}
	_ = json.Unmarshal([]byte(fieldsJSON), &fields)
	httpx.OK(c, gin.H{"document": gin.H{
		"id": id, "template_slug": slug, "title": title, "language": lang,
		"content_md": content, "content_hash": hash, "status": status, "version": version,
		"fields": fields, "disclaimer_ack": ack == 1,
		"created_at": created, "updated_at": updated,
	}})
}

func (s *Server) handleUpdateDocument(c *gin.Context) {
	uid := c.GetString("user_id")
	var req createDocRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the form."))
		return
	}
	if req.Language != "hi" {
		req.Language = "en"
	}
	rendered, title, e := s.renderTemplate(c, req.TemplateSlug, req.Fields, req.Language, req.Title)
	if e != nil {
		httpx.Fail(c, e)
		return
	}
	sum := sha256.Sum256([]byte(rendered))
	hash := hex.EncodeToString(sum[:])
	fieldsJSON, _ := json.Marshal(req.Fields)

	res, err := s.Store.DB.Exec(
		`UPDATE documents SET template_slug = ?, title = ?, language = ?, fields_json = ?, content_md = ?,
		        content_hash = ?, version = version + 1, status = 'draft', disclaimer_ack = 0, updated_at = ?
		 WHERE id = ? AND owner_id = ? AND status <> 'archived'`,
		req.TemplateSlug, title, req.Language, string(fieldsJSON), rendered, hash, nowUTC(), c.Param("id"), uid)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "document.update", Resource: c.Param("id")})
	httpx.OK(c, gin.H{"id": c.Param("id"), "title": title, "content_md": rendered, "content_hash": hash, "status": "draft"})
}

func (s *Server) handleDeleteDocument(c *gin.Context) {
	uid := c.GetString("user_id")
	res, err := s.Store.DB.Exec(`DELETE FROM documents WHERE id = ? AND owner_id = ?`, c.Param("id"), uid)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "document.delete", Resource: c.Param("id")})
	httpx.OK(c, gin.H{"ok": true})
}

// handleFinalizeDocument records the user's acknowledgement. Finalizing does
// NOT make the document legally valid — the status vocabulary has no such word.
func (s *Server) handleFinalizeDocument(c *gin.Context) {
	uid := c.GetString("user_id")
	var req struct {
		Acknowledged bool `json:"acknowledged"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the request."))
		return
	}
	if !req.Acknowledged {
		httpx.Fail(c, httpx.E(400, "ACK_REQUIRED",
			"Please confirm that you understand this is a draft that still needs printing, signing and attestation.",
			"कृपया पुष्टि करें कि यह ड्राफ्ट है जिसे अभी छपाई, हस्ताक्षर और सत्यापन चाहिए।"))
		return
	}
	res, err := s.Store.DB.Exec(
		`UPDATE documents SET status = 'finalized', disclaimer_ack = 1, updated_at = ? WHERE id = ? AND owner_id = ?`,
		nowUTC(), c.Param("id"), uid)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "document.finalize", Resource: c.Param("id")})
	httpx.OK(c, gin.H{"id": c.Param("id"), "status": "finalized"})
}

// handleExportDocument streams a plain-text or HTML rendering. The watermark and
// the attestation block are added here, server-side, so they cannot be skipped
// by a modified client.
func (s *Server) handleExportDocument(c *gin.Context) {
	uid := c.GetString("user_id")
	var (
		title, lang, content string
		slug                 string
	)
	err := s.Store.DB.QueryRow(
		`SELECT title, language, content_md, template_slug FROM documents WHERE id = ? AND owner_id = ?`,
		c.Param("id"), uid).Scan(&title, &lang, &content, &slug)
	if err == sql.ErrNoRows {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}

	// Fetch the attestation requirements for this template.
	var attEN, attHI, stampEN, stampHI string
	_ = s.Store.DB.QueryRow(
		`SELECT attestation_en, attestation_hi, COALESCE(stamp_guidance_en,''), COALESCE(stamp_guidance_hi,'')
		 FROM templates WHERE slug = ?`, slug).Scan(&attEN, &attHI, &stampEN, &stampHI)

	att, attLabel, stamp, stampLabel, water, foot := attEN, "Attestation required", stampEN, "Stamp paper", "", ""
	if lang == "hi" {
		att, attLabel, stamp, stampLabel = attHI, "आवश्यक सत्यापन", stampHI, "स्टांप पेपर"
		water = "DRAFT — यह कानूनी रूप से मान्य नहीं है"
		foot = "यह ड्राफ्ट AI सहायता से तैयार किया गया है। कानूनी रूप से मान्य होने के लिए आवश्यक स्टांप पेपर, हस्ताक्षर और सत्यापन आवश्यक है। " +
			"लीगलईज़ किसी दस्तावेज़ को प्रमाणित, नोटरी या सत्यापित नहीं करता।"
	} else {
		water = "DRAFT — NOT LEGALLY VALID"
		foot = "This is a draft prepared with AI assistance. It is not legally valid until printed on the required stamp paper, " +
			"signed by the parties and attested by the competent officer. LegalEase does not certify, notarise or verify any document."
	}

	var body string
	if stamp != "" {
		body = fmt.Sprintf("*** %s ***\n\n%s\n\n%s\n\n---\n%s: %s\n%s: %s\n---\n\n%s\n",
			water, title, content, stampLabel, stamp, attLabel, att, foot)
	} else {
		body = fmt.Sprintf("*** %s ***\n\n%s\n\n%s\n\n---\n%s: %s\n---\n\n%s\n",
			water, title, content, attLabel, att, foot)
	}

	s.Audit.FromContext(c, audit.Entry{Action: "document.export", Resource: c.Param("id")})

	safeName := strings.Map(func(r rune) rune {
		if r == '/' || r == '\\' || r == '"' || r < 32 {
			return '-'
		}
		return r
	}, title)

	if c.Query("format") == "html" {
		html := "<!doctype html><meta charset=\"utf-8\"><title>" + escapeHTML(title) + "</title>" +
			"<style>body{font-family:Georgia,serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#111;line-height:1.7}" +
			".watermark{border:2px solid #b91c1c;color:#b91c1c;padding:.6rem 1rem;font-weight:700;letter-spacing:.06em;margin-bottom:1.5rem}" +
			".meta{border-left:4px solid #b45309;background:#fffbeb;padding:.75rem 1rem;margin-top:2rem;font-size:.9rem}" +
			"footer{margin-top:2rem;border-top:1px solid #ccc;padding-top:1rem;font-size:.8rem;color:#555}" +
			"@media print{.watermark{border-color:#b91c1c}}</style>" +
			"<div class=\"watermark\">" + escapeHTML(water) + "</div><h1>" + escapeHTML(title) + "</h1>" +
			markdownToHTML(content) +
			"<div class=\"meta\"><strong>" + escapeHTML(attLabel) + ":</strong> " + escapeHTML(att) +
			func() string {
				if stamp == "" {
					return ""
				}
				return "<br><strong>" + escapeHTML(stampLabel) + ":</strong> " + escapeHTML(stamp)
			}() + "</div><footer>" + escapeHTML(foot) + "</footer>"
		c.Header("Content-Disposition", `attachment; filename="`+safeName+`.html"`)
		c.Data(200, "text/html; charset=utf-8", []byte(html))
		return
	}

	c.Header("Content-Disposition", `attachment; filename="`+safeName+`.txt"`)
	c.Data(200, "text/plain; charset=utf-8", []byte(body))
}

// renderTemplate validates required fields and substitutes them into the body.
//
// Missing required fields are a hard error (not a silently blank line), because
// a blank line in an affidavit is how people get their documents rejected.
func (s *Server) renderTemplate(c *gin.Context, slug string, fields map[string]string, language, titleOverride string) (string, string, *httpx.Error) {
	var (
		bodyEN, bodyHI, titleEN, titleHI, status string
		tplID                                    string
	)
	err := s.Store.DB.QueryRow(
		`SELECT id, body_en, body_hi, title_en, title_hi, legal_review_status FROM templates WHERE slug = ?`, slug).
		Scan(&tplID, &bodyEN, &bodyHI, &titleEN, &titleHI, &status)
	if err == sql.ErrNoRows {
		return "", "", httpx.ErrNotFound
	}
	if err != nil {
		return "", "", httpx.ErrServer
	}
	if status != "approved" {
		return "", "", httpx.E(403, "TEMPLATE_NOT_APPROVED",
			"This template has not been reviewed by a legal reviewer yet, so it cannot be used.",
			"यह टेम्पलेट अभी कानूनी समीक्षक से स्वीकृत नहीं है, इसलिए उपयोग नहीं किया जा सकता।")
	}

	// Required-field validation comes from the database, not from the client.
	rows, err := s.Store.DB.Query(
		`SELECT name, label_en, label_hi, required FROM template_variables WHERE template_id = ?`, tplID)
	if err != nil {
		return "", "", httpx.ErrServer
	}
	missing := []string{}
	for rows.Next() {
		var name, lEN, lHI string
		var required int
		if err := rows.Scan(&name, &lEN, &lHI, &required); err == nil {
			if required == 1 && strings.TrimSpace(fields[name]) == "" {
				if language == "hi" {
					missing = append(missing, lHI)
				} else {
					missing = append(missing, lEN)
				}
			}
		}
	}
	rows.Close()
	if len(missing) > 0 {
		return "", "", httpx.ErrBadRequest("Please fill: " + strings.Join(missing, ", ") + " / कृपया भरें: " + strings.Join(missing, ", "))
	}

	body := bodyEN
	title := titleEN
	if language == "hi" {
		body, title = bodyHI, titleHI
	}
	if strings.TrimSpace(titleOverride) != "" {
		title = titleOverride
	}

	rendered := body
	for k, v := range fields {
		rendered = strings.ReplaceAll(rendered, "{{"+k+"}}", strings.TrimSpace(v))
	}
	// Any placeholder left over is shown as a visible gap rather than a blank,
	// so the citizen can see what still needs filling.
	leftover := regexp.MustCompile(`\{\{[a-z0-9_]+\}\}`)
	rendered = leftover.ReplaceAllString(rendered, "________________")
	return rendered, title, nil
}

func escapeHTML(s string) string {
	r := strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;")
	return r.Replace(s)
}

// markdownToHTML is deliberately tiny: paragraphs, bold, italics and line breaks.
// The output is escaped first, so a template can never inject markup.
func markdownToHTML(md string) string {
	esc := escapeHTML(md)
	lines := strings.Split(esc, "\n")
	var b strings.Builder
	for _, line := range lines {
		t := strings.TrimSpace(line)
		switch {
		case t == "":
			continue
		case strings.HasPrefix(t, "## "):
			b.WriteString("<h2>" + strings.TrimPrefix(t, "## ") + "</h2>")
		case strings.HasPrefix(t, "# "):
			b.WriteString("<h2>" + strings.TrimPrefix(t, "# ") + "</h2>")
		case strings.HasPrefix(t, "- "):
			b.WriteString("<p>• " + strings.TrimPrefix(t, "- ") + "</p>")
		default:
			b.WriteString("<p>" + t + "</p>")
		}
	}
	out := b.String()
	out = strings.ReplaceAll(out, "**", "")
	return out
}
