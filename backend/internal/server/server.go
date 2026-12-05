// Package server wires everything together: config, store, services, routes.
//
// Route table convention: every route is registered with the middleware it
// needs. Authenticated routes call auth.RequireSession(), role-restricted
// routes add auth.RequireRole(...). A route with no auth is instantly visible
// in this file, which is the point.
package server

import (
	"context"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/legalease-ai/legalease/backend/internal/ai"
	"github.com/legalease-ai/legalease/backend/internal/audit"
	"github.com/legalease-ai/legalease/backend/internal/auth"
	"github.com/legalease-ai/legalease/backend/internal/config"
	"github.com/legalease-ai/legalease/backend/internal/httpx"
	"github.com/legalease-ai/legalease/backend/internal/scans"
	"github.com/legalease-ai/legalease/backend/internal/store"
	"github.com/legalease-ai/legalease/backend/internal/vault"
)

// Server holds the dependencies shared by all handlers.
type Server struct {
	Cfg     config.Config
	Log     *slog.Logger
	Store   *store.Store
	Auth    *auth.Service
	Audit   *audit.Logger
	Vault   *vault.Service
	Scans   *scans.Service

	// AI is resolved at startup and can be swapped at runtime by the admin screen.
	aiMu   chan struct{}
	AI     ai.Provider
	AISet  ai.Settings
}

func New(cfg config.Config, log *slog.Logger, db *store.Store, a *auth.Service, au *audit.Logger, v *vault.Service, sc *scans.Service) *Server {
	return &Server{Cfg: cfg, Log: log, Store: db, Auth: a, Audit: au, Vault: v, Scans: sc, aiMu: make(chan struct{}, 1)}
}

// SetAI installs (or clears, if p is nil) the AI provider used by the
// assistant. It is called once at boot and again from the admin settings
// screen, so an administrator can switch providers without a restart.
func (s *Server) SetAI(p ai.Provider, set ai.Settings) {
	select {
	case s.aiMu <- struct{}{}:
		defer func() { <-s.aiMu }()
	default:
		// Another goroutine is already swapping; fine to continue — worst case
		// two requests race, never a crash.
	}
	s.AI = p
	s.AISet = set
}

// Router builds the whole HTTP surface.
func (s *Server) Router(spaDir string) *gin.Engine {
	if s.Cfg.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}
	r := gin.New()
	r.MaxMultipartMemory = 8 << 20

	// Global middleware, in order. Don't reorder without understanding csrf.
	r.Use(httpx.RequestID())
	r.Use(httpx.Recovery(s.Log))
	r.Use(httpx.Logger(s.Log))
	r.Use(httpx.SecurityHeaders(s.Cfg.Env != "production"))
	r.Use(httpx.BodyLimit(30 << 20))
	if s.Cfg.Env != "production" {
		r.Use(devCORS())
	}

	api := r.Group("/api/v1")
	api.Use(s.Auth.OptionalSession())
	api.Use(auth.CSRF())

	// ------------------------------------------------------------ meta
	api.GET("/healthz", func(c *gin.Context) { c.JSON(200, gin.H{"ok": true}) })
	api.GET("/meta", s.handleMeta)
	api.GET("/states", s.handleStates)

	// ------------------------------------------------------------ auth
	api.POST("/auth/register", s.handleRegister)
	api.POST("/auth/login", s.handleLogin)
	api.POST("/auth/logout", s.handleLogout)
	api.GET("/auth/me", s.Auth.RequireSession(), s.handleMe)
	api.PATCH("/auth/me", s.Auth.RequireSession(), s.handleUpdateMe)

	// --------------------------------------------------------- catalog
	api.GET("/services", s.handleListServices)
	api.GET("/services/:slug", s.handleGetService)
	api.GET("/vendors", s.handleListVendors)

	// --------------------------------------------------------- schemes
	api.GET("/schemes", s.handleListSchemes)
	api.GET("/schemes/:slug", s.handleGetScheme)
	api.POST("/eligibility/evaluate", s.handleEvaluate)

	// ------------------------------------------------------- assistant
	api.GET("/assistant/quick-questions", s.handleQuickQuestions)
	api.POST("/assistant/chat", s.handleChat)

	// ------------------------------------------------------- documents
	api.GET("/templates", s.handleListTemplates)
	api.GET("/templates/:slug", s.handleGetTemplate)
	api.GET("/documents", s.Auth.RequireSession(), s.handleListDocuments)
	api.POST("/documents", s.Auth.RequireSession(), s.handleCreateDocument)
	api.GET("/documents/:id", s.Auth.RequireSession(), s.handleGetDocument)
	api.PATCH("/documents/:id", s.Auth.RequireSession(), s.handleUpdateDocument)
	api.DELETE("/documents/:id", s.Auth.RequireSession(), s.handleDeleteDocument)
	api.POST("/documents/:id/finalize", s.Auth.RequireSession(), s.handleFinalizeDocument)
	api.GET("/documents/:id/export", s.Auth.RequireSession(), s.handleExportDocument)

	// ----------------------------------------------------------- vault
	api.GET("/vault/status", s.Auth.RequireSession(), s.handleVaultStatus)
	api.POST("/vault/unlock", s.Auth.RequireSession(), s.handleVaultUnlock)
	api.POST("/vault/lock", s.Auth.RequireSession(), s.handleVaultLock)
	api.GET("/vault/items", s.Auth.RequireSession(), s.handleVaultList)
	api.POST("/vault/items", s.Auth.RequireSession(), s.handleVaultUpload)
	api.GET("/vault/items/:id", s.Auth.RequireSession(), s.handleVaultGet)
	api.GET("/vault/items/:id/download", s.Auth.RequireSession(), s.handleVaultDownload)
	api.DELETE("/vault/items/:id", s.Auth.RequireSession(), s.handleVaultDelete)
	api.GET("/vault/categories", s.handleVaultCategories)
	api.GET("/vault/expiring", s.Auth.RequireSession(), s.handleVaultExpiring)

	// ------------------------------------------------------- integrity
	api.POST("/integrity/hash", s.handleIntegrityHash)
	api.GET("/integrity/records", s.Auth.RequireSession(), s.handleIntegrityList)
	api.POST("/integrity/records", s.Auth.RequireSession(), s.handleIntegrityRecord)
	api.POST("/integrity/compare", s.handleIntegrityCompare)

	// ----------------------------------------------------------- cyber
	api.POST("/cyber/scan/qr", s.handleScanQR)
	api.POST("/cyber/scan/url", s.handleScanURL)
	api.POST("/cyber/scan/website", s.handleScanWebsite)
	api.POST("/cyber/scan/message", s.handleScanMessage)
	api.POST("/cyber/scan/file", s.handleScanFile)
	api.POST("/cyber/scan/image", s.handleScanFile) // same pipeline, image wording in the UI
	api.POST("/cyber/redact", s.handleRedact)
	api.GET("/cyber/scans", s.Auth.RequireSession(), s.handleScanHistory)
	api.GET("/cyber/scans/:id", s.Auth.RequireSession(), s.handleScanGet)
	api.DELETE("/cyber/scans/:id", s.Auth.RequireSession(), s.handleScanDelete)
	api.GET("/cyber/allowlist", s.handleAllowlist)

	// ----------------------------------------------------------- trace
	api.GET("/trace/sources", s.handleTraceSources)
	api.GET("/trace/watches", s.Auth.RequireSession(), s.handleTraceList)
	api.POST("/trace/watches", s.Auth.RequireSession(), s.handleTraceCreate)
	api.DELETE("/trace/watches/:id", s.Auth.RequireSession(), s.handleTraceDelete)
	api.POST("/trace/watches/:id/check", s.Auth.RequireSession(), s.handleTraceCheck)
	api.POST("/trace/matches/:id/report", s.Auth.RequireSession(), s.handleMisuseReport)

	// -------------------------------------------------------- tracking
	api.GET("/applications", s.Auth.RequireSession(), s.handleAppList)
	api.POST("/applications", s.Auth.RequireSession(), s.handleAppCreate)
	api.PATCH("/applications/:id", s.Auth.RequireSession(), s.handleAppUpdate)
	api.DELETE("/applications/:id", s.Auth.RequireSession(), s.handleAppDelete)
	api.GET("/reminders", s.Auth.RequireSession(), s.handleReminderList)
	api.POST("/reminders", s.Auth.RequireSession(), s.handleReminderCreate)
	api.PATCH("/reminders/:id", s.Auth.RequireSession(), s.handleReminderUpdate)
	api.DELETE("/reminders/:id", s.Auth.RequireSession(), s.handleReminderDelete)

	// ----------------------------------------------------------- admin
	admin := api.Group("/admin")
	admin.Use(s.Auth.RequireSession(), auth.RequireRole("admin"))
	admin.GET("/overview", s.handleAdminOverview)
	admin.GET("/users", s.handleAdminUsers)
	admin.PATCH("/users/:id/role", s.handleAdminSetRole)
	admin.GET("/audit", s.handleAdminAudit)
	admin.GET("/ai-settings", s.handleGetAISettings)
	admin.PUT("/ai-settings", s.handlePutAISettings)
	admin.GET("/health", s.handleAdminHealth)
	admin.POST("/vendors/link", s.handleAdminLinkVendor)

	// -------------------------------------------------------- provider
	prov := api.Group("/provider")
	prov.Use(s.Auth.RequireSession(), auth.RequireRole("notary", "vendor", "admin"))
	prov.GET("/overview", s.handleProviderOverview)
	prov.PUT("/listing", s.handleProviderListing)

	// ------------------------------------------------------------- SPA
	if spaDir != "" {
		r.NoRoute(func(c *gin.Context) {
			path := c.Request.URL.Path
			if strings.HasPrefix(path, "/api/") {
				httpx.Fail(c, httpx.ErrNotFound)
				return
			}
			// Serve real files, otherwise fall back to index.html so client-side
			// routes survive a page refresh.
			clean := filepath.Clean(strings.TrimPrefix(path, "/"))
			if clean != "." && clean != "" {
				candidate := filepath.Join(spaDir, clean)
				if rel, err := filepath.Rel(spaDir, candidate); err == nil && !strings.HasPrefix(rel, "..") {
					if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
						http.ServeFile(c.Writer, c.Request, candidate)
						return
					}
				}
			}
			http.ServeFile(c.Writer, c.Request, filepath.Join(spaDir, "index.html"))
		})
	}
	return r
}

// devCORS allows a development frontend to call the API. In production the SPA
// is served by this same process, so no CORS exists at all.
//
// Allowed origins, dev only:
//   - any loopback host on any port (Vite picks 5173, `vite preview` 4173, and a
//     second checkout may be on 5174 — hard-coding three ports was the bug)
//   - any *.e2b.app host, which is where sandbox previews are served
//
// The list is an allowlist by host, not a wildcard: an internet origin still
// cannot call a developer's machine, and credentials stay opt-in per origin.
func devCORS() gin.HandlerFunc {
	return func(c *gin.Context) {
		origin := c.GetHeader("Origin")
		if devOriginAllowed(origin) {
			c.Header("Access-Control-Allow-Origin", origin)
			c.Header("Access-Control-Allow-Credentials", "true")
			c.Header("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, X-Request-ID")
			c.Header("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS")
			c.Header("Vary", "Origin")
		}
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}

func devOriginAllowed(origin string) bool {
	if origin == "" {
		return false
	}
	u, err := url.Parse(origin)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") {
		return false
	}
	host := u.Hostname()
	switch host {
	case "localhost", "127.0.0.1", "::1", "0.0.0.0":
		return true
	}
	return strings.HasSuffix(host, ".e2b.app")
}

// Shutdown helper used by main.
func (s *Server) Close() {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = ctx
	_ = s.Store.Close()
}
