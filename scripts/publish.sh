#!/usr/bin/env bash
# Pushes dist/ to the gh-pages branch of a remote, replacing what was there.
# Usage: scripts/publish.sh <remote-url> <source-commit>
set -euo pipefail

remote=$1
commit=$2

cd "$(dirname "$0")/../dist"
test -f index.html
touch .nojekyll # without it GitHub Pages would hide Astro's _astro/ folder

rm -rf .git
git init --quiet --initial-branch=gh-pages
git add --all
git -c user.name='github-actions[bot]' \
    -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
    commit --quiet --message "Deploy $commit"
git push --quiet --force "$remote" gh-pages
rm -rf .git
