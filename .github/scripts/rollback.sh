#!/usr/bin/env bash
# Puts the files of an earlier version back on main, as a new commit, so nothing is lost.
#   VERSION  commit to go back to. Empty means the version that was live before the current one.
# Writes to $GITHUB_OUTPUT: sha=<commit to publish> and run=<Deploy run that still holds its files, if any>.
set -euo pipefail

: "${GITHUB_OUTPUT:?}"
VERSION=${VERSION:-}
head=$(git rev-parse HEAD)

# After a rollback, main's newest commit is the rollback itself. Follow it to the version it restored.
current=$head
while restored=$(git log -1 --format='%(trailers:key=Restores,valueonly)' "$current" | tr -d '[:space:]') && [ -n "$restored" ]; do
  current=$restored
done

older() { [ "$1" != "$2" ] && git merge-base --is-ancestor "$1" "$2" 2>/dev/null; }

# Newest first: "<commit> <run>"
deploys=$(gh run list --workflow deploy.yml --branch main --status success --limit 200 \
  --json databaseId,headSha --jq '.[] | "\(.headSha) \(.databaseId)"')

target=
if [ -n "$VERSION" ]; then
  if ! [[ "$VERSION" =~ ^[0-9a-f]{7,40}$ ]] || ! target=$(git rev-parse --verify --quiet "$VERSION^{commit}"); then
    echo "::error::\"$VERSION\" is not a commit in this repository."
    exit 1
  fi
  if ! older "$target" "$head"; then
    echo "::error::$VERSION has never been on main."
    exit 1
  fi
else
  while read -r sha _; do
    if older "$sha" "$current"; then target=$sha; break; fi
  done <<< "$deploys"
  if [ -z "$target" ]; then echo "::error::There is no earlier version to go back to."; exit 1; fi
fi
if [ "$target" = "$current" ]; then echo "::error::$target is already the current version."; exit 1; fi

# A release still on its way would overwrite this one.
for status in queued pending in_progress; do
  gh run list --workflow deploy.yml --status "$status" --json databaseId --jq '.[].databaseId'
done | sort -u | while read -r id; do gh run cancel "$id" || true; done

# Everything comes from the earlier version except .github, so this button and the checks stay current.
GIT_INDEX_FILE=$(mktemp -u)
export GIT_INDEX_FILE
git read-tree "$target"
git rm -rfq --cached --ignore-unmatch .github # only the temporary index, never files
git read-tree --prefix=.github/ "$head:.github"
commit=$(git commit-tree "$(git write-tree)" -p "$head" \
  -m "revert: go back to $(git log -1 --format='%h (%s)' "$target")" -m "Restores: $target")
rm -f "$GIT_INDEX_FILE"
git push origin "$commit:refs/heads/main"

run=$(awk -v sha="$target" '$1 == sha { print $2; exit }' <<< "$deploys")
if [ -n "$run" ]; then
  kept=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run/artifacts?name=github-pages" \
    --jq 'any(.artifacts[]; .expired | not)')
  [ "$kept" = true ] || run=
fi
{ echo "sha=$target"; echo "run=$run"; } >> "$GITHUB_OUTPUT"
echo "Going back to $(git log -1 --format='%h, %s' "$target")" | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
