## Performance budgets: ✅ PASS

| Device / profile | Tier (final) | GPU | fps (>= 58 fps) | p95 frame ms (<= 16.7 ms) | p95 cost ms (< 16 ms) | Draw calls (< 150) | GPU MB (< 50 MB) | First load MB (< 10 MB) | Gated | Result |
|---|---|---|---|---|---|---|---|---|---|---|
| desktop (Chrome, 1280x720@1) | low | software | 1.6 ⓘ | 1233.3 ⓘ | 2.6 ⓘ | 38 | 20.7 | 0.14 | no | ✅ pass |
| desktop (Chrome, 1280x720@1) | mid | software | 1.6 ⓘ | 1399.9 ⓘ | 2.4 ⓘ | 53 | 39.9 | 0.14 | no | ✅ pass |
| desktop (Chrome, 1280x720@1) | high | software | 2.3 ⓘ | 1683.3 ⓘ | 3.2 ⓘ | 53 | 44.9 | 0.14 | yes | ✅ pass |
| desktop (Chrome, 1280x720@1) | auto → low | software | 1.4 ⓘ | 2249.9 ⓘ | 3.1 ⓘ | 36 | 39.9 | 0.14 | no | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | low | software | 4.3 ⓘ | 449.9 ⓘ | 15.5 ⓘ | 37 | 14.4 | 0.14 | no | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | mid | software | 2.8 ⓘ | 1233.3 ⓘ | 35 ⓘ | 52 | 37.6 | 0.14 | yes | ✅ pass |
| phone (Chrome, 412x915@2.6, CPU ×4) | high | software | 2.2 ⓘ | 2833.3 ⓘ | 30.3 ⓘ | 51 | **66.9** ❌ | 0.14 | no | ⚠️ over (not gated) |
| phone (Chrome, 412x915@2.6, CPU ×4) | auto → low | software | 1.2 ⓘ | 2500 ⓘ | 1509.7 ⓘ | 33 | 37.6 | 0.14 | yes | ✅ pass |
| android-emulator (sdk_gphone64_x86_64 · Android 14) | mid | software | 1.9 ⓘ | 2266.7 ⓘ | 61.1 ⓘ | 51 | 33.6 | 0.14 | no | ✅ pass |
| android-emulator (sdk_gphone64_x86_64 · Android 14) | auto → low | software | 1.6 ⓘ | 2966.7 ⓘ | 258 ⓘ | 52 | 33.6 | 0.14 | yes | ✅ pass |
| ios-simulator (iPhone 16 simulator) | mid | Apple GPU | 44 ⓘ | 37 ⓘ | 3 ⓘ | 52 | 29 | 0.14 | no | ✅ pass |
| ios-simulator (iPhone 16 simulator) | auto → low | Apple GPU | 11.8 ⓘ | 43 ⓘ | 4 ⓘ | 47 | 29 | 0.14 | yes | ✅ pass |

ⓘ measured but not gated: timing on a software GPU (SwiftShader) or a virtualized one (emulator/simulator on a CI VM) says nothing about a phone GPU. Draw calls, GPU memory and first load are gated on every run; fps, frame interval and frame cost only on a real GPU.

Source: CI run https://github.com/HaDuve/hunt-game/actions/runs/50622572095 (GitHub-hosted runners: ubuntu 2-core with SwiftShader, Android emulator API 34 with SwiftShader, macOS 15 iPhone 16 simulator).
