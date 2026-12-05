package server

import (
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/legalease-ai/legalease/backend/internal/audit"
	"github.com/legalease-ai/legalease/backend/internal/httpx"
)

var validAppStatus = map[string]bool{
	"submitted": true, "under_verification": true, "documents_required": true,
	"approved": true, "rejected": true, "ready": true, "collected": true,
}

func (s *Server) handleAppList(c *gin.Context) {
	rows, err := s.Store.DB.Query(
		`SELECT id, COALESCE(service_slug,''), service_name, state_code, COALESCE(reference_no,''),
		        COALESCE(channel,''), status, COALESCE(submitted_on,''), COALESCE(expected_by,''),
		        COALESCE(notes,''), created_at, updated_at
		 FROM applications WHERE owner_id = ? ORDER BY created_at DESC`, c.GetString("user_id"))
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	defer rows.Close()
	out := []gin.H{}
	for rows.Next() {
		var id, slug, name, state, ref, channel, status, submitted, expected, notes, created, updated string
		if err := rows.Scan(&id, &slug, &name, &state, &ref, &channel, &status, &submitted, &expected, &notes, &created, &updated); err == nil {
			out = append(out, gin.H{
				"id": id, "service_slug": slug, "service_name": name, "state_code": state,
				"reference_no": ref, "channel": channel, "status": status,
				"status_source": "user_reported",
				"submitted_on": submitted, "expected_by": expected, "notes": notes,
				"created_at": created, "updated_at": updated,
			})
		}
	}
	httpx.OK(c, gin.H{"applications": out,
		"note_en": "Statuses here are the ones you entered. LegalEase does not log in to government portals and does not fetch official status.",
		"note_hi": "यहाँ दिख रही स्थिति वही है जो आपने दर्ज की। लीगलईज़ सरकारी पोर्टल में लॉगिन नहीं करता और आधिकारिक स्थिति नहीं लाता।",
	})
}

func (s *Server) handleAppCreate(c *gin.Context) {
	var req struct {
		ServiceSlug string `json:"service_slug"`
		ServiceName string `json:"service_name"`
		StateCode   string `json:"state_code"`
		ReferenceNo string `json:"reference_no"`
		Channel     string `json:"channel"`
		Status      string `json:"status"`
		SubmittedOn string `json:"submitted_on"`
		ExpectedBy  string `json:"expected_by"`
		Notes       string `json:"notes"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the form."))
		return
	}
	if strings.TrimSpace(req.ServiceName) == "" {
		httpx.Fail(c, httpx.ErrBadRequest("Choose a service or type its name."))
		return
	}
	if req.Status == "" {
		req.Status = "submitted"
	}
	if !validAppStatus[req.Status] {
		httpx.Fail(c, httpx.ErrBadRequest("Unknown status."))
		return
	}
	id := newID()
	now := nowUTC()
	_, err := s.Store.DB.Exec(
		`INSERT INTO applications (id, owner_id, service_slug, service_name, state_code, reference_no,
		    channel, status, status_source, submitted_on, expected_by, notes, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'user_reported', ?, ?, ?, ?, ?)`,
		id, c.GetString("user_id"), nullStr(req.ServiceSlug), req.ServiceName, req.StateCode,
		nullStr(req.ReferenceNo), nullStr(req.Channel), req.Status,
		nullStr(req.SubmittedOn), nullStr(req.ExpectedBy), nullStr(req.Notes), now, now)
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "tracking.application_create", Resource: id})
	httpx.Created(c, gin.H{"id": id})
}

func (s *Server) handleAppUpdate(c *gin.Context) {
	var req struct {
		Status      string `json:"status"`
		ReferenceNo string `json:"reference_no"`
		ExpectedBy  string `json:"expected_by"`
		Notes       string `json:"notes"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the form."))
		return
	}
	if req.Status != "" && !validAppStatus[req.Status] {
		httpx.Fail(c, httpx.ErrBadRequest("Unknown status."))
		return
	}
	res, err := s.Store.DB.Exec(
		`UPDATE applications SET
		   status = COALESCE(NULLIF(?, ''), status),
		   reference_no = COALESCE(NULLIF(?, ''), reference_no),
		   expected_by = COALESCE(NULLIF(?, ''), expected_by),
		   notes = COALESCE(NULLIF(?, ''), notes),
		   updated_at = ?
		 WHERE id = ? AND owner_id = ?`,
		req.Status, req.ReferenceNo, req.ExpectedBy, req.Notes, nowUTC(), c.Param("id"), c.GetString("user_id"))
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "tracking.application_update", Resource: c.Param("id")})
	httpx.OK(c, gin.H{"ok": true})
}

func (s *Server) handleAppDelete(c *gin.Context) {
	res, err := s.Store.DB.Exec(`DELETE FROM applications WHERE id = ? AND owner_id = ?`, c.Param("id"), c.GetString("user_id"))
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	httpx.OK(c, gin.H{"ok": true})
}

func (s *Server) handleReminderList(c *gin.Context) {
	rows, err := s.Store.DB.Query(
		`SELECT id, title, kind, due_on, COALESCE(ref_type,''), COALESCE(ref_id,''), status, created_at
		 FROM reminders WHERE owner_id = ? ORDER BY due_on ASC`, c.GetString("user_id"))
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	defer rows.Close()
	out := []gin.H{}
	for rows.Next() {
		var id, title, kind, due, refType, refID, status, created string
		if err := rows.Scan(&id, &title, &kind, &due, &refType, &refID, &status, &created); err == nil {
			out = append(out, gin.H{"id": id, "title": title, "kind": kind, "due_on": due,
				"ref_type": refType, "ref_id": refID, "status": status, "created_at": created})
		}
	}
	httpx.OK(c, gin.H{"reminders": out})
}

func (s *Server) handleReminderCreate(c *gin.Context) {
	var req struct {
		Title   string `json:"title"`
		Kind    string `json:"kind"`
		DueOn   string `json:"due_on"`
		RefType string `json:"ref_type"`
		RefID   string `json:"ref_id"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Title) == "" || req.DueOn == "" {
		httpx.Fail(c, httpx.ErrBadRequest("Reminder needs a title and a date."))
		return
	}
	if req.Kind == "" {
		req.Kind = "custom"
	}
	id := newID()
	_, err := s.Store.DB.Exec(
		`INSERT INTO reminders (id, owner_id, title, kind, due_on, ref_type, ref_id, status, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
		id, c.GetString("user_id"), req.Title, req.Kind, req.DueOn, nullStr(req.RefType), nullStr(req.RefID), nowUTC())
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	httpx.Created(c, gin.H{"id": id})
}

func (s *Server) handleReminderUpdate(c *gin.Context) {
	var req struct {
		Status string `json:"status"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the request."))
		return
	}
	if req.Status != "pending" && req.Status != "snoozed" && req.Status != "dismissed" {
		httpx.Fail(c, httpx.ErrBadRequest("Unknown status."))
		return
	}
	res, err := s.Store.DB.Exec(`UPDATE reminders SET status = ? WHERE id = ? AND owner_id = ?`,
		req.Status, c.Param("id"), c.GetString("user_id"))
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	httpx.OK(c, gin.H{"ok": true})
}

func (s *Server) handleReminderDelete(c *gin.Context) {
	res, err := s.Store.DB.Exec(`DELETE FROM reminders WHERE id = ? AND owner_id = ?`, c.Param("id"), c.GetString("user_id"))
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	httpx.OK(c, gin.H{"ok": true})
}

func nullStr(s string) any {
	if strings.TrimSpace(s) == "" {
		return nil
	}
	return s
}
