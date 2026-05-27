#!/bin/bash
# PreToolUse guard: block work in banned worktree locations or random-named branches.
#
# The Claude Code harness sometimes auto-spawns isolation worktrees under
# .claude/worktrees/<adjective-noun-hex>/ with a matching claude/<name> branch.
# These are hidden, hard to track, and accumulate. CLAUDE.md bans them; this
# hook enforces the ban at tool-use time so the rule isn't just documentation.
#
# Allowed locations:
#   /Users/dania/Code/apps-for-artists                  (repo root)
#   /Users/dania/Code/apps-for-artists/worktrees/*      (area/goal/ad-hoc worktrees)
#
# Blocked locations:
#   */.claude/worktrees/*                                (harness auto-spawn)
#   /Users/dania/Code/apps-for-artists-worktrees/*       (legacy sibling dir)
#
# Blocked branch patterns:
#   claude/*                                              (harness auto-naming)
#   <adjective>-<noun>-<6+ hex>                          (harness auto-naming)
#
# Exit 0 = allow; Exit 2 = block (stderr is shown to Claude).

set -u

HOOK_INPUT=$(cat)
TOOL_NAME=$(echo "$HOOK_INPUT" | jq -r '.tool_name // empty' 2>/dev/null)
CWD=$(echo "$HOOK_INPUT" | jq -r '.cwd // empty' 2>/dev/null)

# Determine which directory to inspect.
# For Bash, that's the cwd (or, if the command starts with `cd <path>`, the target of cd).
# For Edit/Write/MultiEdit, that's the directory of file_path.
TARGET_DIR=""
case "$TOOL_NAME" in
  Bash)
    CMD=$(echo "$HOOK_INPUT" | jq -r '.tool_input.command // empty' 2>/dev/null)
    # Detect a leading `cd <path>` to catch session-start `cd` invocations.
    CD_TARGET=$(echo "$CMD" | sed -n 's/^[[:space:]]*cd[[:space:]][[:space:]]*\([^&|;[:space:]]*\).*/\1/p' | head -1)
    if [ -n "$CD_TARGET" ]; then
      # Resolve relative paths against cwd.
      case "$CD_TARGET" in
        /*) TARGET_DIR="$CD_TARGET" ;;
        *)  TARGET_DIR="$CWD/$CD_TARGET" ;;
      esac
    else
      TARGET_DIR="$CWD"
    fi
    ;;
  Edit|Write|MultiEdit)
    FILE_PATH=$(echo "$HOOK_INPUT" | jq -r '.tool_input.file_path // empty' 2>/dev/null)
    if [ -n "$FILE_PATH" ]; then
      TARGET_DIR=$(dirname "$FILE_PATH")
    else
      TARGET_DIR="$CWD"
    fi
    ;;
  *)
    exit 0
    ;;
esac

if [ -z "$TARGET_DIR" ]; then
  exit 0
fi

# First-pass: check the TARGET_DIR string directly against banned patterns.
# This catches cases where the harness spawned a banned worktree (the path itself
# is the signal — we don't need git to confirm it's a real worktree).
case "$TARGET_DIR" in
  */.claude/worktrees/*)
    WORKTREE_ROOT="$TARGET_DIR"
    ;;
  /Users/dania/Code/apps-for-artists-worktrees/* | /Users/dania/code/apps-for-artists-worktrees/*)
    WORKTREE_ROOT="$TARGET_DIR"
    ;;
  *)
    # Not an obvious banned path. Fall back to git for the authoritative worktree root.
    WORKTREE_ROOT=$(git -C "$TARGET_DIR" rev-parse --show-toplevel 2>/dev/null)
    if [ -z "$WORKTREE_ROOT" ]; then
      # Target isn't inside a git worktree (e.g., /tmp, ~/.claude/plans). Allow.
      exit 0
    fi
    ;;
esac

# Allow the canonical repo root (case-insensitive on macOS HFS).
case "$WORKTREE_ROOT" in
  /Users/dania/Code/apps-for-artists | /Users/dania/code/apps-for-artists)
    exit 0
    ;;
esac

# Block .claude/worktrees/ locations.
case "$WORKTREE_ROOT" in
  */.claude/worktrees/*)
    {
      echo "BLOCKED: working in banned worktree path"
      echo "  worktree root: $WORKTREE_ROOT"
      echo "  (this is the harness auto-spawn location, banned by CLAUDE.md)"
      echo ""
      echo "These worktrees are hidden under .claude/, have random adjective-noun-hex names,"
      echo "and accumulate without being noticed. The rule: every worktree lives at"
      echo "  /Users/dania/Code/apps-for-artists/worktrees/<sensible-name>/"
      echo "and uses a feat/<slug>, fix/<slug>, chore/<slug>, etc. branch."
      echo ""
      echo "To recover from here:"
      echo "  1. If this work is real: push the branch to origin if it has commits,"
      echo "     then 'cd /Users/dania/Code/apps-for-artists' and continue work in"
      echo "     the appropriate area worktree (color-engine, shell-mobile, etc.)"
      echo "     or create an ad-hoc worktree at worktrees/<slug>/."
      echo "  2. If this work is throwaway: 'cd /Users/dania/Code/apps-for-artists &&"
      echo "     git worktree remove $WORKTREE_ROOT'"
    } >&2
    exit 2
    ;;
esac

# Block legacy sibling worktrees.
case "$WORKTREE_ROOT" in
  /Users/dania/Code/apps-for-artists-worktrees/* | /Users/dania/code/apps-for-artists-worktrees/*)
    {
      echo "BLOCKED: working in legacy sibling worktree path"
      echo "  worktree root: $WORKTREE_ROOT"
      echo ""
      echo "All worktrees must live under /Users/dania/Code/apps-for-artists/worktrees/<area>/."
      echo "Migrate this worktree with:"
      echo "  cd /Users/dania/Code/apps-for-artists"
      echo "  git worktree move $WORKTREE_ROOT worktrees/<area-name>"
    } >&2
    exit 2
    ;;
esac

# In-repo worktrees/<name>/ — check branch naming.
case "$WORKTREE_ROOT" in
  /Users/dania/Code/apps-for-artists/worktrees/* | /Users/dania/code/apps-for-artists/worktrees/*)
    BRANCH=$(git -C "$WORKTREE_ROOT" branch --show-current 2>/dev/null)
    if [ -z "$BRANCH" ]; then
      # Detached HEAD is the idle state — fine.
      exit 0
    fi
    case "$BRANCH" in
      claude/*)
        {
          echo "BLOCKED: branch '$BRANCH' uses banned 'claude/*' naming."
          echo ""
          echo "Branch names must follow Conventional Commits prefixes:"
          echo "  feat/<slug>, fix/<slug>, chore/<slug>, docs/<slug>,"
          echo "  refactor/<slug>, test/<slug>, ci/<slug>, experiment/<slug>"
          echo ""
          echo "Rename with:"
          echo "  git -C $WORKTREE_ROOT branch -m feat/<your-slug>"
        } >&2
        exit 2
        ;;
    esac
    # Adjective-noun-hex pattern.
    if [[ "$BRANCH" =~ ^[a-z]+-[a-z]+-[a-f0-9]{6,}$ ]]; then
      {
        echo "BLOCKED: branch '$BRANCH' uses banned auto-generated adjective-noun-hex naming."
        echo "Rename to feat/<slug>, fix/<slug>, chore/<slug>, etc."
      } >&2
      exit 2
    fi
    exit 0
    ;;
esac

# Anything else: warn but allow. Useful for future detection of new banned patterns.
echo "NOTE: working in unrecognized worktree path $WORKTREE_ROOT" >&2
exit 0
