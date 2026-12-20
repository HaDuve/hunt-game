| View | Quality | Ends on | Buffer | MSAA | Draw calls (≤150) | GPU MB (≤50) | JS ms/frame | Frame p50 / p95 ms* |
|---|---|---|---|---|---|---|---|---|
| phone | low | low | 412x915 | 0 | 15 ✅ | 13.1 ✅ | 0.5 | 66.8 / 83.4 |
| phone | mid | mid | 618x1372 | 0 | 19 ✅ | 27.7 ✅ | 0.8 | 199.9 / 200.1 |
| phone | high | high | 600x1334 | 0 | 20 ✅ | 40.3 ✅ | 0.7 | 233.4 / 250 |
| phone | auto | low | 412x915 | 0 | 19 ✅ | 18.9 ✅ | 0.7 | 133.4 / 883.3 |
| desktop | low | low | 988x556 | 0 | 15 ✅ | 16.6 ✅ | 0.6 | 100 / 100.1 |
| desktop | mid | mid | 1280x720 | 0 | 19 ✅ | 29.2 ✅ | 0.8 | 183.3 / 200 |
| desktop | high | high | 1280x720 | 0 | 20 ✅ | 43 ✅ | 0.8 | 250 / 1616.6 |
| desktop | auto | low | 988x556 | 0 | 19 ✅ | 19.7 ✅ | 0.8 | 133.4 / 916.6 |

\* Measured on `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` (software rasteriser, no GPU): not a device number.
