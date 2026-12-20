| View | Quality | Ends on | Buffer | Format | MSAA | Shadow | Draw calls (≤150) | Render targets MB | GPU MB (≤50) | JS ms/frame | Frame p50 / p95 ms* |
|---|---|---|---|---|---|---|---|---|---|---|---|
| phone | low | low | 412x915 | packed | 0 | off | 15 ✅ | 6.2 | 7.4 ✅ | 0.4 | 83.3 / 83.4 |
| phone | mid | mid | 600x1332 | packed | 0 | off | 17 ✅ | 13.7 | 14.8 ✅ | 0.5 | 166.7 / 183.4 |
| phone | high | high | 671x1490 | packed | 0 | off | 18 ✅ | 18.8 | 19.9 ✅ | 0.6 | 266.7 / 1483.3 |
| phone | auto | low | 412x915 | packed | 0 | off | 17 ✅ | 6.2 | 8.7 ✅ | 0.5 | 116.7 / 783.4 |
| desktop | low | low | 942x530 | packed | 0 | off | 15 ✅ | 8.2 | 9.3 ✅ | 0.4 | 83.4 / 100.1 |
| desktop | mid | mid | 1192x670 | packed | 0 | off | 17 ✅ | 13.7 | 14.8 ✅ | 0.4 | 150 / 166.7 |
| desktop | high | high | 1280x720 | packed | 0 | off | 18 ✅ | 17.4 | 18.5 ✅ | 0.6 | 233.3 / 249.9 |
| desktop | auto | low | 942x530 | packed | 0 | off | 17 ✅ | 8.2 | 9.3 ✅ | 0.5 | 116.8 / 783.3 |

\* Measured on `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` (software rasteriser, no GPU): not a device number.
