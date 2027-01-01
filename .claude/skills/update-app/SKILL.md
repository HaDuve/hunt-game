---
name: update-app
description: >-
  Bring the newest main to every platform: web deploy, over-the-air update for iOS and Android (a new store build and
  upload only when something native changed), and the store listing texts and pictures. Stops right before store review.
  Use for /update-app, "update the app", "ship it everywhere", or "update the store listing".
---

# Update the app

Typing `/update-app` is the approval for everything below. Don't ask, except where it says so. Work from `mobile/`.

**Never:** press "Submit for Review" or promote to Play production. The owner does that. "Ready for review" means everything is in place up to that button.

## 1. Start clean

1. Nobody else is releasing: in a project, ask the version manager thread first. If it is already shipping this commit, let it finish and skip step 3.
2. `git fetch origin main && git checkout --detach origin/main`, then `npm ci` in the root and in `mobile/`.
3. `npx -y eas-cli@latest whoami` must name `haduve` (needs `EXPO_TOKEN`).

## 2. Update or store build?

```bash
node scripts/native-changes.mjs
```

| It says | Do |
|---|---|
| `ota` | Step 3 is enough for that platform |
| `build (…)` | Step 3, then step 4 for that platform |

A version bump in `app.json` always means `build`: an update only reaches apps of the same version. Then the update in step 3 waits for the new build, and older installs stay on what they have. Say so in the report.

**Before store review the build itself must be current.** A fresh install runs the code inside the store build on its first start and gets the update only on the next. So a build older than a fix the first start needs is not ready for review, even if step 2 says `ota`. Then make a new build (step 4) and tell the owner to pick that one.

## 3. Web and updates

```bash
npm run release -- "<what changed, for a player, one line>"
```

Typecheck, all tests, web deploy, then the Android and iOS updates. Run it once, in the foreground or with a long timeout (about 8 minutes). If it fails, report the step and its error. Nothing to release (the newest update is already this commit, `git diff` shows only docs or tooling)? Skip and say so.

Check: https://survive-the-city.expo.app answers 200, and `npx -y eas-cli@latest update:list --branch production --limit 2 --json --non-interactive` shows your message for `ios` and `android`.

## 4. Store build (only if step 2 said so)

```bash
npx -y eas-cli@latest build -p <ios|android> --profile production --non-interactive --no-wait
npx -y eas-cli@latest build:view <id> --json                       # until FINISHED
npx -y eas-cli@latest submit -p <ios|android> --profile production --id <id> --non-interactive
```

- **iOS:** at most one store build a day, 15 a month, and in a project only the version manager thread starts it: hand it over. Submit puts it in TestFlight.
- **Android:** submit goes to internal testing as a draft. It needs a Google service account key in EAS, which was missing in Jan 2027. Without it, give the owner the `.aab` link from `build:view` and the [Play Console](https://play.google.com/console).

## 5. Store listing

`store.config.json` is the App Store listing (English and German) and holds the long description for both stores. `store-listing-play.md` holds what only Google Play has.

1. **Still true?** Read what changed since the last edit: `git log --oneline "$(git log -1 --format=%H -- store.config.json store-listing-play.md)"..HEAD`. Change a text only if a player would now read something false or miss a big new feature. Both languages, and both stores. Write the German from the facts, don't translate the English. Claim only what the iOS app really does (no keyboard or controller there).
2. **Limits:** name and subtitle 30, promotional text 170, keywords 100 joined with commas, description 4000. Play: title 30, short 80.
3. **Version:** `apple.version` equals `expo.version` in `app.json`. From the second App Store version on, add `releaseNotes` per language. Apple refuses them on the first.
4. **Pictures:** they live in the project files, `brand/app-store/<en|de>/<size>/`, and are copied to the git-ignored `mobile/store/<en|de>/<size>/`. Without local copies the push keeps the ones Apple has. Retake them only when the game's look changed (`brand/source/`). Their headlines are approved (owner, Jan 2027), leave the wording. Sizes must match exactly: `APP_IPHONE_67` 1320×2868, `APP_IPHONE_61` 1206×2622, `APP_IPAD_PRO_3GEN_129` 2064×2752.
5. **Look before you overwrite:** `node scripts/store-diff.mjs` lists where App Store Connect differs from our file. Don't run `metadata:pull` here: it overwrites `store.config.json`.

   Text in App Store Connect that is newer than ours (the owner edited it there)? Take it over into our file.
6. `npx -y eas-cli@latest metadata:lint` must be clean: a push with an error in the file uploads nothing and still exits 0. The privacy page is `public/privacy.html`; keep it true when the game sends something new.
7. **Push** only if something differs. If the version is already waiting for review or in review (`npx -y eas-cli@latest submit:status --non-interactive`), don't push, report it.

```bash
npx -y eas-cli@latest metadata:push --non-interactive
```

   Don't interrupt it: it deletes old pictures before it uploads new ones. Read the whole output, every `✖` is a failure. Then run `store-diff.mjs` again until it says `same`. The first push of a new language says ✔ but leaves its texts out: push a second time.
8. Left out of the file on purpose, so a push never touches them: age rating answers, review contact, release timing. They are the owner's declarations.
9. **Google Play** has no push in EAS. If a Play text or picture changed, give the owner the new text to paste.

Changed a listing file? Commit it on a branch and open a PR.

## 6. Report

One table, every link clickable: web, iOS, Android (update or build, with version), App Store listing, Play listing. Then only what the owner still has to do before pressing "Submit for Review". Check these each time, and list the ones that are open: build picked for the version, privacy policy address, App Privacy answers, age rating answers, review contact, price, content rights, iPhone Duo pictures (by hand, EAS has no slot for them).
