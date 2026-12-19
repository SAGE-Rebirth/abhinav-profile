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
if [ "$(bash "$(dirname "$0")/passed.sh" "$SHA")" != true ]; then
  echo "::warning::Not promoted: the checks have not passed on $SHA."
  exit 0
fi

echo "sha=$SHA" >> "$GITHUB_OUTPUT"
echo "$SHA can be promoted once the integration tests pass."
