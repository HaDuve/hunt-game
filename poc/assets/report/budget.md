| Budget | Value | Result |
|---|---|---|
| Draw calls < 150 | 32 | PASS |
| GPU memory < 50 MB (desktop 1280x720 and phone 412x915 @2.625) | 48.7 | PASS |
| First load < 10 MB (assets + decoders + runtime JS gzip) | 4.17 | PASS |
| No load or runtime errors | 0 | PASS |

| Tier | Drawing buffer | Draw calls | Triangles | GPU MB (tex / geo / RT) | SwiftShader ms* |
|---|---|---|---|---|---|
| low | 942x530 | 19 | 20,879 | 32.2 (18.4 / 0.8 / 11.4) | 34.63 |
| mid | 1192x670 | 32 | 20,892 | 43.1 (18.4 / 0.9 / 22.3) | 50 |
| high | 1280x720 | 32 | 20,892 | 46.6 (18.4 / 0.9 / 25.7) | 38.93 |
| phone-mid | 600x1332 | 26 | 14,580 | 43.1 (18.4 / 0.9 / 22.3) | 27.29 |
| phone-high | 671x1490 | 26 | 14,580 | 48.7 (18.4 / 0.9 / 27.9) | 26.79 |

| First-load file | KB |
|---|---|
| street_block.glb | 2278 |
| runner.glb | 221 |
| street_block_lm.ktx2 | 553 |
| probe.hdr | 384 |
| basis_transcoder (js+wasm) | 571 |
| meshopt_decoder | 24 |
| three.js runtime + addons + viewer (gzip) | 244 |
| **total** | **4275** |

| Prop library (lazy, LOD0-2 each) | KB |
|---|---|
| ac_unit.glb | 67 |
| bollard.glb | 66 |
| crates.glb | 11 |
| dumpster.glb | 95 |
| hydrant.glb | 9 |
| street_lamp.glb | 70 |
| traffic_cone.glb | 9 |
| trash_bags.glb | 21 |
| vending_machine.glb | 160 |

\* software rendering in headless Chromium; not a device frame time. Textures are counted as transcoded (KTX2 -> ASTC/BC/ETC2, compressed in GPU memory). The viewer caps the drawing buffer at 0.5 / 0.8 / 1.0 megapixels for low / mid / high.
