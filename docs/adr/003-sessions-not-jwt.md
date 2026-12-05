# 003 — Session cookies instead of JWT for browser authentication

**Date:** 5 December 2026
**Status:** Accepted
**Deciders:** A, D

## Context

The only client is our own React SPA talking to the same-origin Go server. Sessions must be revocable (a citizen on a shared/kiosk PC must be able to kill all sessions), and the server is not behind a CDN.

## Decision

Opaque session tokens:

- 32 random bytes from `crypto/rand`, sent as `le_session` cookie.
- `HttpOnly`, `SameSite=Strict`, `Path=/`, `Secure` when TLS is on.
- Only the SHA-256 of the token is stored in `sessions`; the plaintext exists only in the cookie.
- Sliding 12-hour idle expiry, 7-day absolute cap, rotation on login/privilege change, explicit "log out all devices".
- A separate CSRF token (double-submit) is required on all state-changing requests, plus `Origin` validation.

## Consequences

**Positive**
- Revocation actually works (delete the row) — impossible with stateless JWTs without a blocklist, which reintroduces the database lookup JWT was supposed to avoid.
- No token storage in JS (no `localStorage` XSS exposure), no refresh-token dance.
- Simple to reason about and to test.

**Negative**
- Downgrades portability to non-browser clients. If we later expose a public API for third-party apps, they will need API keys or OAuth — a separate, deliberate design.
- Requires sticky sessions if the app is ever horizontally scaled. Mitigation: sessions live in the shared DB, so any instance can validate them (no in-memory session store).

## Alternatives considered

- **JWT in `Authorization` header** — rejected for the browser client; no revocation, refresh-token complexity, and storage-in-JS risks.
- **JWT in an `HttpOnly` cookie** — better, but still unrevocable without a blocklist; no benefit over an opaque token for a single-server app.
- **Basic auth** — rejected: no logout, no expiry, terrible UX for a public-facing tool.

## Review trigger

Revisit if: a public/third-party API is added (then: OAuth 2.0 + API keys), or the app is scaled across instances without a shared session store.
