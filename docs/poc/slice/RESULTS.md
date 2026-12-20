## Performance budgets: ✅ PASS

| Device / profile | Tier (final) | GPU | fps (>= 58 fps) | p95 frame ms (<= 16.7 ms) | p95 cost ms (< 16 ms) | Draw calls (< 150) | GPU MB (< 50 MB) | First load MB (< 10 MB) | Gated | Result |
|---|---|---|---|---|---|---|---|---|---|---|
| desktop (Chrome, 1280x720@1) | low | software | 10 ⓘ | 100 ⓘ | 3.8 ⓘ | 23 | 20.6 | 0.98 | no | ✅ pass |
| desktop (Chrome, 1280x720@1) | mid | software | 10 ⓘ | 100 ⓘ | 3.1 ⓘ | 25 | 25.4 | 0.98 | no | ✅ pass |
| desktop (Chrome, 1280x720@1) | high | software | 10 ⓘ | 100 ⓘ | 4.7 ⓘ | 26 | 29.1 | 0.98 | yes | ✅ pass |
| desktop (Chrome, 1280x720@1) | auto → mid | software | 10 ⓘ | 100 ⓘ | 3.2 ⓘ | 25 | 25.4 | 0.98 | no | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | low | software | 10 ⓘ | 100 ⓘ | 12.3 ⓘ | 23 | 18.7 | 0.98 | no | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | mid | software | 10 ⓘ | 100 ⓘ | 12.5 ⓘ | 25 | 25.4 | 0.98 | yes | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | high | software | 10 ⓘ | 100 ⓘ | 17.6 ⓘ | 25 | 25.4 | 0.98 | no | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | auto → low | software | 11.3 ⓘ | 100 ⓘ | 14.2 ⓘ | 23 | 18.7 | 0.98 | yes | ✅ pass |

ⓘ measured but not gated: timing on a software GPU (SwiftShader) or a virtualized one (emulator/simulator on a CI VM) says nothing about a phone GPU. Draw calls, GPU memory and first load are gated on every run; fps, frame interval and frame cost only on a real GPU.

Gated runs not present in this report: android-emulator/auto, ios-simulator/auto.

