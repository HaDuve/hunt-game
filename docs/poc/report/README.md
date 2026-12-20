# PoC report: neon noir engine rewrite

**Verdict: conditional GO** on Three.js (WebGL2). Every exactly measured budget passes on the vertical slice (max 34 draws, 46.6 MB GPU, 0.98 MB first load). 60 fps on a physical mid-range phone is not yet measured; CI fps came from SwiftShader and the iOS simulator (44 fps at mid).

Open `index.html` in a browser for the full report (screenshots, fps per device, budget table, risks, effort).

Condition: run the slice at mid on a 3-year-old mid-range Android phone (`node perf/runners/serve.mjs 4173`). p95 ≤ 16.7 ms → start migration step 2. Otherwise try low, then gate G2 (native WebGPU) before any engine switch.
