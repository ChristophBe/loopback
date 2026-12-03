.DEFAULT_GOAL := help
COMPOSE := docker compose -f deploy/compose.yaml --profile dev --env-file .env

.PHONY: help gen check-gen lint lint-go lint-web lint-ui lint-pages lint-plugin lint-docs lint-specs lint-content \
	test test-go test-web test-ui test-pages test-plugin test-content build-pages dev-pages replay record-fixtures up check-up down reset import report codegraph

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-14s %s\n", $$1, $$2}'

gen: ## Generate code from the specs
	cd backend && go generate ./...
	cd web && pnpm install --frozen-lockfile && pnpm run gen
	pnpm install --frozen-lockfile && pnpm --filter @loopback/ui run gen
	docker run --rm --user "$$(id -u):$$(id -g)" -v "$(CURDIR):/w" -w /w openapitools/openapi-generator-cli:v7.12.0 generate \
		-i api/openapi.yaml -g kotlin \
		--global-property models,modelTests=false,modelDocs=false,apiTests=false,apiDocs=false,supportingFiles=false \
		-p library=jvm-okhttp4,serializationLibrary=gson,packageName=dev.loopback.api,modelPackage=dev.loopback.api.model \
		-o plugin/gen-tmp
	rm -rf plugin/src/gen && mkdir -p plugin/src/gen && cp -R plugin/gen-tmp/src/main/kotlin/. plugin/src/gen/ && rm -rf plugin/gen-tmp

check-gen: gen ## Fail when generated code is out of date
	git diff --exit-code -- backend plugin/src/gen web/src/gen ui/src/gen
	@test -z "$$(git ls-files --others --exclude-standard -- backend plugin/src/gen web/src/gen ui/src/gen)" || \
		(echo "untracked generated files"; git ls-files --others --exclude-standard -- backend plugin/src/gen web/src/gen ui/src/gen; exit 1)

lint: lint-go lint-web lint-ui lint-pages lint-plugin lint-docs lint-specs lint-content ## Run every linter

lint-go: ## Lint the backend
	cd backend && golangci-lint run --config ../.golangci.yml ./...

lint-web: ## Lint the web app
	cd web && pnpm install --frozen-lockfile && pnpm run lint && pnpm run format:check && pnpm run typecheck

lint-ui: ## Lint the shared UI library
	pnpm install --frozen-lockfile && pnpm --filter @loopback/ui run lint && pnpm --filter @loopback/ui run format:check && pnpm --filter @loopback/ui run typecheck

lint-pages: ## Lint the pages site
	pnpm install --frozen-lockfile && pnpm --filter loopback-pages run lint && pnpm --filter loopback-pages run format:check && pnpm --filter loopback-pages run typecheck

lint-plugin: ## Lint the plugin
	cd plugin && ./gradlew ktlintCheck detekt

lint-docs: ## Lint the Markdown files
	cd tools && pnpm install --frozen-lockfile && pnpm run lint:docs

lint-specs: ## Lint the OpenAPI spec
	cd tools && pnpm install --frozen-lockfile && pnpm run lint:specs

lint-content: ## Validate lessons, quizzes, flashcards, reviews and fixtures against the schemas
	cd tools && pnpm install --frozen-lockfile && pnpm run lint:content

test: test-go test-web test-ui test-pages test-plugin test-content ## Run every test

test-go: ## Test the backend (set TEST_DATABASE_URL for the ent tests)
	cd backend && go test -race -cover ./...

test-web: ## Test the web app
	cd web && pnpm install --frozen-lockfile && pnpm test

test-ui: ## Test the shared UI library
	pnpm install --frozen-lockfile && pnpm --filter @loopback/ui test

test-pages: ## Test the pages site content
	pnpm install --frozen-lockfile && pnpm --filter loopback-pages test

build-pages: ## Build the pages site into pages/dist
	pnpm install --frozen-lockfile && pnpm --filter loopback-pages run build

dev-pages: ## Run the pages site at http://localhost:4321/loopback/
	pnpm install --frozen-lockfile && pnpm --filter loopback-pages run dev

test-plugin: ## Test the plugin
	cd plugin && ./gradlew test

test-content: ## Test the content validator
	cd tools && pnpm install --frozen-lockfile && pnpm test

replay: ## Replay the lessons' reference solutions on the templates, in order
	cd tools && pnpm install --frozen-lockfile && node replay.mjs

record-fixtures: ## Re-record the go test and cargo test fixtures with Docker
	api/schemas/fixtures/record.sh

.env:
	cp deploy/.env.example .env

up: .env ## Start the local stack
	CONTENT_SHA="$$(git rev-parse HEAD)" $(COMPOSE) up --build -d --wait --wait-timeout 900
	@set -a; . ./.env; set +a; echo "web http://localhost:$${WEB_PORT:-5173}  api http://localhost:$${API_PORT:-8080}/api/v1  mail http://localhost:$${MAILPIT_UI_PORT:-8025}"

check-up: .env ## Check the running stack: healthz, Dex sign-in, lessons, web app
	deploy/check.sh

down: ## Stop the local stack
	$(COMPOSE) down

reset: .env ## Delete the database and start again
	$(COMPOSE) down -v
	$(MAKE) up

import: .env ## Re-run the content import
	CONTENT_SHA="$$(git rev-parse HEAD)" $(COMPOSE) run --rm import

codegraph: ## Build or update the CodeGraph code index
	@command -v codegraph >/dev/null || (echo "codegraph is not installed"; exit 1)
	@if [ -d .codegraph ]; then codegraph sync; else codegraph init -y; fi

report: .env ## Print the MVP metrics from the local stack's database (needs make up)
	@set -e; for f in backend/reports/*.sql; do \
		echo "== $$(basename $$f .sql)"; \
		$(COMPOSE) exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"' < $$f; \
	done
