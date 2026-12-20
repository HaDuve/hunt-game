# PoC thread 6: the playable neon noir vertical slice

One full loop of Survive the City on Three.js: **title → loadout → run → caught or escaped**, with keyboard, mouse,
touch and gamepad. It stitches the other PoC threads together and changes none of them:

| Piece | From | Used for |
|---|---|---|
| Rules | `core/` (#70) | `createCore`, `send`, `advance`, `CoreEvent`s; `planRun`, `settle`; debrief text; the balance bot |
| Look | `poc/render` (#73) | `NeonRenderer`: HDR, bloom, SSR (high), cube probe, rain, fog, tiers, auto-scaler |
| Runner | `poc/assets` (#74) | `runner.glb` (skinned, walk + idle, KTX2 + meshopt) |
| Measurement | `perf/` (#72) | `GLTrack` draw and memory accounting, `budgets.json`, `report.mjs` table and gate |

```bash
npm install && npm run dev          # http://localhost:5173 (typecheck, tests and build need only this folder's install)
npm test                            # input mapping, pacing, district builder budget, the full loop (Session)
(cd ../../perf && npm ci)            # the bench uses perf/'s pinned Playwright
npm run build && npm run bench      # perf harness, every profile x tier -> docs/poc/slice/RESULTS.md, exit 1 on a gated fail
npm run shots                       # screenshots of every screen -> docs/poc/slice/*.jpg
```

URL params: `seed`, `hour` (run start hour), `go=run|loadout`, `auto=1` (autopilot), `q=auto|low|mid|high`,
`end=win|caught` (the balance bot plays a whole run on the real rules, then the end screen shows it), `bench=<secs>`, `still=1`.

## What is where

| File | Role |
|---|---|
| `src/session.ts` | Session layer: screens, pacing (copied from `mobile/src/game/game.ts`: 8 game min/s, sleep 8x, rest 4x, trips 2 s), saves (`Meta`), settle |
| `src/world3d.ts` | A rules district (`core/src/city.ts` grid) as a neon street scene in the `Block` shape `NeonRenderer` draws. 1 tile = 0.5 m. Props use the footprints the rules stamp solid (`core/src/props.ts`), so what you see is what blocks you. Ground, buildings, props, neon: **4 draws per district** |
| `src/actors.ts` | You: skinned GLB (6 draws). Everyone else: **one instanced draw** (locals, corp hunters with red visors, rival hackers, mood badges) + one for flashlight beams |
| `src/stage.ts` | Implements core's `Renderer`: follow camera from the south-east (doors face it, decision 137), dithered cut-away of buildings between camera and runner, map rings (you, clue rumours, exit, pings, walk target), light pool that follows you, day/night look |
| `src/input.ts` | Keys (WASD, E, Q, `[` `]`, P), drag stick and tap-to-walk on touch, standard gamepad (stick, A act, B back, X joker, LB/RB speed, LT/RT zoom, Start pause, rumble) |
| CI | `perf-budgets` workflow, job `slice`: typecheck, tests, build, bench (gated) on every change to `poc/slice/**` or `core/**` |
| `src/main.ts` | Screens and HUD (DOM), act menu (spots around you + the nearest person's verbs), joker draft, end screen, autopilot, bench |

## Budgets

See [`docs/poc/slice/RESULTS.md`](../../docs/poc/slice/RESULTS.md). Headless Chrome renders with SwiftShader, so
fps is reported but not gated; draw calls, GPU memory, first load and CPU cost per frame are gated.

One slice-side setting came out of measuring (the shadow-map memory the slice first hit is now counted and capped by `poc/render` itself, #73):

| Setting | Why |
|---|---|
| Auto-scaler ignores the first 4 s and 4 s after each district load; phones capped at mid | Perf harness (#72): iOS auto dropped to low in Safari's slow first seconds and stayed there; phone high is over 50 MB |

## Not in the slice (follow-ups)

| Gap | Next step |
|---|---|
| Spoils screen, tips, map, case log, story slides | Port from `mobile/src/game/game.ts` once step 4 of `docs/architecture.md` splits it |
| Sound | `src/survival/audio.ts` as an `AudioSink` on the same `CoreEvent`s |
| Thread 3's GLB street block | The district is generated from the rules grid; the GLB block's baked lightmap does not map onto 12 district layouts yet |
