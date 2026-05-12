#!/bin/bash
# PostToolUse hook for Edit/Write/MultiEdit.
# Reads tool input from stdin, runs pnpm typecheck if a TS/TSX file in this repo was changed.
# Exits 2 if typecheck fails, surfacing errors back to Claude for autonomous fix.
# Exits 0 otherwise.

set -u

HOOK_INPUT=$(cat)
FILE_PATH=$(echo "$HOOK_INPUT" | jq -r '.tool_input.file_path // empty' 2>/dev/null)

if [[ -z "$FILE_PATH" ]]; then
  exit 0
fi

case "$FILE_PATH" in
  *.ts|*.tsx) ;;
  *) exit 0 ;;
esac

REPO_ROOT="/Users/dania/Code/apps-for-artists"
case "$FILE_PATH" in
  "$REPO_ROOT"/*) ;;
  *) exit 0 ;;
esac

cd "$REPO_ROOT" || exit 0
export PATH="/opt/homebrew/bin:/opt/homebrew/sbin:$PATH"

# No deps installed yet → skip silently (Day-0 scaffolding stage)
if [[ ! -d node_modules ]]; then
  exit 0
fi

# Run typecheck. tsc --noEmit is incremental after first run.
if OUTPUT=$(pnpm -s typecheck 2>&1); then
  exit 0
fi

# Surface failure to Claude (exit 2 sends stderr into Claude's next prompt).
{
  echo "TypeScript check failed after editing $FILE_PATH:"
  echo "----"
  echo "$OUTPUT"
  echo "----"
  echo "Fix these type errors before continuing."
} >&2
exit 2
