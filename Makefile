.DEFAULT_GOAL := help

PORT ?= 5181
SQLITE_PORT ?= 5173
MODEL_MODE ?= fixture
DOCKER_ENV_FILE ?= .env.docker.local
COMPOSE_PROJECT ?= systems-engineering-lab

compose = docker compose --env-file "$(DOCKER_ENV_FILE)" -p "$(COMPOSE_PROJECT)"

.PHONY: help install browsers auth-secret dev dev-docker dev-gateway owner-sqlite owner-docker \
        services-up services-down services-status services-logs build typecheck test \
        test-e2e test-docker test-pgvector check seed-archive kb-reindex

help: ## List available commands
	@printf 'Systems Engineering Lab\n\n'
	@awk 'BEGIN { FS = ":.*## " } /^[a-zA-Z0-9_-]+:.*## / { printf "  %-18s %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

install: ## Install Node dependencies from the lockfile
	npm ci

browsers: ## Install Chromium for Playwright
	npx playwright install chromium

auth-secret: ## Print a new secret for LAB_AUTH_SECRET
	@openssl rand -hex 32

dev: ## Start the SQLite/filesystem workspace on SQLITE_PORT (default 5173)
	LAB_DATABASE=sqlite LAB_BLOBS=filesystem LAB_MODEL_MODE="$(MODEL_MODE)" npm run dev -- --port "$(SQLITE_PORT)" --strictPort

dev-docker: services-up ## Start the PostgreSQL/SeaweedFS workspace on PORT (default 5181)
	LAB_MODEL_MODE="$(MODEL_MODE)" node --env-file="$(DOCKER_ENV_FILE)" node_modules/vite/bin/vite.js --host 127.0.0.1 --port "$(PORT)" --strictPort

dev-gateway: MODEL_MODE = gateway
dev-gateway: dev-docker ## Start the Docker workspace with live AI Gateway answers

owner-sqlite: ## Provision the SQLite owner once, using configured bootstrap credentials
	LAB_DATABASE=sqlite LAB_BLOBS=filesystem npm run owner:provision

owner-docker: services-up ## Provision the PostgreSQL owner once, using configured bootstrap credentials
	node --env-file="$(DOCKER_ENV_FILE)" --experimental-strip-types server/provision-owner.ts

services-up: ## Start PostgreSQL and SeaweedFS in the persistent Compose project
	$(compose) up -d --wait --build

services-down: ## Stop the services and keep their named volumes
	$(compose) down

services-status: ## Show the local Docker services
	$(compose) ps

services-logs: ## Follow logs from PostgreSQL and SeaweedFS
	$(compose) logs --follow --tail=100

build: ## Type-check and bundle the app
	npm run build

typecheck: ## Check TypeScript types
	npm run typecheck

test: ## Run unit and property tests
	npm test

test-e2e: ## Run Playwright with disposable SQLite and canned AI
	npm run test:e2e

test-docker: ## Run the disposable Docker smoke test with canned AI
	npm run test:docker

test-pgvector: ## Verify exact vector retrieval in a disposable PostgreSQL 18 container
	node --experimental-strip-types tests/pgvector-smoke.ts

check: build test test-e2e ## Run the build, unit tests, and SQLite browser suite

seed-archive: services-up ## Import the archived notebook into the Docker workspace
	node --env-file="$(DOCKER_ENV_FILE)" --experimental-strip-types server/seed-archive.ts

kb-reindex: ## Refresh the local knowledge index
	kb reindex --all
