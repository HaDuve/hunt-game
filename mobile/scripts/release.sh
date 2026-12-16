#!/usr/bin/env bash
# Ship the current commit to every published platform at once:
#   web      -> EAS Hosting production (survive-the-city.expo.app)
#   iOS/Android store installs -> EAS Update, channel "production" (over the air)
# Native changes (new packages, app.json native fields) still need a new store build:
#   npx eas-cli@latest build -p all --profile production
# Usage: npm run release -- "what changed"
set -euo pipefail
cd "$(dirname "$0")/.."
msg="${1:-$(git log -1 --format=%s)}"
npm run -s typecheck
(cd .. && npx vitest run --reporter=dot)
npx expo export -p web
npx -y eas-cli@latest deploy --prod --non-interactive
npx -y eas-cli@latest update --channel production --environment production --message "$msg" --non-interactive
echo "Released \"$msg\" to web, iOS and Android."
