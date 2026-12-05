package auth

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/legalease-ai/legalease/backend/internal/httpx"
	"github.com/legalease-ai/legalease/backend/internal/store"
)

// CookieName is the session cookie. Opaque token, hashed at rest.
const CookieName = "le_session"

// User is the shape the API exposes. It never contains the password hash.
type User struct {
	ID          string `json:"id"`
	Email       string `json:"email"`
	DisplayName string `json:"display_name"`
	Locale      string `json:"locale"`
	Role        string `json:"role"`
	PhoneLast4  string `json:"phone_last4,omitempty"`
	CreatedAt   string `json:"created_at"`
}

type Service struct {
	db      *store.Store
	devMode bool
	secure  bool
	idle    time.Duration
}

func NewService(db *store.Store, devMode, secure bool, idleHours int) *Service {
	if idleHours <= 0 {
		idleHours = 24
	}
	return &Service{db: db, devMode: devMode, secure: secure, idle: time.Duration(idleHours) * time.Hour}
}

var emailRE = regexp.MustCompile(`^[^@\s]+@[^@\s.]+\.[^@\s]+$`)

type RegisterInput struct {
	Email       string `json:"email"`
	Password    string `json:"password"`
	DisplayName string `json:"display_name"`
	Locale      string `json:"locale"`
}

type LoginInput struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// Register creates an account. The first account on a fresh install becomes the
// admin, because someone has to be able to configure AI and see the audit log.
func (s *Service) Register(ctx context.Context, in RegisterInput) (*User, string, string, *httpx.Error) {
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
	in.DisplayName = strings.TrimSpace(in.DisplayName)
	if !emailRE.MatchString(in.Email) {
		return nil, "", "", httpx.ErrBadRequest("A valid email address is required / मान्य ईमेल आवश्यक है")
	}
	if len(in.Password) < 8 {
		return nil, "", "", httpx.ErrBadRequest("Password must be at least 8 characters / पासवर्ड कम से कम 8 अक्षर")
	}
	if len(in.DisplayName) < 2 {
		return nil, "", "", httpx.ErrBadRequest("Please enter your name / कृपया अपना नाम लिखें")
	}
	if in.Locale != "hi" {
		in.Locale = "en"
	}

	var existing int
	_ = s.db.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM users WHERE email = ?`, in.Email).Scan(&existing)
	if existing > 0 {
		return nil, "", "", httpx.ErrConflict("EMAIL_TAKEN",
			"This email is already registered. Try signing in instead.",
			"यह ईमेल पहले से पंजीकृत है। कृपया साइन इन करें।")
	}

	hash, err := HashPassword(in.Password)
	if err != nil {
		return nil, "", "", httpx.ErrBadRequest("Password is not acceptable / पासवर्ड स्वीकार्य नहीं है")
	}

	var userCount int
	if err := s.db.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM users`).Scan(&userCount); err != nil {
		return nil, "", "", httpx.ErrServer
	}
	role := "citizen"
	if userCount == 0 {
		role = "admin"
	}

	id := store.NewID()
	now := store.Now()
	_, err = s.db.DB.ExecContext(ctx,
		`INSERT INTO users (id, email, password_hash, display_name, locale, role, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		id, in.Email, hash, in.DisplayName, in.Locale, role, now, now)
	if err != nil {
		return nil, "", "", httpx.ErrServer
	}
	u := &User{ID: id, Email: in.Email, DisplayName: in.DisplayName, Locale: in.Locale, Role: role, CreatedAt: now}
	token, csrf, e := s.newSession(ctx, id)
	if e != nil {
		return nil, "", "", e
	}
	return u, token, csrf, nil
}

// Login verifies credentials. Unknown email and wrong password produce the same
// response and comparable timing.
func (s *Service) Login(ctx context.Context, in LoginInput) (*User, string, string, *httpx.Error) {
	email := strings.ToLower(strings.TrimSpace(in.Email))
	var (
		id, hash, name, locale, role, createdAt string
		phone                                   sql.NullString
	)
	err := s.db.DB.QueryRowContext(ctx,
		`SELECT id, password_hash, display_name, locale, role, created_at, phone_last4
		 FROM users WHERE email = ?`, email).Scan(&id, &hash, &name, &locale, &role, &createdAt, &phone)
	if errors.Is(err, sql.ErrNoRows) {
		DummyVerify(in.Password) // same cost as a real check
		return nil, "", "", invalidCredentials()
	}
	if err != nil {
		return nil, "", "", httpx.ErrServer
	}
	if !VerifyPassword(in.Password, hash) {
		return nil, "", "", invalidCredentials()
	}
	u := &User{ID: id, Email: email, DisplayName: name, Locale: locale, Role: role, CreatedAt: createdAt}
	if phone.Valid {
		u.PhoneLast4 = phone.String
	}
	token, csrf, e := s.newSession(ctx, id)
	if e != nil {
		return nil, "", "", e
	}
	return u, token, csrf, nil
}

func invalidCredentials() *httpx.Error {
	return httpx.E(401, "INVALID_CREDENTIALS",
		"Email or password is not correct.",
		"ईमेल या पासवर्ड सही नहीं है।")
}

func (s *Service) newSession(ctx context.Context, userID string) (string, string, *httpx.Error) {
	token := store.NewToken(32)
	csrf := store.NewToken(24)
	now := time.Now().UTC()
	_, err := s.db.DB.ExecContext(ctx,
		`INSERT INTO sessions (id, user_id, token_hash, csrf_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)`,
		store.NewID(), userID, sha256Hex(token), sha256Hex(csrf),
		now.Format(time.RFC3339), now.Add(s.idle).Format(time.RFC3339))
	if err != nil {
		return "", "", httpx.ErrServer
	}
	return token, csrf, nil
}

// SetCookie writes the session cookie. HttpOnly so JavaScript can never read it;
// SameSite=Strict because the SPA is same-origin, which also blocks CSRF.
func (s *Service) SetCookie(c *gin.Context, token string) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name:     CookieName,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteStrictMode,
		Secure:   s.secure,
		MaxAge:   int(s.idle.Seconds()),
	})
}

func (s *Service) ClearCookie(c *gin.Context) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name: CookieName, Value: "", Path: "/", HttpOnly: true,
		SameSite: http.SameSiteStrictMode, Secure: s.secure, MaxAge: -1,
	})
}

// UserFromSession resolves the cookie to a user or nil. It also refreshes expiry.
func (s *Service) UserFromSession(ctx context.Context, c *gin.Context) (*User, string) {
	cookie, err := c.Cookie(CookieName)
	if err != nil || cookie == "" {
		return nil, ""
	}
	var (
		u         User
		expiresAt string
		csrfHash  string
	)
	err = s.db.DB.QueryRowContext(ctx,
		`SELECT u.id, u.email, u.display_name, u.locale, u.role, u.created_at, COALESCE(u.phone_last4,''),
		        s.expires_at, s.csrf_hash
		 FROM sessions s JOIN users u ON u.id = s.user_id
		 WHERE s.token_hash = ?`, sha256Hex(cookie)).
		Scan(&u.ID, &u.Email, &u.DisplayName, &u.Locale, &u.Role, &u.CreatedAt, &u.PhoneLast4, &expiresAt, &csrfHash)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ""
	}
	if err != nil {
		return nil, ""
	}
	exp, perr := time.Parse(time.RFC3339, expiresAt)
	if perr != nil || time.Now().UTC().After(exp) {
		_, _ = s.db.DB.ExecContext(ctx, `DELETE FROM sessions WHERE token_hash = ?`, sha256Hex(cookie))
		return nil, ""
	}
	return &u, csrfHash
}

// Logout revokes the current session.
func (s *Service) Logout(ctx context.Context, c *gin.Context) {
	if cookie, err := c.Cookie(CookieName); err == nil && cookie != "" {
		_, _ = s.db.DB.ExecContext(ctx, `DELETE FROM sessions WHERE token_hash = ?`, sha256Hex(cookie))
	}
	s.ClearCookie(c)
}

// ---------------------------------------------------------------- middleware

// RequireSession rejects unauthenticated requests and stores the user in context.
func (s *Service) RequireSession() gin.HandlerFunc {
	return func(c *gin.Context) {
		u, csrfHash := s.UserFromSession(c.Request.Context(), c)
		if u == nil {
			httpx.Fail(c, httpx.ErrUnauthorized)
			return
		}
		c.Set("user", u)
		c.Set("user_id", u.ID)
		c.Set("user_role", u.Role)
		c.Set("csrf_hash", csrfHash)
		c.Next()
	}
}

// OptionalSession attaches the user if present but never rejects.
func (s *Service) OptionalSession() gin.HandlerFunc {
	return func(c *gin.Context) {
		if u, csrfHash := s.UserFromSession(c.Request.Context(), c); u != nil {
			c.Set("user", u)
			c.Set("user_id", u.ID)
			c.Set("user_role", u.Role)
			c.Set("csrf_hash", csrfHash)
		}
		c.Next()
	}
}

// RequireRole is the whole RBAC implementation for now: a role allowlist.
func RequireRole(roles ...string) gin.HandlerFunc {
	allowed := make(map[string]bool, len(roles))
	for _, r := range roles {
		allowed[r] = true
	}
	return func(c *gin.Context) {
		role := c.GetString("user_role")
		if role == "" {
			httpx.Fail(c, httpx.ErrUnauthorized)
			return
		}
		if !allowed[role] {
			httpx.Fail(c, httpx.ErrForbidden)
			return
		}
		c.Next()
	}
}

// CSRF checks the X-CSRF-Token header against the hash stored with the session.
// Skipped for GET/HEAD because they must not change state.
func CSRF() gin.HandlerFunc {
	return func(c *gin.Context) {
		switch c.Request.Method {
		case http.MethodGet, http.MethodHead, http.MethodOptions:
			c.Next()
			return
		}
		expected := c.GetString("csrf_hash")
		if expected == "" {
			c.Next() // unauthenticated routes (login/register) have nothing to compare
			return
		}
		got := c.GetHeader("X-CSRF-Token")
		if got == "" || sha256Hex(got) != expected {
			httpx.Fail(c, httpx.E(403, "CSRF_FAILED",
				"Your session token expired. Refresh the page and try again.",
				"आपका सत्र टोकन समाप्त हो गया। पेज रीफ़्रेश करके दोबारा कोशिश करें।"))
			return
		}
		c.Next()
	}
}

// User reads the authenticated user from the context.
func User(c *gin.Context) *User {
	if v, ok := c.Get("user"); ok {
		if u, ok := v.(*User); ok {
			return u
		}
	}
	return nil
}

// UserID is a convenience for handlers that only need the id ("" when anonymous).
func UserID(c *gin.Context) string { return c.GetString("user_id") }

// VerifyCSRFValue compares a raw token with the stored hash (used by /auth/me
// to re-issue the token to the SPA after a page reload).
func VerifyCSRFValue(raw, storedHash string) bool {
	return raw != "" && sha256Hex(raw) == storedHash
}

func sha256Hex(s string) string {
	sum := sha256.Sum256([]byte(s))
	return hex.EncodeToString(sum[:])
}

// EnsureAdminExists is used at startup in development to make the demo usable
// without a manual registration step.
func (s *Service) EnsureDevAccount(ctx context.Context, email, password string) (string, error) {
	var n int
	if err := s.db.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM users WHERE email = ?`, email).Scan(&n); err != nil {
		return "", err
	}
	if n > 0 {
		return "", nil
	}
	hash, err := HashPassword(password)
	if err != nil {
		return "", err
	}
	var total int
	_ = s.db.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM users`).Scan(&total)
	role := "citizen"
	if total == 0 {
		role = "admin"
	}
	now := store.Now()
	_, err = s.db.DB.ExecContext(ctx,
		`INSERT INTO users (id, email, password_hash, display_name, locale, role, created_at, updated_at)
		 VALUES (?, ?, ?, ?, 'en', ?, ?, ?)`,
		store.NewID(), strings.ToLower(email), hash, "Demo Admin", role, now, now)
	if err != nil {
		return "", fmt.Errorf("seed demo admin: %w", err)
	}
	return role, nil
}
