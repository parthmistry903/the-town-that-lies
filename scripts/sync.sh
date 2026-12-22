#!/bin/bash
# Bring the other chat's committed work into this folder. Only ever changes YOUR folder.
cd "$(dirname "$0")/.." || exit 1
me=$(git branch --show-current)
case $me in
  main) other=chat-b ;;
  chat-b) other=main ;;
  *) echo "Not on main or chat-b (on '$me'). Nothing done."; exit 1 ;;
esac
if [ -n "$(git status --porcelain)" ]; then
  echo "Commit your own work first:"
  git status --short | head -20
  exit 1
fi
before=$(git rev-parse HEAD)
if ! git merge --no-edit "$other" >/dev/null 2>&1; then
  echo "CONFLICT. Two chats changed the same file, which the plan forbids. Files:"
  git diff --name-only --diff-filter=U
  echo "Keep the owner's version (see PLAN.md, Who owns what), then: git add <file> && git commit --no-edit"
  exit 1
fi
if [ "$before" = "$(git rev-parse HEAD)" ]; then echo "Nothing new from $other."; exit 0; fi
echo "Merged $other into $me:"
git diff --stat "$before" HEAD | tail -25
if ! git diff --quiet "$before" HEAD -- package-lock.json; then npm ci --no-audit --no-fund; fi
bash scripts/check.sh
