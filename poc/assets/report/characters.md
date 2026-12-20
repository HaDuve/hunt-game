| Budget | Worst value | Result |
|---|---|---|
| Draw calls < 150 | 82 | PASS |
| GPU memory < 50 MB (1280x720) | 48.9 | PASS |
| First load < 10 MB | 5.76 | PASS |
| No load or runtime errors | 0 | PASS |

| Shot | Tier | Actors (LOD0/1/2/culled) | Draw calls | Triangles | GPU MB (tex / geo / RT) | SwiftShader ms* |
|---|---|---|---|---|---|---|
| crowd | low | 30 (4/14/4/8) | 69 | 68,747 | 43.8 (24.8 / 3.4 / 14.1) | 38.66 |
| crowd | mid | 30 (4/14/4/8) | 82 | 68,760 | 48.4 (24.8 / 3.4 / 18.7) | 45.01 |
| crowd | high | 30 (4/14/4/8) | 82 | 68,760 | 48.5 (24.8 / 3.4 / 18.7) | 46.38 |
| hackers | high | 5 (5/0/0/0) | 48 | 60,568 | 47.3 (24.8 / 2.3 / 18.7) | 45.25 |
| hunters | high | 9 (9/0/0/0) | 62 | 106,522 | 48.9 (24.8 / 3.9 / 18.7) | 44.56 |
| citizens | high | 12 (4/8/0/0) | 62 | 47,672 | 47.3 (24.8 / 2.2 / 18.7) | 43.71 |
| hero | high | 2 (2/0/0/0) | 36 | 37,644 | 46.5 (24.8 / 1.5 / 18.7) | 43.63 |

| First-load file | KB |
|---|---|
| street_block.glb | 3076 |
| street_block_lm.ktx2 | 519 |
| probe.hdr | 387 |
| runner.glb | 229 |
| characters/materials.glb | 370 |
| characters/prism.glb (player) | 340 |
| characters/agent.glb (hunter) | 383 |
| basis_transcoder (js+wasm) | 571 |
| meshopt_decoder | 24 |
| **total** | **5898** |

| Character file (streamed) | KB |
|---|---|
| agent.glb | 383 |
| aristocrat.glb | 210 |
| blade.glb | 341 |
| breaker.glb | 385 |
| bulwark.glb | 327 |
| busker.glb | 182 |
| cipher.glb | 368 |
| cook.glb | 186 |
| courier.glb | 213 |
| fighter.glb | 186 |
| fixer.glb | 205 |
| grenadier.glb | 380 |
| handler.glb | 367 |
| interceptor.glb | 355 |
| k9.glb | 87 |
| marksman.glb | 353 |
| materials.glb | 370 |
| medic.glb | 235 |
| monk.glb | 175 |
| office.glb | 186 |
| patch.glb | 373 |
| prism.glb | 340 |
| reporter.glb | 220 |
| ripperdoc.glb | 208 |
| scavenger.glb | 215 |
| spider.glb | 44 |
| trooper.glb | 365 |

\* software rendering in headless Chromium; not a device frame time. Textures are measured decoded to RGBA8 (SwiftShader has no ETC2/ASTC/BC); devices hold about a quarter of the texture figure.
