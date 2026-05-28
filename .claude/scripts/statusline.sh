#!/bin/bash
# Status-line command for Claude Code.
# Prints:  <worktree> @ <branch>  ↑N↓M  [K dirty]  ●PR#<n>  ⚠️ BANNED PATH
#   <worktree>  basename of the working copy you're in
#   <branch>    current branch (or "(detached)")
#   ↑N↓M        commits ahead/behind origin/main (omitted when 0/0 or unknown)
#   [K dirty]   uncommitted file count (omitted when clean)
#   ●PR#<n>     open PR for this branch, if any (cached 60s; never blocks the UI)
#   warnings    banned/legacy worktree path
#
# stdin: JSON session info { session_id, transcript_path, cwd, model, workspace }
# stdout: single-line status string
#
# Design notes:
# - Everything except the PR check is local git (instant).
# - The PR check shells out to `gh` at most once per 60s per branch, caching the
#   result in $TMPDIR. A network hiccup or missing `gh` degrades silently — the
#   PR segment just doesn't appear. The statusline must never hang.

set -u

INPUT=$(cat)
CWD=$(echo "$INPUT" | jq -r '.workspace.current_dir // .cwd // empty' 2>/dev/null)

if [ -z "$CWD" ]; then
  echo "no-cwd"
  exit 0
fi

WORKTREE_ROOT=$(git -C "$CWD" rev-parse --show-toplevel 2>/dev/null)
if [ -z "$WORKTREE_ROOT" ]; then
  echo "$(basename "$CWD") (not a git repo)"
  exit 0
fi

WORKTREE_NAME=$(basename "$WORKTREE_ROOT")
BRANCH=$(git -C "$WORKTREE_ROOT" branch --show-current 2>/dev/null)
[ -z "$BRANCH" ] && BRANCH="(detached)"

# --- ahead/behind origin/main (local, instant) ---
AHEAD_TAG=""
if [ "$BRANCH" != "(detached)" ]; then
  # rev-list --count --left-right gives "<behind>\t<ahead>" relative to origin/main
  COUNTS=$(git -C "$WORKTREE_ROOT" rev-list --count --left-right origin/main...HEAD 2>/dev/null)
  if [ -n "$COUNTS" ]; then
    BEHIND=$(echo "$COUNTS" | cut -f1)
    AHEAD=$(echo "$COUNTS" | cut -f2)
    SEG=""
    [ "${AHEAD:-0}" != "0" ] && SEG="↑${AHEAD}"
    [ "${BEHIND:-0}" != "0" ] && SEG="${SEG}↓${BEHIND}"
    [ -n "$SEG" ] && AHEAD_TAG="  ${SEG}"
  fi
fi

# --- dirty count (local, instant) ---
DIRTY=$(git -C "$WORKTREE_ROOT" status --porcelain 2>/dev/null | wc -l | tr -d " ")
DIRTY_TAG=""
[ "$DIRTY" != "0" ] && DIRTY_TAG="  [${DIRTY} dirty]"

# --- open PR for this branch (cached 60s, non-blocking) ---
PR_TAG=""
if [ "$BRANCH" != "(detached)" ] && command -v gh >/dev/null 2>&1; then
  CACHE_DIR="${TMPDIR:-/tmp}/afa-statusline"
  mkdir -p "$CACHE_DIR" 2>/dev/null
  # Cache key: branch name with slashes flattened.
  CACHE_FILE="$CACHE_DIR/pr-$(echo "$BRANCH" | tr '/' '_')"
  CACHE_FRESH=0
  if [ -f "$CACHE_FILE" ]; then
    # File modified within the last 60s?
    if [ -z "$(find "$CACHE_FILE" -mmin +1 2>/dev/null)" ]; then
      CACHE_FRESH=1
    fi
  fi
  if [ "$CACHE_FRESH" = "0" ]; then
    # Refresh in the background so this invocation never waits on the network.
    # `gh pr view` resolves the PR for the checked-out branch directly — more
    # reliable than `gh pr list --head` (which can return empty depending on the
    # default base/repo resolution).
    (
      PR_NUM=$(cd "$WORKTREE_ROOT" && gh pr view --json number --jq '.number // empty' 2>/dev/null)
      echo "${PR_NUM:-}" > "$CACHE_FILE" 2>/dev/null
    ) >/dev/null 2>&1 &
  fi
  # Read whatever the cache currently holds (may be last cycle's value — fine).
  if [ -f "$CACHE_FILE" ]; then
    CACHED_PR=$(cat "$CACHE_FILE" 2>/dev/null)
    [ -n "$CACHED_PR" ] && PR_TAG="  ●PR#${CACHED_PR}"
  fi
fi

# --- banned/legacy path warnings ---
WARNING=""
case "$WORKTREE_ROOT" in
  */.claude/worktrees/*)
    WARNING="  ⚠️ BANNED PATH"
    ;;
  /Users/dania/Code/apps-for-artists-worktrees/* | /Users/dania/code/apps-for-artists-worktrees/*)
    WARNING="  ⚠️ LEGACY PATH"
    ;;
esac

echo "${WORKTREE_NAME} @ ${BRANCH}${AHEAD_TAG}${DIRTY_TAG}${PR_TAG}${WARNING}"
