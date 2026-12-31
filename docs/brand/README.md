# Brand: Survive the City

One picture carries everything: **Moth looks back at you, a Warden towers right behind her.** A flat thriller poster: four colours, hard edges, no glow, no gradient, no outline round everything.

| Part | Files | Rule |
|---|---|---|
| Logo | `logo-stack-*.svg` (two lines), `logo-line-*.svg` (one line) | Moth is the I of SURVIVE, the V's hold two searchlights. The same in every language. `red` and `ink` for those two grounds, `board` on the game and on photos, `white` and `black` for one colour. |
| Mark | `mark.svg`, `mark-mono.svg` | The icon with fewer shapes, for places under 48 px; the one-colour icon. |
| App icon | `mobile/assets/icon*.png`, `android-icon-*.png` | The two of them, no words. iOS also has a dark and a one-colour one. |
| Splash | `mobile/assets/splash-logo.png` (iOS), `splash-android.png` (Android cuts a circle of two thirds) | Set in `mobile/app.json`; changes need a new store build. |
| Loading screen | `mobile/assets/loading-*.png`, `mobile/public/brand/loading-*.png` | Poster, logo, one line from the guide. App: `mobile/src/brand/Loading.tsx`. Browser: `mobile/public/index.html`. The bar is real: it says how much of the city is made. Goes when the city and the people in it are drawn (`mobile/src/brand/ready.ts`). |
| Curtain between districts | Drawn in code | Red, that district's skyline, its name, the same bar, one line from the guide: `mobile/src/ui/WorldWait.tsx`. Only when a district isn't ready within a moment (`mobile/src/game/worldLoad.ts`). |
| Browser | `mobile/public/` | `favicon.svg`, touch icon, `manifest.webmanifest`, `brand/share.jpg` for shared links. |

| Colour | Hex | For |
|---|---|---|
| Red | `#ee3a30` | The ground, and the hunters' light on a face |
| Deep red | `#c92a25` | City, rain and searchlights on the red |
| Ink | `#15101c` | Hunters, coats, every shadow |
| Bone | `#f8ead2` | Letters, skin, windows, the hunters' eyes |
| Teal | `#17a99f` | Moth. Nothing and nobody else |

**In the app** the same colours do these jobs (`src/survival/brand.ts`; rules in `src/survival/dollhouse/STYLE.md`, sections 16 to 20):

| Colour | Job |
|---|---|
| Ink | Every panel, key and bar |
| Red | The main button, hunters, danger |
| Bone | Words, and what you picked |
| Teal | You, safe, done |
| Light teal `#86dcd3` | Shards, technology |
| Lamp gold `#f6b23c` | Prizes, and running out |
| Violet `#b99ce4` | Epic, the fixer |

| Do | Don't |
|---|---|
| Two people, one idea, readable at 29 px | Rows of characters, props, sparkle |
| A shadow is one flat shape | Gradients, glow, blur, texture |
| Hunter behind, hero in front | A hunter in teal, Moth on teal |

Letters: Anton (SIL Open Font License), as shapes in the logo and as a font in the app (`mobile/assets/fonts/Anton-Regular.ttf`): titles and main buttons, capitals only.

**Store pictures, key art and all sources** (drawings as code, scripts) are in the project's files under `brand/`, not here: no build needs them.
New game pictures after a change: `node mobile/test/e2e/store.cjs <webDir> <outDir> <w> <h> <dpr> <en|de> <scenes>`.
