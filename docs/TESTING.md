# Testing instructions

Three layers, in the order you should run them:

1. **Automated checks** — TypeScript compile, Go build/vet, Go unit tests.
2. **Manual walkthroughs** — one script per module, with an expected result you
   can compare against. These are the ones that catch a dishonest status line.
3. **API checks with `curl`** — to prove a rule is enforced on the server and not
   only hidden in the UI.

The last section is the honesty checklist: the specific things the app must never
display, and how to test that it doesn't.

---

## 1. Automated checks

```bash
# frontend: types, render check, production build
cd web
npm run typecheck        # tsc --noEmit
npm run check:routes     # render all 27 routes with react-dom/server
npm run check:demo       # 51 assertions on the static-demo data layer
npm run build            # tsc -b && vite build

# backend: dependency resolution, compile, static analysis, tests
cd ../backend
go mod tidy
go build ./...
go vet ./...
go test ./...
```

`check:demo` bundles `src/lib/staticDemo`, runs it in Node with a stub
`localStorage` and asserts that every screen's data call is answered, that the
locker stays shut until unlocked, that a scam message is flagged while an
official link is not, and that an unsupported action returns an explicit
`STATIC_DEMO` error instead of a fake success.

All of them should pass. `check:routes` is the one that catches a page which
compiles but throws on first paint (a missing field, a context used outside its
provider). It does not run effects, so it proves nothing about data loading —
that is what the walkthroughs below are for.

`go test` currently covers the eligibility rule engine
(`internal/schemes/rules_test.go`). Everything else is exercised by the manual
scripts below; a broader test suite is on the roadmap, not claimed here.

If `go build` reports an error, fix it before going further — do not test the UI
against a half-built backend, because a failed handler looks exactly like "no
data yet".

---

## 2. Manual walkthroughs

Run `make dev` and use <http://localhost:5173>. For each script, note whether the
**expected result** happened. Tick nothing you did not see.

### 2.1 Auth and roles

| Step | Expected |
| --- | --- |
| Register `citizen@test.local` with a 10+ character password | signed in, dashboard shows the citizen role badge |
| Sign out, sign in again | session restored; language choice remembered |
| Try a wrong password | "email or password is not correct" — never "user not found" |
| Visit `/admin` as the citizen | role warning card, not a blank screen, and `curl` returns 403 |
| Sign in as `admin@legalease.local` | admin tab visible |
| As admin, demote yourself | refused: "There must be at least one admin account" |

### 2.2 Service finder

| Step | Expected |
| --- | --- |
| Open **Service finder**, search `domicile` | 1 result |
| Open it | steps in order, documents with mandatory/sometimes badges, fee text, "Checked on <date>" |
| Press **Open official portal** | opens in a new tab; the app never pretends to host the form |
| Search `zzzz` | empty state, not an error |

### 2.3 Scheme and eligibility

| Step | Expected |
| --- | --- |
| Open **Schemes**, answer only "category = SC" | some schemes show under "Needs more information" — **not** "eligible" |
| Answer everything for a likely match | "May be eligible" with a percentage and a "How this was calculated" list |
| Enter age `999` | inline validation message, nothing sent |
| Read the amber box | the disclaimer that the department decides, never this tool |

### 2.4 Assistant

| Step | Expected |
| --- | --- |
| Ask "What can I do if a shop refuses a refund?" | answer with a citation and a "Knowledge base" badge if AI is off |
| Ask "Can you notarise my affidavit?" | fixed safety answer, badge "Fixed safety answer" |
| With AI off, open the page | blue banner: "AI is off — and that is fine" |
| With a *remote* provider configured | amber banner before typing, warning that text leaves the computer |

### 2.5 Documents

| Step | Expected |
| --- | --- |
| Choose **Consumer Complaint Notice** | form with required fields marked `*` |
| Save with an empty required field | inline "This is required", and `POST /documents` would return 400 |
| Save with all fields | preview appears, status `Draft`, a content fingerprint |
| Export TXT | file starts with `*** DRAFT — NOT LEGALLY VALID ***` |
| Finalize without ticking the box | button disabled |
| Finalize after ticking | status "Finalized draft" — never "valid", "executed" or "official" |

### 2.6 Vendors

| Step | Expected |
| --- | --- |
| Open **Notary & vendors** | each card shows "Not officially verified" and the note explaining the app has not checked it |
| Filter by type/district | list narrows, counts stay honest |

### 2.7 Stamp and QR verification

| Step | Expected |
| --- | --- |
| Open the page | amber banner: official verification is **not available** on this installation, with a link to the official portal |
| Paste a UPI collect payload | "suspicious" with the indicators, plus "What this check cannot tell you" |
| Paste a plain URL | "No indicators found" — **not** "safe" or "verified" |
| Read the four-state legend | verified / suspicious / failed / unavailable, plus unverified |

### 2.8 CyberShield

| Step | Expected |
| --- | --- |
| Check `http://rajasthan-gov-scheme.xyz/apply` | high/critical with lookalike and insecure-scheme indicators |
| Check a normal `https://` link | "No indicators found", risk score 0, limitations paragraph present |
| Paste an SMS asking for an OTP | OTP indicator with the highest weight, and an action telling you to call 1930 |
| Sign in and re-run | the check appears in "Your recent checks" |
| Type an Aadhaar number into a message | the stored preview shows it masked (`XXXX XXXX 1234`) |

### 2.9 Website checker

| Step | Expected |
| --- | --- |
| Enter `https://emitra.rajasthan.gov.in` | "on the official list" |
| Enter `https://emitra-rajasthan-gov.com` | "not on the official list" + indicators; the summary must not say "this website is fake" |
| Look at the allowlist card | domains loaded from the database |

### 2.10 Image and malware checks

| Step | Expected |
| --- | --- |
| Upload a JPG with ClamAV **off** | result includes `unavailable: antivirus` and a warning that a virus would not be detected |
| Same upload with ClamAV on | "checked" in facts; infected files are refused |
| Upload a PNG with Tesseract off | OCR reported unavailable, no invented text |
| Upload a `.exe` to the vault | rejected: file type not allowed |

### 2.11 Integrity

| Step | Expected |
| --- | --- |
| Hash a file, then record it | a `sha256` value and a record in the list |
| Compare the same file | "Identical", green badge |
| Compare an edited copy | "Different", red badge, and a size/content explanation |
| Compare a different file of the same size | "same size but different content" |

### 2.12 DocTrace and misuse reporting

| Step | Expected |
| --- | --- |
| Open DocTrace | source list shows `public_web` as **not enabled** |
| Watch a locker item, run a check | three rows: fingerprint, reported link (if any), public web "not enabled" |
| Report a link and check again | the sighting is counted, timestamped |
| Draft a misuse report | markdown draft, status "drafted", next steps, and the line "we cannot file on your behalf" |
| Look for a "file complaint" button | it must not exist |

### 2.13 Locker

| Step | Expected |
| --- | --- |
| Unlock with a 10+ character passphrase | badge switches to "Unlocked" |
| Upload a PDF | item appears with `Scanned, clean` or `Not scanned` — never a false "clean" |
| Open it | the file downloads and opens; content is unchanged |
| Lock, then try to upload | 423 `VAULT_LOCKED`, and the UI asks you to unlock |
| Delete an item | removed from the list and from `~/.legalease/vault` |

### 2.14 Application tracker

| Step | Expected |
| --- | --- |
| Add an application | status "Submitted", source "user reported" |
| Change the status | the new value is saved; the note about it being self-reported stays |
| Add a reminder, mark it done | status `dismissed`, struck through |
| Look for an "official status" sync | there is none, and the page says so |

### 2.15 Voice assistant

| Step | Expected |
| --- | --- |
| Chrome: press the mic, say "consumer complaint" | interim text, then transcription you can edit |
| Press Ask | answer appears, and is spoken if "Read answers aloud" is ticked |
| Switch to हिंदी | recognition language becomes `hi-IN`; if unavailable, a clear message |
| Firefox | "Speech input is not available in this browser" and a working text box |

### 2.16 Admin

| Step | Expected |
| --- | --- |
| Overview | counts, audit chain "Intact", capability rows |
| Users | change a role; the change is audited |
| Users → Link a listing | a notary/vendor account gets a directory listing; it stays "not officially verified" and the panel then shows it |
| Audit trail | append-only rows with actor, action, outcome |
| AI settings | no API-key input anywhere; provider switch applies to the running server |
| Health | data folder, database size, telemetry "none", whether data leaves the computer |

---

## 3. API checks with `curl`

These prove the server enforces rules the UI merely reflects. Run the API alone
(`make api`) so nothing is cached by the browser.

```bash
BASE=http://127.0.0.1:8787/api/v1
JAR=/tmp/le-cookies.txt

# health (no session needed)
curl -s $BASE/healthz

# meta: capability map — this is what the UI banners read
curl -s $BASE/meta | python3 -m json.tool | head -40

# login and keep the session cookie
CSRF=$(curl -s -c $JAR -X POST $BASE/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@legalease.local","password":"demo-admin-1234"}' \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["data"]["csrf_token"])')

# authenticated read
curl -s -b $JAR -H "X-CSRF-Token: $CSRF" $BASE/auth/me | python3 -m json.tool

# a write WITHOUT the CSRF header must fail
curl -s -o /dev/null -w '%{http_code}\n' -b $JAR -X POST $BASE/applications \
  -H 'Content-Type: application/json' -d '{"service_name":"Test"}'
# expected: 403

# the same write WITH it succeeds
curl -s -b $JAR -H "X-CSRF-Token: $CSRF" -H 'Content-Type: application/json' \
  -X POST $BASE/applications -d '{"service_name":"Test","state_code":"RJ"}' | python3 -m json.tool

# admin-only route as a citizen -> 403
curl -s -o /dev/null -w '%{http_code}\n' -b $JAR $BASE/admin/overview   # 200 for admin

# eligibility with an unknown answer -> needs_more_info, never "eligible"
curl -s -X POST $BASE/eligibility/evaluate -H 'Content-Type: application/json' \
  -d '{"category":"sc"}' | python3 -c 'import json,sys; d=json.load(sys.stdin)["data"]; print(d["summary"])'

# a document cannot be finalized without acknowledgement
curl -s -b $JAR -H "X-CSRF-Token: $CSRF" -H 'Content-Type: application/json' \
  -X POST $BASE/documents/does-not-exist/finalize -d '{"acknowledged":false}' -o /dev/null -w '%{http_code}\n'
# expected: 400 (ACK_REQUIRED) or 404, never 200
```

### The same checks as a script

The `curl` block above is the manual version. There is also an executable one:

```bash
# with the stub (no Go needed) or the real API on :8787
node devstub/server.mjs --port 8787 &
node devstub/smoke.mjs        # ~70 assertions, exit code 1 on failure
```

It covers the whole journey: login and CSRF, catalogue, eligibility's three
outcomes, the assistant's guardrail path, document create/finalize/export, vault
upload/download/delete, integrity compare, all four scan types, DocTrace, the
tracker, provider listings, and the admin surface including "the last admin
cannot be demoted". Point it at the Go backend and it becomes a contract test for
the handlers.

---

## 4. The honesty checklist (the important one)

Test each line. If any of them fails, that is a release blocker, regardless of how
good the rest looks.

| Rule | How to check |
| --- | --- |
| No verification ever shows "verified" without an official source | `/verify` banner; scan `grep -rn "verified" web/src/pages` and confirm every use is about *recorded* data or an explicit "not available" |
| No verdict says "safe" | `grep -rni "safe" web/src backend/internal/cyber backend/internal/contentseed` — "safe" may only appear in "safety answer" or "physically safe" instructions |
| A missing tool is never reported as a pass | stop `clamd`, upload a file: status must be `unscanned`, not `clean` |
| AI is never implied when it is off | `LEGALEASE_AI_PROVIDER=none`, open the assistant: badge says "Knowledge base" |
| API keys never reach the browser | search the page source and network tab for your key; `GET /admin/ai-settings` must return only `has_key: true` |
| The app never files anything | no button in the UI calls an external authority |
| Generated documents are never "valid" | export any document: the first line is the DRAFT watermark |
| Scheme results are never "eligible" | search the API response for `likely_eligible`, `needs_more_info`, `likely_not_eligible` — nothing else |
| DocTrace never claims full coverage | `GET /trace/sources` includes `public_web` with `enabled: false` |
| Vendor records are not "verified" by default | `GET /vendors` → every `officially_verified` is `false` until a reviewer sets it |

Also check the append-only audit log:

```bash
sqlite3 ~/.legalease/legalease.db "UPDATE audit_log SET action='x' WHERE seq=1;"
# expected: Error: audit_log is append-only
```

and confirm the UI's Admin → Audit trail still shows "Intact" after normal use
(it should show "Broken" if the database file was edited outside the app).

---

## 5. Accessibility and responsiveness (quick pass)

* Tab through the header and side nav: every control has a visible focus ring,
  and "Skip to content" is the first stop.
* Zoom the browser to 200%: nothing overlaps, tables scroll horizontally instead
  of clipping.
* Narrow the window to phone width (375 px): the nav becomes a drawer, the
  dashboard stacks to one column, buttons stay tappable.
* Switch to हिंदी: no truncated labels; check the nav, the dashboard and one
  form.
* Turn off images/CSS: headings and form labels still convey the structure.
