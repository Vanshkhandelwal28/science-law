// Package store owns the SQLite database: connection, schema, and small helpers.
//
// Design decisions worth knowing (see docs/ARCHITECTURE.md §2 D3):
//   - SQLite in WAL mode with foreign keys ON.
//   - Timestamps are RFC3339 UTC strings.
//   - Booleans are INTEGER 0/1.
//   - IDs are UUID v7 strings generated in Go (no AUTOINCREMENT in user tables).
//   - This file keeps everything in one place on purpose: it is easier for a
//     beginner to read one schema than to jump across ten migration files, and it
//     is trivial to split into migrations later (the DDL is already ordered).
package store

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"time"

	_ "modernc.org/sqlite" // pure-Go driver: no CGO, so the binary stays portable
)

// Store wraps the database handle.
type Store struct {
	DB *sql.DB
}

// Open opens (and creates if needed) the database file and applies the schema.
func Open(path string) (*Store, error) {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return nil, fmt.Errorf("create data dir: %w", err)
	}
	// _pragma values are applied to every connection in the pool.
	dsn := path + "?_pragma=foreign_keys(1)&_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)&_pragma=synchronous(NORMAL)"
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("open db: %w", err)
	}
	// SQLite allows only one writer; keeping the pool small avoids lock churn.
	db.SetMaxOpenConns(4)
	db.SetConnMaxLifetime(time.Hour)

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := db.PingContext(ctx); err != nil {
		return nil, fmt.Errorf("ping db: %w", err)
	}
	s := &Store{DB: db}
	if err := s.migrate(ctx); err != nil {
		return nil, err
	}
	return s, nil
}

func (s *Store) Close() error { return s.DB.Close() }

// Now returns an RFC3339 UTC timestamp — used everywhere so formats never drift.
func Now() string { return time.Now().UTC().Format(time.RFC3339) }

// NewID returns a UUID v7 (time-ordered) as a string.
func NewID() string {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		// crypto/rand failing is not recoverable in any meaningful way here.
		panic("legalease: cannot read random bytes: " + err.Error())
	}
	ms := uint64(time.Now().UnixMilli())
	b[0] = byte(ms >> 40)
	b[1] = byte(ms >> 32)
	b[2] = byte(ms >> 24)
	b[3] = byte(ms >> 16)
	b[4] = byte(ms >> 8)
	b[5] = byte(ms)
	b[6] = (b[6] & 0x0f) | 0x70 // version 7
	b[8] = (b[8] & 0x3f) | 0x80 // variant
	h := hex.EncodeToString(b[:])
	return h[0:8] + "-" + h[8:12] + "-" + h[12:16] + "-" + h[16:20] + "-" + h[20:32]
}

// NewToken returns n random bytes hex-encoded (e.g. for session tokens).
func NewToken(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic("legalease: cannot read random bytes: " + err.Error())
	}
	return hex.EncodeToString(b)
}

func (s *Store) migrate(ctx context.Context) error {
	for _, stmt := range schema {
		if _, err := s.DB.ExecContext(ctx, stmt); err != nil {
			return fmt.Errorf("schema: %w\nstatement: %s", err, firstLine(stmt))
		}
	}
	return nil
}

func firstLine(s string) string {
	for i, r := range s {
		if r == '\n' {
			return s[:i]
		}
	}
	return s
}

// ErrNotFound is returned by repository helpers when no row matched.
var ErrNotFound = errors.New("not found")

// Timestamps stored as TEXT compare correctly with > and < because RFC3339 is
// lexicographically ordered when the timezone is always Z.
const schema = "" + // placeholder replaced below
	""
