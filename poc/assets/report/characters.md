| Budget | Worst value | Result |
|---|---|---|
| Draw calls < 150 | 86 | PASS |
| First load < 10 MB | 4.66 | PASS |
| No load or runtime errors | 0 | PASS |

GPU memory < 50 MB is gated in the perf harness (`perf`: `node runners/chrome.mjs --scene cast-crowd`) on the shipping renderer; this viewer still uses the older post stack, so its GPU numbers are not reported here.

| Shot | Tier | Actors (LOD0/1/2/culled) | Draw calls | Triangles | SwiftShader ms* |
|---|---|---|---|---|---|
| crowd | low | 30 (4/14/4/8) | 69 | 63,150 | 45.09 |
| crowd | mid | 30 (4/14/4/8) | 82 | 63,163 | 55.85 |
| crowd | high | 30 (4/14/4/8) | 82 | 63,163 | 60.31 |
| crowd | phone-mid | 30 (0/5/7/18) | 53 | 32,539 | 53.31 |
| crowd | phone-high | 30 (0/5/7/18) | 53 | 32,539 | 50.49 |
| hackers | high | 8 (8/0/0/0) | 62 | 94,812 | 54.57 |
| hunters | high | 9 (9/0/0/0) | 62 | 106,522 | 52.14 |
| citizens | high | 12 (12/0/0/0) | 86 | 70,958 | 51.46 |
| hero | high | 2 (2/0/0/0) | 36 | 37,644 | 54.17 |

| First-load file | KB |
|---|---|
| street_block.glb | 2278 |
| street_block_lm.ktx2 | 553 |
| probe.hdr | 384 |
| runner.glb | 221 |
| characters/materials.glb | 106 |
| characters/nova.glb (player) | 312 |
| characters/agent.glb (hunter) | 325 |
| basis_transcoder (js+wasm) | 571 |
| meshopt_decoder | 24 |
| **total** | **4774** |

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
