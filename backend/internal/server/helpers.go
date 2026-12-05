package server

import (
	"github.com/gin-gonic/gin"

	"github.com/legalease-ai/legalease/backend/internal/httpx"
	"github.com/legalease-ai/legalease/backend/internal/store"
)

func storeToken() string { return store.NewToken(24) }

func nowUTC() string { return store.Now() }

func (s *Server) rotateCSRF(c *gin.Context, csrf string) *httpx.Error {
	cookie, err := c.Cookie("le_session")
	if err != nil || cookie == "" {
		return httpx.ErrUnauthorized
	}
	if err := s.Auth.RotateCSRF(c.Request.Context(), cookie, csrf); err != nil {
		return httpx.ErrUnauthorized
	}
	return nil
}

// lang returns the requested language, defaulting to English.
func lang(c *gin.Context) string {
	if c.Query("lang") == "hi" || c.GetHeader("Accept-Language") == "hi" || c.GetHeader("X-Language") == "hi" {
		return "hi"
	}
	return "en"
}
