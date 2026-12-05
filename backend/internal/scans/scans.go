// Package scans wraps the two optional local tools: ClamAV and Tesseract.
//
// Both are genuinely optional. When they are missing the app keeps working and
// reports "unavailable" — it never pretends a file was scanned.
package scans

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

// AVResult is what we know about a file's malware scan.
type AVResult struct {
	Available     bool   `json:"available"`
	Status        string `json:"status"` // clean | infected | unscanned
	Signature     string `json:"signature,omitempty"`
	EngineVersion string `json:"engine_version,omitempty"`
	Reason        string `json:"reason,omitempty"`
}

type Service struct {
	clamAddr   string
	tesseract  string
	ocrLangs   string
}

func New(clamAddr, tesseractBin, ocrLangs string) *Service {
	return &Service{clamAddr: clamAddr, tesseract: tesseractBin, ocrLangs: ocrLangs}
}

// ClamAvailable pings clamd with a PING command.
func (s *Service) ClamAvailable() (bool, string) {
	if s.clamAddr == "" {
		return false, "ClamAV is not configured (set LEGALEASE_CLAMAV_ADDR to enable)."
	}
	conn, err := net.DialTimeout("tcp", s.clamAddr, 700*time.Millisecond)
	if err != nil {
		return false, "ClamAV is not running on " + s.clamAddr + ". Files are stored as 'unscanned'."
	}
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(2 * time.Second))
	if _, err := conn.Write([]byte("zPING\x00")); err != nil {
		return false, "ClamAV did not accept the ping."
	}
	buf := make([]byte, 64)
	n, err := conn.Read(buf)
	if err != nil || !strings.Contains(strings.ToUpper(string(buf[:n])), "PONG") {
		return false, "ClamAV is running but did not answer the ping."
	}
	return true, ""
}

// ScanBytes sends the file to clamd with INSTREAM and returns the verdict.
func (s *Service) ScanBytes(ctx context.Context, data []byte) AVResult {
	ok, reason := s.ClamAvailable()
	if !ok {
		return AVResult{Available: false, Status: "unscanned", Reason: reason}
	}
	d := net.Dialer{Timeout: 2 * time.Second}
	conn, err := d.DialContext(ctx, "tcp", s.clamAddr)
	if err != nil {
		return AVResult{Available: false, Status: "unscanned", Reason: "Could not connect to ClamAV."}
	}
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(30 * time.Second))

	if _, err := conn.Write([]byte("zINSTREAM\x00")); err != nil {
		return AVResult{Available: false, Status: "unscanned", Reason: "ClamAV write failed."}
	}
	// Stream in 8 KB chunks: 4-byte big-endian length, then the bytes.
	const chunk = 8192
	for off := 0; off < len(data); off += chunk {
		end := off + chunk
		if end > len(data) {
			end = len(data)
		}
		part := data[off:end]
		header := []byte{byte(len(part) >> 24), byte(len(part) >> 16), byte(len(part) >> 8), byte(len(part))}
		if _, err := conn.Write(header); err != nil {
			return AVResult{Available: false, Status: "unscanned", Reason: "ClamAV stream interrupted."}
		}
		if _, err := conn.Write(part); err != nil {
			return AVResult{Available: false, Status: "unscanned", Reason: "ClamAV stream interrupted."}
		}
	}
	if _, err := conn.Write([]byte{0, 0, 0, 0}); err != nil {
		return AVResult{Available: false, Status: "unscanned", Reason: "ClamAV stream end failed."}
	}

	reply, err := bufio.NewReader(conn).ReadString('\x00')
	if err != nil && reply == "" {
		return AVResult{Available: false, Status: "unscanned", Reason: "ClamAV gave no reply."}
	}
	reply = strings.Trim(reply, "\x00\r\n ")
	if strings.Contains(strings.ToUpper(reply), "FOUND") {
		return AVResult{Available: true, Status: "infected", Signature: reply}
	}
	if strings.Contains(strings.ToUpper(reply), "OK") {
		return AVResult{Available: true, Status: "clean"}
	}
	return AVResult{Available: false, Status: "unscanned", Reason: "Unexpected ClamAV reply: " + reply}
}

// OCRAvailable reports whether the tesseract binary exists and which languages
// are installed. It never guesses: an unknown language is reported as missing.
func (s *Service) OCRAvailable() (bool, []string, string) {
	path, err := exec.LookPath(s.tesseract)
	if err != nil {
		return false, nil, "Tesseract is not installed. OCR is disabled (set LEGALEASE_TESSERACT_BIN if it is installed elsewhere)."
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	out, err := exec.CommandContext(ctx, path, "--list-langs").Output()
	if err != nil {
		return false, nil, "Tesseract is installed but could not list its languages."
	}
	langs := []string{}
	for _, line := range strings.Split(string(out), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.EqualFold(line, "List of available languages") {
			continue
		}
		if strings.HasPrefix(line, "List of available") {
			continue
		}
		langs = append(langs, line)
	}
	return true, langs, ""
}

// OCR runs tesseract on a temp file and returns the text. The subprocess is
// killed on timeout and the temp files are always removed.
func (s *Service) OCR(ctx context.Context, data []byte, ext string) (string, error) {
	path, err := exec.LookPath(s.tesseract)
	if err != nil {
		return "", errors.New("tesseract not installed")
	}
	dir, err := os.MkdirTemp("", "legalease-ocr-")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(dir)

	if ext == "" {
		ext = ".png"
	}
	in := filepath.Join(dir, "input"+ext)
	if err := os.WriteFile(in, data, 0o600); err != nil {
		return "", err
	}
	ctx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()
	outBase := filepath.Join(dir, "out")
	cmd := exec.CommandContext(ctx, path, in, outBase, "-l", s.ocrLangs, "--psm", "3")
	cmd.Stderr = nil
	if err := cmd.Run(); err != nil {
		return "", fmt.Errorf("tesseract failed: %w", err)
	}
	b, err := os.ReadFile(outBase + ".txt")
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(string(b)), nil
}
