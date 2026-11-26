#!/usr/bin/env bash
# Puts screenshots on a branch of their own on `origin`, without touching the
# working tree or the current branch, and prints the base URL to link them by.
#
#   publish-shots.sh <directory with .png files> <branch for the screenshots>
#
# The images are linked by commit, so a link keeps working when the branch gets
# new screenshots later. In a private repository only people with access to it
# see them, which is why they go here and not to an image host.
set -euo pipefail

dir=${1:?directory with .png files}
branch=${2:?branch for the screenshots}

index=$(mktemp)
rm -f "$index"
trap 'rm -f "$index"' EXIT

found=0
for file in "$dir"/*.png; do
  [ -e "$file" ] || continue
  hash=$(git hash-object -w "$file")
  GIT_INDEX_FILE="$index" git update-index --add --cacheinfo "100644,${hash},$(basename "$file")"
  found=1
done
[ "$found" = 1 ] || { echo "publish-shots: no .png files in $dir" >&2; exit 1; }

tree=$(GIT_INDEX_FILE="$index" git write-tree)
parent=$(git ls-remote origin "refs/heads/${branch}" | cut -f1)
if [ -n "$parent" ]; then
  git fetch -q origin "refs/heads/${branch}"
  commit=$(git commit-tree "$tree" -p "$parent" -m "Screenshots of visual-lint issues")
else
  commit=$(git commit-tree "$tree" -m "Screenshots of visual-lint issues")
fi
git push -q origin "${commit}:refs/heads/${branch}"

repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
# An image is <base>/<file name>?raw=true
echo "https://github.com/${repo}/blob/${commit}"
