#!/bin/bash
# Builds the website and puts it online: https://gaohaoting.github.io/seedhci/
# Run from the project folder: bash scripts/publish.sh
# Only the built site is published (branch gh-pages). Commit and push your source changes separately.
set -euo pipefail
cd "$(dirname "$0")/.."
ACCOUNT=gaohaoting REPO=seedhci
TOKEN=$(gh auth token -u "$ACCOUNT")

rm -rf out
BASE_PATH="/$REPO" ./node_modules/.bin/next build
touch out/.nojekyll                 # GitHub would otherwise leave out the _next folder

NAME=$(git config user.name) EMAIL=$(git config user.email)
cd out
git init -q -b gh-pages
git add -A
git -c user.name="$NAME" -c user.email="$EMAIL" commit -q -m "Publish website"
export GH_TOKEN="$TOKEN"
git -c credential.helper= -c credential.helper='!gh auth git-credential' \
    push -q --force "https://github.com/$ACCOUNT/$REPO.git" gh-pages
cd .. && rm -rf out
echo "Published. It is online in a minute or two: https://$ACCOUNT.github.io/$REPO/"
