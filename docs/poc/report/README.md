# PoC report: neon noir engine rewrite

**Verdict: conditional GO** on Three.js (WebGL2). Every exactly measured budget passes on the final PoC branch: slice max 26 draws / 29.1 MB / 0.98 MB load, 3D cast scene max 88 draws / 28.3 MB / 3.05 MB load, scan street block 48.7 MB worst case / 4.17 MB load. The renderer holds 52 to 59 fps at mid on the iPhone 16 simulator (virtual GPU). 60 fps on a physical mid-range phone is not yet measured.

Open `index.html` in a browser for the full report (screenshots, fps per device, budget table, risks, effort).

Condition: run the slice at mid on a 3-year-old mid-range Android phone (`node perf/runners/serve.mjs 4173`). p95 <= 16.7 ms: start migration step 2. Otherwise try low, then gate G2 (native WebGPU) before any engine switch.
