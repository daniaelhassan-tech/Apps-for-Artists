#!/bin/bash
# Status-line command for Claude Code.
# Prints "<worktree-name> @ <branch>  [dirty count]" so the user can see at a glance
# which worktree the current session is operating in.
#
# stdin: JSON session info { session_id, transcript_path, cwd, model, workspace }
# stdout: single-line status string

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

DIRTY=$(git -C "$WORKTREE_ROOT" status --porcelain 2>/dev/null | wc -l | tr -d " ")
DIRTY_TAG=""
if [ "$DIRTY" != "0" ]; then
  DIRTY_TAG="  [${DIRTY} dirty]"
fi

# Detect banned worktree location and flag it loudly in the status line.
WARNING=""
case "$WORKTREE_ROOT" in
  */.claude/worktrees/*)
    WARNING="  ⚠️ BANNED PATH"
    ;;
  /Users/dania/Code/apps-for-artists-worktrees/* | /Users/dania/code/apps-for-artists-worktrees/*)
    WARNING="  ⚠️ LEGACY PATH"
    ;;
esac

echo "${WORKTREE_NAME} @ ${BRANCH}${DIRTY_TAG}${WARNING}"
