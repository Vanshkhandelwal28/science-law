package server

import (
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/legalease-ai/legalease/backend/internal/audit"
	"github.com/legalease-ai/legalease/backend/internal/httpx"
	"github.com/legalease-ai/legalease/backend/internal/vault"
)

func (s *Server) handleVaultStatus(c *gin.Context) {
	uid := c.GetString("user_id")
	s.Vault.AutoUnlock(c.Request.Context(), uid)
	var count int
	_ = s.Store.DB.QueryRow(`SELECT COUNT(*) FROM vault_items WHERE owner_id = ? AND deleted_at IS NULL`, uid).Scan(&count)
	httpx.OK(c, gin.H{
		"unlocked":  s.Vault.IsUnlocked(uid),
		"item_count": count,
		"note_en": "Your files are encrypted with a key derived from your passphrase. The key is kept in memory only; locking the locker wipes it.",
		"note_hi": "आपकी फ़ाइलें आपके पासफ़्रेज़ से बनी कुंजी से एन्क्रिप्ट हैं। कुंजी केवल मेमोरी में रहती है; लॉकर बंद करने पर वह मिट जाती है।",
	})
}

func (s *Server) handleVaultUnlock(c *gin.Context) {
	uid := c.GetString("user_id")
	var req struct {
		Passphrase string `json:"passphrase"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the request."))
		return
	}
	if e := s.Vault.Unlock(c.Request.Context(), uid, req.Passphrase); e != nil {
		s.Audit.Write(c.Request.Context(), uid, "", audit.Entry{Action: "vault.unlock", Outcome: "denied"})
		httpx.Fail(c, e)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "vault.unlock"})
	httpx.OK(c, gin.H{"unlocked": true})
}

func (s *Server) handleVaultLock(c *gin.Context) {
	uid := c.GetString("user_id")
	s.Vault.Lock(uid)
	s.Audit.FromContext(c, audit.Entry{Action: "vault.lock"})
	httpx.OK(c, gin.H{"unlocked": false})
}

func (s *Server) handleVaultList(c *gin.Context) {
	items, e := s.Vault.List(c.Request.Context(), c.GetString("user_id"))
	if e != nil {
		httpx.Fail(c, e)
		return
	}
	httpx.OK(c, gin.H{"items": items, "unlocked": s.Vault.IsUnlocked(c.GetString("user_id"))})
}

func (s *Server) handleVaultGet(c *gin.Context) {
	uid := c.GetString("user_id")
	items, e := s.Vault.List(c.Request.Context(), uid)
	if e != nil {
		httpx.Fail(c, e)
		return
	}
	for _, it := range items {
		if it.ID == c.Param("id") {
			httpx.OK(c, gin.H{"item": it})
			return
		}
	}
	httpx.Fail(c, httpx.ErrNotFound)
}

// handleVaultUpload runs the canonical upload pipeline:
// size cap -> sniff -> malware scan -> encrypt/store.
func (s *Server) handleVaultUpload(c *gin.Context) {
	uid := c.GetString("user_id")
	if !s.Vault.IsUnlocked(uid) {
		httpx.Fail(c, httpx.ErrLocked)
		return
	}
	file, header, err := c.Request.FormFile("file")
	if err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Choose a file to upload."))
		return
	}
	defer file.Close()

	if header.Size > 25<<20 {
		httpx.Fail(c, httpx.E(413, "FILE_TOO_LARGE", "That file is larger than 25 MB.", "यह फ़ाइल 25 MB से बड़ी है।"))
		return
	}

	data, err := io.ReadAll(io.LimitReader(file, 25<<20))
	if err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("The upload was interrupted. Try again."))
		return
	}

	// Sniff the real type; never trust the declared Content-Type.
	detected := http.DetectContentType(data)
	if !allowedUploadType(detected, header.Filename) {
		httpx.Fail(c, httpx.E(415, "FILE_TYPE_NOT_ALLOWED",
			"This file type is not accepted. Allowed: PDF, JPG, PNG, WEBP, TIFF, TXT.",
			"यह फ़ाइल प्रकार स्वीकार नहीं है। स्वीकृत: PDF, JPG, PNG, WEBP, TIFF, TXT।"))
		return
	}

	// Malware scan. If ClamAV is absent the status is "unscanned", and we say so
	// in the response instead of implying the file is clean.
	av := s.Scans.ScanBytes(c.Request.Context(), data)
	if av.Status == "infected" {
		s.Audit.FromContext(c, audit.Entry{Action: "vault.upload_blocked", Outcome: "denied",
			Detail: map[string]any{"signature": av.Signature}})
		httpx.Fail(c, httpx.E(424, "FILE_INFECTED",
			"Malware was found in this file, so it was not saved. Do not open it on any computer.",
			"इस फ़ाइल में मालवेयर मिला, इसलिए सहेजी नहीं गई। इसे किसी भी कंप्यूटर पर न खोलें।"))
		return
	}

	scanStatus := "unscanned"
	if av.Status == "clean" {
		scanStatus = "clean"
	}

	item, e := s.Vault.Upload(c.Request.Context(), uid, vault.UploadInput{
		Title:     c.PostForm("title"),
		Category:  c.PostForm("category"),
		FileName:  header.Filename,
		Mime:      detected,
		IssuedOn:  c.PostForm("issued_on"),
		ExpiresOn: c.PostForm("expires_on"),
		Reader:    strings.NewReader(string(data)),
		Size:      int64(len(data)),
	}, scanStatus)
	if e != nil {
		httpx.Fail(c, e)
		return
	}

	s.Audit.FromContext(c, audit.Entry{Action: "vault.upload", Resource: item.ID,
		Detail: map[string]any{"scan": scanStatus, "size": len(data)}})

	// The response carries the scan truth so the UI can show an honest badge.
	httpx.Created(c, gin.H{
		"item": item,
		"scan": gin.H{
			"status":         scanStatus,
			"antivirus_available": av.Available,
			"reason":         av.Reason,
		},
	})
}

func allowedUploadType(detected, name string) bool {
	switch {
	case detected == "application/pdf",
		detected == "image/jpeg",
		detected == "image/png",
		detected == "image/webp",
		detected == "image/tiff",
		strings.HasPrefix(detected, "text/plain"):
		return true
	case detected == "application/octet-stream":
		// Some TIFFs and plain text files sniff as octet-stream; accept only by
		// extension, and the AV scan above still applies.
		lower := strings.ToLower(name)
		return strings.HasSuffix(lower, ".tiff") || strings.HasSuffix(lower, ".tif") || strings.HasSuffix(lower, ".txt")
	}
	return false
}

func (s *Server) handleVaultDownload(c *gin.Context) {
	uid := c.GetString("user_id")
	rc, item, e := s.Vault.Open(c.Request.Context(), uid, c.Param("id"))
	if e != nil {
		httpx.Fail(c, e)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "vault.download", Resource: c.Param("id")})
	c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, sanitiseFileName(item.FileName)))
	c.Header("X-Content-SHA256", item.SHA256)
	c.DataFromReader(http.StatusOK, item.SizeBytes, item.Mime, rc, nil)
}

func (s *Server) handleVaultDelete(c *gin.Context) {
	uid := c.GetString("user_id")
	if e := s.Vault.Delete(c.Request.Context(), uid, c.Param("id")); e != nil {
		httpx.Fail(c, e)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "vault.delete", Resource: c.Param("id")})
	httpx.OK(c, gin.H{"ok": true})
}

func (s *Server) handleVaultCategories(c *gin.Context) {
	httpx.OK(c, gin.H{"categories": vault.Categories()})
}

func (s *Server) handleVaultExpiring(c *gin.Context) {
	days := 60
	if v := c.Query("days"); v != "" {
		fmt.Sscanf(v, "%d", &days)
	}
	items, e := s.Vault.Expiring(c.Request.Context(), c.GetString("user_id"), days)
	if e != nil {
		httpx.Fail(c, e)
		return
	}
	httpx.OK(c, gin.H{"items": items, "within_days": days})
}

func sanitiseFileName(name string) string {
	if name == "" {
		return "document"
	}
	clean := strings.Map(func(r rune) rune {
		if r == '/' || r == '\\' || r == '"' || r < 32 {
			return '-'
		}
		return r
	}, name)
	return clean
}

// ---------------------------------------------------------------- integrity

// handleIntegrityHash hashes an uploaded file without storing it. This is the
// "verify a document is unchanged" tool: the user compares the hash with the one
// recorded earlier.
func (s *Server) handleIntegrityHash(c *gin.Context) {
	data, name, e := readUpload(c)
	if e != nil {
		httpx.Fail(c, e)
		return
	}
	sum := sha256.Sum256(data)
	httpx.OK(c, gin.H{
		"sha256":     hex.EncodeToString(sum[:]),
		"size_bytes": len(data),
		"file_name":  name,
		"note_en":    "A SHA-256 hash is a fingerprint, not encryption. The same file always gives the same hash; any change produces a completely different one.",
		"note_hi":    "SHA-256 हैश एक फिंगरप्रिंट है, एन्क्रिप्शन नहीं। एक ही फ़ाइल का हैश हमेशा वही रहता है; कोई भी बदलाव पूरी तरह अलग हैश देता है।",
	})
}

func (s *Server) handleIntegrityList(c *gin.Context) {
	rows, err := s.Store.DB.Query(
		`SELECT id, label, sha256, size_bytes, COALESCE(file_name,''), created_at
		 FROM integrity_records WHERE owner_id = ? ORDER BY created_at DESC`, c.GetString("user_id"))
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	defer rows.Close()
	out := []gin.H{}
	for rows.Next() {
		var id, label, hash, name, created string
		var size int64
		if err := rows.Scan(&id, &label, &hash, &size, &name, &created); err == nil {
			out = append(out, gin.H{"id": id, "label": label, "sha256": hash, "size_bytes": size, "file_name": name, "created_at": created})
		}
	}
	httpx.OK(c, gin.H{"records": out})
}

func (s *Server) handleIntegrityRecord(c *gin.Context) {
	// Accept either an uploaded file or an existing vault item.
	if itemID := c.PostForm("vault_item_id"); itemID != "" {
		uid := c.GetString("user_id")
		items, e := s.Vault.List(c.Request.Context(), uid)
		if e != nil {
			httpx.Fail(c, e)
			return
		}
		for _, it := range items {
			if it.ID == itemID {
				s.insertIntegrity(c, it.Title, it.SHA256, it.SizeBytes, it.FileName)
				return
			}
		}
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	data, name, e := readUpload(c)
	if e != nil {
		httpx.Fail(c, e)
		return
	}
	sum := sha256.Sum256(data)
	label := c.PostForm("label")
	if label == "" {
		label = name
	}
	s.insertIntegrity(c, label, hex.EncodeToString(sum[:]), int64(len(data)), name)
}

func (s *Server) insertIntegrity(c *gin.Context, label, hash string, size int64, name string) {
	id := newID()
	_, err := s.Store.DB.Exec(
		`INSERT INTO integrity_records (id, owner_id, label, sha256, size_bytes, file_name, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`, id, c.GetString("user_id"), label, hash, size, name, nowUTC())
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "integrity.record", Resource: id})
	httpx.Created(c, gin.H{"id": id, "label": label, "sha256": hash, "size_bytes": size, "file_name": name})
}

// handleIntegrityCompare answers one question: is this file byte-identical to
// the one recorded? It reports "unknown" when the record does not exist, and
// never invents a match.
func (s *Server) handleIntegrityCompare(c *gin.Context) {
	recordID := c.PostForm("record_id")
	var expected, label string
	var expectedSize int64
	err := s.Store.DB.QueryRow(`SELECT sha256, label, size_bytes FROM integrity_records WHERE id = ?`, recordID).
		Scan(&expected, &label, &expectedSize)
	if err == sql.ErrNoRows {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	data, _, e := readUpload(c)
	if e != nil {
		httpx.Fail(c, e)
		return
	}
	sum := sha256.Sum256(data)
	got := hex.EncodeToString(sum[:])
	match := got == expected

	msgEN, msgHI := "", ""
	switch {
	case match:
		msgEN = "This file is byte-for-byte identical to the recorded version. Nothing has changed."
		msgHI = "यह फ़ाइल दर्ज संस्करण से बिल्कुल मिलती-जुलती है। कुछ नहीं बदला।"
	case len(data) != int(expectedSize):
		msgEN = "This file is different: even the size does not match the recorded version."
		msgHI = "यह फ़ाइल अलग है: आकार भी दर्ज संस्करण से मेल नहीं खाता।"
	default:
		msgEN = "This file is the same size but different content — it has been modified or re-saved."
		msgHI = "आकार वही है पर सामग्री अलग है — फ़ाइल बदली या दोबारा सेव की गई है।"
	}

	httpx.OK(c, gin.H{
		"match":           match,
		"record_label":    label,
		"expected_sha256": expected,
		"actual_sha256":   got,
		"expected_size":   expectedSize,
		"actual_size":     len(data),
		"message_en":      msgEN,
		"message_hi":      msgHI,
		"limitations_en":  "A matching hash proves this file is identical to the one you recorded. It does not prove the original document was genuine.",
		"limitations_hi":  "मिलता हैश साबित करता है कि यह फ़ाइल आपके दर्ज संस्करण जैसी ही है। इससे यह साबित नहीं होता कि मूल दस्तावेज़ असली था।",
	})
}

func readUpload(c *gin.Context) ([]byte, string, *httpx.Error) {
	file, header, err := c.Request.FormFile("file")
	if err != nil {
		return nil, "", httpx.ErrBadRequest("Choose a file.")
	}
	defer file.Close()
	if header.Size > 25<<20 {
		return nil, "", httpx.E(413, "FILE_TOO_LARGE", "That file is larger than 25 MB.", "यह फ़ाइल 25 MB से बड़ी है।")
	}
	data, err := io.ReadAll(io.LimitReader(file, 25<<20))
	if err != nil {
		return nil, "", httpx.ErrBadRequest("The upload was interrupted. Try again.")
	}
	return data, header.Filename, nil
}
