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
URL params: `scene`, `tier=low|mid|high|auto`, `secs`, `warm`, `label`, `report=<url>`, `overlay=0`.

## Profiles and tiers

| Profile | Viewport | CPU | Notes |
|---|---|---|---|
| desktop | 1280×720 @1 | 1x | headless Chrome |
| phone | 412×915 @2.625 | 4x slower | Pixel 6a / Galaxy A54 class, headless Chrome |
| android-emulator | device | emulator | Chrome on API 34 (`pixel_6a` AVD) |
| ios-simulator | device | host | Mobile Safari on the newest iPhone simulator |

| Tier | DPR cap | Post | Rain | Lights | Textures |
|---|---|---|---|---|---|
| low | 1 | none | 1.5k | 2 | 512 |
| mid | 1.5 | bloom at ½ res | 4k | 4 | 512 |
| high | 2 | bloom at full res | 9k | 8 | 512 |
| auto | starts at mid, ignores the first 3 s (shader compile, cold start), drops on p90 cost > 13 ms or interval > 18.5 ms, rises after 3 s of headroom, reverts a raise that breaks the memory budget | | | | |

Gate: desktop/high, phone/mid, phone/auto, android-emulator/auto, ios-simulator/auto.

## Add a scene

Implement `BenchScene` (`src/scenes/types.ts`) and register it in `src/scenes/index.ts`, then run with `?scene=<name>`.
`neon-block` is a procedural stand-in for the vertical slice (street block at night: 20 buildings, merged neon signs,
instanced props, a character, dynamic lights, rain, fake light shafts, fog, bloom, wet asphalt with an env probe).
Its textures are uncompressed RGBA8; KTX2 (thread 3) costs about a quarter of that per texel.

`cast-crowd` loads the real slice from `poc/assets/dist` (street block GLB, lightmap, probe) plus the character
cast: 24 citizens walking, two hackers chased by two hunters, a K-9 handler, LODs by distance. `npm run build` copies
the assets into `public/slice` (`runners/copy-slice.mjs`). `?chars=0` measures the bare slice as a baseline:
`node runners/chrome.mjs --scene cast-crowd [--query chars=0]`. Note: this runner's SwiftShader (ANGLE on Vulkan)
exposes no ETC2/ASTC/BC, so KTX2 lands as RGBA8 and the bare slice alone reads 105-134 MB here; compare the
character delta (with minus without), or use `poc/assets` `npm run check:cast`, whose SwiftShader keeps KTX2
compressed like a phone.
