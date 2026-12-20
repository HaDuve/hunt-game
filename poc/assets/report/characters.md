| Budget | Worst value | Result |
|---|---|---|
| Draw calls < 150 | 86 | PASS |
| First load < 10 MB | 4.96 | PASS |
| No load or runtime errors | 0 | PASS |

GPU memory < 50 MB is gated in the perf harness (`perf`: `node runners/chrome.mjs --scene cast-crowd`) on the shipping renderer; the GPU column below uses this viewer's older post stack and is for reference only.

| Shot | Tier | Actors (LOD0/1/2/culled) | Draw calls | Triangles | GPU MB (tex / geo / RT) | SwiftShader ms* |
|---|---|---|---|---|---|---|
| crowd | low | 30 (4/14/4/8) | 69 | 63,150 | 34.7 (18.8 / 2.9 / 11.4) | 49.74 |
| crowd | mid | 30 (4/14/4/8) | 82 | 63,163 | 45.6 (18.8 / 3 / 22.3) | 51.26 |
| crowd | high | 30 (4/14/4/8) | 82 | 63,163 | 49.1 (18.8 / 3 / 25.7) | 56.54 |
| crowd | phone-mid | 30 (0/5/7/18) | 53 | 32,539 | 44.4 (18.8 / 1.8 / 22.3) | 59.01 |
| crowd | phone-high | 30 (0/5/7/18) | 53 | 32,539 | 50.1 (18.8 / 1.8 / 27.9) | 49.52 |
| hackers | high | 8 (8/0/0/0) | 62 | 94,812 | 49.3 (18.8 / 3.2 / 25.7) | 45.51 |
| hunters | high | 9 (9/0/0/0) | 62 | 106,522 | 49.7 (18.8 / 3.6 / 25.7) | 55.36 |
| citizens | high | 12 (12/0/0/0) | 86 | 70,958 | 48.9 (18.8 / 2.8 / 25.7) | 44.3 |
| hero | high | 2 (2/0/0/0) | 36 | 37,644 | 47.5 (18.8 / 1.4 / 25.7) | 51.33 |

| First-load file | KB |
|---|---|
| street_block.glb | 2604 |
| street_block_lm.ktx2 | 519 |
| probe.hdr | 387 |
| runner.glb | 229 |
| characters/materials.glb | 106 |
| characters/nova.glb (player) | 312 |
| characters/agent.glb (hunter) | 325 |
| basis_transcoder (js+wasm) | 571 |
| meshopt_decoder | 24 |
| **total** | **5077** |

| Character file (streamed) | KB |
|---|---|
| agent.glb | 325 |
| aristocrat.glb | 172 |
| blade.glb | 288 |
| breaker.glb | 325 |
| bulwark.glb | 278 |
| busker.glb | 152 |
| cipher.glb | 311 |
| cook.glb | 156 |
| courier.glb | 176 |
| fighter.glb | 154 |
| fixer.glb | 170 |
| grenadier.glb | 320 |
| handler.glb | 309 |
| interceptor.glb | 299 |
| k9.glb | 81 |
| marksman.glb | 300 |
| materials.glb | 106 |
| medic.glb | 192 |
| monk.glb | 146 |
| nova.glb | 312 |
| office.glb | 154 |
| patch.glb | 316 |
| relic.glb | 312 |
| reporter.glb | 180 |
| ripperdoc.glb | 171 |
| scavenger.glb | 177 |
| spider.glb | 42 |
| static.glb | 297 |
| trooper.glb | 307 |
| vector.glb | 294 |

\* software rendering in headless Chromium; not a device frame time. KTX2 stays compressed (SwiftShader exposes ASTC/ETC2/BC), so texture bytes match a phone. Composer targets are half float, as in the block check.
