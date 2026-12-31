# Brand: Survive the City

One picture carries everything: **Moth in the rain, a Warden's hand about to close on her shoulder.** Teal and cyan are the hunted, red is the hunt.

| Part | Files | Rule |
|---|---|---|
| Logo | `logo-stack-*.svg` (two lines), `logo-line-*.svg` (one line) | Moth is the I of SURVIVE, the V's hold two red searchlights. The same in every language. `board` on pictures, `full` on dark plain ground, `white` and `black` for one colour. |
| Mark | `mark.svg`, `mark-mono.svg` | Moth's head, for places too small for the painted icon: browser tab, Android's one-colour icon. |
| App icon | `mobile/assets/icon*.png`, `android-icon-*.png` | Her face, the Warden's eyes right behind it. No words. |
| Splash | `mobile/assets/splash-logo.png` (iOS), `splash-android.png` (Android cuts a circle of two thirds) | Set in `mobile/app.json`; changes need a new store build. |
| Loading screen | `mobile/assets/loading-*.jpg`, `mobile/public/brand/loading-*.jpg` | Key art, logo, one line from the guide. App: `mobile/src/brand/Loading.tsx`. Browser: `mobile/public/index.html`. Goes when the city is drawn (`mobile/src/brand/ready.ts`). |
| Browser | `mobile/public/` | `favicon.svg`, touch icon, `manifest.webmanifest`, `brand/share.jpg` for shared links. |

| Colour | Hex | For |
|---|---|---|
| Night | `#0b0e15` | Ground of splash and loading screen |
| Ink | `#160c26` | Line round the letters |
| Cream | `#fff1da` | Letters |
| Hunt red | `#ff2d4f` | Searchlights, hunters. Never the hero |
| Moth cyan, teal | `#35e6ff`, `#0f6f88` | The hero |
| Amber | `#ffc847` | Progress, the one key to press |

Letters: Anton (SIL Open Font License), only as shapes. The app doesn't ship the font.

**Store pictures, key art and all sources** (Blender scenes, plates, scripts) are in the project's files under `brand/`, not here: they are large and no build needs them.
New game pictures after a change: `node mobile/test/e2e/store.cjs <webDir> <outDir> <w> <h> <dpr> <en|de> <scenes>`.
