#!/usr/bin/env bash
# Ship the current commit to the published platforms:
#   npm run release -- "what changed"      web (EAS Hosting production, survive-the-city.expo.app) and Android (EAS Update,
#                                          channel "production", over the air)
#   npm run release:ios -- "what changed"  iOS (EAS Update, same channel), at most once a day (owner, Dec 2026): it stops when an
#                                          iOS update or an iOS store build was already made today, by the owner's clock
# Native changes (new packages, app.json native fields) still need a new store build, which counts as that day's iOS release:
#   npx eas-cli@latest build -p all --profile production
set -euo pipefail
cd "$(dirname "$0")/.."
target=web
if [ "${1:-}" = "--ios" ]; then target=ios; shift; fi
msg="${1:-$(git log -1 --format=%s)}"
eas() { npx -y eas-cli@latest "$@"; }

# Both checks run again right before the upload: the tests take minutes, and another release can finish or a merge can land meanwhile.
ios_is_free() {
  # No answer from Expo means no release: `set -e` stops here, and so does an answer without a date.
  group=$(eas update:list --branch production --platform ios --limit 1 --json --non-interactive | node -pe 'JSON.parse(require("fs").readFileSync(0, "utf8")).currentPage[0].group')
  updated=$(eas update:view "$group" --json | node -pe 'JSON.parse(require("fs").readFileSync(0, "utf8")).find((u) => u.platform === "ios").createdAt')
  built=$(eas build:list --platform ios --limit 1 --json --non-interactive | node -pe 'JSON.parse(require("fs").readFileSync(0, "utf8"))[0].createdAt')
  node -e '
    const day = (t) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Australia/Perth" });
    for (const [what, t] of [["update", process.argv[1]], ["store build", process.argv[2]]]) {
      if (day(t) === day(Date.now())) { console.error(`iOS already had its ${what} today (${t}). At most one iOS release a day.`); process.exit(1); }
    }' "$updated" "$built"
}
# An older version uploaded last would take newer changes off again. Docs don't count.
has_newest_main() {
  git fetch -q origin main
  if ! git diff --quiet HEAD...FETCH_HEAD -- ':/' ':(top,exclude)docs' ':(top,exclude)*.md'; then
    echo "main has newer changes than this version. Release from the newest main." >&2; exit 1
  fi
}
ready() { has_newest_main; if [ "$target" = ios ]; then ios_is_free; fi; }

ready
npm run -s typecheck
(cd .. && npx vitest run --reporter=dot)
if [ "$target" = web ]; then npx expo export -p web; fi
ready
if [ "$target" = ios ]; then
  eas update --channel production --environment production --upload-source-maps --platform ios --message "$msg" --non-interactive
  echo "Released \"$msg\" to iOS."
else
  eas deploy --prod --non-interactive
  eas update --channel production --environment production --upload-source-maps --platform android --message "$msg" --non-interactive
  echo "Released \"$msg\" to web and Android. iOS gets it with the day's one iOS release: npm run release:ios"
fi
