#!/bin/bash
# PreToolUse soft-warning: surface a warning when an Edit/Write/MultiEdit touches a
# file outside the current worktree's owned area.
#
# This is the "UI worktree silently rewrites the engine" check. It does NOT block —
# legitimate cross-area touches exist (interface change + consumer update, ADR
# extension justifying a code change, etc.) — it just makes the cross-area touch
# visible so the agent acknowledges it in the PR description or splits the change.
#
# Exit 0 = allow silently. Exit 1 = allow but show stderr to Claude (warning).
#
# Area ownership table is mirrored from CLAUDE.md → "Areas & Worktrees" section.
# If CLAUDE.md changes, update this table too.

set -u

HOOK_INPUT=$(cat)
TOOL_NAME=$(echo "$HOOK_INPUT" | jq -r '.tool_name // empty' 2>/dev/null)

case "$TOOL_NAME" in
  Edit|Write|MultiEdit) ;;
  *) exit 0 ;;
esac

FILE_PATH=$(echo "$HOOK_INPUT" | jq -r '.tool_input.file_path // empty' 2>/dev/null)
[ -z "$FILE_PATH" ] && exit 0

# Find the worktree that contains the file.
WORKTREE_ROOT=$(git -C "$(dirname "$FILE_PATH")" rev-parse --show-toplevel 2>/dev/null)
[ -z "$WORKTREE_ROOT" ] && exit 0

# Determine worktree name (last path component).
WORKTREE_NAME=$(basename "$WORKTREE_ROOT")

# Skip enforcement for the repo root and unknown worktrees (goals, ad-hoc).
# Only enforce for named area worktrees.
case "$WORKTREE_NAME" in
  apps-for-artists)
    # Repo root — no area ownership; allow.
    exit 0
    ;;
  color-engine|color-match-game|fluid-engine|shell-mobile|photo-paint-game|release-eng|planning)
    # Named area — proceed with ownership check below.
    ;;
  *)
    # Goal worktree, ad-hoc, or unknown name — no area ownership; allow.
    exit 0
    ;;
esac

# Compute the file's path relative to the worktree root.
REL_PATH="${FILE_PATH#$WORKTREE_ROOT/}"

# Define owned-path prefixes per area.
# Each line is: <area>:<prefix>
OWNERSHIP="
color-engine:packages/color-engine/
color-engine:packages/paint-data/
color-match-game:modes/color-match/
fluid-engine:packages/fluid-engine/
shell-mobile:apps/mobile/
shell-mobile:packages/game-shell/
photo-paint-game:modes/photo-paint/
release-eng:scripts/
release-eng:docs/store/
release-eng:docs/forbidden-brand-strings.txt
release-eng:.github/workflows/
planning:CLAUDE.md
planning:CONTEXT.md
planning:docs/adr/
planning:docs/plans/
"

# Always-allowed (any worktree may touch): .claude/scripts/, .claude/settings*.json
# (cross-cutting harness infrastructure), and package-level config that lives at the
# root regardless of which area touches it.
case "$REL_PATH" in
  .claude/*) exit 0 ;;
esac

# Check if the file is in any of this area's owned paths.
IN_AREA=0
WHO_OWNS=""
while IFS=: read -r owner prefix; do
  [ -z "$owner" ] && continue
  case "$REL_PATH" in
    "$prefix"*)
      if [ "$owner" = "$WORKTREE_NAME" ]; then
        IN_AREA=1
      fi
      WHO_OWNS="$WHO_OWNS $owner"
      ;;
  esac
done <<< "$OWNERSHIP"

if [ "$IN_AREA" = "1" ]; then
  # File belongs to this worktree's area. Allow silently.
  exit 0
fi

# Strip leading space.
WHO_OWNS=$(echo "$WHO_OWNS" | tr -s " " | sed 's/^ //')

# Cross-area touch. Emit warning but allow.
{
  echo "NOTE: cross-area edit detected."
  echo "  file:        $REL_PATH"
  echo "  worktree:    $WORKTREE_NAME"
  if [ -n "$WHO_OWNS" ]; then
    echo "  owned by:    $WHO_OWNS"
  else
    echo "  owned by:    (no area owns this path — it's cross-cutting)"
  fi
  echo ""
  echo "This is allowed but should be intentional. If the change is small and tightly"
  echo "coupled to your in-area work, acknowledge the cross-area touch in the PR description."
  echo "If it's a larger refactor, finish the in-area work first, then open a separate PR"
  echo "from the owning area's worktree."
} >&2

exit 1
