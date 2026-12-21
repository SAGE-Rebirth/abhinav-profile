#!/usr/bin/env bash
# Runs a command in the image a Dockerfile starts from, with the locked dependencies installed.
# Same image and versions as `make`, without the minute it takes to build and unpack our own image.
#   in-image.sh app 'npm test'
#   in-image.sh e2e 'npx playwright test'
set -euo pipefail

case "${1:-}" in
  app) file=docker/Dockerfile ;;
  e2e) file=docker/e2e.Dockerfile ;;
  *) echo "Usage: in-image.sh app|e2e '<command>'" >&2; exit 2 ;;
esac
image=$(sed -n 's/^FROM //p' "$file")

# Only variables that are set reach the container.
docker run --rm --ipc=host --user root -v "$PWD:/app" -w /app \
  -e CI -e ASTRO_TELEMETRY_DISABLED=1 -e SITE_URL -e SITE_ENV -e SITE_BASE -e PUBLIC_CONTACT_EMAIL -e PUBLIC_FORM_ID -e GITHUB_TOKEN \
  "$image" sh -ec "[ -f node_modules/.package-lock.json ] || npm ci --no-audit --no-fund; $2"
