# Hunt Game (working title)

> One-page vision. Living doc, updated after each grilling/playtest. Full decision log: [docs/decisions.md](docs/decisions.md).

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

## PoC: grid mission (this repo)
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
npm run build   # single-file dist/index.html
```

## Won't do
- Recreate any existing board game's map, names, art or rules.
