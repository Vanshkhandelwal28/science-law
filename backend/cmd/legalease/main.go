// Command legalease runs the whole application: one process, one binary.
//
// Start-up order matters and is deliberate:
//
//	config → logger → data dirs → database + schema → content seed →
//	audit → auth → vault → scan tools → AI provider → HTTP server
//
// Every step that can fail loudly (a corrupt database, an unwritable data
// directory) fails here, at boot, instead of inside a citizen's request.
//
// Run it with:
//
//	go run ./cmd/legalease            # development, listens on 127.0.0.1:8787
//	go run ./cmd/legalease -h         # see the flags
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/legalease-ai/legalease/backend/internal/ai"
	"github.com/legalease-ai/legalease/backend/internal/audit"
	"github.com/legalease-ai/legalease/backend/internal/auth"
	"github.com/legalease-ai/legalease/backend/internal/config"
	"github.com/legalease-ai/legalease/backend/internal/scans"
	"github.com/legalease-ai/legalease/backend/internal/server"
	"github.com/legalease-ai/legalease/backend/internal/store"
	"github.com/legalease-ai/legalease/backend/internal/vault"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintf(os.Stderr, "\n  LegalEase could not start: %v\n\n", err)
		os.Exit(1)
	}
}

func run() error {
	// -spa lets a developer point at a built React bundle in an unusual place.
	// The default is the path `make build` produces.
	spaDir := flag.String("spa", "web/dist", "directory holding the built React app (empty string disables it)")
	addr := flag.String("addr", "", "listen address, e.g. 127.0.0.1:8787 (overrides LEGALEASE_ADDR)")
	flag.Parse()

	cfg := config.Load()
	if strings.TrimSpace(*addr) != "" {
		cfg.Addr = *addr
	}

	log := newLogger(cfg)
	log.Info("starting", "app", cfg.AppName, "version", cfg.Version, "env", cfg.Env, "data_dir", cfg.DataDir)

	if err := ensureDirs(cfg); err != nil {
		return err
	}

	// ---------------------------------------------------------------- database
	db, err := store.Open(cfg.DBPath)
	if err != nil {
		return fmt.Errorf("open database (%s): %w", cfg.DBPath, err)
	}
	defer func() { _ = db.Close() }()

	if err := db.SeedContent(context.Background()); err != nil {
		return fmt.Errorf("load demo content: %w", err)
	}
	log.Info("content ready", "db", cfg.DBPath)

	// ------------------------------------------------------------------- audit
	aud := audit.New(db)

	// -------------------------------------------------------------- auth + dev admin
	authSvc := auth.NewService(db, cfg.Env != "production", cfg.SecureCookies, cfg.SessionIdleHours)
	if cfg.IsProduction() && cfg.MasterKeyHex == "" {
		return errors.New("LEGALEASE_MASTER_KEY must be set when LEGALEASE_ENV=production")
	}
	if cfg.MasterKeyHex == "" {
		log.Warn("no LEGALEASE_MASTER_KEY set: a random key is used for this run only, so vault items written now cannot be opened after a restart")
	}
	if cfg.SeedDemo {
		email := envOr("LEGALEASE_DEMO_EMAIL", "admin@legalease.local")
		pass := envOr("LEGALEASE_DEMO_PASSWORD", "demo-admin-1234")
		role, err := authSvc.EnsureDevAccount(context.Background(), email, pass)
		if err != nil {
			return fmt.Errorf("create demo account: %w", err)
		}
		if role != "" {
			log.Warn("demo account created — change this password before any real use",
				"email", email, "role", role, "password_from", "LEGALEASE_DEMO_PASSWORD")
		}
	}

	// ------------------------------------------------------------------- vault
	v, err := vault.New(db, cfg.VaultDir, cfg.VaultPassphrase)
	if err != nil {
		return fmt.Errorf("open vault (%s): %w", cfg.VaultDir, err)
	}

	// ------------------------------------------------------- optional scan tools
	sc := scans.New(cfg.ClamAVAddr, cfg.TesseractBin, cfg.TesseractLangs)
	if ok, reason := sc.ClamAvailable(); ok {
		log.Info("antivirus available", "clamd", cfg.ClamAVAddr)
	} else {
		log.Info("antivirus not available — uploads are marked 'unscanned', never 'clean'", "reason", reason)
	}
	if ok, langs, reason := sc.OCRAvailable(); ok {
		log.Info("OCR available", "languages", strings.Join(langs, ","))
	} else {
		log.Info("OCR not available — text search on uploads is disabled, not faked", "reason", reason)
	}

	// ---------------------------------------------------------------------- AI
	srv := server.New(cfg, log, db, authSvc, aud, v, sc)
	aiSettings := ai.Settings{
		Provider:    cfg.AIProvider,
		Model:       cfg.AIModel,
		BaseURL:     cfg.AIBaseURL,
		APIKey:      cfg.AIAPIKey,
		AllowRemote: cfg.AIAllowRemote,
		Timeout:     cfg.AITimeoutSeconds,
	}
	if p := ai.New(aiSettings); p != nil {
		srv.SetAI(p, aiSettings)
		log.Info("AI provider ready", "provider", p.Name(), "model", p.Model(), "local", p.IsLocal())
		if !p.IsLocal() {
			log.Warn("AI provider is remote: questions are sent off this computer when a citizen uses the assistant, and the UI tells them so before they type")
		}
	} else {
		log.Info("AI is off: the assistant answers from the built-in knowledge base only, and every other feature works normally")
	}

	// ------------------------------------------------------------------- server
	handler := srv.Router(*spaDir)
	httpSrv := &http.Server{
		Addr:              cfg.Addr,
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       60 * time.Second,
		WriteTimeout:      120 * time.Second, // uploads + OCR can be slow
		IdleTimeout:       2 * time.Minute,
	}

	printBanner(cfg, *spaDir)

	errCh := make(chan error, 1)
	go func() {
		if err := httpSrv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)

	select {
	case err := <-errCh:
		return fmt.Errorf("http server: %w", err)
	case <-stop:
		log.Info("shutting down")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	// Lock every unlocked vault key before exiting so nothing stays in memory.
	v.LockAll()
	if err := httpSrv.Shutdown(ctx); err != nil {
		log.Warn("graceful shutdown did not finish", "err", err)
	}
	return nil
}

func newLogger(cfg config.Config) *slog.Logger {
	level := slog.LevelInfo
	switch strings.ToLower(cfg.LogLevel) {
	case "debug":
		level = slog.LevelDebug
	case "warn":
		level = slog.LevelWarn
	case "error":
		level = slog.LevelError
	}
	// Text output on a laptop is easier to read than JSON; production switches.
	var h slog.Handler
	if cfg.IsProduction() {
		h = slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: level})
	} else {
		h = slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{Level: level})
	}
	return slog.New(h)
}

func ensureDirs(cfg config.Config) error {
	for _, d := range []string{
		cfg.DataDir,
		filepath.Join(cfg.DataDir, "vault"),
		filepath.Join(cfg.DataDir, "keys"),
		filepath.Join(cfg.DataDir, "logs"),
	} {
		if err := os.MkdirAll(d, 0o700); err != nil {
			return fmt.Errorf("create %s: %w", d, err)
		}
	}
	return nil
}

func envOr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func printBanner(cfg config.Config, spaDir string) {
	url := "http://" + cfg.Addr
	if strings.HasPrefix(cfg.Addr, ":") {
		url = "http://127.0.0.1" + cfg.Addr
	}
	hasSPA := "no (API only)"
	if info, err := os.Stat(filepath.Join(spaDir, "index.html")); err == nil && !info.IsDir() {
		hasSPA = "yes (" + spaDir + ")"
	}
	fmt.Printf(`
  %s %s
  ---------------------------------------------
  Open          %s
  API           %s/api/v1
  Health        %s/api/v1/healthz
  Built UI      %s
  Data folder   %s
  AI            %s
  Stop          Ctrl+C

`, cfg.AppName, cfg.Version, url, url, url, hasSPA, cfg.DataDir, aiLabel(cfg))
}

func aiLabel(cfg config.Config) string {
	if !cfg.AIEnabled() {
		return "off (knowledge base only)"
	}
	where := "local"
	if cfg.AIUsesNetwork() {
		where = "remote — questions leave this computer"
	}
	return cfg.AIProvider + " / " + cfg.AIModel + " (" + where + ")"
}
