package config

import (
	"bufio"
	"bytes"
	"os"
	"strings"
)

// loadDotEnv gives the `.env` file the same weight as the shell environment.
//
// WHY THIS EXISTS: `.env.example` tells a beginner to `cp .env.example .env`,
// and a process that never reads that file makes the instruction a lie. Rather
// than pull in a dependency, this is the 40 lines it takes to be honest about
// it. The rules are deliberately boring:
//
//   - KEY=VALUE, one per line; blank lines and # comments are skipped
//   - surrounding single or double quotes are stripped
//   - `export KEY=VALUE` is accepted, because people copy lines from shell notes
//   - a variable already present in the real environment ALWAYS wins, so a
//     container or `make run LEGALEASE_AI_PROVIDER=none` is never overridden
//   - a missing file is not an error: environment-only setups are normal
//
// The file is looked for in this order: LEGALEASE_ENV_FILE, ./.env, ../.env.
// The parent directory is included because `make run` starts the binary from
// backend/, while the file a developer edits sits at the repository root.
func loadDotEnv() {
	var candidates []string
	if custom := strings.TrimSpace(os.Getenv("LEGALEASE_ENV_FILE")); custom != "" {
		candidates = []string{custom}
	} else {
		candidates = []string{".env", ".." + string(os.PathSeparator) + ".env"}
	}
	for _, path := range candidates {
		data, err := os.ReadFile(path)
		if err != nil {
			continue
		}
		applyEnvFile(data)
		return // first file found wins; do not merge two files
	}
}

func applyEnvFile(data []byte) {
	scanner := bufio.NewScanner(bytes.NewReader(data))
	// Long values (a base64 master key, a prompt) should not be silently cut.
	scanner.Buffer(make([]byte, 0, 64*1024), 1<<20)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		line = strings.TrimPrefix(line, "export ")
		eq := strings.Index(line, "=")
		if eq <= 0 {
			continue
		}
		key := strings.TrimSpace(line[:eq])
		if key == "" || strings.ContainsAny(key, " \t") {
			continue
		}
		value := strings.TrimSpace(line[eq+1:])
		if len(value) >= 2 {
			first, last := value[0], value[len(value)-1]
			if (first == '"' && last == '"') || (first == '\'' && last == '\'') {
				value = value[1 : len(value)-1]
			}
		}
		// Never override something the operator actually exported.
		if existing, ok := os.LookupEnv(key); ok && strings.TrimSpace(existing) != "" {
			continue
		}
		_ = os.Setenv(key, value)
	}
}
