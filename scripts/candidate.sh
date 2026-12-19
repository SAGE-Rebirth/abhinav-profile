#!/usr/bin/env bash
# Decides whether the commit on dev ($SHA) may be promoted to main, which is checked out here.
# Writes sha=<commit> to $GITHUB_OUTPUT only when every condition holds.
set -euo pipefail

: "${SHA:?}" "${GITHUB_REPOSITORY:?}" "${GITHUB_OUTPUT:?}"
main=$(git rev-parse HEAD)

if git merge-base --is-ancestor "$SHA" "$main"; then
  echo "main already contains $SHA. Nothing to promote."
  exit 0
fi
if ! git merge-base --is-ancestor "$main" "$SHA"; then
  echo "::warning::Not promoted: main has commits this branch lacks. Rebase the branch on main and push again."
  exit 0
fi

# Both CI jobs must have passed on this exact commit. The names match ci.yml.
checks=$(gh api "repos/$GITHUB_REPOSITORY/commits/$SHA/check-runs?per_page=100" \
  --jq '.check_runs[] | select(.app.slug == "github-actions") | "\(.conclusion) \(.name)"')
for name in "Lint, types, unit tests" "Browsers, phones, accessibility, speed"; do
  if ! grep -Fxq "success $name" <<< "$checks"; then
    echo "::warning::Not promoted: \"$name\" has not passed on $SHA."
    exit 0
  fi
done

echo "sha=$SHA" >> "$GITHUB_OUTPUT"
echo "$SHA can be promoted once the integration tests pass."
