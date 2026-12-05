# 008 — URL analysis without fetching by default

**Date:** 5 December 2026
**Status:** Accepted
**Deciders:** D, A

## Context

"Check this link for me" is a headline CyberShield feature. The obvious implementation — the server fetches the URL and inspects the page — is an SSRF vulnerability generator: it lets anyone make our process request `http://127.0.0.1:8787/admin`, `http://169.254.169.254/latest/meta-data/`, or hosts on the user's LAN, and it turns us into an anonymising proxy for arbitrary traffic.

## Decision

**Default mode is analysis without fetching.** We reason about the URL string and its DNS records only:

- punycode / homoglyph / mixed-script detection against the government allowlist
- IP-literal hosts, credentials-in-URL, non-standard ports, excessive subdomains
- known shortener domains, high-risk TLD list
- credential-harvest and impersonation keywords in path/query (`kyc`, `refund`, `login`, `verify`, `pan-card`, `-gov-`, `rajasthan` + non-gov domain)
- Levenshtein distance to allowlisted government domains
- DNS existence and basic record type inspection (no connection to the host)

**Fetching is opt-in** behind the `safe_fetch` profile, and requires *all* of:

1. scheme ∈ {http, https}, port ∈ {80, 443}, no credentials in URL, no IP literals
2. DNS resolution, then rejection of every resolved address in private/loopback/link-local/CGNAT/metadata ranges
3. **dial the pinned resolved IP** (custom `DialContext`) so DNS rebinding cannot swap the target
4. no cookie jar, no auth headers, 5 s total timeout, 2 MB response cap, max 3 redirects
5. **re-run steps 1–3 on every redirect target**
6. body read as text only; scripts and binary assets never fetched
7. response stored as hashed evidence text, never rendered in the app

## Consequences

**Positive**
- The feature ships with no SSRF surface in the default configuration.
- Most real-world phishing is detectable from the URL alone (lookalike domains, punycode, shorteners, credential paths) — the offline analyser is genuinely useful.
- Works offline, which fits the privacy-first positioning.

**Negative**
- Users will sometimes want "what does this page actually say?" — a legitimate need we decline in v1, with an explanation.
- Some phishing on legitimate hosting (a real `gov.in` page with an injected form) is invisible to string analysis. We say so in `limitations`.
- Safe-fetch adds real complexity (IP pinning, redirect re-checks). If we cannot test it properly, we do not ship it — a half-hardened fetcher is worse than none.

## Alternatives considered

- **Server-side fetch with a denylist** — rejected: denylists of private ranges are bypassable via redirects, DNS rebinding, IPv6 forms, and decimal/octal IP encodings.
- **Third-party URL reputation API** — deferred: introduces a paid/rate-limited dependency and sends user-submitted URLs to a third party, which is a privacy decision that must be explicit.
- **Browser-side fetch** — rejected: blocked by CORS for most targets, and would run untrusted content in the user's browser.

## Review trigger

Revisit if: we can integrate a genuinely free, privacy-respecting URL reputation source, or if the safe-fetch implementation has a dedicated test suite covering rebinding, redirects, and IP encoding tricks.
