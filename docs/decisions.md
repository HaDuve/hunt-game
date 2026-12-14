# Grilling decisions log

| # | Topic | Decision |
|---|---|---|
| 1 | Key moments | Walk-past in disguise; long chase barely escaped; corp net closes in; hackers misdirect and vanish |
| 2 | Hidden info | Hackers disguised among figures; "looking closer" is a hunter action (cost TBD later) |
| 3 | Players | Rules agnostic; PoC 1v1; later NvN up to 5v5 |
| 4 | Maps | Map map = travel between locations (taxi, flight, subway, tickets). Grid map = turn-based mini missions per location |
| 5 | Lore | Chaotic-good cyberpunk hackers vs lawful-evil security corp |
| 6 | Premise | Match starts right after the heist; hackers hold stolen data, corp wants it back |
| 7 | Hacker win | Carry the data to a safe exit; exit location unknown at start |
| 8 | Heat | Hackers start "hunted"; heat drops over time |
| 9 | Hacker missions | Reveal exit clues; success = skill, failure = ping |
| 10 | Corp tools | B access cams (past position trail), C cyberpunk infrastructure lockdown, E scan crowd (unmask), F informants (auto-ping). No exit race |
| 11 | Corp costs | All tools cost something: one-time, cooldown or money (TBD) |
| 12 | Match length | 10–30 minutes |
| 13 | PoC toy | Grid mission first (one location, hacker among NPCs, corp scanning) |
| 14 | Grid hacker toy | 5 Take a role (follow NPC routine) + 8 Noise ripples + 3 Packet relay light paths (signature visual) |
| 15 | Wrong grab | Corp loses turns + hacker is alerted |
| 16 | Turn flow | Simultaneous plan-then-reveal (10–15s plan, short replay). Per-turn actions to be fine-tuned |
| 17 | Action economy | Action-point budget per turn |
| 18 | Copy (replaces Blend) | Hacker takes the appearance of an NPC; UI then shows what that NPC would do next (move or wait; roles wait at different tiles for different times) |
| 19 | Hack skill | Jack in: stand on terminal and hold; each turn the light beam crawls one node toward the uplink; stepping off kills the beam |

## Pivot 2026-12-13: Sims-inspired survival

| # | Topic | Decision |
|---|---|---|
| 20 | Players | Single-player. PoC plays only the runner |
| 21 | Needs | Thirst, hunger, sleep |
| 22 | NPC interaction | Ask NPCs for food, money, transport |
| 23 | UI/UX | Sims UI and UX as inspiration |
| 24 | Focus | Bigger map; survival over hacking |
| 25 | Threats | All of: AI corp hunters, a rising wanted level that sends patrols, and the needs themselves (starving, collapsing) |
| 26 | Win | Survive 4 days, then reach the exit |
| 27 | Time | Real time with pause. Some actions skip time (e.g. sleep skips until a hunter finds you, someone wakes you, or you wake normally) |
| 28 | Detection | Suspicion meter fills when hunters see you; a disguise shrinks the range it fills from, unless you act out of character |
| 29 | Needs sources | Ask NPCs (A) and free spots (D: fountain, bins, bench/park). No buying, stealing or safehouses for now |
| 30 | Money | None for now |
| 31 | Exit | Found via clue items scattered on the map |
| 32 | World | Several city districts connected by transport, shown on the map map |
| 33 | Transport | Walk to a neighbouring district, ask an NPC for a lift, fare-dodge subway/bus, hide in a delivery van (random destination) |
| 34 | Travel trace | No trace unless: a hunter/cam sees you board (mode + departure), the lift NPC "talks" (destination, delayed), or wanted level is high (transit logs, delayed). "Talks" mechanic TBD |
| 35 | NPC talk | (a) NPCs remember interactions for a while; hunters can question them. (d) Visible mood decides willingness and talk risk. Mood list TBD |
| 36 | Moods | Friendly 🙂, Neutral 😐, Busy ⏳, Tired 😴, Suspicious 🤨, Hostile 😠, Loyal 😍 (helps always, lies to hunters for you) |
| 37 | Next PoC toy | Needs + NPCs: one district in real time, needs drain, ask moody NPCs or use free spots, hunter patrols, suspicion builds |
| 38 | Balance target | A typical run uses every loop and survives each day with roughly 50% odds. Measured by a bot player (`npm run balance`), 600 runs: day 1 ≈58%, day 2 ≈45%, day 3 ≈57%, day 4 ≈47% |
| 39 | Balance changes | Disguised suspicion only builds up close (range 10, grows 15%/day as hunters learn). Chases end after 12 min (+50% per ★) and losing them resets suspicion with a 15 min cooldown. A grab needs 2 min of chase (warning window). Runner 1.2 vs chase 1.15 (+5% per ★). Wanted ★ drops after 4 calm hours. Second fountain in the south park. Rough sleep +12/h. Friendly couch odds 70%. Suspicious people who see you while wanted turn hostile and call the corp |
| 40 | Actions | No queue: tapping an action does it now and drops whatever you were doing |
| 41 | Empty needs | A need at 0 doesn't kill at once. It blinks with a countdown, slows you (thirst ×0.75, hunger ×0.85, energy ×0.65, stacking) and makes your disguise 25% easier to spot. You collapse after 6h (thirst), 24h (hunger) or 48h (sleep) at 0. Needs drain faster to compensate (8h / 12h / 18h). Bot, 200 runs: day 1 57%, day 2 44%, day 3 38%, day 4 53% |
| 42 | City | Four districts, each 2.2× the old map (5×7 blocks of 3×3 cells, built from block templates with a fixed seed): Old Town 🏘️ (homes, cafés), Downtown 🏙️ (offices, tall glass), Harbor ⚓ (warehouses, vans), Riverside 🌳 (parks). About 27 people and 3 hunters per district (4 in Old Town). Only the district you're in is simulated |
| 43 | Travel | Walk out of a gate sign to the neighbour (30 min), fare-dodge the metro between Old Town, Downtown and Harbor (10 min, out of character), ask a non-cleaner for a lift to any district (15 min), or hide in a van to a random district (40 min). The city map 🗺️ shows roads, metro, rumoured clues and the exit; trips play out on it |
| 44 | Traces | A hunter who sees you leave arrives at your arrival point 5 min after you. Metro with ★★+ is logged (30 min). A lift driver who isn't 🙂/😍 talks (60 min). Clues sit in three different districts; each has a dashed rumour circle so you can search for it |
| 45 | Look | Isometric pseudo-3D in our own flat-shaded style: extruded buildings with lit windows at night, trees, fountains, café umbrellas, lamps, vans, metro signs; vector people with walk cycles and role outfits; speech bubbles, mood badges, plumbob, action progress rings; buildings in front of you turn see-through; glass HUD, radial menu, city map card. Bot (120 runs): day 1 59%, day 2 54%, day 3 50%, day 4 ~68% |
| 46 | Menus | Tapping a person or spot starts walking there at once; the game keeps running while you pick an option |
| 47 | Mobile UX | Camera keeps you centred in the map band between HUD and dock, with a glowing ring under you (and a light at night). Choices open in a sheet above the dock (3-column buttons, lift destinations as a second step) and the tapped target pulses on the map. Walls down: buildings that would hide you, your target or a hunter after you sink to stubs, plus the patch in front of you. Edge arrows point to off-screen hunters, rumoured clues and the exit. Max 2 toasts, a 📜 log with unread count, red/amber screen edges when chased/watched, and a one-line tip for what matters now |
| 48 | First-time tips | The first time something is on screen and in sight (you, a hunter, locals, park, bench, dumpster, fountain, café, shop, door/gate, fence, phone, board, clothes bin, road out, subway, van, rumour circle, clue, exit), time eases to a stop, a dashed spotlight marks it (walls drop so it's visible) and a tip card docks above your needs. "Got it" or tapping the map resumes; "Skip all tips" turns them off. Seen tips are kept in localStorage; "Replay tips" on the title screen |
| 49 | Indoors, fences, doors | New cells: `i` indoor floor, `d` door/garden gate, `f` fence. Fences block sight and walking; tap one to hop over (3 min, out of character). Doors and gates are walkable but block sight unless the viewer stands in the doorway. Shops (3×3 block, walls round one indoor cell and a door) keep eyes out; the roof lifts while you're inside. Fenced gardens hide a bench behind hedges with a rose-arch gate. Board fences cut some alleys |
| 50 | Interactables brainstorm | Picked: dumpster hide (out of sight until you act; a hunter chasing you checks inside), phone booth fake tip (nearest free hunter investigates a street 80+ tiles away; every 3h), notice board (halves a rumour circle here, else names districts with clues), clothes bin (random new look, out of character), café leftovers (19–23h, 60%, +35 hunger, every 2h), shop tap (7–21h, +40 thirst). Parked for later: vending machine/money, bike rental, rooftop ladders, laundromat, church shelter, CCTV cams, street musician crowd, payphone calls to NPCs |
| 51 | Balance after 48–50 | Bot also hops fences, hides, phones tips, reads boards, uses clothes bins, leftovers and shop taps. 120 runs: day 1 57–60%, day 2 56–59%, day 3 55–75%, day 4 36–47%, win 5% |
| 52 | NPC conversations | Brainstorm: (A) affinity tiers, (B) mood-gated options, (C) trust tokens spent per ask, (D) dialogue topics. Picked A with mood as odds: strangers only offer 💬 Chat. A successful chat starts a conversation: the person stands still and the sheet stays open and grows. Tiers: Stranger (chat) → Talking (water, food, copy look) → Friends at ♥♥ (lift, couch at night) → Loyal 😍 (always yes). Locked next tier shows as a 🔒 button. Patience by mood (friendly 3, neutral 2, tired/suspicious 1): each "no" costs one; at 0 they end it, lose ♥ and stay cold for 2h. The talk also ends if you walk 14+ tiles away, say bye, or go quiet for 90 game minutes |
| 53 | Tips pause | While a first-time tip is up, the speed control shows ❚❚ as active |
| 54 | Balance after 52 | Bot chats first like a player. 120 runs: day 1 48–50%, day 2 45–60%, day 3 56–62%, day 4 40–63%; wins rarer (couch needs friends now) |
| 55 | Walls down below you | Besides buildings that hide you, every building below you on screen sinks, fully near you (≈2.4 tiles wide, 2.3 deep in screen space) and fading back to full height further out, so the street ahead stays open |
| 56 | Tip priority | Tips come in tiers with cooldowns since the last tip: 1 run-enders (you, hunter, locals, rumour, clue, exit) 15 s; 2 survival (fountain, bin, bench, park, shop, café) 40 s; 3 tricks (doors, fences, roads, subway, van, phone, board, clothes bin) 90 s. Higher tier first, then nearest |
| 57 | Pings | Every 4h (15 min sooner per wanted ★) hunters learn roughly where you are. A countdown chip 📡 turns amber 30 min before and red when it fires. The ping is a red circle (radius 40 tiles, 20% smaller per ★, centre up to 60% off you) shown on the ground and as an edge arrow; the 2 nearest free hunters search it for 30 min. Under a roof, on a couch or in a dumpster the circle doubles; on a trip it hits the district you left |
| 58 | Jokers | One-time skills: 📡 Ping the hunters (see all hunters here for 30 min), 🎭 Fake ping (decoy where you stand; the next ping points there), 🌑 Blackout (hunters see half as far for 20 min), 💨 Smoke bomb (ends every chase), 🔍 Clue scanner (pinpoints a clue). Start with 1 random; after each clue pick 1 of 3; hold at most 3. Tap a joker chip to see it and use it |
| 59 | Balance after 57–58 | Pings made the bot lose ~90% on day 1, so: 2 hunters per district (3 in Old Town), hunters sharpen 2%/day (was 5%), wanted ★ drops after 3 calm hours (was 4). Bot dodges pings and uses jokers. 120 runs: day 1 56%, day 2 55%, day 3 49%, day 4 61%; wins ~0% because clue hunting suffers |
| 60 | Balance targets | ~50% survival per day, 2–5h of chase per day, every action and joker worth using. Measured with `npm run balance` (per-day survival, chase hours per day, share of uses followed by 4 more hours alive) and `scripts/jokers.ts` (same seeds played with only one joker kind, refilled 4h after use, vs none) |
| 61 | Balance pass (13 iterations) | Chases: max 60 min (+50% per ★), and after losing sight hunters sweep around for 60 min; chase speed 1.05 (runner 1.2); grab after 3 min of chase. Disguised suspicion 16/min up close. Empty needs slow less (thirst ×0.85, hunger ×0.9, energy ×0.8). Wanted ★ drops after 2 calm hours, and wanted adds 10% sight and 3% speed per ★. Couch moved to the Talking tier (night only). Fence hop is 1 min, and out of character for 10 min. Jokers: 📡 calls off the nearest search, caps suspicion at 30 and shows hunters for 60 min; 🎭 decoy pings also calm every hunter in the district for 30 min; 🌑 cuts sight to ⅓ for 45 min; 💨 turns chases into a 30-min search with suspicion 0; 🔍 also shows hunters for 20 min. Result (180 runs): day 1 57%, day 2 44%, day 3 44%, day 4 ~42%; chase 1.5–2.6h/day. Joker lift (80 runs each, days alive vs none 1.28): 📡 +0.19, 🎭 +0.28, 🌑 +0.23, 💨 +0.25, 🔍 −0.11 but ×2.9 clues found |
| 62 | Spotted alert | Every time a hunter spots you (a chase starts): any conversation ends, the menu closes, time runs at 50% for 1 s, the hunter gets a red spotlight and says "There you are!", and a red "🚨 SPOTTED! RUN!" banner pops |
| 63 | Indoor places brainstorm | Options: café, laundromat, library, night shelter, bar, clinic, internet café, church, gym, hostel. Picked a first set of 4 (plus the shop), each a 1-room building behind walls and a door, with its own roof sign, props once the roof lifts, and staff and locals inside (NPC work and café spots include rooms). Café ☕: restroom water 7–23, leftovers 19–23. Laundromat 🧺: dryer clothes (new look, not odd), nap. Library 📚: read the papers (narrows a clue rumour), nap 9–20. Night shelter 🛏️: soup 11–14 and 18–20 (+50, every 6h), hidden bed 20–8. Shop 🏪: tap, and browse to stop looking odd. Later: bar (easier chats, lifts), clinic, internet café (hack a joker), church |
| 64 | Slower needs | Needs drain from full in 12h (thirst), 18h (hunger) and 24h (energy), up from 8h, 12h and 18h. Disguised suspicion 18/min up close. Bot (270 runs): day 1 52%, day 2 52%, day 3 ~52%, day 4 ~55%; chase 1.5–2.9h/day |
| 65 | What people can share | Every local has a daily stock that refills at 06:00: 0–2 food, 0–2 drinks and 0–1 couch (some have no room). The sheet shows what's left ("Ask for food (2)") and empty kinds as locked buttons ("No room tonight"); asking for something they don't have costs no patience. When someone offers their couch, you both walk to their home: hunters notice you at half range on the way. If a hunter spots you, the couch is off and you run. A walk longer than 30 min becomes a cab. On the couch thirst and hunger pause; a night of 4h+ ends at 07:00 with every need full. Bot (120 runs): day 1 47–53%, day 2 54–56%, day 3 47–50%, day 4 57–78%; chase 1.9–3.2h/day |
