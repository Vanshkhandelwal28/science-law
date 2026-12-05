# LegalEase AI — developer commands.
#
# Everything here is a thin wrapper so nobody has to remember two toolchains.
# Read the target you are about to run; each one is short on purpose.

SHELL := /bin/bash
GO    ?= go
NPM   ?= npm
PORT  ?= 8787

.PHONY: help setup deps dev api web build build-web build-api run test test-api stub e2e-stub smoke demo-data fmt vet tidy clean reset-data openapi

help: ## Show this list
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

setup: deps ## First-time setup: install frontend deps + copy .env
	@if [ ! -f .env ]; then cp .env.example .env && echo "created .env from .env.example"; fi
	@mkdir -p ~/.legalease && echo "data directory ready: ~/.legalease"

deps: ## Install frontend dependencies (Go modules resolve on first build)
	cd web && $(NPM) install

dev: ## Run API (:8787) and Vite (:5173) together — this is the one to use
	@echo "API   → http://127.0.0.1:$(PORT)"
	@echo "UI    → http://127.0.0.1:5173  (open this one)"
	@trap 'kill 0' INT TERM EXIT; \
	( cd backend && $(GO) run ./cmd/legalease -addr 127.0.0.1:$(PORT) -spa ../web/dist ) & \
	( cd web && $(NPM) run dev ) & \
	wait

api: ## Run only the Go API
	cd backend && $(GO) run ./cmd/legalease -addr 127.0.0.1:$(PORT) -spa ../web/dist

web: ## Run only the Vite dev server (expects the API on :8787)
	cd web && $(NPM) run dev

build: build-web build-api ## Build the production binary (React embedded, served by Go)

build-web: ## Build the React app into web/dist
	cd web && $(NPM) run build

build-api: build-web ## Compile the Go binary with the built UI
	cd backend && $(GO) build -o bin/legalease ./cmd/legalease

run: build ## Build then run the single binary on :8787
	cd backend && ./bin/legalease -addr 127.0.0.1:$(PORT) -spa ../web/dist

test: test-api ## Run all automated checks (Go tests + TS types + route render)
	cd web && $(NPM) run typecheck
	cd web && $(NPM) run check:routes

test-api: ## Go tests (rule engine, redaction, crypto)
	cd backend && $(GO) test ./...

fmt: ## Format Go and TypeScript
	cd backend && $(GO) fmt ./...
	cd web && $(NPM) run typecheck

vet: ## Go vet
	cd backend && $(GO) vet ./...

tidy: ## First build on a new machine: generate go.sum
	cd backend && $(GO) mod tidy

stub: ## Run the dev-only Node stand-in API (no Go needed) on :8787
	PORT=$(PORT) node devstub/server.mjs

e2e-stub: ## Vite + stub API: click through the whole UI without Go
	@trap 'kill 0' INT TERM EXIT; \
	PORT=$(PORT) node devstub/server.mjs & \
	( cd web && VITE_API_TARGET=http://127.0.0.1:$(PORT) $(NPM) run dev ) & \
	wait

smoke: ## Contract smoke test against a running API on :8787 (stub or Go)
	STUB_URL=http://127.0.0.1:$(PORT) node devstub/smoke.mjs

demo-data: ## Create the synthetic exhibition data (run with the API already up)
	@echo "Seeding through the API on :$(PORT) — safe to run twice."
	LEGALEASE_URL=http://127.0.0.1:$(PORT) node scripts/seed-demo.mjs

pages-build: ## Build the static demo exactly as the GitHub Pages workflow does
	cd web && npm run build:static

check-demo: ## Contract check for the static-demo data layer (no browser needed)
	cd web && npm run check:demo

fixtures: ## Re-capture the static-demo snapshot from a running, seeded API
	cd web && npm run fixtures

openapi-lint: ## Quick sanity check that the API contract file parses
	@python3 -c "import yaml,sys; yaml.safe_load(open('api/openapi.yaml')); print('openapi.yaml parses')" 2>/dev/null || echo "install pyyaml to lint the spec"

reset-data: ## Delete the local database and vault files (asks first)
	@read -p "This deletes ~/.legalease (database, vault, keys). Continue? [y/N] " ans; \
	if [ "$$ans" = "y" ]; then rm -rf ~/.legalease && echo "removed ~/.legalease"; else echo "cancelled"; fi

clean: ## Remove build output
	rm -rf web/dist backend/bin
