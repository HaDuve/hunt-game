# PoC thread 1: engine pick for the neon noir rewrite

Issue: #64 · Art direction: #49 (neon noir, option C) · Date: 2026-12-20

## Recommendation

**Stay on Three.js.** Rewrite the presentation layer on Three.js (upgraded from 0.170 to the current release), keep `WebGLRenderer` with GLSL as the one shipping path on iOS/Android (expo-gl) and on desktop and mobile web, and treat `WebGPURenderer` as a measured opt-in "high" tier for desktop web only. Photorealism comes from the asset pipeline (Blender-baked lighting, PBR, KTX2, meshopt, LODs) and a tight post stack, not from the engine.

Why, in one line each:

1. It is the only candidate that keeps the 18.7k lines of TypeScript (sim, figures, poses, bot, tests) and the Expo OTA release rule (CLAUDE.md) untouched.
2. It is already proven on the target devices: on the owner's iPhone 16e the 3D world cost about 1.5 ms of JS per frame and the GPU kept up (decision 127); 120 fps pacing is in place (decisions 110, 125).
3. It already hosts the same renderer on web and native (decision 124, ~90% code reuse), which no other web engine does inside React Native today.
4. Its weaknesses (no editor, no in-engine lightmapper, WebGPU path still slower on CPU) are covered by Blender baking (thread 3) and by not depending on WebGPU.

## Decision table

Scores 1 (poor) to 5 (best). Weights: web fps 25%, mobile fps 25%, photoreal tooling 20%, fit with existing code and release pipeline 20%, first load 10%.

| Engine | Web fps (desktop + mobile browser) | Mobile app fps (iOS, Android) | Photoreal tooling | Fit with hunt-game TS + Expo OTA | First load (<10 MB) | **Weighted** |
|---|---|---|---|---|---|---|
| **Three.js** (WebGL2 now, WebGPU tier later) | 4: mature WebGL2; WebGPU auto-falls back to WebGL2 | 4: same renderer via expo-gl, measured 1.5 ms JS/frame on iPhone 16e | 3: PBR, PMREM/IBL, custom GLSL, post; no editor or lightmapper (bake in Blender) | 5: it *is* the current engine; OTA unchanged | 5: core ~170 KB gz, assets dominate | **4.10** |
| Babylon.js 8 / Lite | 4: WebGPU-first, mature WebGL2 | 3: Babylon Native or Lite on react-native-webgpu; Lite is young (June 2026), API not stable | 4: SSR, volumetric light scattering, node material editor, inspector | 3: TypeScript, but render3d/post3d/fx3d and the native host rewritten | 3: full engine ~675 KB gz; Lite ~34 KB but feature gaps | 3.45 |
| Unity 6.6 | 3: WebGPU production since 6.6, WebGL2 default; heavy runtime on mobile browsers | 5: best native mobile perf and profiling | 5: URP, lightmapper, light probes, asset store | 1: sim ported to C#, Expo OTA lost, release rule broken | 2: runtime alone eats much of the 10 MB budget | 3.40 |
| PlayCanvas | 4: WebGPU + WebGL2, strong mobile-web focus | 2: no native runtime; WebView only (bridge, loses 120 fps work) | 3: editor, lightmapper, clustered lights | 3: TypeScript, but renderer rewrite and native host lost | 4: small engine | 3.10 |
| Godot 4.6 | 2: web uses the Compatibility (GLES3/WebGL2) renderer only; no WebGPU; no C# on web | 4: Mobile renderer on Vulkan/Metal; crash rate cut from ~4% to <1% | 3: Forward+ has SDFGI and volumetric fog, but not on the Mobile/Compatibility renderers we would ship | 1: sim ported to GDScript/C#, Expo OTA lost | 2: multi-MB wasm template before assets | 2.50 |

Gap to the runner-up is 0.65; it would close only if the fit column were ignored. Unity wins native mobile and tooling but fails the release rule and the first-load budget; Babylon is the fallback if Three.js cannot hold budget (see gates below).

## Key evidence

| Claim | Source |
|---|---|
| Current game already renders the world in Three.js on web and native, ~90% shared | decisions 122, 124, 125 (`docs/decisions.md`); `src/survival/render3d.ts`, `post3d.ts`, `fx3d.ts`; `mobile/src/ui/gl3d.ts` |
| 3D cost ~1.5 ms JS/frame on iPhone 16e; hitches came from the sim | decision 127 |
| `WebGPURenderer` still experimental; auto-falls back to WebGL2; `ShaderMaterial`, `onBeforeCompile` and `EffectComposer` unsupported (TSL port needed) | [three.js manual](https://threejs.org/manual/en/webgpurenderer) |
| `WebGPURenderer` ~2× CPU per frame and 5–10× slower first frame than `WebGLRenderer` on many-mesh scenes (r183, May 2026, community report, no maintainer fix) | [three.js forum](https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904) |
| WebGPU Baseline in 2026, Safari 26 on iOS on by default | [vr.org](https://vr.org/articles/webgpu-baseline-2026-three-js-webxr-default) |
| WebGPU on mobile: good on iOS, uneven on Android; advice is to keep a WebGL2 fallback | [Babylon forum](https://forum.babylonjs.com/t/webgpu-on-mobile-is-it-ready/63694) |
| Babylon Lite: WebGPU-only, ~19× smaller bundles, young API (June 2026) | [Babylon forum](https://forum.babylonjs.com/t/introducing-babylon-lite/63648) |
| Unity 6.6: WebGPU production-ready but off by default; "not all devices reporting WebGPU deliver consistent experiences" | [Cinevva](https://app.cinevva.com/news/2026-09-01-unity-6-6-webgpu-production) |
| Godot web: SIMD wasm speedups for CPU work; C# on web not production-ready | [godotengine.org](https://godotengine.org/article/upcoming-serious-web-performance-boost/) |
| Godot mobile: Vulkan driver workarounds, crash rate ~4% → <1% | [godotengine.org](https://godotengine.org/article/godot-mobile-update-apr-2026/) |
| Three.js on React Native via react-native-webgpu works but has rough edges | [Sensei Notes #06](https://buttondown.com/wawasensei/archive/sensei-notes-06-can-r3f-run-on-mobile-plus) |

Not measured in this thread: none of the scores above come from our own benchmarks of the other engines. Thread 5 (perf harness) measures the chosen stack against the budgets.

## HedgehogWSI: verdict

**The brief's claim is confirmed.** [masterhej/HedgehogWSI](https://github.com/masterhej/HedgehogWSI) is not a game engine.

| Question | Finding |
|---|---|
| What is it | A C11 SDK (`libhedgehog`) that replaces the presentation path of Vulkan-on-Metal drivers: frames go to a private ring of offscreen textures and a Metal 3 presenter shows the newest. Adds a JIT frame pacer, raw mouse input (CGEvent/GCMouse), QoS helpers and a latency-reporting Vulkan layer |
| Engine? | No. README: "engine-independent", "zero game-engine dependencies"; it does not replace MoltenVK or KosmicKrisp and translates no shaders or draws |
| Platforms | Apple Silicon macOS at runtime. Some Windows D3D11/Vulkan benchmark files and CrossOver scripts exist for comparison; no web, iOS or Android |
| Maturity | 5 commits, 6 stars, no releases, MIT (Dec 2026) |
| Relevance | None for Three.js: browsers and expo-gl never go through Vulkan/MoltenVK. It could only matter for a future native macOS Vulkan build (e.g. Godot or a native port). Not a PoC dependency |

## What changes and what stays

| Layer | Plan |
|---|---|
| Rules (`sim.ts`, `world.ts`, `city.ts`, `meta.ts`, `bot.ts`, tests) | Kept as is (thread 2 defines the interface) |
| Engine | Three.js, upgraded from 0.170; `WebGLRenderer` + GLSL on every target |
| Renderer (`render3d.ts`, `post3d.ts`, `fx3d.ts`) | Rewritten for real 3D assets (GLB + meshopt + KTX2, LODs, instancing) instead of extruded blocks and sprite figures |
| Lighting | Baked lightmaps and probes from Blender (thread 3); a few dynamic lights for flashlights and neon flicker |
| Post (thread 4) | Bloom for emissive neon, wet-asphalt reflections via SSR on high and cube/planar probes on low/mid, height fog, rain particles; quality tiers with auto-scaling |
| Native host | expo-gl (`gl3d.ts`) as today; ensure KTX2 transcode works without a worker on native |
| Release | Unchanged: `npm run release` (web + OTA), stop at TestFlight / internal testing |

## Revisit gates

| Gate | Trigger | Then |
|---|---|---|
| G1 WebGPU tier | Thread 5 shows `WebGPURenderer` beats WebGL2 on desktop web with our scene | Port shaders to TSL behind a flag for the desktop high tier only |
| G2 Native WebGPU | expo-gl misses the 16 ms budget on the mid-range Android reference phone with rain and reflections on | Spike react-native-webgpu + `three/webgpu` (needs the TSL port from G1) |
| G3 Engine switch | Both gates fail and budgets are still missed | Re-score with Babylon.js (runner-up); Unity only if web and OTA are dropped from the goal (owner decision) |
