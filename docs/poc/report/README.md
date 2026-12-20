# PoC report: neon noir engine rewrite

**Verdict: conditional GO** on Three.js (WebGL2). Every exactly measured budget passes on the merged slice (max 26 draws, 29.1 MB GPU, 0.98 MB first load). The merged renderer holds 59.3 fps at mid on the iPhone 16 simulator (virtual GPU). 60 fps on a physical mid-range phone is not yet measured.

Open `index.html` in a browser for the full report (screenshots, fps per device, budget table, risks, effort). Numbers for the open PRs #81 (CC0 scans) and #83 (3D cast) come from those PRs.

Condition: run the slice at mid on a 3-year-old mid-range Android phone (`node perf/runners/serve.mjs 4173`). p95 <= 16.7 ms: start migration step 2. Otherwise try low, then gate G2 (native WebGPU) before any engine switch.
