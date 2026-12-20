| View | Quality | Ends on | Buffer | Format | MSAA | Shadow | Draw calls (≤150) | Render targets MB | GPU MB (≤50) | JS ms/frame | Frame p50 / p95 ms* |
|---|---|---|---|---|---|---|---|---|---|---|---|
| phone | low | low | 412x915 | packed | 0 | off | 15 ✅ | 6.2 | 7.4 ✅ | 0.3 | 83.3 / 83.4 |
| phone | mid | mid | 600x1332 | packed | 0 | off | 17 ✅ | 13.7 | 14.8 ✅ | 0.5 | 166.7 / 183.4 |
| phone | high | high | 671x1490 | packed | 0 | off | 18 ✅ | 18.8 | 19.9 ✅ | 0.7 | 283.3 / 1483.3 |
| phone | auto | mid | 432x960 | packed | 0 | off | 17 ✅ | 7.6 | 10.7 ✅ | 0.6 | 150 / 183.4 |
| desktop | low | low | 942x530 | packed | 0 | off | 15 ✅ | 8.2 | 9.3 ✅ | 0.5 | 99.9 / 100 |
| desktop | mid | mid | 1192x670 | packed | 0 | off | 17 ✅ | 13.7 | 14.8 ✅ | 0.5 | 150 / 166.7 |
| desktop | high | high | 1280x720 | packed | 0 | off | 18 ✅ | 17.4 | 18.5 ✅ | 0.6 | 233.3 / 250 |
| desktop | auto | mid | 896x503 | packed | 0 | off | 17 ✅ | 8.2 | 11.5 ✅ | 0.5 | 149.9 / 166.7 |

\* Measured on `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` (software rasteriser, no GPU): not a device number.
