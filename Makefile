# Everything runs in Docker. Nothing is installed on your machine.
.DEFAULT_GOAL := help
SHELL := /bin/sh
APP := docker compose run --rm --build app
E2E := docker compose run --rm --build e2e
BAKE := docker run --rm -v "$(CURDIR)":/site -w /site abhinav-profile-bake
# Only the GitHub commands get a token, and only for as long as they run.
WITH_TOKEN = GITHUB_TOKEN="$${GITHUB_TOKEN:-$$(gh auth token)}"

.PHONY: help setup dev dev-build prod preview lint format check test e2e integration lighthouse verify sync discover approve hold bake stills feature down

help: ## Show this list
	@awk -F ':.*## ' '/^[a-z0-9-]+:.*## / {printf "  \033[1m%-12s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

setup: ## Build the Docker images
	docker compose --profile dev --profile tools build

dev: ## Live-reloading site on http://localhost:4321/abhinav-profile/
	SITE_ENV=dev docker compose --profile dev up --build web

dev-build: ## Build as the dev site (what feat/* branches deploy)
	SITE_ENV=dev SITE_BASE=/abhinav-profile/dev/ $(APP) npm run build

prod: ## Build as the live site (what main deploys)
	$(APP) npm run build

preview: prod ## Build, then serve the live site on http://localhost:4321/abhinav-profile/
	docker compose run --rm -p 127.0.0.1:4321:4321 app npm run preview

lint: ## Check style and common mistakes
	$(APP) npm run lint

format: ## Fix style
	$(APP) npm run format

check: ## Check types
	$(APP) npm run check

test: ## Unit tests
	$(APP) npm test

e2e: prod ## Browser, phone and accessibility tests on the live build
	$(E2E)

integration: ## Browser tests against the deployed dev site
	SITE_URL=https://sage-rebirth.github.io/abhinav-profile/dev/ $(E2E)

lighthouse: prod ## Speed and quality budgets on the live build
	$(E2E) node scripts/lighthouse.ts

verify: lint check test e2e lighthouse ## Everything CI runs

sync: ## Refresh commit data for approved projects
	@$(WITH_TOKEN) $(APP) npm run -s sync

discover: ## List repositories waiting for your approval
	@$(WITH_TOKEN) $(APP) npm run -s discover

approve: ## Put a project on the site: make approve REPO=name [DOMAINS=devops,ai] [TITLE="Name"]
	@test -n "$(REPO)" || { echo 'Usage: make approve REPO=name [DOMAINS=devops,ai] [TITLE="Name"]'; exit 1; }
	@$(WITH_TOKEN) $(APP) npm run -s approve -- "$(REPO)" $(if $(DOMAINS),--domains "$(DOMAINS)") $(if $(TITLE),--title "$(TITLE)")
	@$(MAKE) --no-print-directory sync

hold: ## Keep a project off the site: make hold REPO=name
	@test -n "$(REPO)" || { echo 'Usage: make hold REPO=name'; exit 1; }
	@$(WITH_TOKEN) $(APP) npm run -s approve -- "$(REPO)" --hold

bake: ## Re-render the buildings in Blender
	docker build -t abhinav-profile-bake bake
	$(BAKE) blender -b -P bake/render.py -- bake/out --samples 320
	$(BAKE) python3 bake/pack.py bake/out src/assets

stills: prod ## Re-photograph the black hole for fallbacks and link previews
	docker build -t abhinav-profile-bake bake
	mkdir -p .stills
	$(E2E) node scripts/stills.ts
	$(BAKE) python3 bake/stills.py .stills .

feature: ## Start a feature branch: make feature NAME=dark-nebula
	@test -n "$(NAME)" || { echo 'Usage: make feature NAME=short-name'; exit 1; }
	git switch main && git pull --ff-only && git switch -c "feat/$(NAME)"

down: ## Stop this project's containers
	docker compose --profile dev --profile tools down
