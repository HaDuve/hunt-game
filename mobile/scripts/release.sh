#!/usr/bin/env bash
# Ship the current commit to all published platforms:
#   npm run release -- "what changed"      web (EAS Hosting production, survive-the-city.expo.app), Android and iOS (EAS Update,
#                                          channel "production", over the air)
# Native changes (new packages, app.json native fields) still need new store builds, iOS at most one a day (owner, Jan 2027;
# updates don't count):
#   npx eas-cli@latest build -p all --profile production
set -euo pipefail
cd "$(dirname "$0")/.."
msg="${1:-$(git log -1 --format=%s)}"
eas() { npx -y eas-cli@latest "$@"; }

# Runs again right before the upload: the tests take minutes, and a merge can land meanwhile.
# An older version uploaded last would take newer changes off again. Docs don't count.
has_newest_main() {
  git fetch -q origin main
  if ! git diff --quiet HEAD...FETCH_HEAD -- ':/' ':(top,exclude)docs' ':(top,exclude)*.md'; then
    echo "main has newer changes than this version. Release from the newest main." >&2; exit 1
  fi
}

has_newest_main
npm run -s typecheck
(cd .. && npx vitest run --reporter=dot)
npx expo export -p web
has_newest_main
eas deploy --prod --non-interactive
# One after the other: both write to dist/. Not "--platform all", which bundles the web version again.
for platform in android ios; do
  eas update --channel production --environment production --upload-source-maps --platform "$platform" --message "$msg" --non-interactive
done
echo "Released \"$msg\" to web, Android and iOS."
