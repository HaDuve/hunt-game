# PoC thread 4: neon noir rendering (Three.js, WebGL2)

Issue #66 · Engine: Three.js (#64, #65) · Art direction: #49

A standalone module plus demo page. It covers neon bloom, rain, wet asphalt reflections, height fog with neon haze, fake volumetric light cones, and low / mid / high quality tiers with auto-scaling. Thread 6 uses `NeonRenderer` (`src/neon.ts`). Thread 3's street block replaces `buildBlock()` (`src/scene.ts`), which is a procedural stand-in for now.

```
npm install
npm run dev            # http://localhost:5173/?q=auto|low|mid|high&cam=hero|street|iso&wet=0..1&rain=0..1&t=<frozen s>
npm test               # tiers, memory plan, auto-scaler (vitest)
npm run bench          # every tier on phone + desktop viewports -> bench/results.md, bench/shots/ (estimated MB)
# The CI gate is perf/ (thread 5): it measures this renderer at the WebGL API (real bytes, real draw calls).
```

## Pipeline (per frame)

| Pass | Size | Notes |
|---|---|---|
| Scene | W x H, RGBA16F + depth texture (MSAA if memory allows) | ~9 draw calls: each material merged into one mesh; neon is unlit HDR with flicker |
| SSR (high only) | W/2 x H/2 | Ray-marches wet flat ground against depth: 24 steps + 4 bisection, ripple-perturbed normals, Fresnel |
| Bloom | 1/4 down to 1/1024 | Per-tap threshold keeps 1 px neon tubes, then a dual-filter down/up chain |
| Composite | W x H | Sky, vertically streaked SSR, height fog lit by the bloom (neon haze), bloom, ACES, grade, vignette, fringe, grain |

Reflections on low and mid come from a **box-projected cube probe** that is rendered once. On high, SSR adds screen detail and the probe fills SSR misses. Puddles, ripples and wetness come from one GLSL source (`src/glsl.ts`), so the ground shader and SSR agree on where water stands.

Rain streaks, splash rings and light cones are one instanced draw call each. They are animated in the vertex shader, and the CPU does nothing for them per frame.

## Tiers and budgets

This file is the PoC's **one** tier model: `perf/src/tiers.ts` re-exports it and perf's `neon-render` scene is this
renderer, so CI measures what ships. Budgets come from `perf/budgets.json` (strict `<`).

| | low | mid | high |
|---|---|---|---|
| Max pixel ratio / pixels | 1 / 0.5 MP | 1.5 / 0.8 MP | 2 / 1.0 MP |
| MSAA (memory permitting) | 0 | 0 | 4 |
| Reflections | probe 64 | probe 128 | SSR + probe 128 |
| Rain / splashes | 1800 / 120 | 3500 / 260 | 6000 / 400 |
| Moon shadow | none | none | 1024 (memory permitting) |

### Render-target memory

Scene and bloom targets are **R11F_G11F_B10F** (4 B/px, HDR, no alpha) where the GPU can render to it (checked once
at start), else RGBA16F. Only the SSR target keeps RGBA16F (it needs alpha). The reflection probe keeps only its
prefiltered PMREM cube; the capture target is freed. `plan()` always keeps **25 MB free for scene assets**
(`ASSET_RESERVE_MB`, thread 3's block needs ~19.5 MB at phone size) plus 10% headroom, and gives up, in order, the
shadow map, MSAA, then pixels.

| Phone 412x915 @2.625 | Before | After (estimate) | Measured by perf/ (gltrack, incl. block) |
|---|---|---|---|
| low | 13.1 MB | 6.2 MB | 11.2 MB |
| mid | 27.7 MB | 13.7 MB | 17.9 MB |
| high | 40.3 MB | 18.8 MB | 23.0 MB |

`AutoScaler` holds 60 fps (or 120). It ignores the first 3 s, then lowers resolution in steps of 0.1 down to 0.7,
then drops a tier. A step up is a probe: a v-synced display never shows headroom, so a tier that misses the target
is reverted and blocked for 30 s. Every change is logged in `scaler.changes` (perf reports them).

## CI

`.github/workflows/perf.yml` runs `typecheck`, `test` and `build` here, then perf's headless Chrome job measures
this renderer on desktop and phone profiles and fails on ≥ 150 draw calls or ≥ 50 MB GPU memory. Frame time is
reported but gated only on a real GPU.

## Not done here (follow-ups)

- Device frame times: thread 5 (headless numbers come from SwiftShader, a CPU rasteriser).
- GPU timer queries for the scaler where `EXT_disjoint_timer_query_webgl2` exists.
- A WebGPU / TSL port of these shaders, only if gate G1 in `docs/poc/engine-pick.md` opens.
- Cut-away of buildings near the camera for the iso view.
