## Performance budgets: ✅ PASS

| Device / profile | Tier (final) | GPU | fps (>= 58 fps) | p95 frame ms (<= 16.7 ms) | p95 cost ms (< 16 ms) | Draw calls (< 150) | GPU MB (< 50 MB) | First load MB (< 10 MB) | Gated | Result |
|---|---|---|---|---|---|---|---|---|---|---|
| desktop (Chrome, 1280x720@1) | low | software | 10 ⓘ | 100 ⓘ | 2.1 | 23 | 28.2 | 0.98 | no | ✅ pass |
| desktop (Chrome, 1280x720@1) | mid | software | 10 ⓘ | 100 ⓘ | 2.7 | 33 | 44.8 | 0.98 | no | ✅ pass |
| desktop (Chrome, 1280x720@1) | high | software | 10 ⓘ | 100 ⓘ | 3.6 | 34 | 46.6 | 0.98 | yes | ✅ pass |
| desktop (Chrome, 1280x720@1) | auto → mid | software | 10 ⓘ | 100 ⓘ | 8.8 | 33 | 44.8 | 0.98 | no | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | low | software | 10.2 ⓘ | 100 ⓘ | 8.9 | 23 | 24.7 | 0.98 | no | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | mid | software | 10 ⓘ | 100 ⓘ | 13.3 | 33 | 43.3 | 0.98 | yes | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | high | software | 10 ⓘ | 100 ⓘ | 13.9 | 33 | 43.3 | 0.98 | no | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | auto → low | software | 14.9 ⓘ | 100 ⓘ | 11.3 | 23 | 24.7 | 0.98 | yes | ✅ pass |

ⓘ measured but not gated: timing on a software GPU (SwiftShader) or a virtualized one (emulator/simulator on a CI VM) says nothing about a phone GPU. Draw calls, GPU memory, first load and CPU cost per frame are gated on every run.

Gated runs not present in this report: android-emulator/auto, ios-simulator/auto.

