# Manhunt: React Native

The game from `../src/survival` as one Expo app for **Android, iOS and web**, on phones and tablets.

```bash
cd mobile && npm ci
npm run web            # browser
npm run android        # dev build on a device or emulator (needs Android Studio)
npm run ios            # dev build on a simulator or iPhone/iPad (needs Xcode)
npm run typecheck      # TypeScript, strict
npm test               # every test in the repo: shared rules + this app's controller
npm run bundle         # Android + iOS Hermes bytecode and the web bundle, offline
```

The native modules (Skia, audio, haptics) need a development build: `expo run:*` locally, or `npx eas-cli build --profile development`. Expo Go is not enough.

## Releasing

Every update ships to web, Android and iOS with one command, from `mobile/`:

```
npm run release -- "what changed"
```

It typechecks and runs the tests first, then deploys the web build to https://survive-the-city.expo.app and publishes an over-the-air update (EAS Update, channel `production`) to the Android and iOS store builds. It stops when `main` has newer changes than the version you release, and checks again right before the upload. Installed apps pick the update up on their next launch.

A native change still needs new store builds: `npx eas-cli@latest build -p all --profile production`. iOS gets at most one store build a day (owner; over-the-air updates don't count), and Expo's free plan has 15 a month. Native changes are new native packages, permissions, icons, or a version bump in app.json. Each store build serves its own `runtimeVersion` (the app version).

`node scripts/native-changes.mjs` says for each platform whether an update is enough. The App Store listing is `store.config.json` (`node scripts/store-diff.mjs` compares it with App Store Connect), Google Play's own fields are in `store-listing-play.md`. `/update-app` runs all of it.

## Expo Observe

Start-up times, crashes and errors from the iOS and Android store builds, in the [Observe tab](https://expo.dev/accounts/haduve/projects/survive-the-city/observe) or with `npx eas-cli@latest observe:metrics-summary`. Anonymous (one random ID per installation) and never on the web. The app talks to it only through `src/platform/observe.ts`: a store build from before Observe lacks its native half and still gets today's JavaScript over the air, so nothing else may import `expo-observe`. Errors the game gets over are sent with `reportError(e, where)`. Store builds and updates upload their source maps, so a stack trace names our files.

## Leaderboard

Only Story-Mode has a leaderboard. Its finished runs go to shared daily and all-time boards when `EXPO_PUBLIC_BOARD_URL` points at the Worker in `../backend/leaderboard` (deploy steps in its README). If the board can't be reached, the best unsent run stays on the device and is posted with the next start or run.

## Tip jar

"Made by Hannes" on the title shows three tip buttons (0.99, 3.99 and 9.99 euros) on the web. They open the three live [Stripe Payment Links](https://dashboard.stripe.com/payment-links) in `TIP_LINKS` (`src/game/about.ts`), marked `game: manhunt` in Stripe. No server and no keys: a tip unlocks nothing, so the game never asks whether it was paid. With a link missing, or one from Stripe's sandbox, there is no jar. The iOS and Android apps never show it: tips there have to be in-app purchases.

## How it is built

| Layer | Browser build (PR 2) | This app |
|---|---|---|
| Rules, world, bot, story, meta | `src/survival/*.ts` | **The same files**, imported through Metro's `watchFolders`. No copy, no fork |
| Renderer | `render.ts` on `<canvas>` | **The same `render.ts`**. Web: a real `<canvas>`. Android and iOS: `src/canvas/skia2d.ts`, a `CanvasRenderingContext2D` shim over Skia that records each frame into a picture |
| Music and effects | `audio.ts` on Web Audio | **The same `audio.ts`**. Native: `react-native-audio-api` (Web Audio on iOS and Android), a soft limiter in place of the missing compressor, the recordings in `assets/sound`, iOS ambient session that mixes with other apps |
| Haptics | `navigator.vibrate` (Android browsers only) | Android `Vibration` patterns, iOS Taptic impacts sized by pulse length |
| Screen logic | `ui.ts` (DOM) | `src/game/game.ts`: the same loop, the mark, tips, jokers, toasts, director, endings, frame pacing, without the DOM; unit-tested in Node |
| UI | HTML + CSS | React Native components (`src/ui`), CSS keyframes ported to Reanimated CSS animations, gradients and shadows as RN 0.88 `backgroundImage` / `boxShadow` |
| Saves | `localStorage` | Same keys; web keeps `localStorage` (old progress carries over), native uses AsyncStorage |

Shared-code changes this port needed, all neutral for the browser build: `render.ts` exports `drawPortrait` and takes an offscreen-layer factory; `audio.ts` takes a platform (context, storage, vibration, visibility); `story.ts` exposes the debrief as data (`debriefData`) and renders the same HTML from it (checked byte-identical on 120 endings); `sim.ts` shuffles with Fisher-Yates instead of a random sort comparator (decision 90).

## Parity checklist

Measured on this branch. "Original" is PR 2's single-file build at `f360c1b`.

| Aspect | Original | Port | How it was checked |
|---|---|---|---|
| Game rules | `sim.ts` | same file | 47/47 shared tests pass |
| Same run on every engine | V8 ≠ Hermes ≠ JavaScriptCore (random sort comparator) | **V8 = Hermes**, 40/40 bot runs identical | `test/determinism/run.sh` |
| Balance (500 bot runs) | day 1 survived 49 %, day 2 48 %, day 3 47 % | day 1 48 %, day 2 50 %, day 3 38 % (same rules; which seed gets which clue districts changed; within run-to-run noise, n = 118 vs 121 on day 3) | `npm run balance -- 500 5000` on both commits | 
| Balance after decision 91 (300 bot runs: diagonal walking, safehouse) | — | day 1 44 %, day 2 44 %, day 3 55 % | `npm run balance -- 300 5000` |
| Screen logic | untested DOM code | **22 controller tests**: 📡 overview, 🏠 safehouse, entrance, lineup, drop, loop speed, frame pacing, overlays pause, zoom, tips, toasts, joker draft, dock line, the mark, 3 endings → case file → spoils → next run, browser save compatibility, Android back | `test/game.test.ts` |
| Renderer on native | n/a | same `render.ts`; Skia vs browser canvas: 0.2–0.5 % of pixels differ, all in text and emoji glyphs (test font has no emoji); portraits 0.00 % | `test/parity` (CanvasKit in Chromium) |
| Screens | 14 | all 14, side by side below | `test/e2e/smoke.cjs` vs `smoke-original.cjs` |
| Phone layout | full screen | full screen, portrait locked on phones, safe areas (notch, home bar) | screenshots |
| Tablet layout | phone-width column, rest of the screen empty | **full-bleed city**, HUD and dock in a 520 pt column, sheets ≤ 560 pt, landscape and portrait | screenshots |
| One-handed UI | dock, speed, jokers in the thumb zone | same; briefing and spoils buttons stick to the bottom only when the card is taller than the screen, like the original | screenshots |
| Input | tap, zoom button | tap, zoom button, **pinch to zoom**, **Android back** closes overlays then pauses | tests |
| Accessibility | none (plain divs and buttons) | buttons carry roles, labels and selected/checked state for TalkBack and VoiceOver | code |
| Audio | Web Audio, 15 pieces of music that follow the game, all effects | same code on native Web Audio; mixes with other apps on iOS; pauses in background | code |
| Haptics | Android browsers only | **Android and iOS** | code |
| Screen stays on during a run | no | **yes** (keep-awake, released on covers) | code |
| Frame pacing | 60 / 30 / 10 fps | same `targetFps`; a paused city is drawn only when something in it changes, and not at all with another window in front (decision 295) | tests |
| Web main thread (Chromium, 390×844, 10 s of play) | 475–580 ms/s total, 64–102 ms/s script, 4.5 ms/s style+layout | 470–620 ms/s total, 78–105 ms/s script, 11–15 ms/s style+layout | `test/e2e/perf.cjs`; most of the total is software canvas raster in headless Chromium |
| Native bundles | n/a | Android and iOS Hermes bytecode compile (4 MB each) | `npm run bundle` |

### On simulators (Apple-silicon Mac, Xcode 26.6, Android emulator API 34, debug builds)

| Device | Built | Launched | Played | Screens |
|---|---|---|---|---|
| Android emulator (Pixel-class, 1440×2560) | yes | yes | title → intro → briefing → hunters → map, deploy → run → caught → case file → spoils → run 2 → menu, map, log, jokers, speeds | [docs/device](docs/device) `android-*` |
| iPhone 17 simulator (iOS 26.5) | yes | yes | title (taps not driven) | `ios-phone-01-title` |
| iPad Pro 13 simulator (iOS 26.5) | yes | yes | title, full-bleed city (taps not driven) | `ipad-01-title` |

Fixed on device: a crash on launch on both platforms (Reanimated's native CSS transitions only take `cubicBezier()` objects, not `"cubic-bezier(…)"` strings; the web accepts both) and the title's top edge being clipped on iOS (iOS clips glyphs above a line box shorter than the font). Emulator frame times in a debug build: ~32 ms median on the Android emulator (software GPU on a busy host); not representative of a release build on a phone.

If `pod install` fails with `Unicode Normalization not appropriate for ASCII-8BIT`, run it with `LANG=en_US.UTF-8`.

Not verified yet: a physical device, release-build frame times, native audio latency.

### Screens, original (left) vs port (right)

Phone (390×844): [part 1](docs/parity/phone-1.jpg) · [part 2](docs/parity/phone-2.jpg)
Tablet: [portrait 820×1180](docs/parity/tablet-portrait.jpg) · [landscape 1180×820](docs/parity/tablet-landscape.jpg)
Renderer: [browser canvas vs Skia](docs/parity/skia-vs-canvas.jpg)

## Files

| Path | What |
|---|---|
| `App.tsx` | Loads saves, sets up sound, creates the `Game`, portrait lock on phones |
| `src/game/game.ts` | Screen logic (ported from the old browser build's `ui.ts`, now removed) |
| `src/canvas/skia2d.ts` | Canvas 2D over Skia |
| `src/platform/` | Storage and sound per platform (`*.web.ts` for the browser) |
| `src/ui/` | Components: `GameScreen`, `Hud`, `Dock`, `Overlays` (toasts, jokers, log, city map), `Effects` (director), `Covers` (title, briefing, lineup, case file, spoils), `Intro` (comic), `HoldButton`, `GameCanvas` (`.web.tsx` for the browser) |
| `test/game.test.ts` | Controller tests (run with the shared tests from the repo root) |
| `test/parity/` | Skia vs browser canvas pixel diff |
| `test/determinism/` | V8 vs Hermes replay check |
| `test/e2e/` | Playwright smoke runs and perf for both builds; `overlays.cjs` shoots every in-run overlay, `custom.cjs` Custom Mode from its settings to the end of a run; `homes.cjs` people coming out of and going in at their front doors, by day and night; `listen.cjs` plays a scene and records it as a WAV and a film, with its loudness |

## The 3D spike build

`npx eas-cli@latest build -p ios --profile spike` makes a store-signed build on its own update channel (`spike`), so the production OTA never reaches it and it never reaches production. Submit it to TestFlight only (`npx eas-cli@latest submit -p ios --latest`). Do not run `npm run release` for it.
