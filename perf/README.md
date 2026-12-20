# Performance budget harness (PoC thread 5)

Measures a Three.js scene against the PoC budgets and fails CI when a gated run breaks one.
Budgets and the gate list live in [`budgets.json`](budgets.json).

| Budget | Limit | How it is measured | Gated where |
|---|---|---|---|
| fps | ≥ 58 avg (60 with vsync slack) | `requestAnimationFrame` intervals over the measured window | real GPU only |
| Frame interval | p95 ≤ 16.7 ms | same intervals | real GPU only |
| Frame cost | p95 < 16 ms | CPU time of update + render (`performance.now`), or max(CPU, GPU) when `EXT_disjoint_timer_query_webgl2` exists on a real GPU | real GPU only |
| Draw calls | < 150 | every `draw*` call on the WebGL2 context in one frame, post passes included | every run |
| GPU memory | < 50 MB | peak of every buffer, texture (all levels and cube faces), renderbuffer and the canvas swap chain, tracked at the WebGL2 API | every run |
| First load | < 10 MB | bytes over the wire (gzip, cold cache) until the first frame | every run |

The draw and memory accounting (`src/gltrack.ts`) patches `WebGL2RenderingContext`, so it is engine-agnostic:
it counts what the driver is asked to do, not what Three.js thinks it does.

## Why timing is not gated in CI

CI machines have no GPU. Chrome and the Android emulator render with SwiftShader on the CPU, so their fps says
nothing about a phone GPU (a mid-range phone is 10-50x faster than SwiftShader). Even the CPU cost per frame is noise
there: GL calls stall on the software rasterizer, which shares the runner's two cores with the page's JavaScript
(the first CI run showed 0.9 to 1373 ms p95 for the same scene). CI therefore gates what is exact on any machine:
draw calls, GPU memory and first load. The Android emulator and iOS simulator jobs run on CI VMs with a software or
virtualized GPU, so they also report timing without gating it (`timing=0`; pass `--gate-timing` to `device.mjs` for a
real device on USB). fps and frame interval are gated whenever a run sees a real GPU: a phone opened by hand,
`chrome.mjs --gpu` on a machine with a GPU, or a device farm.

## Run it

```bash
cd perf && npm ci && npm run build
node runners/chrome.mjs                   # desktop + phone profiles x low/mid/high/auto → results/chrome
node runners/chrome.mjs --gpu             # same with the machine's GPU (gates fps)
node runners/device.mjs android           # Chrome in a booted emulator/device via adb → results/android
node runners/device.mjs ios               # Mobile Safari in an iOS simulator via simctl → results/ios
node runners/report.mjs                   # one table (results/RESULTS.md) + exit 1 on a gated failure
node runners/serve.mjs 4173               # a real phone on the same Wi-Fi: open http://<ip>:4173/?tier=auto
```

On a phone the page shows the budget table at the end with a "Copy JSON" button.
URL params: `scene` (default `neon-render`), `tier=low|mid|high|auto`, `secs`, `warm`, `label`, `report=<url>`, `overlay=0`.

## Profiles and tiers

| Profile | Viewport | CPU | Notes |
|---|---|---|---|
| desktop | 1280×720 @1 | 1x | headless Chrome |
| phone | 412×915 @2.625 | 4x slower | Pixel 6a / Galaxy A54 class, headless Chrome |
| android-emulator | device | emulator | Chrome on API 34 (`pixel_6a` AVD) |
| ios-simulator | device | host | Mobile Safari on the newest iPhone simulator |

Tiers, budgets-in-code and the auto-scaler are **not defined here**: `src/tiers.ts` re-exports
`poc/render/src/tiers.ts` (thread 4), and the measured scene `neon-render` is the shipping renderer
(`poc/render/src/neon.ts`) drawing its street block. So the harness measures exactly what ships.
See [`poc/render/README.md`](../poc/render/README.md#tiers-and-budgets) for the tier table.

| auto | as shipped: starts at mid, ignores the first 3 s, lowers resolution (to 0.7) then the tier when the smoothed frame time is over target for 1 s, probes one tier up after 6 s at target and reverts and blocks a failed probe for 30 s. The harness adds one guard: measured GPU memory ≥ budget forces a tier down |
|---|---|

Gate: desktop/high, phone/mid, phone/auto, android-emulator/auto, ios-simulator/auto.

## Add a scene

Implement `BenchScene` (`src/scenes/types.ts`) and register it in `src/scenes/index.ts`, then run with `?scene=<name>`.
A scene owns its renderer and its tier (`createX(canvas, tier)`). `neon-render` is thread 4's `NeonRenderer` with its
procedural street block; thread 3's GLB block plugs in through `NeonRenderer.setBlock()` once it is adapted.

`cast-crowd` is the same renderer and block with the character cast from `poc/assets/dist/characters` on it:
24 citizens walking the pavements, two hackers chased by two hunters, a K-9 handler, LODs by distance, one shared
material library. `npm run build` copies the GLBs into `public/slice` (`runners/copy-slice.mjs`); `?chars=0` runs it
without characters as a baseline: `node runners/chrome.mjs --scene cast-crowd [--query chars=0]`.
