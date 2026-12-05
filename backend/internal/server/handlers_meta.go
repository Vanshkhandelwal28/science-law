package server

import (
	"database/sql"

	"github.com/gin-gonic/gin"

	"github.com/legalease-ai/legalease/backend/internal/httpx"
)

// handleMeta is the honesty endpoint. The frontend renders its capability
// banners from this data, so the UI can never claim a feature is working when
// the tool behind it is missing.
func (s *Server) handleMeta(c *gin.Context) {
	var services, schemes, templates int
	_ = s.Store.DB.QueryRow(`SELECT COUNT(*) FROM services WHERE status = 'published'`).Scan(&services)
	_ = s.Store.DB.QueryRow(`SELECT COUNT(*) FROM schemes WHERE status = 'published'`).Scan(&schemes)
	_ = s.Store.DB.QueryRow(`SELECT COUNT(*) FROM templates`).Scan(&templates)

	var verifiedTo sql.NullString
	_ = s.Store.DB.QueryRow(`SELECT MAX(verified_at) FROM services`).Scan(&verifiedTo)

	avail, avReason := s.Scans.ClamAvailable()
	ocrOK, langs, ocrReason := s.Scans.OCRAvailable()

	aiEnabled := s.AI != nil
	providerName := s.Cfg.AIProvider
	model := s.Cfg.AIModel
	isLocal := true
	if aiEnabled {
		providerName = s.AI.Name()
		model = s.AI.Model()
		isLocal = s.AI.IsLocal()
	}

	httpx.OK(c, gin.H{
		"app": gin.H{
			"name":      s.Cfg.AppName,
			"version":   s.Cfg.Version,
			"env":       s.Cfg.Env,
			"demo_mode": s.Cfg.DemoMode,
		},
		"capabilities": gin.H{
			"ai": gin.H{
				"enabled":              aiEnabled,
				"provider":             providerName,
				"model":                model,
				"is_local":             isLocal,
				"remote_requires_consent": !isLocal,
				"reason": func() string {
					if aiEnabled {
						return ""
					}
					return "AI is off. Answers come from the curated knowledge base, which is reviewed and dated."
				}(),
			},
			"ocr": gin.H{
				"available": ocrOK,
				"languages": langs,
				"reason":    ocrReason,
			},
			"antivirus": gin.H{
				"available": avail,
				"reason":    avReason,
			},
			"speech": gin.H{
				"stt":  "browser",
				"tts":  "browser",
				"note": "Voice uses your browser's built-in speech engine. Hindi voice quality depends on the operating system, and we fall back to text when it is unavailable.",
			},
		},
		"content": gin.H{
			"services":    services,
			"schemes":     schemes,
			"templates":   templates,
			"verified_to": verifiedTo.String,
		},
	})
}

func (s *Server) handleStates(c *gin.Context) {
	rows, err := s.Store.DB.Query(`SELECT code, name_en, name_hi, COALESCE(sso_url,''), COALESCE(portal_url,''),
		COALESCE(portal_name,''), COALESCE(verified_at,'') FROM states ORDER BY name_en`)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	defer rows.Close()
	out := []gin.H{}
	for rows.Next() {
		var code, en, hi, sso, portal, portalName, verified string
		if err := rows.Scan(&code, &en, &hi, &sso, &portal, &portalName, &verified); err != nil {
			httpx.Fail(c, httpx.ErrServer)
			return
		}
		// Count published services per state so the landing page can show what
		// is actually available rather than implying national coverage.
		var n int
		_ = s.Store.DB.QueryRow(`SELECT COUNT(*) FROM services WHERE state_code = ? AND status='published'`, code).Scan(&n)
		out = append(out, gin.H{
			"code": code, "name_en": en, "name_hi": hi,
			"sso_url": sso, "portal_url": portal, "portal_name": portalName,
			"verified_at": verified, "service_count": n,
		})
	}
	httpx.OK(c, gin.H{"states": out})
}
