#!/bin/bash
# Interactive triage for the random-named worktrees that still contain real work.
# Run this from the repo root when you have time to walk through each one.
#
# For each worktree, the script shows:
#   - what branch it's on
#   - dirty file count + diff stat
#   - unique commits not on origin/main
#
# You then choose per-worktree:
#   (r)ecover  → push branch to origin, remove worktree, optionally migrate to worktrees/<slug>/
#   (d)iscard  → discard dirty changes, remove worktree, delete branch
#   (s)kip     → leave for next session
#
# This script is intentionally manual. Real work is at stake — no auto-decisions.
#
# To add or remove worktrees from the triage queue, edit the WORKTREES array below.

set -u
cd /Users/dania/Code/apps-for-artists || exit 1

# Snapshot taken 2026-05-27 — 9 worktrees with real uncommitted or unpushed work.
WORKTREES=(
  ".claude/worktrees/crazy-sinoussi-ebdaac:feat/fluid-engine-feel-pass"
  ".claude/worktrees/epic-hellman-dad8ba:feat/fully-mix-convergence-and-directional-hints"
  ".claude/worktrees/keen-keller-ab3bf0:feat/fluid-color-match"
  ".claude/worktrees/clever-kowalevski-ef33e1:claude/clever-kowalevski-ef33e1"
  ".claude/worktrees/mystifying-euclid-3d0e68:claude/mystifying-euclid-3d0e68"
  ".claude/worktrees/eloquent-germain-53624b:claude/eloquent-germain-53624b"
  ".claude/worktrees/mystifying-sammet-be0add:claude/mystifying-sammet-be0add"
  ".claude/worktrees/stupefied-lovelace-a4b9a2:claude/stupefied-lovelace-a4b9a2"
  ".claude/worktrees/youthful-jennings-3d95f3:claude/youthful-jennings-3d95f3"
)

TOTAL=${#WORKTREES[@]}
i=0
SKIPPED=()

for entry in "${WORKTREES[@]}"; do
  i=$((i + 1))
  path="${entry%%:*}"
  branch="${entry##*:}"

  if [ ! -d "$path" ]; then
    echo "[$i/$TOTAL] $path — gone, skipping"
    continue
  fi

  echo ""
  echo "======================================================================"
  echo "[$i/$TOTAL] $path"
  echo "          branch: $branch"
  echo ""
  echo "  Dirty files:"
  git -C "$path" status --short | head -20
  dirty_total=$(git -C "$path" status --porcelain | wc -l | tr -d " ")
  if [ "$dirty_total" -gt 20 ]; then
    echo "  ... and $((dirty_total - 20)) more"
  fi
  echo ""
  echo "  Commits ahead of origin/main:"
  git -C "$path" log origin/main..HEAD --oneline | head -10
  ahead=$(git -C "$path" log origin/main..HEAD --oneline 2>/dev/null | wc -l | tr -d " ")
  if [ "$ahead" -gt 10 ]; then
    echo "  ... and $((ahead - 10)) more commits"
  fi
  echo ""
  read -rp "  Action [r=recover / d=discard / s=skip / q=quit]: " action

  case "$action" in
    r|R)
      echo "  Recovering..."
      # Stage and commit any dirty work as a WIP commit first, so it's recoverable.
      if [ "$dirty_total" != "0" ]; then
        git -C "$path" add -A && git -C "$path" commit -m "wip: triage snapshot" || echo "  (commit failed; continuing)"
      fi
      # Push the branch (whatever it's named) so the work is safe on origin.
      git -C "$path" push -u origin "$branch" || echo "  (push failed — branch may already exist; resolve manually)"
      echo ""
      echo "  Branch pushed. To migrate to a clean worktree, run from repo root:"
      echo "    git worktree remove $path"
      echo "    git worktree add worktrees/<sensible-slug> $branch"
      echo "  (left worktree in place for you to inspect first)"
      SKIPPED+=("$path:recovered-but-not-removed")
      ;;
    d|D)
      echo "  Discarding..."
      read -rp "  Really discard $dirty_total dirty files + $ahead unpushed commits? [yes/N]: " confirm
      if [ "$confirm" = "yes" ]; then
        git -C "$path" reset --hard >/dev/null 2>&1
        git -C "$path" clean -fd >/dev/null 2>&1
        git worktree remove "$path"
        # branch -d is in deny list; user must remove the branch manually if not merged.
        echo "  Worktree removed. Branch '$branch' left in place — remove with:"
        echo "    git branch -D $branch    # (requires --force flag, user-confirmed)"
      else
        echo "  Cancelled."
        SKIPPED+=("$path:cancelled-discard")
      fi
      ;;
    q|Q)
      echo "  Quitting."
      break
      ;;
    *)
      echo "  Skipped."
      SKIPPED+=("$path:skip")
      ;;
  esac
done

echo ""
echo "======================================================================"
echo "Triage complete."
if [ ${#SKIPPED[@]} -gt 0 ]; then
  echo "Items not fully cleaned up:"
  for s in "${SKIPPED[@]}"; do
    echo "  - $s"
  done
fi
echo ""
echo "Run 'git worktree list' to see current state."
