#!/bin/bash
# PreToolUse hook for Bash commands. Blocks `git commit` if pnpm verify fails.
# Belt-and-suspenders with husky pre-commit hook — this fires before the bash even runs,
# so Claude sees the failure before invoking git.

set -u

HOOK_INPUT=$(cat)
CMD=$(echo "$HOOK_INPUT" | jq -r '.tool_input.command // empty' 2>/dev/null)

# Only intercept git commit / git -c commit etc.
if ! echo "$CMD" | grep -qE '(^|[[:space:]])git[[:space:]]+(-[^[:space:]]+[[:space:]]+)*commit([[:space:]]|$)'; then
  exit 0
fi

# Skip if Claude is using --no-verify or similar (we WANT them to fail anyway, but the husky hook will catch it)
REPO_ROOT="/Users/dania/Code/apps-for-artists"
cd "$REPO_ROOT" || exit 0
export PATH="/opt/homebrew/bin:/opt/homebrew/sbin:$PATH"

if [[ ! -d node_modules ]]; then
  exit 0
fi

if OUTPUT=$(pnpm -s verify 2>&1); then
  exit 0
fi

{
  echo "pnpm verify failed — blocking commit. Output:"
  echo "----"
  echo "$OUTPUT"
  echo "----"
  echo "Fix the failures above, then retry the commit."
} >&2
exit 2
