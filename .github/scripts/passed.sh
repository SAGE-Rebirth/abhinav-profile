#!/usr/bin/env bash
# Prints true if every check has already passed on this exact commit, otherwise false.
# "Checks / Passed" is the last job of checks.yml, called by a job named Checks.
set -euo pipefail

: "${1:?commit}" "${GITHUB_REPOSITORY:?}"
gh api "repos/$GITHUB_REPOSITORY/commits/$1/check-runs?check_name=Checks%20%2F%20Passed&per_page=100" \
  --jq 'any(.check_runs[]; .app.slug == "github-actions" and .conclusion == "success")'
