# Hunt Game (working title)

> One-page vision. Living doc, updated after each grilling/playtest. Full decision log: [docs/decisions.md](docs/decisions.md).

## The core: hide in plain sight (decisions 206–208)
A hunter walks right past you because you act like you belong. Every feature must serve that moment. By day a hunter who comes near **checks** what you do: act like the people you are dressed as and they walk on. The small version of the game, the **street test**, is still there to watch new players with: one district, one day, one shard, played by five people who have never seen the game: open the web app with `?test=street`, and watch with [this sheet](docs/street-test.md). Words: [CONTEXT.md](CONTEXT.md).

## Current direction (pivot, decisions 20–101): Sims-inspired survival
Single-player. You're a hacker on the run in a city of districts, the most extreme hide and seek there is: hunted in a foreign city, no money, no resources, just run and survive. The corp froze your accounts, so no action ever costs money: you ask for help, find it or steal it (decision 224). **Survive 2 days**, find **3 clue items** that reveal the exit, then escape.

| Pillar | How |
|---|---|
| Needs | 💧 thirst, 🍔 hunger, 😴 energy drain in real time. At zero a need blinks, slows you and weakens your disguise; you collapse after 6h / 24h / 48h |
| People | NPCs follow daily schedules and show a mood (🙂 😐 ⏳ 😴 🤨 😠 😍). Chat with one and they share water or food; friends offer a couch at night or a ride by day, and people with a laundry bag swap looks. They carry it from home to a laundromat or a clothes container; one bag at a time waits on a laundromat's floor, where you can steal it. Stealing, jacking a corp box, jumping the barrier or hiding in a van is a crime: whoever sees it brings the nearest hunter, and the mark tells you first who is watching. People who only walk through the district, and the guests of a room, can be spoken to as well, but they are busy: they say why and carry on. Locals remember you, and hunters question them. A hostile local, or a wary one who sees you do something odd, calls the corp, but shouts "Hey! What are you doing?" first: break their line of sight or get away within a few seconds and the call never happens |
| Hiding | 🛡️ AI hunters fill a suspicion meter when they see you. While your outfit has a part to play here, they check what you do instead: in part they walk on and leave an opening, a slip makes them suspicious, a second one starts a chase (decision 208). A disguise shrinks the range, acting out of character (bins, sleeping outside, hacker look) resets it to full. Wanted ★ rises when spotted |
| Night | 21:00–05:00 (fading in from 19:00, out by 07:00) the city goes dark: out of the lamp pools, lit doorways and phone booths a hunter must come closer to make you out (HUD chip: 🌑 In the dark / 🌘 In shadow / 💡 Lit / 🔦 Spotlit). Most hunters (60%) carry a flashlight each night and use it where they lost you, into dumpsters and across a pinged block; hunters sweep their gaze while searching. A blackout kills lamps and windows too, and works only after dark. From inside a dumpster you see only a grey slit of street and hear footsteps (decisions 99–104) |
| Crew | Every run opens on how your last one ended: caught, the crew stops the corp van and breaks you out; collapsed, you wake up on the hideout's couch; escaped, the corp's news drone calls it fake and they answer (decision 213). Out of the door together, 3 2 1 GO, everyone scatters. You see them again now and then, running from hunters across your streets; the corp's crime forecast named all four, so it hunts all four (decision 154) |
| Campaign | Each escape gets one copy of the evidence out; the third breaks the story and plays as the end of the game. Only after the credits start does the corp hijack the feed and reveal New Game+ (the city picks sides, your old crew runs too): a surprise, never named before (decision 182). Three save slots, erase with a long hold (decision 151) |
| Time | Calm real time, like The Sims: a day is 6 minutes at normal speed (`MIN_PER_SEC` = 4 game minutes a second, the one dial for the whole pace). Pause, normal and one fast forward (3×, runs up to the next event: a ping, a hunter spotting you, a chase, a warning, a headline); only sleep somewhere safe (couch, safehouse, shelter bed, closed dumpster) and trips between districts run fast by themselves |
| World | Three to nine of twelve districts per run, more on later runs (Old Town, Downtown, Harbor, Riverside, plus unlockable Market, Campus, Central Station, Rail Yards, Suburbs, Neon Strip, Civic Quarter, Underpass), laid out on a street map of up to 3×3 squares. Roads only join neighbours, and not every pair of neighbours (a canal, rails or an expressway in the way); the metro, lifts and delivery vans skip the map. Trips leave no trace unless a hunter sees you go, a lift driver talks, or wanted ★★+ shows up in metro logs |
| Look | Isometric pseudo-3D in our own flat-shaded style, animated people, speech bubbles, see-through buildings in front of you, glass HUD and one mark that says what the next tap does |
| Places | Shops, cafés, laundromats, libraries and night shelters with opening hours (what glows works, what is dark gives nothing; `places.ts`), somebody at work in each, up to three things to use from the back wall to the window, dancers in the club and students in the lecture hall, and a lock to pick at night; the roof lifts when you enter, fenced gardens, hop-able fences, doors/gates that block sight |
| Interactables | One flow per thing, tap to continue: fountain, bin (search, hide), bench, park, café, shop, library, laundromat, shelter, phone booth, notice board, clothes bin, clothes shop, washing lines at night, the laundromat's laundry bag, parked cars, roads, metro (a loop: get off before the ticket check), vans |
| Onboarding | How to play / Spielanleitung on the title: how you win, how you lose, what to do first, then every rule, with its numbers read from the code (decision 301). Tutorial hints: time eases to a stop, spotlight and a short card the first time you see each thing. Off unless you say yes on the first run or in Settings |

### Game code (`src/survival/`, shared by the app in [`mobile/`](mobile/README.md))
| File | What |
|---|---|
| `world.ts` | Grid geometry per district: pathing, line of sight, field of view |
| `city.ts` | The twelve district kinds, block templates, per-run street map and wiring (gates, roads, barriers, metro, vans) |
| `places.ts` | Every kind of room: its hours, the pieces you can use in it, who works there (decision 223); `guests.ts`: dancers and students; `dollhouse/fronts.ts`: the furniture by the street |
| `meta.ts` | Meta-progression: run planning, mods (code: perks), nemesis, contacts, unlocks (decisions 79–84) |
| `names.ts` | The one strings table for the three item systems: hacks (code: jokers), mods (perks) and implants (skills), with every item's display name (decision 178, [docs/naming.md](docs/naming.md)) |
| `sim.ts` | Rules: needs, NPC schedules and moods, hunters, travel and traces, the night light map, flashlights and warned calls. Pure TS, no DOM |
| `street.ts` + `scripts/street.ts` | Acting your part: parts, checks, slips and openings, in the normal game and the street test, and the street test's win-rate report (`npm run street`) |
| `render.ts` | Isometric canvas renderer, night shading, flashlight beams, the dumpster view |
| `audio.ts` | WebAudio: plays every sound from a few sheets of recordings and generated effects, mixes them, and gives each one in the street its place (decision 326) |
| `score.ts` | The soundtrack: which piece plays when, and how the next one comes in on the beat |
| `hearing.ts` | What you hear of the people around you: side, distance, walls, whose foot just came down. Reads the sim, changes nothing |
| `babble.ts` | The city's own language: who has which voice, and which made-up phrase stands for a line, in any language |
| `scripts/sound/` | Cuts the recordings (all CC0) and generated effects, plays the hits and most of the music (`orchestra/`), loops the music and speaks the made-up voices into `mobile/assets/sound` and `soundSheet.ts` (`npm run sound`; only the short sounds: `-- foley`, only the music: `-- music`). How the generated ones were made: [scripts/sound/made](scripts/sound/made/README.md) |
| `story.ts` + `cinescript.ts` | The first intro and a run's opening as scripts, and the check they pass (`npm run tableread`, [docs/cinematics.md](docs/cinematics.md)) |
| `bot.ts` + `scripts/balance.ts` | Bot player for balance runs (`npm run balance`), played on every core and remembered by `scripts/simPool.ts` |

**The only build** is the React Native app (Android, iOS, web; phone and tablet) in [`mobile/`](mobile/README.md), released with `npm run release` there. The old single-file browser build (`index.html`, `ui.ts`) is gone (decision 123).

## Earlier direction: grid mission (code removed in decision 123; see git history)

## Core fantasy
**Chaotic-good cyberpunk hackers** just pulled off a heist and hold stolen data. A **lawful-evil security corp** wants it back. Hackers hide in plain sight among NPCs, hunt for the location of a safe exit, and slip out of the city. The corp closes the net.

## Moments we design for
1. A corp agent walks right past the disguised hacker without looking closer.
2. A long chase where the corp burns every resource and the hacker barely escapes.
3. The corp moves in from all directions and catches an unsuspecting hacker.
4. The hacker misdirects, the corp predicts the wrong spot, and the hacker is simply gone.

## Structure
| Layer | Mode | What happens |
|---|---|---|
| **Map map** | Travel between locations | Taxi, subway, flight via tickets |
| **Grid map** | Turn-based mini mission, simultaneous plan-then-reveal | Hackers: earn exit clues (success = skill, fail = ping). Corp: cams, lockdowns, crowd scans, informants (each with a cost) |

- Win (hackers): carry the data to the safe exit. Exit unknown at start; heat drops over time.
- Teams: player-count agnostic, 1v1 up to 5v5. Match: 10–30 min.

## Design pillars (draft)
1. **Hide in plain sight**: blending in is an active skill, not invisibility.
2. **Every gain is exposure**: progress (hacks, beams) creates visible tells.
3. **Commit or wait**: the corp's big decision is when to grab; wrong grabs cost.

## PoC: grid mission (removed)
Ugly, 1v1 pass-and-play, portrait phone width. Logic in pure TS (`src/core`) for later native port.

| Hacker (2 AP) | Corp (2 agents, 2 AP each) |
|---|---|
| Move 10 tiles per AP (tap the destination), **Copy** an adjacent NPC's look + routine (1), **Jack in** at a terminal (2): beam crawls to the uplink, 4 turns in a row, stepping off kills it. Uplink 2 terminals to win | Move 10 tiles per AP (tap the destination), **Scan** within 20 tiles (1, cooldown 3), **Grab** someone next to you (2). Wrong grab = agent stuck 1 turn + hacker alerted. Win by catching the hacker within 24 turns |

The hacker starts as 🕶️ (plainly a hacker), out of sight of every agent with padding, and must Copy someone fast.

NPC roles with routines: 💼 worker (desk ↔ café), 🧹 cleaner (loop), 🔧 tech (visits terminals, waits 2), 📷 visitor (wanders). Corp agents are 🛡️.

- **10× finer map** (110×170 tiles, same rooms). 1 AP = 10 tiles. Dots show your move range; tap the goal and the path is found for you.
- **Personal space.** Characters keep 4 tiles apart, so no one overlaps. Blocked moves stop short at reveal.
- **Fog of war.** 11×17 map of rooms and wall blockers; each side sees only its characters' line of sight (radius 40 tiles). Light beams are visible to everyone.
- **Random terminals** each game, never next to the outer wall, cabled to the uplink.
- **All UI on the map.** Tap a tile for its options; status and End turn live in the top and bottom wall rows.

```bash
npm install
npm run dev     # play at localhost
npm test        # core rules tests
npm run build   # dist/index.html (survival) + dist-grid/grid.html (grid mission)
npm run balance                  # bot plays until daily survival is known to ±5 points (under 1 min on 4 cores)
npm run balance -- --vs origin/main     # the same seeds on main too: easier, harder or no difference
QUICK=1 npm run balance          # the same for Custom Mode runs with its default settings
npm run balance -- 300           # exactly 300 runs: per-day survival, death causes, loop usage
SPEED='{"chase":0.95}' npm run balance -- --vs origin/main   # try a number without editing the sim (scripts/simTasks.ts KNOBS)
npm run levelups -- 60   # real seconds between level-ups, bunching, where the XP comes from
```

## Won't do
- Recreate any existing board game's map, names, art or rules.
