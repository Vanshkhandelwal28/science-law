package server

import (
	"database/sql"
	"os"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/legalease-ai/legalease/backend/internal/ai"
	"github.com/legalease-ai/legalease/backend/internal/audit"
	"github.com/legalease-ai/legalease/backend/internal/httpx"
)

func (s *Server) handleAdminOverview(c *gin.Context) {
	counts := map[string]int{}
	for name, q := range map[string]string{
		"users":        `SELECT COUNT(*) FROM users`,
		"services":     `SELECT COUNT(*) FROM services WHERE status = 'published'`,
		"schemes":      `SELECT COUNT(*) FROM schemes WHERE status = 'published'`,
		"templates":    `SELECT COUNT(*) FROM templates`,
		"vault_items":  `SELECT COUNT(*) FROM vault_items WHERE deleted_at IS NULL`,
		"documents":    `SELECT COUNT(*) FROM documents`,
		"scans":        `SELECT COUNT(*) FROM cyber_scans`,
		"applications": `SELECT COUNT(*) FROM applications`,
		"watches":      `SELECT COUNT(*) FROM trace_watches`,
	} {
		var n int
		_ = s.Store.DB.QueryRow(q).Scan(&n)
		counts[name] = n
	}

	chainOK, brokenAt, entries := s.Audit.Verify(c.Request.Context())
	avail, avReason := s.Scans.ClamAvailable()
	ocrOK, ocrLangs, ocrReason := s.Scans.OCRAvailable()

	aiView := gin.H{"provider": s.Cfg.AIProvider, "model": s.Cfg.AIModel, "enabled": s.AI != nil,
		"has_key": s.Cfg.AIAPIKey != "", "allow_remote": s.Cfg.AIAllowRemote,
		"is_local": s.AI == nil || s.AI.IsLocal()}

	httpx.OK(c, gin.H{
		"counts": counts,
		"audit":  gin.H{"chain_ok": chainOK, "broken_at_seq": brokenAt, "entries": entries},
		"capabilities": gin.H{
			"antivirus": gin.H{"available": avail, "reason": avReason},
			"ocr":       gin.H{"available": ocrOK, "languages": ocrLangs, "reason": ocrReason},
			"ai":        aiView,
		},
		"content": gin.H{
			"verified_to": s.maxVerified(),
		},
	})
}

func (s *Server) maxVerified() string {
	var v sql.NullString
	_ = s.Store.DB.QueryRow(`SELECT MAX(verified_at) FROM services WHERE status='published'`).Scan(&v)
	return v.String
}

func (s *Server) handleAdminUsers(c *gin.Context) {
	rows, err := s.Store.DB.Query(
		`SELECT id, email, display_name, locale, role, created_at FROM users ORDER BY created_at`)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	defer rows.Close()
	out := []gin.H{}
	for rows.Next() {
		var id, email, name, locale, role, created string
		if err := rows.Scan(&id, &email, &name, &locale, &role, &created); err == nil {
			out = append(out, gin.H{"id": id, "email": email, "display_name": name,
				"locale": locale, "role": role, "created_at": created})
		}
	}
	httpx.OK(c, gin.H{"users": out})
}

func (s *Server) handleAdminSetRole(c *gin.Context) {
	var req struct {
		Role string `json:"role"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the request."))
		return
	}
	switch req.Role {
	case "citizen", "admin", "notary", "vendor":
	default:
		httpx.Fail(c, httpx.ErrBadRequest("Unknown role."))
		return
	}
	// Guard: do not allow removing the last admin.
	if req.Role != "admin" {
		var admins int
		_ = s.Store.DB.QueryRow(`SELECT COUNT(*) FROM users WHERE role = 'admin'`).Scan(&admins)
		var targetRole string
		_ = s.Store.DB.QueryRow(`SELECT role FROM users WHERE id = ?`, c.Param("id")).Scan(&targetRole)
		if admins <= 1 && targetRole == "admin" {
			httpx.Fail(c, httpx.E(400, "LAST_ADMIN",
				"There must be at least one admin account.",
				"कम से कम एक एडमिन खाता होना चाहिए।"))
			return
		}
	}
	res, err := s.Store.DB.Exec(`UPDATE users SET role = ?, updated_at = ? WHERE id = ?`, req.Role, nowUTC(), c.Param("id"))
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "admin.set_role", Resource: c.Param("id"),
		Detail: map[string]any{"role": req.Role}})
	httpx.OK(c, gin.H{"ok": true})
}

// handleAdminLinkVendor links a directory listing to the account of a notary or
// a vendor, so that account can keep its own address, hours and licence number
// current from the provider panel.
//
// Why an admin does this rather than the provider: in v1 there is no claim
// process, and a self-service claim would let anyone take over a competitor's
// entry. Linking a listing never means verifying it — officially_verified stays
// 0, and every later provider edit clears it again (handleProviderListing), so
// "has an account" can never be mistaken for "checked by a reviewer".
func (s *Server) handleAdminLinkVendor(c *gin.Context) {
	var req struct {
		UserID   string `json:"user_id"`
		VendorID string `json:"vendor_id"`
	}
	if err := c.ShouldBindJSON(&req); err != nil ||
		strings.TrimSpace(req.UserID) == "" || strings.TrimSpace(req.VendorID) == "" {
		httpx.Fail(c, httpx.ErrBadRequest("Choose an account and a directory listing."))
		return
	}

	var role string
	if err := s.Store.DB.QueryRow(`SELECT role FROM users WHERE id = ?`, req.UserID).Scan(&role); err != nil {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if role != "notary" && role != "vendor" {
		httpx.Fail(c, httpx.E(400, "ROLE_NOT_PROVIDER",
			"Change the account's role to notary or vendor first.",
			"पहले खाते की भूमिका नोटरी या विक्रेता करें।"))
		return
	}

	var owner sql.NullString
	if err := s.Store.DB.QueryRow(`SELECT owner_user_id FROM vendors WHERE id = ?`, req.VendorID).Scan(&owner); err != nil {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if owner.Valid && owner.String != "" && owner.String != req.UserID {
		httpx.Fail(c, httpx.ErrConflict("VENDOR_CLAIMED",
			"That listing is already linked to another account.",
			"यह प्रविष्टि पहले से किसी अन्य खाते से जुड़ी है।"))
		return
	}

	already := owner.Valid && owner.String == req.UserID

	// Linking is not verifying. Say it in the query so a future refactor cannot
	// quietly drop the rule.
	if _, err := s.Store.DB.Exec(
		`UPDATE vendors SET owner_user_id = ?, officially_verified = 0 WHERE id = ?`,
		req.UserID, req.VendorID); err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}

	s.Audit.FromContext(c, audit.Entry{Action: "admin.link_vendor", Resource: req.VendorID,
		Detail: map[string]any{"user_id": req.UserID}})
	httpx.OK(c, gin.H{"ok": true, "already": already, "officially_verified": false})
}

func (s *Server) handleAdminAudit(c *gin.Context) {
	rows, err := s.Audit.Recent(c.Request.Context(), 200)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	ok, brokenAt, entries := s.Audit.Verify(c.Request.Context())
	httpx.OK(c, gin.H{"entries": rows, "chain_ok": ok, "broken_at_seq": brokenAt, "total": entries})
}

// handleGetAISettings returns the configuration *without the key*. The browser
// only learns whether a key exists.
func (s *Server) handleGetAISettings(c *gin.Context) {
	httpx.OK(c, gin.H{
		"settings": gin.H{
			"provider":        s.Cfg.AIProvider,
			"model":           s.Cfg.AIModel,
			"base_url":        s.Cfg.AIBaseURL,
			"allow_remote":    s.Cfg.AIAllowRemote,
			"has_key":         s.Cfg.AIAPIKey != "",
			"enabled":         s.AI != nil,
			"is_local":        s.AI == nil || s.AI.IsLocal(),
			"timeout_seconds": s.Cfg.AITimeoutSeconds,
		},
		"providers": []gin.H{
			{"code": "none", "name_en": "No AI (knowledge base only)", "name_hi": "कोई AI नहीं (केवल ज्ञान-कोश)", "local": true, "needs_key": false},
			{"code": "ollama", "name_en": "Ollama (local)", "name_hi": "Ollama (स्थानीय)", "local": true, "needs_key": false},
			{"code": "gemini", "name_en": "Google Gemini API", "name_hi": "Google Gemini API", "local": false, "needs_key": true},
			{"code": "openai_compatible", "name_en": "OpenAI-compatible endpoint", "name_hi": "OpenAI-संगत एंडपॉइंट", "local": false, "needs_key": true},
		},
		"note_en": "API keys are read from the server environment and are never sent to the browser. Changing a provider here updates the running configuration for this session; to make it permanent, set the variables in your .env file and restart.",
		"note_hi": "API कुंजियाँ सर्वर के एनवायरनमेंट से पढ़ी जाती हैं और ब्राउज़र को कभी नहीं भेजी जाती। यहाँ बदलाव इस सत्र के लिए लागू होता है; स्थायी रूप से लागू करने के लिए .env फ़ाइल में सेट करके पुनः चालू करें।",
	})
}

// handlePutAISettings switches the provider for the running process. Secrets are
// never accepted from the browser: a key must already exist in the environment.
func (s *Server) handlePutAISettings(c *gin.Context) {
	var req struct {
		Provider    string `json:"provider"`
		Model       string `json:"model"`
		BaseURL     string `json:"base_url"`
		AllowRemote bool   `json:"allow_remote"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the form."))
		return
	}
	switch req.Provider {
	case "none", "ollama", "gemini", "openai_compatible":
	default:
		httpx.Fail(c, httpx.ErrBadRequest("Unknown provider."))
		return
	}
	if (req.Provider == "gemini" || req.Provider == "openai_compatible") && !req.AllowRemote {
		httpx.Fail(c, httpx.ErrBadRequest("Remote providers need explicit consent (allow_remote) because text leaves this computer."))
		return
	}
	if (req.Provider == "gemini" || req.Provider == "openai_compatible") && s.Cfg.AIAPIKey == "" {
		httpx.Fail(c, httpx.E(400, "NO_API_KEY",
			"No API key is configured on this server. Add LEGALEASE_AI_API_KEY to your .env file and restart — keys are never entered in the browser.",
			"इस सर्वर पर कोई API कुंजी सेट नहीं है। अपनी .env फ़ाइल में LEGALEASE_AI_API_KEY जोड़कर पुनः चालू करें — कुंजी ब्राउज़र में कभी नहीं डाली जाती।"))
		return
	}

	settings := ai.Settings{
		Provider: req.Provider, Model: req.Model, BaseURL: req.BaseURL,
		APIKey: s.Cfg.AIAPIKey, AllowRemote: req.AllowRemote, Timeout: s.Cfg.AITimeoutSeconds,
	}
	provider := ai.New(settings)

	s.Cfg.AIProvider = req.Provider
	s.Cfg.AIModel = req.Model
	s.Cfg.AIBaseURL = req.BaseURL
	s.Cfg.AIAllowRemote = req.AllowRemote
	s.AI = provider

	// Persist non-secret fields so the admin screen reflects the choice.
	_, _ = s.Store.DB.Exec(
		`INSERT INTO ai_settings (id, provider, model, base_url, allow_remote, updated_at, updated_by)
		 VALUES (1, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET provider = excluded.provider, model = excluded.model,
		   base_url = excluded.base_url, allow_remote = excluded.allow_remote,
		   updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
		req.Provider, req.Model, req.BaseURL, boolInt(req.AllowRemote), nowUTC(), c.GetString("user_id"))

	s.Audit.FromContext(c, audit.Entry{Action: "admin.ai_settings", Detail: map[string]any{
		"provider": req.Provider, "allow_remote": req.AllowRemote,
	}})
	httpx.OK(c, gin.H{"enabled": provider != nil, "provider": req.Provider})
}

func (s *Server) handleAdminHealth(c *gin.Context) {
	avail, avReason := s.Scans.ClamAvailable()
	ocrOK, langs, ocrReason := s.Scans.OCRAvailable()

	var dbSize int64
	if fi, err := os.Stat(s.Cfg.DBPath); err == nil {
		dbSize = fi.Size()
	}
	var vaultBytes int64
	_ = filepath.Walk(s.Cfg.VaultDir, func(_ string, info os.FileInfo, err error) error {
		if err == nil && !info.IsDir() {
			vaultBytes += info.Size()
		}
		return nil
	})

	chainOK, brokenAt, entries := s.Audit.Verify(c.Request.Context())

	httpx.OK(c, gin.H{
		"app":   gin.H{"version": s.Cfg.Version, "env": s.Cfg.Env, "data_dir": s.Cfg.DataDir},
		"db":    gin.H{"path": s.Cfg.DBPath, "size_mb": float64(dbSize) / (1 << 20)},
		"vault": gin.H{"dir": s.Cfg.VaultDir, "size_mb": float64(vaultBytes) / (1 << 20)},
		"clamav": gin.H{"available": avail, "reason": avReason},
		"ocr":    gin.H{"available": ocrOK, "languages": langs, "reason": ocrReason},
		"ai":     gin.H{"enabled": s.AI != nil, "provider": s.Cfg.AIProvider, "model": s.Cfg.AIModel},
		"audit":  gin.H{"chain_ok": chainOK, "broken_at_seq": brokenAt, "entries": entries},
		"privacy": gin.H{
			"data_leaves_computer": s.AI != nil && !s.AI.IsLocal(),
			"remote_provider":      s.Cfg.AIAllowRemote,
			"telemetry":            false,
		},
	})
}

// ------------------------------------------------------------- provider role

func (s *Server) handleProviderOverview(c *gin.Context) {
	uid := c.GetString("user_id")
	var (
		id, name, kind, district, addrEN, addrHI, phone, hours, licence, sourceURL, verified string
		official                                                                             int
	)
	err := s.Store.DB.QueryRow(
		`SELECT id, name, kind, district, COALESCE(address_en,''), COALESCE(address_hi,''), COALESCE(phone,''),
		        COALESCE(hours,''), COALESCE(licence_no,''), source_url, verified_at, officially_verified
		 FROM vendors WHERE owner_user_id = ?`, uid).
		Scan(&id, &name, &kind, &district, &addrEN, &addrHI, &phone, &hours, &licence, &sourceURL, &verified, &official)
	if err == sql.ErrNoRows {
		httpx.OK(c, gin.H{"listing": nil,
			"note_en": "No directory listing is linked to your account yet. Ask an administrator to link one.",
			"note_hi": "आपके खाते से अभी कोई निर्देशिका प्रविष्टि जुड़ी नहीं है। एडमिन से जोड़ने के लिए कहें।"})
		return
	}
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	httpx.OK(c, gin.H{"listing": gin.H{
		"id": id, "name": name, "kind": kind, "district": district,
		"address_en": addrEN, "address_hi": addrHI, "phone": phone, "hours": hours,
		"licence_no": licence, "source_url": sourceURL, "verified_at": verified,
		"officially_verified": official == 1,
	}})
}

func (s *Server) handleProviderListing(c *gin.Context) {
	uid := c.GetString("user_id")
	var req struct {
		AddressEN string `json:"address_en"`
		AddressHI string `json:"address_hi"`
		Phone     string `json:"phone"`
		Hours     string `json:"hours"`
		LicenceNo string `json:"licence_no"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the form."))
		return
	}
	res, err := s.Store.DB.Exec(
		`UPDATE vendors SET address_en = ?, address_hi = ?, phone = ?, hours = ?, licence_no = ?,
		   officially_verified = 0
		 WHERE owner_user_id = ?`,
		req.AddressEN, req.AddressHI, req.Phone, req.Hours, req.LicenceNo, uid)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "provider.listing_update"})
	httpx.OK(c, gin.H{"ok": true,
		"note_en": "Saved. Self-submitted changes are marked 'not officially verified' until a reviewer confirms them with the authority.",
		"note_hi": "सहेजा गया। स्वयं किए गए बदलाव समीक्षक द्वारा पुष्टि होने तक 'आधिकारिक रूप से सत्यापित नहीं' रहेंगे।",
	})
}

func boolInt(b bool) int {
	if b {
		return 1
	}
	return 0
}
