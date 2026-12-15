# Convenience targets. Everything also works with plain `docker compose` / `npm` commands.

.PHONY: up down reset logs ps smoke ollama test test-api test-ai test-web install

up:            ## Build and start the full stack on http://localhost:8080
	docker compose up --build -d
	@echo "FinSight is starting at http://localhost:$${WEB_PORT:-8080} (login: alice@finsight.dev / Password123!)"

down:          ## Stop containers (keeps data)
	docker compose down

reset:         ## Stop and delete all data (database is re-seeded on next `make up`)
	docker compose down -v

logs:          ## Follow logs of all services
	docker compose logs -f --tail=100

ps:            ## Show container status
	docker compose ps

smoke:         ## End-to-end checks against the running stack
	sh scripts/smoke-test.sh

ollama:        ## Start with a fully local LLM (downloads ~2.5 GB of models on first run)
	AI_PROVIDER=ollama docker compose --profile ollama up --build -d

install:       ## Install dependencies for local development
	cd services/api && npm install
	cd services/ai && npm install
	cd web && npm install

test: test-api test-ai test-web  ## Run all unit tests

test-api:
	cd services/api && npm test

test-ai:
	cd services/ai && npm test

test-web:
	cd web && npm test

help:          ## List targets
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | sed 's/:.*##/ -/'
