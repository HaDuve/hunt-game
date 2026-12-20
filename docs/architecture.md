# Architecture: game core vs presentation (PoC thread 2)

Engine pick: Three.js, WebGL2 first, optional WebGPU tier ([PR #65](https://github.com/HaDuve/hunt-game/pull/65)).
This doc splits Survive the City into a **core** that keeps every rule in `docs/decisions.md`, and a **presentation**
layer that the neon noir rewrite replaces.

## Layers

| Layer | Lives in | Owns | May import |
|---|---|---|---|
| Core (kept) | `core/src` | Rules, city layout, NPC/hunter AI, needs, pings, jokers, meta-progression, debrief text, balance bot | Only `core/*` |
| Session (ported) | `mobile/src/game/game.ts` today | Screens (title, loadout, run, result), menus, tips, camera director, pacing, saves | `core` |
| Presentation (rewritten) | `src/survival/render*.ts`, `fx3d`, `post3d`, `figure`, `paint`, `pose`, `audio`; `mobile/src/ui/*` | Drawing, post effects, sound, haptics, HUD widgets | `core` (read-only), Three.js, React Native |

Hard rules, enforced in CI:

All of these run in `.github/workflows/core.yml` (`npm run typecheck:core && npm run test:core`) on every PR to
`poc/neon-noir` or `main` that touches `core/` or `src/survival/`.

| Rule | Enforced by |
|---|---|
| Core imports nothing outside core (static, side-effect, dynamic `import()`, `require`, either quote style) | `core/test/boundary.test.ts` |
| No DOM, three, React, timers, `Math.random`, `Date.now` in core, template strings included | `core/tsconfig.json` (no DOM lib) and the boundary test |
| Core plays exactly like the shipped rules | `core/test/parity.test.ts` (12 bot runs, byte-identical digests vs `src/survival`) |
| No rule change lands in only one copy | `core/test/drift.test.ts`: `core/src/X.ts` must equal `src/survival/X.ts` apart from the three known edits |
| Fixed step of 0.25 game min: any frame rate gives the same run | `GameCore.advance` ticks whole steps only and carries the rest (`core.alpha`); `api.test.ts` checks frame sizes 1/60 to 4 min give identical state |

## The interface (`core/src/api.ts`)

```ts
const core = createCore(seed, setup);              // one run
core.send({ kind: 'act', action });                // walk, talk, use a spot (decision 40)
core.send({ kind: 'steer', dir });                 // stick / keys / thumbs
core.send({ kind: 'joker', index }); core.send({ kind: 'pick', joker }); core.send({ kind: 'cancel', index });
const events = core.advance(gameMinutes);          // whole 0.25 min steps only, the rest carries over; returns CoreEvent[]
renderer.draw(core.state, events, core.alpha);     // state is DeepReadonly<SimState>, zero-copy; alpha 0..1 into the next step
audio.play(events, core.state);
```

| Piece | Shape | Notes |
|---|---|---|
| `Command` | `act`, `steer`, `cancel`, `joker`, `pick` | The only way presentation changes the run |
| `CoreEvent` | `spotted`, `chase`, `ping`, `call-warn`, `torch`, `depart`, `arrive`, `escort`, `draft`, `toast`, `log`, `end` | Replaces the ad hoc state diffing in `Game.frame` / `nightCues`; drives sfx, haptics, camera beats, alert bar |
| `GameCore.state` | `DeepReadonly<SimState>` | No per-frame copies (budget: 16 ms frame). Valid until the next `advance` |
| `GameCore.district` | `DeepReadonly<District>` | Static grid, blocks, gates: the renderer bakes geometry from it once per district |
| `Renderer` | `mount`, `loadDistrict`, `draw(state, events, alpha)`, `resize`, `setQuality('low'\|'mid'\|'high')`, `stats()`, `dispose` | `stats()` feeds the perf harness (thread 5) and auto-scaling (thread 4): frame ms, draw calls, triangles, GPU bytes |
| `AudioSink` | `play(events, state)` | `src/survival/audio.ts` becomes one implementation |

Frame loop on the new engine: real time → game minutes (speed, sleep fast-forward, trip pacing stay in the session
layer, as in `Game.frame` today) → `core.advance` → `renderer.draw` with `core.alpha` for interpolating movers between steps. Frame size never changes the run.

## What moved, what didn't

| File | Lines | Goes to | Change |
|---|---|---|---|
| `world`, `city`, `props`, `night`, `pigeons`, `meta`, `sim`, `bot`, `story` | 5,013 | `core/src` | Copied verbatim except: `story` drops an unused `audio` import, `newSim` needs a seed, `meta.rewards` needs a dice function (no hidden `Date.now` / `Math.random`) |
| 7 test files (`sim`, `city`, `meta`, `drive`, `radio`, `world`, `bot`) | 2,000+ | `core/test` | Import paths only. 131 tests green |
| `render`, `render3d`, `fx3d`, `post3d`, `host3d`, `figure`, `paint` | 5,100 | Stay; replaced by the Three.js renderer | Reference for art and behaviour only |
| `pose` | 429 | Presentation | Pure clip state machine; the new renderer can reuse it to drive skeletal clips |
| `audio` | 421 | Presentation, implements `AudioSink` | Switch from direct `sfx.*` calls to events |
| `props.test`, `render.test` | | Stay with the renderer | They test drawn boxes and roof lifting, which are presentation rules |

## Migration plan

| Step | What | Done when | Risk |
|---|---|---|---|
| 1 (this PR) | `core/` package with the rules, interface, boundary, drift and parity tests, CI workflow | Core tests green in CI, parity byte-identical | None: shipped app untouched. Until step 2, a rule change must land in both `core/src` and `src/survival` (the drift test fails otherwise) |
| 2 | Point `mobile/src/game/game.ts`, `tips.ts` and the HUD at `core` instead of `src/survival` for rules (add `core` to Metro's `watchFolders`); delete the rule files from `src/survival` and the drift test with them | Mobile tests and Hermes determinism digest unchanged | Import churn and a Metro config change, which need a device build to verify; do it in one PR after open PRs on `sim.ts` land |
| 3 | Replace direct `sfx.*` and state diffing in `Game.frame` with `CoreEvent`s; `audio.ts` implements `AudioSink` | Same sounds at the same moments (event log snapshot test) | Timing of UI beats (spot freeze, overview) |
| 4 | Split `game.ts` (1,741 lines) into session (screens, menus, tips, saves) and camera director; neither draws | `Game.draw` gone; session has no `CanvasRenderingContext2D` | Largest refactor; menu code is tangled with screen coordinates (`toScreen`, `tileToCell`) |
| 5 | Three.js renderer implements `Renderer` (threads 3, 4); runs beside the canvas renderer behind a setting | Vertical slice (thread 6) plays title → loadout → run → caught/escaped | Picking, tap targets and roof lifting need world-space versions of today's screen-space math |
| 6 | Perf harness reads `Renderer.stats()` (thread 5); remove the canvas renderer once budgets pass | Budgets green on CI devices | Mid-range Android GPU memory |

Effort estimate for the full port (steps 2 to 6, rules untouched): step 2 about 1 day, step 3 about 1 day, step 4 about
3 days, step 5 is the renderer work of threads 3, 4 and 6, step 6 about 1 day plus device time.

## Risks

| # | Risk | Mitigation |
|---|---|---|
| 1 | `CITY` is module-level state, rebuilt by `buildCity` in `newSim`: one live run per JS realm | Fine for the game (one run at a time). Benchmarks and tests that run two setups must run them in sequence. Wrap it in the core instance later if we need parallel sims (for example a web worker) |
| 2 | `SimState` is mutated in place, so a renderer holding a reference sees changes mid-frame | `DeepReadonly` types stop writes; renderers copy what they interpolate (positions) at `draw` time |
| 3 | Weather (rain on most days, issue #52) isn't in the rules yet | Derive it from `rng0` and day in core when it starts to matter for play (sight range); until then it's presentation |
| 4 | `structuredClone` is the one host global core uses (balance bot) | Present in V8, JSC and Hermes; declared in `core/src/env.d.ts` |
