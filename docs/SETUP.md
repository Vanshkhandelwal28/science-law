# Local setup guide

This guide takes you from an empty machine to a running LegalEase AI on
`http://localhost:5173`, using only free and open-source tools. No account, no
cloud service and no API key is required to get a fully working application.

If you have never run a Go or Node project before, follow the steps in order and
copy the commands exactly. Each step says what it does and how to tell it worked.

---

## 1. What you need

| Tool | Version | Why | How to check |
| --- | --- | --- | --- |
| Node.js | 20 or newer (22 recommended) | builds the React frontend | `node -v` |
| npm | 10 or newer | installs frontend packages | `npm -v` |
| Go | 1.22 or newer | builds and runs the backend | `go version` |
| Git | any | to clone the repo | `git --version` |
| Python 3 | any (optional) | only for the API-contract lint | `python3 --version` |

Optional, and each one shows up in the UI as "on" or "off" rather than being
silently skipped:

| Tool | What it adds | If you skip it |
| --- | --- | --- |
| ClamAV | real malware scanning of uploads | uploads are stored as **not scanned** |
| Tesseract (`eng+hin`) | text extraction from scanned documents | OCR is reported **unavailable** |
| Ollama | local AI answers | assistant answers from the knowledge base |
| A Gemini/OpenAI-compatible key | remote AI answers | not needed at all |

Install Go from <https://go.dev/dl/> and Node from <https://nodejs.org/>. On
Debian/Ubuntu the optional tools are:

```bash
sudo apt install -y clamav clamav-daemon tesseract-ocr tesseract-ocr-hin
sudo systemctl start clamav-daemon
```

---

## 2. Get the code and configure it

```bash
git clone <your-repo-url> science-law
cd science-law

cp .env.example .env
```

The server reads `.env` by itself — there is nothing to `source`. It looks in the
directory it was started from and in that directory's parent, so `make run`
(started in `backend/`) still finds the file at the repository root. A variable
you export in your shell always wins over the file's value, which is handy for a
one-off: `LEGALEASE_AI_PROVIDER=none make run`.

Open `.env` and look at three lines:

```ini
LEGALEASE_ENV=development
LEGALEASE_MASTER_KEY=
LEGALEASE_AI_PROVIDER=none
```

Leave them as they are for the first run. In development, an empty
`LEGALEASE_MASTER_KEY` means a random key is generated per run and the log warns
you about it. That is fine for trying the app; set a real key before you store
documents you care about:

```bash
openssl rand -hex 32      # paste the output into LEGALEASE_MASTER_KEY
```

---

## 3. Install dependencies

```bash
cd web && npm install && cd ..
cd backend && go mod tidy && cd ..
```

* `npm install` downloads React, Vite, Tailwind and React Router into
  `web/node_modules/`. It takes about 15 seconds the first time.
* `go mod tidy` downloads the Go modules and writes `backend/go.sum`. **This step
  is required at least once** — the repository ships `go.mod` without a `go.sum`.

Expected result: both commands finish without errors.

---

## 4. Run it (development mode)

Use `make dev` from the project root. It runs the two processes the app needs:

```bash
make dev
```

```
API   → http://127.0.0.1:8787
UI    → http://127.0.0.1:5173  (open this one)
```

* The **Go API** on port 8787 owns the database, the encryption, the rule engine
  and all the checks.
* The **Vite dev server** on port 5173 serves the React app and forwards every
  `/api/...` request to 8787. That is why you open 5173 and never see a CORS
  error.

No `make`? Run the two halves in two terminals:

```bash
# terminal 1 — backend
cd backend && go run ./cmd/legalease -addr 127.0.0.1:8787 -spa ../web/dist

# terminal 2 — frontend
cd web && npm run dev
```

### First start creates:

* `~/.legalease/legalease.db` — SQLite database (schema + demo content)
* `~/.legalease/vault/` — encrypted locker files
* `~/.legalease/keys/` — the vault salt and key-check file
* an admin account: `admin@legalease.local` / the password in
  `LEGALEASE_DEMO_PASSWORD` (default `demo-admin-1234`)

The server log prints a warning about that account. Change the password (or set
`LEGALEASE_SEED_DEMO=false`) before any real use.

### No Go yet? Run the UI against the dev stub

If you only want to look at the interface — or you are on a machine without Go —
there is a stand-in API that needs nothing but Node:

```bash
make deps        # npm install, once
make e2e-stub    # stub API on :8787 + Vite on :5173
```

`devstub/server.mjs` implements the routes in `api/openapi.yaml` over in-memory
data, including sessions, CSRF and the role checks, so the UI behaves normally.
Two things it is not: it is not the backend (no database, no encryption, no
ClamAV, no OCR) and it forgets everything when you stop it. The pages that would
lie if the stub guessed — verification, antivirus, OCR, DocTrace — report
"unavailable", exactly as the real build does without those tools.

To check the contract itself, with the stub (or the real API) running:

```bash
node devstub/smoke.mjs         # ~70 assertions, exit code 1 on failure
```

That script is worth keeping: pointed at the Go backend, it is the shortest way
to tell whether a handler still matches the frontend.

### Open the app

1. Go to <http://localhost:5173>.
2. Sign in with the demo admin account.
3. The dashboard should show zeros, and **Services → Domicile certificate**
   should show the seeded steps, documents and rejection reasons.

---

## 4b. Put synthetic data in it (for a demo or an exhibition)

A fresh database has content (services, schemes, templates) but no citizen
records, so the dashboards look empty. One command fills them, and it is safe to
run twice:

```bash
make demo-data      # with the app running on :8787
```

It signs in as the admin, creates the citizen/notary/vendor accounts, promotes
their roles, links a directory listing to each provider, and then — as the
citizen — saves a draft document, a tracked application with a reminder, a locker
item with an integrity fingerprint and a DocTrace watch, plus two scan results.

It works through the public API, not the database, so it also proves that the
routes, the CSRF check and the role rules all work on your machine. If a step
fails it prints the exact request and response instead of guessing.

| Env var it reads | Why |
| --- | --- |
| `LEGALEASE_URL` | defaults to `http://127.0.0.1:8787` |
| `LEGALEASE_DEMO_EMAIL` / `LEGALEASE_DEMO_PASSWORD` | the admin account it uses |
| `LEGALEASE_VAULT_PASSPHRASE` | needed to unlock the vault and store the sample file; without it the locker step is skipped and said so |

Everything it writes is synthetic and clearly labelled. Delete it all with
`make reset-data` and start again.

---

## 5. Where your data lives

Everything is local. Nothing is sent to any server unless you explicitly turn on
a remote AI provider.

```
~/.legalease/
├── legalease.db      SQLite database (users, content, scans, audit log)
├── legalease.db-wal  SQLite write-ahead log
├── vault/            encrypted document files
└── keys/             vault salt + key-check blob (no passphrase is stored)
```

To wipe everything and start fresh:

```bash
make reset-data      # asks for confirmation, deletes ~/.legalease
```

To move the folder elsewhere, set `LEGALEASE_DATA_DIR=/path/to/folder` in `.env`.

---

## 6. Which file do I edit?

```
science-law/
├── Makefile                  the commands you will actually type
├── .env.example              every setting, documented, no secrets
├── api/openapi.yaml          the API contract the frontend codes against
│
├── backend/                  Go service — one binary
│   ├── cmd/legalease/main.go  start-up order: config → db → seed → services → HTTP
│   └── internal/
│       ├── auth/              sessions, argon2id passwords, RBAC, CSRF
│       ├── server/            HTTP handlers; one file per module
│       ├── store/             SQLite schema + seeding
│       ├── contentseed/       the demo content pack (services, schemes, templates)
│       ├── schemes/           three-valued eligibility rules
│       ├── cyber/             URL/QR/message/file analysis
│       ├── vault/             AES-GCM encryption with Argon2id key wrapping
│       ├── scans/             optional ClamAV + Tesseract
│       ├── ai/                provider interface, guardrails, redaction
│       └── audit/             hash-chained audit log
│
└── web/                      React app — the part most changes start in
    ├── vite.config.ts         dev proxy to :8787
    └── src/
        ├── App.tsx            every route in one place
        ├── components/        Layout, UI kit, scan result renderer
        ├── lib/               api client, auth, i18n, types
        └── pages/             one file per screen (23 screens)
```

Common jobs:

| I want to… | Edit |
| --- | --- |
| change wording on a screen | the relevant `web/src/pages/*.tsx` (strings are inline `pick('English','हिंदी')`) |
| add a navigation link | `web/src/components/Layout.tsx` → `GROUPS` |
| add a screen | new file in `web/src/pages/`, one `<Route>` in `web/src/App.tsx` |
| change an API call | `web/src/lib/api.ts` and the handler in `backend/internal/server/` |
| add or fix demo content | `backend/internal/contentseed/*.go` |
| change the database shape | `backend/internal/store/schema.go` (idempotent; delete the db to apply fresh) |
| add a new endpoint | handler in `backend/internal/server/handlers_*.go` + route in `server.go` |

---

## 7. Production-style single binary

The Go server can serve the built React app itself, so the final deliverable is
one executable:

```bash
make build          # builds web/dist, then backend/bin/legalease
make run            # serves everything on http://127.0.0.1:8787
```

In that mode there is no Vite and no proxy: the browser talks to one origin, and
the routes fall back to `index.html` so a refresh on `/vault` still works.

---

## 8. Optional integrations

### Local AI with Ollama (no data leaves the machine)

```bash
ollama pull qwen2.5:3b
ollama serve
```

```ini
LEGALEASE_AI_PROVIDER=ollama
LEGALEASE_AI_MODEL=qwen2.5:3b
```

Restart the API. `GET /api/v1/meta` will now show `capabilities.ai.enabled=true`
and `is_local=true`.

### Gemini or another hosted model

```ini
LEGALEASE_AI_PROVIDER=gemini
LEGALEASE_AI_API_KEY=...        # from your provider dashboard
LEGALEASE_AI_ALLOW_REMOTE=true  # explicit second consent
```

Remote providers require **both** the key and `ALLOW_REMOTE=true`, and the UI
shows a warning before anyone types a question. The key is read from the
environment only; there is no field for it in the admin screen, and the browser
only ever learns `has_key: true/false`.

### Antivirus

```bash
sudo systemctl start clamav-daemon
```

```ini
LEGALEASE_CLAMAV_ADDR=127.0.0.1:3310
```

Then `GET /api/v1/meta` reports `capabilities.antivirus.available=true` and
uploads are scanned before being encrypted. Without it, uploads are stored with
`scan_status = "unscanned"` and the locker badge says so.

### OCR

```ini
LEGALEASE_TESSERACT_BIN=tesseract
LEGALEASE_TESSERACT_LANGS=eng+hin
```

If Tesseract is missing the UI says OCR is unavailable — it never pretends the
text was extracted.

---

## 9. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `go: missing go.sum entry` | first build on a fresh clone | `cd backend && go mod tidy` |
| Red banner "Cannot reach the local backend" | API not running, or wrong port | start it: `make api`; check `curl http://127.0.0.1:8787/api/v1/healthz` |
| Port 8787 already in use | an older instance is still running | `lsof -i :8787` then stop it, or `LEGALEASE_ADDR=127.0.0.1:8790 make api` |
| Login says the password is wrong | the demo account already existed with an older password | `make reset-data` and restart, or register a second account |
| "Last admin cannot be demoted" | safety rule in `handleAdminSetRole` | promote another user first |
| Vault says "locked" after restart | the key lives in memory only | unlock with your passphrase (or set `LEGALEASE_VAULT_PASSPHRASE` for demos) |
| Vault items unreadable after a restart | the master key changed because it was generated per run | set a fixed `LEGALEASE_MASTER_KEY` in `.env` |
| Antivirus shows "not installed" | `clamd` is not running or the address is wrong | `sudo systemctl status clamav-daemon` |
| Hindi text looks wrong | fonts missing on the machine | install `fonts-noto-devanagari` (Linux) or use Chrome on Windows/macOS |
| Frontend builds but pages are blank | stale `web/dist` served by an old binary | `make build` again |
| I edited `.env` and nothing changed | the server read the file at start-up | restart it; confirm `.env` sits at the repository root and that you did not also export an older value in the shell |
| The UI loads data but nothing is saved after a restart | you are on the dev stub (`make e2e-stub`), which keeps everything in memory | use `make dev` with Go, or accept it for a demo |
| The GitHub Pages URL shows the README, not the app | Pages is set to *Deploy from a branch: main / (root)* and there is no `index.html` at the root, so GitHub renders the README | merge the Pages workflow and set Settings → Pages → Source = **GitHub Actions**; see *The published demo* in the README |

---

## 10. What is verified, and what you should expect to touch

The frontend in this repository is built and type-checked: `npm run build`
completes with zero TypeScript errors, and the resulting bundle is ~115 kB
gzipped.

The Go code was written without a Go toolchain available in the authoring
environment. **Run `go mod tidy && go build ./...` first, and expect to fix a
small number of compile errors** — a renamed field, an unused import, a function
whose signature drifted. The code was reviewed line by line for that, but
"reviewed" is not "compiled". Nothing in the app is wired to fail silently: if a
handler is broken, that endpoint returns a 500 and the UI shows an error card
rather than a fake success.

Being explicit about this is deliberate. The same rule the app applies to
document checks applies to its own status: do not claim a check passed unless it
actually ran.
