# Survive the City: notes for agents

- **Every update goes to all published platforms (owner's standing rule).** After a change lands on the branch, run `npm run release -- "<what changed>"` from `mobile/`. It ships web (EAS Hosting) plus an OTA update to the iOS and Android store builds. See `mobile/README.md#releasing`.
- A native change also needs `npx eas-cli@latest build -p all --profile production`. iOS needs the owner's Apple sign-in once.
- Never submit for public App Store review or promote to Play production. Stop at TestFlight / internal testing.
- Skills come from the `claude-skills` plugin (enabled in `.claude/settings.json`). Ship merged work with `/claude-skills:release`; it runs the release command above and stops at TestFlight / internal testing. `/claude-skills:deploy` and `/claude-skills:orchestrate` don't fit this repo (no `develop` branch, no `deploy` script).
- **Measure balance with `npm run balance -- --vs origin/main`** (from the repo root), once per tuning step. It plays the same seeds on both versions on every core, reuses every run it has already played, stops once daily survival is known to ±5 points, and says easier, harder or no difference. Don't run fixed 300-run reports before and after. `--within 3` for a finer answer.
- **Changed how the hero moves?** Run `npm run chase -- 60`: the same routes with the mouse and with a simulated stick. The stick should stay within a few percent of the mouse and never stand still.
