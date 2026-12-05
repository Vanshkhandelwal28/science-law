# 005 — Provider-independent AI, off by default

**Date:** 5 December 2026
**Status:** Accepted
**Deciders:** D (owner), A

## Context

We want AI assistance without (a) a paid API dependency, (b) breaking the privacy promise, (c) an app that fails on a laptop with no model installed, and (d) vendor lock-in before we know which provider fits.

## Decision

1. A single narrow interface:

```go
type Provider interface {
    Name() string
    IsLocal() bool
    Chat(ctx context.Context, req ChatRequest) (ChatResponse, error)
    Embed(ctx context.Context, texts []string) ([][]float32, error) // optional
    Health(ctx context.Context) error
}
```

2. Adapters: `null` (default), `ollama_native`, `openai_compatible` (Ollama, llama.cpp server, LM Studio, vLLM, Groq, OpenRouter — all share the OpenAI schema in practice).
3. **Default provider is `null`.** Every AI feature has a non-AI fallback path, declared in the feature itself, and the UI labels the mode.
4. **Local providers** (`127.0.0.1`, `::1`, unix socket) need no redaction. **Remote providers** require: explicit enablement, a one-time disclosure acknowledgement, and PII redaction with a user-visible diff before the first send.
5. All prompts are versioned in `ai_prompt_versions`; every message records provider, model, prompt version, tokens and latency.
6. Retrieval (FTS5 over `knowledge_chunks`) is independent of the provider, so switching models does not change our source material.

## Consequences

**Positive**
- The app is fully usable offline with no AI at all — a genuine feature, and the strongest privacy story at the exhibition.
- Swapping models is a config change; no business logic changes.
- Cost exposure is zero by default; a free tier cannot be silently exhausted.
- Prompt/guardrail changes are auditable and revertible.

**Negative**
- We must maintain two paths per AI feature (with/without model) — real extra work, budgeted in the roadmap.
- The `null` path is less impressive; mitigated by making it a deliberate demo mode ("watch it work with AI switched off").
- Local model quality (3B–8B) is lower than frontier models; the grounding/citation design compensates by keeping claims tied to retrieved text.

## Alternatives considered

- **Hardcode one cloud provider** — rejected: paid, privacy-hostile, and a single point of failure at the exhibition.
- **Bundle a model in the binary** — rejected: hundreds of MB, platform-specific, and violates the "one small binary" goal.
- **No AI at all** — rejected: the assistant is a core requirement, and the pluggable design lets us ship it safely.

## Review trigger

Revisit if: an official Indian-language model API becomes available under terms compatible with a free open-source tool, or if local models become good enough that remote providers are never needed.
