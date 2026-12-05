package server

import (
	"github.com/gin-gonic/gin"

	"github.com/legalease-ai/legalease/backend/internal/audit"
	"github.com/legalease-ai/legalease/backend/internal/auth"
	"github.com/legalease-ai/legalease/backend/internal/httpx"
)

func (s *Server) handleRegister(c *gin.Context) {
	var in auth.RegisterInput
	if err := c.ShouldBindJSON(&in); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the form."))
		return
	}
	u, token, csrf, e := s.Auth.Register(c.Request.Context(), in)
	if e != nil {
		s.Audit.Write(c.Request.Context(), "", "", audit.Entry{
			Action: "auth.register", Outcome: "denied", Detail: map[string]any{"code": e.Code},
		})
		httpx.Fail(c, e)
		return
	}
	s.Auth.SetCookie(c, token)
	s.Audit.Write(c.Request.Context(), u.ID, u.Role, audit.Entry{Action: "auth.register"})
	httpx.Created(c, gin.H{"user": u, "csrf_token": csrf})
}

func (s *Server) handleLogin(c *gin.Context) {
	var in auth.LoginInput
	if err := c.ShouldBindJSON(&in); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the form."))
		return
	}
	u, token, csrf, e := s.Auth.Login(c.Request.Context(), in)
	if e != nil {
		// Log the attempt without the email address (no PII in logs).
		s.Audit.Write(c.Request.Context(), "", "", audit.Entry{Action: "auth.login", Outcome: "denied"})
		httpx.Fail(c, e)
		return
	}
	s.Auth.SetCookie(c, token)
	s.Audit.Write(c.Request.Context(), u.ID, u.Role, audit.Entry{Action: "auth.login"})
	httpx.OK(c, gin.H{"user": u, "csrf_token": csrf})
}

func (s *Server) handleLogout(c *gin.Context) {
	uid := auth.UserID(c)
	s.Auth.Logout(c.Request.Context(), c)
	if uid != "" {
		s.Audit.Write(c.Request.Context(), uid, "", audit.Entry{Action: "auth.logout"})
	}
	httpx.OK(c, gin.H{"ok": true})
}

// handleMe returns the current user plus a fresh CSRF token.
//
// The CSRF token itself is never stored in the browser's JS-readable storage;
// the SPA keeps it in memory. After a refresh it calls /auth/me to get it again.
func (s *Server) handleMe(c *gin.Context) {
	u := auth.User(c)
	if u == nil {
		httpx.Fail(c, httpx.ErrUnauthorized)
		return
	}
	// Re-issue a CSRF token bound to this session so a refreshed tab can work.
	csrf := storeToken()
	if e := s.rotateCSRF(c, csrf); e != nil {
		httpx.Fail(c, e)
		return
	}
	httpx.OK(c, gin.H{"user": u, "csrf_token": csrf})
}

func (s *Server) handleUpdateMe(c *gin.Context) {
	u := auth.User(c)
	var in struct {
		DisplayName string `json:"display_name"`
		Locale      string `json:"locale"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the form."))
		return
	}
	if in.Locale != "" && in.Locale != "en" && in.Locale != "hi" {
		httpx.Fail(c, httpx.ErrBadRequest("Unknown language."))
		return
	}
	_, err := s.Store.DB.Exec(`UPDATE users SET
		display_name = COALESCE(NULLIF(?, ''), display_name),
		locale = COALESCE(NULLIF(?, ''), locale),
		updated_at = ? WHERE id = ?`,
		in.DisplayName, in.Locale, nowUTC(), u.ID)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	var out auth.User
	_ = s.Store.DB.QueryRow(`SELECT id, email, display_name, locale, role, created_at FROM users WHERE id = ?`, u.ID).
		Scan(&out.ID, &out.Email, &out.DisplayName, &out.Locale, &out.Role, &out.CreatedAt)
	s.Audit.FromContext(c, audit.Entry{Action: "auth.profile_update"})
	httpx.OK(c, gin.H{"user": out})
}
