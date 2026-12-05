package server

import (
	"database/sql"
	"fmt"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/legalease-ai/legalease/backend/internal/audit"
	"github.com/legalease-ai/legalease/backend/internal/httpx"
)

// traceSources are the only places DocTrace can look. The list is returned to
// the UI on every check so the coverage statement stays attached to the result.
func (s *Server) handleTraceSources(c *gin.Context) {
	httpx.OK(c, gin.H{"sources": []gin.H{
		{
			"code": "user_report", "enabled": true, "covers_private_accounts": false,
			"name_en": "Links you report yourself", "name_hi": "आपके द्वारा बताए गए लिंक",
			"description_en": "If you find your document somewhere, you can add the link here and we will record it as evidence with a timestamp and hash.",
			"description_hi": "यदि आपको अपना दस्तावेज़ कहीं दिखे, तो लिंक यहाँ जोड़ें — हम उसे समय और हैश के साथ प्रमाण के रूप में दर्ज करेंगे।",
			"limitations_en": "You have to find it yourself. We cannot search for it.",
			"limitations_hi": "यह आपको स्वयं खोजना होगा। हम खोज नहीं सकते।",
		},
		{
			"code": "vault_fingerprint", "enabled": true, "covers_private_accounts": false,
			"name_en": "Fingerprint records in your locker", "name_hi": "आपके लॉकर में फिंगरप्रिंट रिकॉर्ड",
			"description_en": "Every document you store is fingerprinted (SHA-256), so a copy can be matched later if you obtain it.",
			"description_hi": "आपका हर दस्तावेज़ SHA-256 से फिंगरप्रिंट होता है, ताकि बाद में मिली प्रति से मिलान हो सके।",
			"limitations_en": "Matches only work against files you can give us.",
			"limitations_hi": "मिलान केवल उन फ़ाइलों से हो सकता है जो आप हमें दे सकें।",
		},
		{
			"code": "public_web", "enabled": false, "covers_private_accounts": false,
			"name_en": "Public web search (not enabled)", "name_hi": "सार्वजनिक वेब खोज (चालू नहीं)",
			"description_en": "Optionally connect a self-hosted search service to look for public copies. Requires a server and network access, so it is off by default.",
			"description_hi": "सार्वजनिक प्रतियाँ खोजने के लिए वैकल्पिक रूप से स्वयं-होस्टेड खोज सेवा जोड़ें। सर्वर और नेटवर्क चाहिए, इसलिए डिफ़ॉल्ट रूप से बंद है।",
			"limitations_en": "Cannot see private accounts, WhatsApp groups, email, paywalled or unindexed pages.",
			"limitations_hi": "निजी खाते, WhatsApp समूह, ईमेल, सशुल्क या अनइंडेक्स्ड पेज नहीं देख सकता।",
		},
	}})
}

func (s *Server) handleTraceList(c *gin.Context) {
	rows, err := s.Store.DB.Query(
		`SELECT id, COALESCE(vault_item_id,''), label, sha256, COALESCE(phash,''), sensitivity, status,
		        created_at, COALESCE(last_check_at,'')
		 FROM trace_watches WHERE owner_id = ? ORDER BY created_at DESC`, c.GetString("user_id"))
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	defer rows.Close()
	out := []gin.H{}
	for rows.Next() {
		var id, itemID, label, hash, phash, sens, status, created, lastCheck string
		if err := rows.Scan(&id, &itemID, &label, &hash, &phash, &sens, &status, &created, &lastCheck); err == nil {
			// Count found sightings for this watch.
			var found int
			_ = s.Store.DB.QueryRow(`SELECT COALESCE(SUM(found),0) FROM trace_checks WHERE watch_id = ?`, id).Scan(&found)
			out = append(out, gin.H{
				"id": id, "vault_item_id": itemID, "label": label, "sha256": hash, "phash": phash,
				"sensitivity": sens, "status": status, "created_at": created,
				"last_check_at": lastCheck, "sightings": found,
			})
		}
	}
	httpx.OK(c, gin.H{"watches": out})
}

func (s *Server) handleTraceCreate(c *gin.Context) {
	uid := c.GetString("user_id")
	var req struct {
		VaultItemID string `json:"vault_item_id"`
		Label       string `json:"label"`
		Sensitivity string `json:"sensitivity"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the request."))
		return
	}
	if req.VaultItemID == "" {
		httpx.Fail(c, httpx.ErrBadRequest("Choose a document from your locker to watch."))
		return
	}
	if req.Sensitivity == "" {
		req.Sensitivity = "medium"
	}

	var label, hash, fileName string
	err := s.Store.DB.QueryRow(
		`SELECT title, sha256, original_name FROM vault_items WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
		req.VaultItemID, uid).Scan(&label, &hash, &fileName)
	if err == sql.ErrNoRows {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	if req.Label != "" {
		label = req.Label
	}

	id := newID()
	_, err = s.Store.DB.Exec(
		`INSERT INTO trace_watches (id, owner_id, vault_item_id, label, sha256, sensitivity, status, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`, id, uid, req.VaultItemID, label, hash, req.Sensitivity, nowUTC())
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "trace.watch_create", Resource: id})
	httpx.Created(c, gin.H{"id": id, "label": label, "sha256": hash,
		"note_en": "We recorded the fingerprint. This does not mean we are searching the internet — see the source list on the DocTrace page.",
		"note_hi": "फिंगरप्रिंट दर्ज हो गया। इसका अर्थ यह नहीं कि हम इंटरनेट पर खोज रहे हैं — DocTrace पेज पर स्रोत सूची देखें।",
	})
}

func (s *Server) handleTraceDelete(c *gin.Context) {
	res, err := s.Store.DB.Exec(`DELETE FROM trace_watches WHERE id = ? AND owner_id = ?`, c.Param("id"), c.GetString("user_id"))
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "trace.watch_delete", Resource: c.Param("id")})
	httpx.OK(c, gin.H{"ok": true})
}

// handleTraceCheck runs whatever sources are actually enabled and records a row
// per source, including the ones that found nothing. "Checked and not found"
// is information; pretending we searched everything is not.
func (s *Server) handleTraceCheck(c *gin.Context) {
	uid := c.GetString("user_id")
	watchID := c.Param("id")
	var req struct {
		FoundURL string `json:"found_url"`
		Note     string `json:"note"`
	}
	_ = c.ShouldBindJSON(&req)

	var label, hash string
	err := s.Store.DB.QueryRow(`SELECT label, sha256 FROM trace_watches WHERE id = ? AND owner_id = ?`, watchID, uid).
		Scan(&label, &hash)
	if err == sql.ErrNoRows {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}

	type checkRow struct {
		Source     string `json:"source"`
		Found      bool   `json:"found"`
		MessageEN  string `json:"message_en"`
		MessageHI  string `json:"message_hi"`
		CheckedAt  string `json:"checked_at"`
		ID         string `json:"id"`
	}
	checks := []checkRow{}

	// Source 1: the fingerprint itself (always available, offline).
	checks = append(checks, checkRow{
		Source: "vault_fingerprint", Found: false,
		MessageEN: "Fingerprint recorded: " + short(hash) + ". We will match any file you give us against this exact hash.",
		MessageHI: "फिंगरप्रिंट दर्ज: " + short(hash) + "। आपकी दी गई किसी भी फ़ाइल को इस सटीक हैश से मिलाएँगे।",
	})
	// Source 2: user-reported link.
	if strings.TrimSpace(req.FoundURL) != "" {
		found := analyzeFoundURL(req.FoundURL)
		checks = append(checks, checkRow{
			Source: "user_report", Found: true,
			MessageEN: "You reported a sighting at " + found + ". We recorded it as evidence. We did not download the page.",
			MessageHI: "आपने " + found + " पर एक प्रतिलिपि बताई। हमने इसे प्रमाण के रूप में दर्ज किया। हमने पेज डाउनलोड नहीं किया।",
		})
	}
	// Source 3: public web — explicitly not enabled.
	checks = append(checks, checkRow{
		Source: "public_web", Found: false,
		MessageEN: "Public web search is not enabled on this installation, so nothing was searched there.",
		MessageHI: "इस इंस्टॉलेशन पर सार्वजनिक वेब खोज चालू नहीं है, इसलिए वहाँ कुछ नहीं खोजा गया।",
	})

	now := nowUTC()
	out := []gin.H{}
	for _, ch := range checks {
		id := newID()
		foundInt := 0
		if ch.Found {
			foundInt = 1
		}
		_, _ = s.Store.DB.Exec(
			`INSERT INTO trace_checks (id, watch_id, source_code, found, message_en, message_hi, checked_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`, id, watchID, ch.Source, foundInt, ch.MessageEN, ch.MessageHI, now)
		out = append(out, gin.H{"id": id, "source": ch.Source, "found": ch.Found,
			"message_en": ch.MessageEN, "message_hi": ch.MessageHI, "checked_at": now})
	}
	_, _ = s.Store.DB.Exec(`UPDATE trace_watches SET last_check_at = ? WHERE id = ?`, now, watchID)
	s.Audit.FromContext(c, audit.Entry{Action: "trace.check", Resource: watchID,
		Detail: map[string]any{"reported_sighting": req.FoundURL != ""}})

	httpx.OK(c, gin.H{
		"checks": out,
		"coverage_en": "Checked: your fingerprint record" + ternary(req.FoundURL != "", ", the link you reported", "") +
			". Not checked: public web search, private accounts, WhatsApp, email, paywalled or unindexed sites.",
		"coverage_hi": "जाँचा गया: आपका फिंगरप्रिंट रिकॉर्ड" + ternary(req.FoundURL != "", ", आपका बताया लिंक", "") +
			"। नहीं जाँचा: सार्वजनिक वेब खोज, निजी खाते, WhatsApp, ईमेल, सशुल्क या अनइंडेक्स्ड साइट।",
	})
}

// handleMisuseReport drafts a complaint. It never files anything on the citizen's
// behalf — the status vocabulary has no "filed" state until the user says so.
func (s *Server) handleMisuseReport(c *gin.Context) {
	uid := c.GetString("user_id")
	watchID := c.Param("id")
	var req struct {
		FoundURL string `json:"found_url"`
		Kind     string `json:"kind"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.ErrBadRequest("Could not read the request."))
		return
	}
	if req.Kind == "" {
		req.Kind = "cybercrime_portal"
	}

	var label, hash string
	err := s.Store.DB.QueryRow(`SELECT label, sha256 FROM trace_watches WHERE id = ? AND owner_id = ?`, watchID, uid).
		Scan(&label, &hash)
	if err == sql.ErrNoRows {
		httpx.Fail(c, httpx.ErrNotFound)
		return
	}
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}

	body := buildComplaint(label, hash, req.FoundURL, req.Kind)
	id := newID()
	_, err = s.Store.DB.Exec(
		`INSERT INTO misuse_reports (id, owner_id, watch_id, kind, body_md, found_url, status, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, 'drafted', ?)`, id, uid, watchID, req.Kind, body, req.FoundURL, nowUTC())
	if err != nil {
		httpx.Fail(c, httpx.ErrServer)
		return
	}
	s.Audit.FromContext(c, audit.Entry{Action: "trace.misuse_report_draft", Resource: id})
	httpx.Created(c, gin.H{
		"id": id, "body_md": body, "status": "drafted",
		"next_steps_en": []string{
			"Download this draft and print it, or copy it into the online complaint form.",
			"File it yourself at cybercrime.gov.in (or call 1930) — we cannot file on your behalf.",
			"Keep the original document and the delivery receipt. Do not edit the file.",
		},
		"next_steps_hi": []string{
			"इस ड्राफ्ट को डाउनलोड करके प्रिंट करें, या ऑनलाइन शिकायत फ़ॉर्म में कॉपी करें।",
			"cybercrime.gov.in पर स्वयं दर्ज करें (या 1930 पर कॉल करें) — हम आपकी ओर से दर्ज नहीं कर सकते।",
			"मूल दस्तावेज़ और डिलीवरी रसीद सुरक्षित रखें। फ़ाइल को संपादित न करें।",
		},
	})
}

func buildComplaint(label, hash, url, kind string) string {
	var b strings.Builder
	b.WriteString("# Complaint draft — document misuse\n\n")
	b.WriteString("**Status:** DRAFT — not filed. You must submit this yourself.\n\n")
	b.WriteString("## What happened\n\n")
	b.WriteString("A personal document of mine appears to have been shared without my permission.\n\n")
	b.WriteString(fmt.Sprintf("- Document: %s\n", label))
	b.WriteString(fmt.Sprintf("- Cryptographic fingerprint (SHA-256) of my copy: `%s`\n", hash))
	if url != "" {
		b.WriteString(fmt.Sprintf("- Where I found it: %s\n", url))
	}
	b.WriteString(fmt.Sprintf("- Date this draft was created: %s\n\n", nowUTC()))
	b.WriteString("## Why the fingerprint matters\n\n")
	b.WriteString("The SHA-256 value above identifies my file exactly. It does not prove who uploaded it, ")
	b.WriteString("but it lets an investigator confirm whether a recovered file is the same as mine.\n\n")
	b.WriteString("## What I am asking for\n\n")
	switch kind {
	case "platform_abuse":
		b.WriteString("1. Remove the content identified above.\n2. Confirm removal in writing.\n3. Preserve records of who uploaded it.\n")
	case "police_complaint":
		b.WriteString("1. Register my complaint.\n2. Investigate the unauthorised sharing of my document.\n3. Provide an acknowledgement number.\n")
	default:
		b.WriteString("1. Take action on the link identified above.\n2. Record my complaint with a reference number.\n")
	}
	b.WriteString("\n## Where to file\n\n")
	b.WriteString("- National cybercrime portal: https://cybercrime.gov.in\n")
	b.WriteString("- Cybercrime helpline: 1930\n")
	b.WriteString("- Free legal aid: your District Legal Services Authority (Legal Services Authorities Act, 1987)\n\n")
	b.WriteString("---\n")
	b.WriteString("This draft was prepared by LegalEase AI as a writing aid. It is not legal advice, ")
	b.WriteString("and LegalEase has not filed it for you.\n")
	return b.String()
}

func analyzeFoundURL(u string) string {
	u = strings.TrimSpace(u)
	if len(u) > 300 {
		return u[:300] + "…"
	}
	return u
}

func short(hash string) string {
	if len(hash) <= 16 {
		return hash
	}
	return hash[:16] + "…"
}

func ternary(cond bool, a, b string) string {
	if cond {
		return a
	}
	return b
}
