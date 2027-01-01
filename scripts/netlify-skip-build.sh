#!/usr/bin/env bash
# Netlify runs this before each build ("ignore" in netlify.toml).
# Exit 0 skips the build, exit 1 builds. Netlify builds one thing at a time,
# so every build skipped here lets the live site update sooner.
# When anything is unclear, it builds: a real change must never be skipped.

skip() { echo "Skipping this build: $1"; exit 0; }
build() { echo "Building: $1"; exit 1; }

# Two old Netlify projects also watch this repository. Nobody uses them, so their builds end here, as "canceled".
case "$SITE_NAME" in
  common-man | common-man2) skip "$SITE_NAME is an old project, the app is aadhayavyaya" ;;
esac

# Pull requests are built and opened in a browser by GitHub (.github/workflows/web.yml).
# For a preview on Netlify as well, put [preview] in the last commit message.
if [ "$CONTEXT" = "deploy-preview" ]; then
  message=$(git log -1 --no-merges --format=%B) || build "the commit message could not be read"
  case "$message" in
    *"[preview]"*) build "a preview was asked for" ;;
  esac
  skip "a pull request does not change the live site"
fi

[ "$CONTEXT" = "production" ] || build "not the live site or a pull request"

# "Trigger deploy" in Netlify builds an older commit again, for example after a setting changed.
committed=$(git log -1 --format=%ct) || build "the commit could not be read"
[ $(($(date +%s) - committed)) -lt 1800 ] || build "the commit is not new, so someone asked for this build"

# Compare with the commit that is live now, not with the last build: that one may have failed.
live=$(curl -fsS --max-time 10 "$URL/build.txt") || build "the live version is unknown"
[[ "$live" =~ ^[0-9a-f]{40}$ ]] || build "the live version is unknown"
[ "$live" != "$(git rev-parse HEAD)" ] || build "this commit is live already, so someone asked for this build"

# Only files that never reach the site are listed. Any other file, also a new one, gives a build.
git diff --quiet "$live" HEAD -- . \
  ':(exclude)android-app' \
  ':(exclude)e2e' \
  ':(exclude).github' \
  ':(exclude,top,glob)*.md' \
  ':(exclude,top)LICENSE' \
  ':(exclude)docs' \
  ':(exclude,top,glob)*.pdf' \
  ':(exclude,top,glob)database*.json' \
  ':(exclude)netlify/ai.test.mjs' \
  ':(exclude)netlify/backup.test.mjs' \
  ':(exclude)netlify/memoryStore.mjs'
case $? in
  0) skip "nothing on the site changed since $live" ;;
  1) build "the site changed since $live" ;;
  *) build "the changes could not be compared" ;;
esac
