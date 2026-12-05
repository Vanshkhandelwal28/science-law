from PIL import Image, ImageDraw, ImageFont

W, H = 2040, 1400
S = 1  # scale handled by font sizes
img = Image.new("RGB", (W, H), "#ffffff")
d = ImageDraw.Draw(img)

FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FR = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FM = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
def f(sz, bold=False, mono=False):
    return ImageFont.truetype(FB if bold else (FM if mono else FR), sz)

def text(x, y, s, sz=15, bold=False, col="#0f172a", mono=False, anchor="la"):
    d.text((x, y), s, font=f(sz, bold, mono), fill=col, anchor=anchor)

def tw(s, sz, bold=False):
    return d.textlength(s, font=f(sz, bold))

def rbox(x, y, w, h, fill, stroke, r=10, sw=2, dash=None):
    if dash:
        # dashed rounded rect approximation
        d.rounded_rectangle([x, y, x+w, y+h], radius=r, outline=None, fill=fill)
        d.rounded_rectangle([x, y, x+w, y+h], radius=r, outline=stroke, width=sw)
    else:
        d.rounded_rectangle([x, y, x+w, y+h], radius=r, fill=fill, outline=stroke, width=sw)

def panel(x, y, w, h, label, fill="#f8fafc", stroke="#e2e8f0"):
    d.rounded_rectangle([x, y, x+w, y+h], radius=16, fill=fill, outline=stroke, width=2)
    text(x+20, y+12, label, 14, True, "#64748b")

def card(x, y, w, h, title, lines, fill, stroke, tcol, tsz=17, lsz=13):
    d.rounded_rectangle([x, y, x+w, y+h], radius=10, fill=fill, outline=stroke, width=2)
    text(x+16, y+12, title, tsz, True, tcol)
    for i, ln in enumerate(lines):
        text(x+16, y+12+tsz+11+i*18, ln, lsz, False, "#475569")

def arrow(x1, y1, x2, y2, col="#7c3aed", w=3, dash=None):
    if dash:
        # manual dashed line
        import math
        length = math.hypot(x2-x1, y2-y1)
        steps = int(length // 12)
        for i in range(steps):
            t0 = i/steps; t1 = (i+0.6)/steps
            d.line([(x1+(x2-x1)*t0, y1+(y2-y1)*t0), (x1+(x2-x1)*t1, y1+(y2-y1)*t1)], fill=col, width=w)
    else:
        d.line([(x1, y1), (x2, y2)], fill=col, width=w)
    # arrowhead
    import math
    ang = math.atan2(y2-y1, x2-x1)
    L, spread = 13, 0.42
    p1 = (x2 - L*math.cos(ang-spread), y2 - L*math.sin(ang-spread))
    p2 = (x2 - L*math.cos(ang+spread), y2 - L*math.sin(ang+spread))
    d.polygon([(x2, y2), p1, p2], fill=col)

# ---------- header ----------
for i in range(96):
    t = i/96
    r = int(15 + t*15); g = int(23 + t*35); b = int(42 + t*96)
    d.line([(0, i), (W, i)], fill=(r, g, b))
text(40, 20, "LegalEase AI — System Architecture", 32, True, "#ffffff")
text(40, 62, "v1.0 · Rajasthan-first · modular monolith · Go + Gin · React + Tailwind · SQLite · local-first · AI optional, off by default", 16, False, "#a8b6d4")
text(W-40, 28, "design v0.1 — 5 Dec 2026", 15, False, "#c3cee6", anchor="ra")

# ---------- L5 ----------
panel(32, 116, W-64, 150, "L5   PRESENTATION — browser (served by the same Go binary via //go:embed)")
card(52, 152, W-104, 98, "React 18 + TypeScript SPA",
     ["routes/ · features/{services, schemes, documents, vault, cyber, doctrace, tracking} · components/ui · lib/api · i18n (en / hi)",
      "TanStack Query (server state) · React Hook Form + Zod · Tailwind design tokens · Web Speech API (hi-IN voice) · no crypto decisions in the client"],
     "#eff6ff", "#3b82f6", "#1e3a8a", 19, 14)

arrow(W//2, 266, W//2, 296, "#2563eb", 4)
text(W//2 + 20, 270, "HTTP on 127.0.0.1 · session cookie + CSRF token", 14, False, "#2563eb")

# ---------- L4 ----------
panel(32, 296, W-64, 168, "L4   API — Gin")
card(52, 332, 830, 116, "Middleware chain (order matters)",
     ["requestID → recover → logger → security headers → CORS (dev only) → rate limit",
      "→ session → RBAC → CSRF → decode + validate DTO → handler → audit (mutations)"],
     "#f5f3ff", "#7c3aed", "#4c1d95", 18, 14)
card(898, 332, 470, 116, "Handlers + DTOs",
     ["one file per resource group", "error envelope: {code, message_en,", "message_hi, request_id}"],
     "#f5f3ff", "#7c3aed", "#4c1d95", 18, 14)
card(1384, 332, 588, 116, "Contract + transport",
     ["api/openapi.yaml — types generated, handlers hand-written", "JSON · multipart for uploads · SSE for AI streaming", "cursor pagination · idempotency keys"],
     "#f5f3ff", "#7c3aed", "#4c1d95", 18, 13)

# ---------- L3 ----------
panel(32, 480, W-64, 250, "L3   DOMAIN MODULES — pure business logic, no HTTP and no SQL")
mods = [
    ("auth", ["users · sessions", "RBAC · delegation", "Argon2id · TOTP"]),
    ("catalog", ["services · steps", "fees · vendors", "provenance"]),
    ("schemes", ["3-valued rule engine", "intake · explainer", "likely / needs info"]),
    ("assistant", ["retrieval (FTS5)", "prompt registry", "citations · guardrails"]),
    ("documents", ["templates · renderer", "watermark · validators", "PDF / DOCX export"]),
    ("vault", ["items · categories", "expiry · KEK handle", "envelope crypto"]),
    ("tracking", ["applications · events", "reminders", "notifications"]),
    ("cybershield", ["qr · url · website", "message · forensics", "redaction"]),
    ("doctrace", ["fingerprints", "sources · matching", "evidence · reports"]),
    ("scans", ["magic sniff · AV", "OCR · normalise", "SHA-256 / pHash"]),
]
mw, gap = 380, 16
for i, (t, ls) in enumerate(mods):
    col, row = i % 5, i // 5
    x = 52 + col*(mw+gap)
    y = 518 + row*102
    card(x, y, mw, 94, t, ls, "#ecfdf5", "#10b981", "#065f46", 18, 13)

arrow(W//2, 464, W//2, 480)

# ---------- L2 ----------
panel(32, 746, W-64, 176, "L2   INFRASTRUCTURE — everything that touches the outside world")
infra = [
    ("repositories (sqlc)", ["typed SQL behind interfaces"]),
    ("crypto", ["AES-256-GCM envelope", "Argon2id · HMAC"]),
    ("blob store", ["content-addressed files"]),
    ("audit sink", ["hash-chained, append-only"]),
    ("AI providers", ["null · ollama", "openai-compatible"]),
    ("external clients", ["clamd · tesseract", "search adapters"]),
]
iw, igp = 300, 26
for i, (t, ls) in enumerate(infra):
    card(52 + i*(iw+igp), 782, iw, 108, t, ls, "#fff7ed", "#f97316", "#9a3412", 17, 13)

arrow(W//2, 730, W//2, 746)

# ---------- L1 data ----------
panel(32, 938, 940, 430, "L1   DATA AT REST — ~/.legalease/   (0700 dirs, 0600 files)")
card(52, 974, 430, 150, "SQLite  legalease.db",
     ["WAL mode · foreign_keys = ON", "64 tables · forward-only migrations", "portable to PostgreSQL", "optional encryption per column"],
     "#e0f2fe", "#0284c7", "#075985", 17, 13)
card(498, 974, 454, 150, "Encrypted vault  vault/",
     ["AES-256-GCM, unique nonce per file", "per-file DEK wrapped by Argon2id KEK", "KEK in memory only, never on disk", "keycheck canary for wrong passphrase"],
     "#e0f2fe", "#0284c7", "#075985", 17, 13)
card(52, 1140, 430, 150, "Audit + logs  logs/",
     ["audit.jsonl — hash-chained, append-only", "app.jsonl — structured, PII-scrubbed", "SQL triggers forbid UPDATE / DELETE", "legalease-cli audit verify"],
     "#e0f2fe", "#0284c7", "#075985", 17, 13)
card(498, 1140, 454, 150, "keys/ · quarantine/ · backups/",
     ["kdf-salt · keycheck · recovery.enc", "infected uploads purged after 24 h", "backups use a separate passphrase", "audit-head copy for tamper detection"],
     "#e0f2fe", "#0284c7", "#075985", 17, 13)

arrow(490, 922, 490, 938)

# ---------- optional ----------
panel(992, 938, W-64-960, 430, "OPTIONAL — reached from L2 · explicit opt-in only (trust boundary B)", "#fffbf5", "#fed7aa")
card(1012, 974, 470, 104, "Tesseract OCR (subprocess)", ["eng + hin · 60 s timeout · temp files cleaned"], "#ffffff", "#f97316", "#9a3412", 17, 13)
card(1502, 974, 478, 104, "ClamAV clamd (local socket)", ["INSTREAM scan · signature date recorded"], "#ffffff", "#f97316", "#9a3412", 17, 13)
card(1012, 1090, 470, 104, "Local LLM (127.0.0.1)", ["Ollama / llama.cpp · nothing leaves the machine"], "#ffffff", "#f97316", "#9a3412", 17, 13)
card(1502, 1090, 478, 104, "Remote AI (opt-in)", ["PII redacted first · user sees the diff"], "#fff7ed", "#f97316", "#9a3412", 17, 13)
card(1012, 1206, 968, 84, "Public search source for DocTrace (opt-in, rate-limited)",
     ["Government portals are never fetched by the backend — the citizen clicks through in their own browser"], "#fff7ed", "#f97316", "#9a3412", 17, 13)



# ---------- legend ----------
d.rounded_rectangle([1012, 1300, 1980, 1352], radius=8, fill="#ffffff", outline="#e2e8f0", width=2)
x = 1032
for fill, stroke, label in [("#eff6ff","#3b82f6","Presentation"),("#f5f3ff","#7c3aed","API"),("#ecfdf5","#10b981","Domain"),
                            ("#fff7ed","#f97316","Infrastructure / optional"),("#e0f2fe","#0284c7","Local data")]:
    d.rounded_rectangle([x, 1314, x+20, 1334], radius=5, fill=fill, outline=stroke, width=2)
    text(x+28, 1316, label, 14, False, "#475569")
    x += 28 + tw(label, 14) + 26

img.save("/home/user/science-law/docs/diagrams/architecture.png", "PNG", optimize=True)
print("saved")
