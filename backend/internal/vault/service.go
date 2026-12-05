package vault

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/legalease-ai/legalease/backend/internal/httpx"
	"github.com/legalease-ai/legalease/backend/internal/store"
)

// Service owns the locker. The unlocked key lives in memory only, per user.
type Service struct {
	db        *store.Store
	dir       string // vault directory
	salt      []byte
	passphr   string // dev fallback passphrase from env (optional)
	mu        sync.RWMutex
	unlocked  map[string][]byte // userID -> KEK
}

func New(db *store.Store, dir, passphrase string) (*Service, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	salt, err := EnsureSalt(dir)
	if err != nil {
		return nil, err
	}
	return &Service{db: db, dir: dir, salt: salt, passphr: passphrase, unlocked: map[string][]byte{}}, nil
}

// passphraseFor returns the passphrase the user typed, or the development
// fallback from the environment when the app is running in demo mode.
func (s *Service) passphraseFor(userPassphrase string) (string, bool) {
	if strings.TrimSpace(userPassphrase) != "" {
		return userPassphrase, true
	}
	if s.passphr != "" {
		return s.passphr, false
	}
	return "", false
}

func (s *Service) keycheckPath() string { return filepath.Join(s.dir, "keys", "keycheck.bin") }

// Unlock derives the KEK and keeps it in memory for this session.
func (s *Service) Unlock(ctx context.Context, userID, passphrase string) *httpx.Error {
	p, _ := s.passphraseFor(passphrase)
	if p == "" {
		return httpx.E(400, "PASSPHRASE_REQUIRED",
			"Enter the passphrase you chose for your document locker.",
			"अपने दस्तावेज़ लॉकर का पासफ़्रेज़ डालें।")
	}
	kek := deriveKEK(p, s.salt)

	blob, err := os.ReadFile(s.keycheckPath())
	if errors.Is(err, os.ErrNotExist) {
		// First unlock ever: create the canary.
		if err := os.MkdirAll(filepath.Dir(s.keycheckPath()), 0o700); err != nil {
			return httpx.ErrServer
		}
		kc, err := keyCheck(kek)
		if err != nil {
			return httpx.ErrServer
		}
		if err := os.WriteFile(s.keycheckPath(), kc, 0o600); err != nil {
			return httpx.ErrServer
		}
	} else if err != nil {
		return httpx.ErrServer
	} else if !verifyKeyCheck(kek, blob) {
		return httpx.E(401, "VAULT_BAD_PASSPHRASE",
			"That passphrase does not open this locker. Check for typos — nothing was changed.",
			"यह पासफ़्रेज़ इस लॉकर को नहीं खोलता। वर्तनी जाँचें — कुछ भी बदला नहीं गया।")
	}

	s.mu.Lock()
	s.unlocked[userID] = kek
	s.mu.Unlock()
	return nil
}

func (s *Service) Lock(userID string) {
	s.mu.Lock()
	if kek, ok := s.unlocked[userID]; ok {
		for i := range kek {
			kek[i] = 0 // wipe
		}
		delete(s.unlocked, userID)
	}
	s.mu.Unlock()
}

func (s *Service) IsUnlocked(userID string) bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	_, ok := s.unlocked[userID]
	return ok
}

// AutoUnlock is used only in development/demo mode when LEGALEASE_VAULT_PASSPHRASE
// is set, so the exhibition demo does not stop at a passphrase prompt.
func (s *Service) AutoUnlock(ctx context.Context, userID string) {
	if s.passphr == "" || s.IsUnlocked(userID) {
		return
	}
	_ = s.Unlock(ctx, userID, "")
}

func (s *Service) kek(userID string) ([]byte, *httpx.Error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	kek, ok := s.unlocked[userID]
	if !ok {
		return nil, httpx.ErrLocked
	}
	return kek, nil
}

// Item is the API shape of a stored document. It never includes blob paths.
type Item struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Category    string `json:"category"`
	FileName    string `json:"file_name"`
	Mime        string `json:"mime"`
	SizeBytes   int64  `json:"size_bytes"`
	SHA256      string `json:"sha256"`
	IssuedOn    string `json:"issued_on,omitempty"`
	ExpiresOn   string `json:"expires_on,omitempty"`
	ExpirySource string `json:"expiry_source"`
	ScanStatus  string `json:"scan_status"`
	CreatedAt   string `json:"created_at"`
	DaysToExpiry *int  `json:"days_to_expiry,omitempty"`
}

type UploadInput struct {
	Title     string
	Category  string
	FileName  string
	Mime      string
	IssuedOn  string
	ExpiresOn string
	Reader    io.Reader
	Size      int64
}

// Upload encrypts and stores a file. It is called only after the canonical
// scan pipeline has accepted the file (see internal/scans).
func (s *Service) Upload(ctx context.Context, userID string, in UploadInput, scanStatus string) (*Item, *httpx.Error) {
	kek, e := s.kek(userID)
	if e != nil {
		return nil, e
	}
	if in.Title == "" {
		in.Title = in.FileName
	}
	if in.Category == "" {
		in.Category = "other"
	}

	// Buffer the file so we can hash and encrypt in one pass.
	buf, err := io.ReadAll(io.LimitReader(in.Reader, 25<<20))
	if err != nil {
		return nil, httpx.ErrBadRequest("Could not read the uploaded file.")
	}
	sum := sha256.Sum256(buf)
	sha := hex.EncodeToString(sum[:])

	dek, err := newDEK()
	if err != nil {
		return nil, httpx.ErrServer
	}
	blob, err := seal(dek, buf)
	if err != nil {
		return nil, httpx.ErrServer
	}
	wrapped, err := seal(kek, dek)
	if err != nil {
		return nil, httpx.ErrServer
	}

	id := store.NewID()
	// Content-addressed-ish path: sharded by the first two bytes of the hash,
	// never derived from user-supplied names (no path traversal possible).
	rel := filepath.Join(sha[:2], id+".enc")
	abs := filepath.Join(s.dir, rel)
	if err := os.MkdirAll(filepath.Dir(abs), 0o700); err != nil {
		return nil, httpx.ErrServer
	}
	if err := os.WriteFile(abs, blob, 0o600); err != nil {
		return nil, httpx.ErrServer
	}

	now := store.Now()
	expirySource := "none"
	if in.ExpiresOn != "" {
		expirySource = "user"
	}
	_, err = s.db.DB.ExecContext(ctx,
		`INSERT INTO vault_items (id, owner_id, title, category, original_name, mime, size_bytes, sha256,
		    blob_path, dek_wrapped, nonce, issued_on, expires_on, expiry_source, scan_status, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, userID, in.Title, in.Category, in.FileName, in.Mime, len(buf), sha,
		rel, wrapped, []byte{0x00}, nullIfEmpty(in.IssuedOn), nullIfEmpty(in.ExpiresOn), expirySource, scanStatus, now)
	if err != nil {
		_ = os.Remove(abs)
		return nil, httpx.ErrServer
	}
	return &Item{
		ID: id, Title: in.Title, Category: in.Category, FileName: in.FileName,
		Mime: in.Mime, SizeBytes: int64(len(buf)), SHA256: sha,
		IssuedOn: in.IssuedOn, ExpiresOn: in.ExpiresOn, ExpirySource: expirySource,
		ScanStatus: scanStatus, CreatedAt: now,
	}, nil
}

func (s *Service) List(ctx context.Context, userID string) ([]Item, *httpx.Error) {
	rows, err := s.db.DB.QueryContext(ctx,
		`SELECT id, title, category, original_name, mime, size_bytes, sha256,
		        COALESCE(issued_on,''), COALESCE(expires_on,''), expiry_source, scan_status, created_at
		 FROM vault_items WHERE owner_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`, userID)
	if err != nil {
		return nil, httpx.ErrServer
	}
	defer rows.Close()
	out := []Item{}
	today := time.Now().UTC()
	for rows.Next() {
		var it Item
		if err := rows.Scan(&it.ID, &it.Title, &it.Category, &it.FileName, &it.Mime, &it.SizeBytes,
			&it.SHA256, &it.IssuedOn, &it.ExpiresOn, &it.ExpirySource, &it.ScanStatus, &it.CreatedAt); err != nil {
			return nil, httpx.ErrServer
		}
		if it.ExpiresOn != "" {
			if d, err := time.Parse("2006-01-02", it.ExpiresOn); err == nil {
				days := int(d.Sub(today).Hours() / 24)
				it.DaysToExpiry = &days
			}
		}
		out = append(out, it)
	}
	return out, nil
}

// Open decrypts a file for download. Ownership is checked in the query.
func (s *Service) Open(ctx context.Context, userID, itemID string) (io.ReadSeeker, *Item, *httpx.Error) {
	kek, e := s.kek(userID)
	if e != nil {
		return nil, nil, e
	}
	var (
		it      Item
		rel     string
		wrapped []byte
	)
	err := s.db.DB.QueryRowContext(ctx,
		`SELECT id, title, category, original_name, mime, size_bytes, sha256,
		        COALESCE(issued_on,''), COALESCE(expires_on,''), expiry_source, scan_status, created_at, blob_path, dek_wrapped
		 FROM vault_items WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`, itemID, userID).
		Scan(&it.ID, &it.Title, &it.Category, &it.FileName, &it.Mime, &it.SizeBytes, &it.SHA256,
			&it.IssuedOn, &it.ExpiresOn, &it.ExpirySource, &it.ScanStatus, &it.CreatedAt, &rel, &wrapped)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil, httpx.ErrNotFound
	}
	if err != nil {
		return nil, nil, httpx.ErrServer
	}
	dek, err := open(kek, wrapped)
	if err != nil {
		return nil, nil, httpx.E(500, "VAULT_DECRYPT_FAILED", "This file could not be decrypted.", "यह फ़ाइल डिक्रिप्ट नहीं हो सकी।")
	}
	blob, err := os.ReadFile(filepath.Join(s.dir, rel))
	if err != nil {
		return nil, nil, httpx.E(500, "VAULT_BLOB_MISSING", "The stored file is missing from the locker folder.", "लॉकर फ़ोल्डर में फ़ाइल नहीं मिली।")
	}
	plain, err := open(dek, blob)
	if err != nil {
		return nil, nil, httpx.E(500, "VAULT_DECRYPT_FAILED", "This file could not be decrypted.", "यह फ़ाइल डिक्रिप्ट नहीं हो सकी।")
	}
	return bytesReader(plain), &it, nil
}

func (s *Service) Delete(ctx context.Context, userID, itemID string) *httpx.Error {
	res, err := s.db.DB.ExecContext(ctx,
		`UPDATE vault_items SET deleted_at = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
		store.Now(), itemID, userID)
	if err != nil {
		return httpx.ErrServer
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return httpx.ErrNotFound
	}
	return nil
}

func (s *Service) Expiring(ctx context.Context, userID string, days int) ([]Item, *httpx.Error) {
	all, e := s.List(ctx, userID)
	if e != nil {
		return nil, e
	}
	out := []Item{}
	for _, it := range all {
		if it.DaysToExpiry != nil && *it.DaysToExpiry <= days {
			out = append(out, it)
		}
	}
	return out, nil
}

var categories = []map[string]string{
	{"code": "identity", "en": "Identity", "hi": "पहचान"},
	{"code": "certificates", "en": "Certificates", "hi": "प्रमाण पत्र"},
	{"code": "education", "en": "Education", "hi": "शिक्षा"},
	{"code": "property", "en": "Property & land", "hi": "संपत्ति और भूमि"},
	{"code": "financial", "en": "Financial", "hi": "वित्तीय"},
	{"code": "health", "en": "Health", "hi": "स्वास्थ्य"},
	{"code": "legal", "en": "Legal", "hi": "कानूनी"},
	{"code": "other", "en": "Other", "hi": "अन्य"},
}

func Categories() []map[string]string { return categories }

func CategoryLabel(code, lang string) string {
	for _, c := range categories {
		if c["code"] == code {
			if lang == "hi" {
				return c["hi"]
			}
			return c["en"]
		}
	}
	return code
}

func nullIfEmpty(s string) any {
	if s == "" {
		return nil
	}
	return s
}

func bytesReader(b []byte) io.ReadSeeker {
	return newReader(b)
}

type sliceReader struct {
	b   []byte
	pos int
}

func newReader(b []byte) *sliceReader          { return &sliceReader{b: b} }
func (r *sliceReader) Read(p []byte) (int, error) {
	if r.pos >= len(r.b) {
		return 0, io.EOF
	}
	n := copy(p, r.b[r.pos:])
	r.pos += n
	return n, nil
}
func (r *sliceReader) Seek(offset int64, whence int) (int64, error) {
	switch whence {
	case io.SeekStart:
		r.pos = int(offset)
	case io.SeekCurrent:
		r.pos += int(offset)
	case io.SeekEnd:
		r.pos = len(r.b) + int(offset)
	}
	if r.pos < 0 {
		r.pos = 0
	}
	if r.pos > len(r.b) {
		r.pos = len(r.b)
	}
	return int64(r.pos), nil
}

var _ = fmt.Sprintf

// LockAll wipes every in-memory key. Called on shutdown so that no key stays
// resident after the process is asked to stop.
func (s *Service) LockAll() {
	s.mu.Lock()
	defer s.mu.Unlock()
	for k := range s.unlocked {
		for i := range s.unlocked[k] {
			s.unlocked[k][i] = 0
		}
		delete(s.unlocked, k)
	}
}
