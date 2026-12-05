// Package httpx holds small HTTP helpers shared by every handler:
// the success/error envelope, stable error codes with bilingual messages,
// and the middleware chain.
package httpx

import (
	"log/slog"
	"net/http"
	"runtime/debug"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// Error is the only error type handlers should return to the client.
// Code is a stable machine string; the two messages are shown to the user.
type Error struct {
	Status  int    `json:"-"`
	Code    string `json:"code"`
	MsgEN   string `json:"message_en"`
	MsgHI   string `json:"message_hi"`
	Details string `json:"details,omitempty"`
}

func (e *Error) Error() string { return e.Code + ": " + e.MsgEN }

// Common errors. Keeping them in one place means the frontend can rely on the
// codes and we never invent a new one by accident.
func E(status int, code, en, hi string) *Error {
	return &Error{Status: status, Code: code, MsgEN: en, MsgHI: hi}
}

var (
	ErrBadRequest   = func(d string) *Error { e := E(400, "BAD_REQUEST", "Some details are missing or not valid.", "कुछ जानकारी गलत या अधूरी है।"); e.Details = d; return e }
	ErrUnauthorized = E(401, "UNAUTHORIZED", "Please sign in to continue.", "जारी रखने के लिए साइन इन करें।")
	ErrForbidden    = E(403, "FORBIDDEN", "You do not have permission for this action.", "आपको इस कार्य की अनुमति नहीं है।")
	ErrNotFound     = E(404, "NOT_FOUND", "We could not find that.", "यह जानकारी नहीं मिली।")
	ErrConflict     = func(code, en, hi string) *Error { return E(409, code, en, hi) }
	ErrServer       = E(500, "INTERNAL", "Something went wrong on this computer. The details are in the log file.", "इस कंप्यूटर पर कुछ गड़बड़ हुई। विवरण लॉग फ़ाइल में है।")
	ErrLocked       = E(423, "VAULT_LOCKED", "The document locker is locked. Enter your locker passphrase to continue.", "दस्तावेज़ लॉकर बंद है। जारी रखने के लिए अपना पासफ़्रेज़ डालें।")
	ErrUnavailable  = func(code, en, hi string) *Error { return E(503, code, en, hi) }

	ErrAIUnavailable = ErrUnavailable("AI_UNAVAILABLE",
		"AI is not configured on this computer. You are getting answers from the curated knowledge base instead.",
		"इस कंप्यूटर पर AI सेट नहीं है। उत्तर सत्यापित ज्ञान-कोश से दिए जा रहे हैं।")
)

// OK writes the success envelope: {"data": ...}
func OK(c *gin.Context, data any) { c.JSON(http.StatusOK, gin.H{"data": data}) }

// Created writes 201 with the success envelope.
func Created(c *gin.Context, data any) { c.JSON(http.StatusCreated, gin.H{"data": data}) }

// Fail writes the error envelope and stops the chain.
func Fail(c *gin.Context, err *Error) {
	c.AbortWithStatusJSON(err.Status, gin.H{"error": gin.H{
		"code":       err.Code,
		"message_en": err.MsgEN,
		"message_hi": err.MsgHI,
		"details":    err.Details,
		"request_id": c.GetString("request_id"),
	}})
}

// RequestID assigns a per-request id that also appears in logs and the audit trail.
func RequestID() gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.GetHeader("X-Request-ID")
		if id == "" || len(id) > 64 {
			id = newRequestID()
		}
		c.Set("request_id", id)
		c.Header("X-Request-ID", id)
		c.Next()
	}
}

// Recovery turns a panic into a clean 500 without leaking internals.
func Recovery(log *slog.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		defer func() {
			if r := recover(); r != nil {
				log.Error("panic recovered", "request_id", c.GetString("request_id"), "panic", r, "stack", string(debug.Stack()))
				Fail(c, ErrServer)
			}
		}()
		c.Next()
	}
}

// Logger writes one structured line per request. No PII, no bodies.
func Logger(log *slog.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()
		log.Info("request",
			"request_id", c.GetString("request_id"),
			"method", c.Request.Method,
			"route", c.FullPath(),
			"status", c.Writer.Status(),
			"duration_ms", time.Since(start).Milliseconds(),
			"actor", c.GetString("user_id"),
		)
	}
}

// SecurityHeaders sets the browser-side defences. Kept conservative so the SPA
// works without inline scripts (Vite build output is external files).
func SecurityHeaders(dev bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		h := c.Writer.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Permissions-Policy", "camera=(), geolocation=(), microphone=(self)")
		if dev {
			// Vite needs inline styles and websockets for HMR; keep dev permissive
			// and let the production build carry the strict policy.
			h.Set("Content-Security-Policy", "default-src 'self' 'unsafe-inline' data: blob: ws: http://127.0.0.1:5173 http://localhost:5173")
		} else {
			h.Set("Content-Security-Policy",
				"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "+
					"img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; "+
					"object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
		}
		c.Next()
	}
}

// BodyLimit rejects oversized bodies before they are read.
func BodyLimit(maxBytes int64) gin.HandlerFunc {
	return func(c *gin.Context) {
		if c.Request.ContentLength > maxBytes {
			Fail(c, E(413, "PAYLOAD_TOO_LARGE",
				"That file is too large. The limit is 25 MB.",
				"यह फ़ाइल बहुत बड़ी है। सीमा 25 MB है।"))
			return
		}
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxBytes)
		c.Next()
	}
}

func newRequestID() string {
	return strings.ReplaceAll(time.Now().UTC().Format("20060102T150405.000000"), ".", "") + "-" + randHex(6)
}
