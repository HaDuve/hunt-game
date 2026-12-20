## Performance budgets: ✅ PASS

| Device / profile | Tier (final) | GPU | fps (>= 58 fps) | p95 frame ms (<= 16.7 ms) | p95 cost ms (< 16 ms) | Draw calls (< 150) | GPU MB (< 50 MB) | First load MB (< 10 MB) | Gated | Result |
|---|---|---|---|---|---|---|---|---|---|---|
| desktop (Chrome, 1280x720@1) | low | software | 8.8 ⓘ | 116.7 ⓘ | 1.1 ⓘ | 38 | 20.7 | 0.14 | no | ✅ pass |
| desktop (Chrome, 1280x720@1) | mid | software | 5.3 ⓘ | 233.4 ⓘ | 1.8 ⓘ | 53 | 39.9 | 0.14 | no | ✅ pass |
| desktop (Chrome, 1280x720@1) | high | software | 4.2 ⓘ | 300 ⓘ | 2.2 ⓘ | 53 | 44.9 | 0.14 | yes | ✅ pass |
| desktop (Chrome, 1280x720@1) | auto → low | software | 8.6 ⓘ | 133.3 ⓘ | 0.9 ⓘ | 38 | 39.9 | 0.14 | no | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | low | software | 19.5 ⓘ | 66.7 ⓘ | 3.6 ⓘ | 37 | 14.4 | 0.14 | no | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | mid | software | 5.9 ⓘ | 216.7 ⓘ | 8.9 ⓘ | 52 | 37.6 | 0.14 | yes | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | high | software | 2.7 ⓘ | 450 ⓘ | 9.9 ⓘ | 52 | **66.9** ❌ | 0.14 | no | ⚠️ over (not gated) |
| phone (Chrome, 412x915@2.6, CPU ×4) | auto → low | software | 20.1 ⓘ | 66.6 ⓘ | 3.1 ⓘ | 36 | 37.6 | 0.14 | yes | ✅ pass |

ⓘ measured but not gated: timing on a software GPU (SwiftShader) or a virtualized one (emulator/simulator on a CI VM) says nothing about a phone GPU. Draw calls, GPU memory and first load are gated on every run; fps, frame interval and frame cost only on a real GPU.

Gated runs not present in this report: android-emulator/auto, ios-simulator/auto.

