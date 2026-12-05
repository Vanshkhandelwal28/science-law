// Package audit writes the tamper-evident activity log.
//
// Every row contains the hash of the previous row, so deleting or editing any
// entry breaks the chain and `legalease-cli audit verify` (or the admin screen)
// can prove it. The database triggers in the schema reject UPDATE/DELETE too:
// this is defence in depth, not a single mechanism.
package audit

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"sync"

	"github.com/gin-gonic/gin"

	"github.com/legalease-ai/legalease/backend/internal/store"
)

const genesis = "GENESIS"

type Logger struct {
	db   *store.Store
	mu   sync.Mutex
	head string // last entry_hash, cached to avoid a query per write
}

func New(db *store.Store) *Logger {
	l := &Logger{db: db, head: genesis}
	var h string
	err := db.DB.QueryRow(`SELECT entry_hash FROM audit_log ORDER BY seq DESC LIMIT 1`).Scan(&h)
	if err == nil && h != "" {
		l.head = h
	}
	return l
}

type Entry struct {
	Action   string
	Outcome  string // success | denied | error
	Resource string
	Detail   map[string]any
}

// Write appends one entry. Errors are swallowed deliberately: failing to write
// an audit row must never break a user's request, but it must be visible — so
// the caller also logs at error level (see handlers).
func (l *Logger) Write(ctx context.Context, actorID, actorRole string, e Entry) error {
	l.mu.Lock()
	defer l.mu.Unlock()

	if e.Outcome == "" {
		e.Outcome = "success"
	}
	detail := ""
	if len(e.Detail) > 0 {
		if b, err := json.Marshal(e.Detail); err == nil {
			detail = string(b)
		}
	}
	now := store.Now()
	prev := l.head
	payload := prev + "|" + actorID + "|" + actorRole + "|" + e.Action + "|" + e.Outcome + "|" + e.Resource + "|" + detail + "|" + now
	sum := sha256.Sum256([]byte(payload))
	entryHash := hex.EncodeToString(sum[:])

	_, err := l.db.DB.ExecContext(ctx,
		`INSERT INTO audit_log (id, actor_id, actor_role, action, outcome, resource, detail_json, prev_hash, entry_hash, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		store.NewID(), nullIfEmpty(actorID), nullIfEmpty(actorRole), e.Action, e.Outcome,
		nullIfEmpty(e.Resource), nullIfEmpty(detail), prev, entryHash, now)
	if err != nil {
		return err
	}
	l.head = entryHash
	return nil
}

// FromContext writes an entry for the current request, picking up the actor.
func (l *Logger) FromContext(c *gin.Context, e Entry) {
	ctx := c.Request.Context()
	_ = l.Write(ctx, c.GetString("user_id"), c.GetString("user_role"), e)
}

// Verify recomputes the chain. It returns the first broken sequence number, or 0.
func (l *Logger) Verify(ctx context.Context) (bool, int, int) {
	rows, err := l.db.DB.QueryContext(ctx,
		`SELECT seq, COALESCE(actor_id,''), COALESCE(actor_role,''), action, outcome,
		        COALESCE(resource,''), COALESCE(detail_json,''), prev_hash, entry_hash, created_at
		 FROM audit_log ORDER BY seq ASC`)
	if err != nil {
		return false, 0, 0
	}
	defer rows.Close()

	prev := genesis
	count := 0
	for rows.Next() {
		var (
			seq                            int64
			actor, role, action, outcome   string
			resource, detail, prevH, entry string
			createdAt                      string
		)
		if err := rows.Scan(&seq, &actor, &role, &action, &outcome, &resource, &detail, &prevH, &entry, &createdAt); err != nil {
			return false, int(seq), count
		}
		if prevH != prev {
			return false, int(seq), count
		}
		payload := prevH + "|" + actor + "|" + role + "|" + action + "|" + outcome + "|" + resource + "|" + detail + "|" + createdAt
		sum := sha256.Sum256([]byte(payload))
		if hex.EncodeToString(sum[:]) != entry {
			return false, int(seq), count
		}
		prev = entry
		count++
	}
	return true, 0, count
}

type Row struct {
	Seq       int64  `json:"seq"`
	ActorID   string `json:"actor_id,omitempty"`
	ActorRole string `json:"actor_role,omitempty"`
	Action    string `json:"action"`
	Outcome   string `json:"outcome"`
	Resource  string `json:"resource,omitempty"`
	Detail    string `json:"detail,omitempty"`
	CreatedAt string `json:"created_at"`
}

// Recent returns the newest entries, for the admin screen.
func (l *Logger) Recent(ctx context.Context, limit int) ([]Row, error) {
	if limit <= 0 || limit > 500 {
		limit = 100
	}
	rows, err := l.db.DB.QueryContext(ctx,
		`SELECT seq, COALESCE(actor_id,''), COALESCE(actor_role,''), action, outcome,
		        COALESCE(resource,''), COALESCE(detail_json,''), created_at
		 FROM audit_log ORDER BY seq DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]Row, 0, limit)
	for rows.Next() {
		var r Row
		if err := rows.Scan(&r.Seq, &r.ActorID, &r.ActorRole, &r.Action, &r.Outcome, &r.Resource, &r.Detail, &r.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, nil
}

func nullIfEmpty(s string) any {
	if s == "" {
		return nil
	}
	return s
}
