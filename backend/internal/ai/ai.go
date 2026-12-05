// Package ai is the provider-independent AI layer.
//
// The narrow Provider interface is the whole design (docs/adr/005): if the AI
// provider is "none" or unreachable, every calling feature falls back to the
// curated knowledge base and the UI says so. Nothing else in the app knows
// which vendor is configured.
package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

type Message struct {
	Role    string `json:"role"` // system | user | assistant
	Content string `json:"content"`
}

type Provider interface {
	Name() string
	Model() string
	IsLocal() bool
	Chat(ctx context.Context, msgs []Message) (string, error)
}

// ErrDisabled is returned when the app is running without AI on purpose.
var ErrDisabled = errors.New("ai: no provider configured")

// Settings is what the admin screen edits and what the runtime uses.
type Settings struct {
	Provider    string `json:"provider"` // none | ollama | gemini | openai_compatible
	Model       string `json:"model"`
	BaseURL     string `json:"base_url"`
	AllowRemote bool   `json:"allow_remote"`
	// APIKey is never serialised to the browser. It only exists server-side.
	APIKey  string `json:"-"`
	HasKey  bool   `json:"has_key"`
	Timeout int    `json:"timeout_seconds"`
}

// New builds a provider from settings. It returns nil when AI is off, which is
// the normal, expected state.
func New(s Settings) Provider {
	timeout := time.Duration(s.Timeout) * time.Second
	if timeout <= 0 {
		timeout = 60 * time.Second
	}
	httpc := &http.Client{Timeout: timeout}

	switch s.Provider {
	case "ollama":
		base := s.BaseURL
		if base == "" {
			base = "http://127.0.0.1:11434"
		}
		return &ollama{base: strings.TrimRight(base, "/"), model: s.Model, http: httpc}
	case "gemini":
		if s.APIKey == "" || !s.AllowRemote {
			return nil
		}
		base := s.BaseURL
		if base == "" {
			base = "https://generativelanguage.googleapis.com"
		}
		return &gemini{base: strings.TrimRight(base, "/"), model: s.Model, key: s.APIKey, http: httpc}
	case "openai_compatible":
		if !s.AllowRemote {
			return nil
		}
		base := s.BaseURL
		if base == "" {
			base = "https://api.groq.com/openai"
		}
		return &openAICompatible{base: strings.TrimRight(base, "/"), model: s.Model, key: s.APIKey, http: httpc}
	default:
		return nil
	}
}

// ---------------------------------------------------------------- ollama

type ollama struct {
	base  string
	model string
	http  *http.Client
}

func (o *ollama) Name() string  { return "ollama" }
func (o *ollama) Model() string { return o.model }
func (o *ollama) IsLocal() bool {
	return strings.Contains(o.base, "127.0.0.1") || strings.Contains(o.base, "localhost")
}

func (o *ollama) Chat(ctx context.Context, msgs []Message) (string, error) {
	body, _ := json.Marshal(map[string]any{"model": o.model, "messages": msgs, "stream": false})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, o.base+"/api/chat", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := o.http.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("ollama: status %d: %s", resp.StatusCode, truncate(string(raw), 200))
	}
	var out struct {
		Message struct {
			Content string `json:"content"`
		} `json:"message"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return "", err
	}
	return strings.TrimSpace(out.Message.Content), nil
}

// ---------------------------------------------------------------- gemini

type gemini struct {
	base  string
	model string
	key   string
	http  *http.Client
}

func (g *gemini) Name() string  { return "gemini" }
func (g *gemini) Model() string { return g.model }
func (g *gemini) IsLocal() bool { return false }

func (g *gemini) Chat(ctx context.Context, msgs []Message) (string, error) {
	// Gemini uses "model" for assistant turns and a separate systemInstruction.
	var system strings.Builder
	contents := make([]map[string]any, 0, len(msgs))
	for _, m := range msgs {
		switch m.Role {
		case "system":
			system.WriteString(m.Content)
			system.WriteString("\n")
		case "assistant":
			contents = append(contents, map[string]any{"role": "model", "parts": []map[string]string{{"text": m.Content}}})
		default:
			contents = append(contents, map[string]any{"role": "user", "parts": []map[string]string{{"text": m.Content}}})
		}
	}
	payload := map[string]any{"contents": contents}
	if system.Len() > 0 {
		payload["systemInstruction"] = map[string]any{"parts": []map[string]string{{"text": system.String()}}}
	}
	body, _ := json.Marshal(payload)
	url := fmt.Sprintf("%s/v1beta/models/%s:generateContent?key=%s", g.base, g.model, g.key)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := g.http.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("gemini: status %d: %s", resp.StatusCode, truncate(string(raw), 200))
	}
	var out struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
		} `json:"candidates"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return "", err
	}
	if len(out.Candidates) == 0 || len(out.Candidates[0].Content.Parts) == 0 {
		return "", errors.New("gemini: empty response")
	}
	return strings.TrimSpace(out.Candidates[0].Content.Parts[0].Text), nil
}

// ------------------------------------------------- openai-compatible

type openAICompatible struct {
	base  string
	model string
	key   string
	http  *http.Client
}

func (o *openAICompatible) Name() string  { return "openai_compatible" }
func (o *openAICompatible) Model() string { return o.model }
func (o *openAICompatible) IsLocal() bool {
	return strings.Contains(o.base, "127.0.0.1") || strings.Contains(o.base, "localhost")
}

func (o *openAICompatible) Chat(ctx context.Context, msgs []Message) (string, error) {
	body, _ := json.Marshal(map[string]any{"model": o.model, "messages": msgs, "temperature": 0.2})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, o.base+"/v1/chat/completions", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	if o.key != "" {
		req.Header.Set("Authorization", "Bearer "+o.key)
	}
	resp, err := o.http.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("openai-compatible: status %d: %s", resp.StatusCode, truncate(string(raw), 200))
	}
	var out struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return "", err
	}
	if len(out.Choices) == 0 {
		return "", errors.New("openai-compatible: empty response")
	}
	return strings.TrimSpace(out.Choices[0].Message.Content), nil
}

func truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n] + "…"
}

// Redact removes Indian identifiers before any text leaves this computer.
// It is intentionally conservative: over-redacting is safe, leaking is not.
func Redact(s string) (string, int) {
	count := 0
	patterns := []struct{ re, repl string }{
		{`\b[2-9]\d{3}\s?\d{4}\s?\d{4}\b`, "[AADHAAR_REDACTED]"},          // Aadhaar-like
		{`\b[A-Z]{5}\d{4}[A-Z]\b`, "[PAN_REDACTED]"},                      // PAN
		{`\b\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}\b`, "[GSTIN_REDACTED]"}, // GSTIN
		{`\b[A-Z]{4}0[A-Z0-9]{6}\b`, "[IFSC_REDACTED]"},                   // IFSC
		{`\b(?:\+91[\s-]?)?[6-9]\d{9}\b`, "[PHONE_REDACTED]"},             // mobile
		{`[\w.+-]+@[\w-]+\.[\w.]{2,}`, "[EMAIL_REDACTED]"},                // email
		{`\b\d{9,18}\b`, "[ACCOUNT_REDACTED]"},                            // long numbers
	}
	out := s
	for _, p := range patterns {
		out = replaceCount(p.re, out, p.repl, &count)
	}
	return out, count
}
