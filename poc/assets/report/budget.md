| Budget | Value | Result |
|---|---|---|
| Draw calls < 150 | 32 | PASS |
| GPU memory < 50 MB (desktop 1280x720 and phone 412x915 @2.625) | 48.9 | PASS |
| First load < 10 MB (assets + decoders + runtime JS gzip) | 4.47 | PASS |
| No load or runtime errors | 0 | PASS |

| Tier | Drawing buffer | Draw calls | Triangles | GPU MB (tex / geo / RT) | SwiftShader ms* |
|---|---|---|---|---|---|
| low | 942x530 | 19 | 20,879 | 32.4 (18.6 / 0.8 / 11.4) | 25.99 |
| mid | 1192x670 | 32 | 20,892 | 43.3 (18.6 / 0.9 / 22.3) | 27.91 |
| high | 1280x720 | 32 | 20,892 | 46.7 (18.6 / 0.9 / 25.7) | 27.99 |
| phone-mid | 600x1332 | 26 | 14,580 | 43.3 (18.6 / 0.9 / 22.3) | 19.03 |
| phone-high | 671x1490 | 26 | 14,580 | 48.9 (18.6 / 0.9 / 27.9) | 19.34 |

| First-load file | KB |
|---|---|
| street_block.glb | 2604 |
| runner.glb | 229 |
| street_block_lm.ktx2 | 519 |
| probe.hdr | 387 |
| basis_transcoder (js+wasm) | 571 |
| meshopt_decoder | 24 |
| three.js runtime + addons + viewer (gzip) | 244 |
| **total** | **4578** |

| Prop library (lazy, LOD0-2 each) | KB |
|---|---|
| ac_unit.glb | 153 |
| bollard.glb | 151 |
| crates.glb | 11 |
| dumpster.glb | 160 |
| hydrant.glb | 9 |
| street_lamp.glb | 156 |
| traffic_cone.glb | 9 |
| trash_bags.glb | 21 |
| vending_machine.glb | 246 |

\* software rendering in headless Chromium; not a device frame time. Textures are counted as transcoded (KTX2 -> ASTC/BC/ETC2, compressed in GPU memory). The viewer caps the drawing buffer at 0.5 / 0.8 / 1.0 megapixels for low / mid / high.
