#!/usr/bin/env bash
# Plays 40 bot runs under Node (V8) and under the Hermes VM and diffs the per-run digests.
# Needs a Hermes CLI: npm i --prefix /tmp/hermes hermes-engine-cli  (HERMES=/path/to/hermes to override).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); root="$here/../../.."; out=${TMPDIR:-/tmp}/stc-det
mkdir -p "$out"
HERMES=${HERMES:-/tmp/hermes/node_modules/hermes-engine-cli/linux64-bin/hermes}
"$root/node_modules/.bin/esbuild" "$here/entry.ts" --bundle --format=iife --target=es2017 --outfile="$out/det.js" --log-level=warning
# The Hermes CLI on npm predates class support: lower classes and block scoping like Metro does for old engines.
(cd "$root/mobile" && node "$here/lower.cjs" "$out/det.js" "$out/det-es5.js")
node "$out/det.js" > "$out/v8.txt"
"$HERMES" -w "$out/det-es5.js" > "$out/hermes.txt"
diff "$out/v8.txt" "$out/hermes.txt" && echo "IDENTICAL: $(tail -1 "$out/v8.txt")"
