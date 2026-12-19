#!/usr/bin/env bash
# Tests rollback.sh on a throwaway repository, with a stand-in for GitHub.
set -euo pipefail

script="$(cd "$(dirname "$0")" && pwd)/rollback.sh"
tmp=$(mktemp -d)
trap 'status=$?; [ $status = 0 ] || cat "$tmp/log" 2>/dev/null; rm -rf "$tmp"; exit $status' EXIT
export GIT_CONFIG_GLOBAL=/dev/null GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
export GITHUB_REPOSITORY=me/site GITHUB_OUTPUT="$tmp/output" DEPLOYS="$tmp/deploys" CANCELLED="$tmp/cancelled" KEPT=true

mkdir "$tmp/bin"
cat > "$tmp/bin/gh" <<'GH'
#!/usr/bin/env bash
case "$*" in
  *"--status success"*) cat "$DEPLOYS" ;;
  *"--status in_progress"*) echo 99 ;;
  "run list"*) ;;
  "run cancel"*) echo "$3" >> "$CANCELLED" ;;
  api*) echo "$KEPT" ;;
  *) echo "unexpected: gh $*" >&2; exit 1 ;;
esac
GH
chmod +x "$tmp/bin/gh"
PATH="$tmp/bin:$PATH"

git init -q --bare "$tmp/origin"
git init -q -b main "$tmp/work"
cd "$tmp/work"
git remote add origin "$tmp/origin"
release() { # release <name> <run>: changes the page, the workflows and adds a file of its own
  mkdir -p .github
  echo "$1" > page; echo "$1" > .github/flow; echo "$1" > "only-$1"
  git add -A; git commit -qm "$1"; git push -q origin HEAD:refs/heads/main
  echo "$(git rev-parse HEAD) $2" | cat - "$DEPLOYS" > "$DEPLOYS.new"; mv "$DEPLOYS.new" "$DEPLOYS"
}
touch "$DEPLOYS"
release A 1; a=$(git rev-parse HEAD)
release B 2; b=$(git rev-parse HEAD)
release C 3; c=$(git rev-parse HEAD)

roll() { : > "$GITHUB_OUTPUT"; VERSION="${1:-}" bash "$script" > "$tmp/log" 2>&1; }
pull() { git fetch -q origin main; git reset -q --hard FETCH_HEAD; git clean -qfd; }
is() { if [ "$2" != "$3" ]; then echo "FAILED: $1: expected '$3', got '$2'"; exit 1; fi; }

roll; pull
is "an empty box goes back one version" "$(cat page)" B
is "files added since are gone" "$(ls)" "$(printf 'only-A\nonly-B\npage')"
is "workflows stay current" "$(cat .github/flow)" C
is "history is kept" "$(git rev-parse HEAD~1)" "$c"
is "the files of that release are reused" "$(cat "$GITHUB_OUTPUT")" "$(printf 'sha=%s\nrun=2' "$b")"
is "a release on its way is stopped" "$(cat "$CANCELLED")" 99

echo "$(git rev-parse HEAD) 4" | cat - "$DEPLOYS" > "$DEPLOYS.new"; mv "$DEPLOYS.new" "$DEPLOYS"
roll; pull
is "pressing it again goes back further, not forward" "$(cat page)" A

KEPT=false
roll "$(git rev-parse --short "$c")"; pull
is "a chosen version comes back" "$(cat page)" C
is "expired files are built again" "$(cat "$GITHUB_OUTPUT")" "$(printf 'sha=%s\nrun=' "$c")"

before=$(git rev-parse HEAD)
git commit -q --allow-empty -m elsewhere; stray=$(git rev-parse HEAD); git reset -q --hard "$before"
for bad in "$c" "$stray" 0000000 'main; echo hi' --all; do
  if roll "$bad"; then echo "FAILED: '$bad' was accepted"; exit 1; fi
done
roll "$a"; pull
is "the first version" "$(cat page)" A
if roll; then echo "FAILED: went back past the first version"; exit 1; fi
echo "rollback.sh: all tests passed"
