# Survive the City: notes for agents

- **Every update goes to all published platforms (owner's standing rule).** After a change lands on the branch, run `npm run release -- "<what changed>"` from `mobile/`. It ships web (EAS Hosting) plus an OTA update to the iOS and Android store builds. See `mobile/README.md#releasing`.
- A native change also needs `npx eas-cli@latest build -p all --profile production`. iOS needs the owner's Apple sign-in once.
- Never submit for public App Store review or promote to Play production. Stop at TestFlight / internal testing.
