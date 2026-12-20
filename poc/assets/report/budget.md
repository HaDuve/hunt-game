| Budget | Value | Result |
|---|---|---|
| Draw calls < 150 | 32 | PASS |
| GPU memory < 50 MB (1280x720) | 44.7 | PASS |
| First load < 10 MB | 4.69 | PASS |
| No load or runtime errors | 0 | PASS |

| Tier | Draw calls | Triangles | GPU MB (tex / geo / RT) | SwiftShader ms* |
|---|---|---|---|---|
| low | 19 | 20,879 | 40 (23.6 / 0.8 / 14.1) | 26.32 |
| mid | 32 | 20,892 | 44.7 (23.6 / 0.9 / 18.7) | 30.24 |
| high | 32 | 20,892 | 44.7 (23.6 / 0.9 / 18.7) | 30.14 |

| First-load file | KB |
|---|---|
| street_block.glb | 3076 |
| runner.glb | 229 |
| street_block_lm.ktx2 | 519 |
| probe.hdr | 387 |
| basis_transcoder (js+wasm) | 571 |
| meshopt_decoder | 24 |
| **total** | **4806** |

| Prop library (lazy, LOD0-2 each) | KB |
|---|---|
| ac_unit.glb | 189 |
| bollard.glb | 187 |
| crates.glb | 11 |
| dumpster.glb | 199 |
| hydrant.glb | 9 |
| street_lamp.glb | 192 |
| traffic_cone.glb | 9 |
| trash_bags.glb | 21 |
| vending_machine.glb | 282 |

\* software rendering in headless Chromium; not a device frame time.
