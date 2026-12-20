| Budget | Worst value | Result |
|---|---|---|
| Draw calls < 150 | 82 | PASS |
| GPU memory < 50 MB (1280x720) | 50.1 | FAIL |
| First load < 10 MB | 4.93 | PASS |
| No load or runtime errors | 0 | PASS |

| Shot | Tier | Actors (LOD0/1/2/culled) | Draw calls | Triangles | GPU MB (tex / geo / RT) | SwiftShader ms* |
|---|---|---|---|---|---|---|
| crowd | low | 30 (4/14/4/8) | 69 | 62,990 | 34.7 (18.8 / 2.9 / 11.4) | 44.28 |
| crowd | mid | 30 (4/14/4/8) | 82 | 63,003 | 45.6 (18.8 / 3 / 22.3) | 46.68 |
| crowd | high | 30 (4/14/4/8) | 82 | 63,003 | 49.1 (18.8 / 3 / 25.7) | 56.65 |
| crowd | phone-mid | 30 (0/5/7/18) | 53 | 32,379 | 44.4 (18.8 / 1.8 / 22.3) | 44.16 |
| crowd | phone-high | 30 (0/5/7/18) | 53 | 32,379 | 50.1 (18.8 / 1.8 / 27.9) | 42.61 |
| hackers | high | 5 (5/0/0/0) | 48 | 60,568 | 48.2 (18.8 / 2.1 / 25.7) | 53.07 |
| hunters | high | 9 (9/0/0/0) | 62 | 106,522 | 49.7 (18.8 / 3.6 / 25.7) | 43.59 |
| citizens | high | 12 (4/8/0/0) | 62 | 45,160 | 48.1 (18.8 / 2 / 25.7) | 47.26 |
| hero | high | 2 (2/0/0/0) | 36 | 37,644 | 47.5 (18.8 / 1.4 / 25.7) | 42.64 |

| First-load file | KB |
|---|---|
| street_block.glb | 2604 |
| street_block_lm.ktx2 | 519 |
| probe.hdr | 387 |
| runner.glb | 229 |
| characters/materials.glb | 106 |
| characters/prism.glb (player) | 288 |
| characters/agent.glb (hunter) | 325 |
| basis_transcoder (js+wasm) | 571 |
| meshopt_decoder | 24 |
| **total** | **5053** |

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
| marksman.glb | 299 |
| materials.glb | 106 |
| medic.glb | 192 |
| monk.glb | 146 |
| office.glb | 154 |
| patch.glb | 316 |
| prism.glb | 288 |
| reporter.glb | 180 |
| ripperdoc.glb | 171 |
| scavenger.glb | 177 |
| spider.glb | 42 |
| trooper.glb | 307 |

\* software rendering in headless Chromium; not a device frame time. KTX2 stays compressed (SwiftShader exposes ASTC/ETC2/BC), so texture bytes match a phone. Composer targets are half float, as in the block check.
