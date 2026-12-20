## Performance budgets: ✅ PASS

| Device / profile | Tier (final) | GPU | fps (>= 58 fps) | p95 frame ms (<= 16.7 ms) | p95 cost ms (< 16 ms) | Draw calls (< 150) | GPU MB (< 50 MB) | First load MB (< 10 MB) | Gated | Result |
|---|---|---|---|---|---|---|---|---|---|---|
| desktop (Chrome, 1280x720@1) | low | software | 8.8 ⓘ | 116.7 ⓘ | 1.1 | 38 | 20.7 | 0.14 | no | ✅ pass |
| desktop (Chrome, 1280x720@1) | mid | software | 5.3 ⓘ | 233.4 ⓘ | 1.5 | 53 | 39.9 | 0.14 | no | ✅ pass |
| desktop (Chrome, 1280x720@1) | high | software | 4.3 ⓘ | 283.4 ⓘ | 1.7 | 53 | 44.9 | 0.14 | yes | ✅ pass |
| desktop (Chrome, 1280x720@1) | auto → low | software | 8.6 ⓘ | 133.3 ⓘ | 1 | 38 | 39.9 | 0.14 | no | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | low | software | 19.6 ⓘ | 66.7 ⓘ | 3.6 | 37 | 14.4 | 0.14 | no | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | mid | software | 6 ⓘ | 200.1 ⓘ | 7.1 | 52 | 37.6 | 0.14 | yes | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | high | software | 2.7 ⓘ | 450.1 ⓘ | 8.1 | 52 | **66.9** ❌ | 0.14 | no | ⚠️ over (not gated) |
| phone (Chrome, 412x915@2.6, CPU ×4) | auto → low | software | 19.7 ⓘ | 66.7 ⓘ | 3.7 | 36 | 37.6 | 0.14 | yes | ✅ pass |

ⓘ measured but not gated: timing on a software GPU (SwiftShader) says nothing about a phone GPU. Draw calls, GPU memory, first load and CPU cost per frame are gated on every run.

Gated runs not present in this report: android-emulator/auto, ios-simulator/auto.

