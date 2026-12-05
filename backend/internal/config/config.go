package config

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

// Config is the whole runtime configuration of the app.
//
// Everything comes from environment variables so that the same binary runs
// locally, in Docker, and (later) on a server without code changes.
// Secrets are ONLY ever read from the environment — never from a file we commit
// and never from the database.
type Config struct {
	AppName  string
	Version  string
	Env      string // "development" | "production"
	Addr     string // e.g. "127.0.0.1:8787"
	DataDir  string // ~/.legalease by default
	DBPath   string
	VaultDir string
	LogLevel string

	// Session settings
	SessionIdleHours int
	SecureCookies    bool

	// Crypto. MasterKeyHex protects vault files. VaultPassphrase gates unlocking
	// the vault for a session. Both must be set in production; in development the
	// server generates a random one and prints a warning.
	MasterKeyHex   string
	VaultPassphrase string

	// Optional local services
	ClamAVAddr string // "127.0.0.1:3310"; empty disables
	TesseractBin string
	TesseractLangs string

	// AI (all optional). If AIProvider is "none" every AI feature degrades to
	// the curated knowledge base and the UI shows "AI is off".
	AIProvider string // none | ollama | gemini | openai_compatible
	AIModel    string
	AIBaseURL  string
	AIAPIKey   string
	AIAllowRemote bool
	AITimeoutSeconds int

	// Demo / exhibition
	SeedDemo bool
	DemoMode bool // served to the frontend as a visible "synthetic data" banner
}

func Load() Config {
	// `.env` first, then the environment (which always wins) — see loadenv.go.
	loadDotEnv()

	dataDir := env("LEGALEASE_DATA_DIR", defaultDataDir())
	cfg := Config{
		AppName:          "LegalEase AI",
		Version:          env("LEGALEASE_VERSION", "0.1.0"),
		Env:              env("LEGALEASE_ENV", "development"),
		Addr:             env("LEGALEASE_ADDR", "127.0.0.1:8787"),
		DataDir:          dataDir,
		DBPath:           env("LEGALEASE_DB_PATH", filepath.Join(dataDir, "legalease.db")),
		VaultDir:         env("LEGALEASE_VAULT_DIR", filepath.Join(dataDir, "vault")),
		LogLevel:         env("LEGALEASE_LOG_LEVEL", "info"),
		SessionIdleHours: envInt("LEGALEASE_SESSION_HOURS", 24),
		SecureCookies:    envBool("LEGALEASE_SECURE_COOKIES", false),
		MasterKeyHex:     env("LEGALEASE_MASTER_KEY", ""),
		VaultPassphrase:  env("LEGALEASE_VAULT_PASSPHRASE", ""),
		ClamAVAddr:       env("LEGALEASE_CLAMAV_ADDR", ""),
		TesseractBin:     env("LEGALEASE_TESSERACT_BIN", "tesseract"),
		TesseractLangs:   env("LEGALEASE_TESSERACT_LANGS", "eng+hin"),
		AIProvider:       strings.ToLower(env("LEGALEASE_AI_PROVIDER", "none")),
		AIModel:          env("LEGALEASE_AI_MODEL", ""),
		AIBaseURL:        env("LEGALEASE_AI_BASE_URL", ""),
		AIAPIKey:         env("LEGALEASE_AI_API_KEY", ""),
		AIAllowRemote:    envBool("LEGALEASE_AI_ALLOW_REMOTE", false),
		AITimeoutSeconds: envInt("LEGALEASE_AI_TIMEOUT", 60),
		SeedDemo:         envBool("LEGALEASE_SEED_DEMO", true),
		DemoMode:         envBool("LEGALEASE_DEMO_MODE", false),
	}
	if cfg.AIModel == "" {
		cfg.AIModel = defaultModel(cfg.AIProvider)
	}
	if cfg.AIBaseURL == "" {
		cfg.AIBaseURL = defaultBaseURL(cfg.AIProvider)
	}
	return cfg
}

// IsProduction reports whether we should be strict (Secure cookies, no seeded demo
// admin password, etc).
func (c Config) IsProduction() bool { return c.Env == "production" }

func (c Config) AIEnabled() bool {
	return c.AIProvider != "" && c.AIProvider != "none"
}

// AIUsesNetwork reports whether calling the provider leaves this machine.
// Ollama on localhost does not; Gemini and hosted OpenAI-compatible endpoints do.
func (c Config) AIUsesNetwork() bool {
	switch c.AIProvider {
	case "gemini", "openai_compatible":
		return true
	default:
		return false
	}
}

func defaultDataDir() string {
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		return ".legalease"
	}
	return filepath.Join(home, ".legalease")
}

func defaultModel(provider string) string {
	switch provider {
	case "ollama":
		return "qwen2.5:3b"
	case "gemini":
		return "gemini-2.0-flash"
	case "openai_compatible":
		return "llama-3.1-8b-instant"
	default:
		return ""
	}
}

func defaultBaseURL(provider string) string {
	switch provider {
	case "ollama":
		return "http://127.0.0.1:11434"
	case "gemini":
		return "https://generativelanguage.googleapis.com"
	case "openai_compatible":
		return "https://api.groq.com/openai"
	default:
		return ""
	}
}

func env(key, fallback string) string {
	if v, ok := os.LookupEnv(key); ok && strings.TrimSpace(v) != "" {
		return strings.TrimSpace(v)
	}
	return fallback
}

func envInt(key string, fallback int) int {
	if v, ok := os.LookupEnv(key); ok {
		if n, err := strconv.Atoi(strings.TrimSpace(v)); err == nil {
			return n
		}
	}
	return fallback
}

func envBool(key string, fallback bool) bool {
	if v, ok := os.LookupEnv(key); ok {
		if b, err := strconv.ParseBool(strings.TrimSpace(v)); err == nil {
			return b
		}
	}
	return fallback
}
