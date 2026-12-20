# PoC thread 4: neon noir rendering (Three.js, WebGL2)

Issue #66 · Engine: Three.js (#64, #65) · Art direction: #49

A standalone module plus demo page. It covers neon bloom, rain, wet asphalt reflections, height fog with neon haze, fake volumetric light cones, and low / mid / high quality tiers with auto-scaling. Thread 6 uses `NeonRenderer` (`src/neon.ts`). Thread 3's street block replaces `buildBlock()` (`src/scene.ts`), which is a procedural stand-in for now.

```
npm install
npm run dev            # http://localhost:5173/?q=auto|low|mid|high&cam=hero|street|iso&wet=0..1&rain=0..1&t=<frozen s>
npm test               # tiers, memory plan, auto-scaler (vitest)
npm run bench          # every tier on phone + desktop viewports -> bench/results.md, bench/shots/ (needs Playwright + Chromium)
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

| | low | mid | high |
|---|---|---|---|
| Max pixel ratio / pixels | 1 / 0.55 MP | 1.5 / 1.0 MP | 2 / 2.1 MP |
| MSAA (memory permitting) | 0 | 0 | 4 |
| Reflections | probe 64 | probe 128 | SSR + probe 128 |
| Rain / splashes | 1800 / 120 | 3500 / 260 | 6000 / 400 |
| Moon shadow | none | 1024 | 2048 |

`plan()` in `src/tiers.ts` sizes every target so that targets plus assets stay under 50 MB. It drops MSAA first and resolution second. Tests cover a Pixel 6a, an iPhone 13, an iPad, 1080p, retina and 4K screens.

`AutoScaler` holds 60 fps (or 120). It first lowers resolution in steps of 0.1 down to 0.7, then drops a tier. A step up is a probe: a v-synced display never shows headroom, so a tier that misses the target is reverted and blocked for 30 s.

## Not done here (follow-ups)

- Device frame times: thread 5 (headless numbers come from SwiftShader, a CPU rasteriser).
- GPU timer queries for the scaler where `EXT_disjoint_timer_query_webgl2` exists.
- A WebGPU / TSL port of these shaders, only if gate G1 in `docs/poc/engine-pick.md` opens.
- Cut-away of buildings near the camera for the iso view.
