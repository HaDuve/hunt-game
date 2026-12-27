# Item rebrand: hacks, mods, implants (decision 178)

Display names only. Every id, save key and code name stays the same (`joker`, `perk`, `skill`, `s.jokers`, `meta.perks`, `rpg.skills`), so old saves load unchanged. All names live in one table: `src/survival/names.ts`.

## The three systems

| Was | Now | Kind | Colour | Why |
|---|---|---|---|---|
| Jokers | **Hacks** | consumable | `#a77bff` | Almost every joker already was a hack (pings, blackout, cams, tracer). A program you burn reads as one-use at a glance; the .exe suffix marks a consumable anywhere it shows up. |
| Perks | **Mods** | loadout, swap between runs | `#3fe0ff` | Slotting hardware into your rig is how cyberpunk says "loadout". Drugs live here as stims, so the drug idea stays without a fourth category. |
| Skills | **Implants** | permanent for the run, from level-ups | `#3dffa8` | Something put into your body can't be taken out, so it reads as permanent. The loot line already said "a prototype implant". |

## Words around them

| Was | Now |
|---|---|
| Jokers / joker | Hacks / hack |
| hand ("Your hand 2/3") | deck ("Your deck 2/3") |
| Play X / Take X | Upload X hacks (each runs once it has landed) / Load X |
| "added to your hand" | "loaded on your deck" |
| Perks / perk slot | Mods / mod slot |
| skill / "pick a skill" / SKILL PICK | implant / "pick an implant" / IMPLANT PICK |
| 🃏 card glyph | terminal glyph (hacks), cartridge glyph (mods), bionic-eye glyph (implants) |

## Hacks (was jokers)

| Id | Was | Now | Why |
|---|---|---|---|
| `reveal` | Ping the hunters | **radar.exe** | See every hunter in this district: a radar sweep. |
| `decoy` | Fake ping | **spoof.exe** | Spoofs where the next ping points. |
| `blackout` | Blackout | **blackout.exe** | Same idea, now clearly a program that kills the grid. |
| `smoke` | Smoke bomb | **smoke.exe** | A hijacked drone drops the smoke; the card text says so. |
| `scan` | Signal tracer | **trace.exe** | Traces the nearest dead drop. |
| `regen` | Regeneration | **offgrid.exe** | What it does: off the grid, no ping finds you. |
| `safehouse` | Safehouse | **safehouse.exe** | Books a hacked safe flat nearby. |
| `gatecrash` | (new) | **gatecrash.exe** | Goes through the roadblocks of a speedhunt uninvited. |
| `scapegoat` | (new) | **scapegoat.exe** | Somebody else takes the blame: the speedhunt turns on them. |

## Mods (was perks)

| Id | Was | Now | Why |
|---|---|---|---|
| `bottle` | Packed lunch | **Nutri-stims** | The drug: you never get hungry. |
| `burner` | Burner phone | **Burner deck** | One more hack, and none is used up: ready again after 6 h. Earned. |
| `safehouse` | Safehouse key | **Squat keycard** | Opens a squat: starts you with safehouse.exe. Earned. |
| `gobag` | Go-bag | **Civvies kit** | Start in a local's clothes. |
| `pockets` | Deep pockets | **Extra RAM** | Hold 4 hacks instead of 3: more memory. New RAM-stick icon. |
| `streetsmarts` | Street smarts | **Alibi chip** | Once a day a hunter believes your story. Keeps the chip icon. |
| `lightfeet` | Light feet | **Spring soles** | Sprint twice as long, no snag on fences. |
| `jammer` | Signal jammer | **Signal jammer** | Already cyberpunk, so it stays. |
| `transit` | Transit pass | **Cloned pass** | Valid on metro and vans: no alarm, no ticket check. |
| `hobo` | (new) | **Hobo** | Sleep in dumpsters. Owner's name; unlocked by searching bins. |
| `bosstap` | (new) | **Boss channel** | You listen in on the boss, who alone calls speedhunts. |
| `speedhack` | (new) | **Speed hacker** | A random hack every time a hunter spots you. Owner's name. |

## Implants (was skills)

| Id | Was | Now | Why |
|---|---|---|---|
| `face` | Forgettable face | **Face-blur mesh** | Hunters notice you from less far. |
| `cool` | Cool head | **Cortex coolant** | Suspicion fades faster. |
| `crowd` | Crowd surfer | **Crowd sync** | Crowd cover reaches further. |
| `lungs` | Strong legs | **Myomer legs** | Synthetic muscle: more speed. |
| `camel` | Camel | **Hydro-recycler** | Thirst and hunger drain slower. |
| `slip` | Slippery | **Slick skin** | A grab takes longer. |
| `wind` | Second wind | **Adrenal pump** | More breath for sprinting. |
| `charm` | Easy charm | **Pheromone gland** | Chats land more often (a drug-gland). |
| `gossip` | Good listener | **Audio tap** | Hears more shard rumours. |
| `quick` | Quick change | **Mood mimic** | Odd behaviour is forgotten sooner. |
| `luck` | Lucky charm | **Fortune chip** | +Luck. |
| `noise` | Signal noise | **Static emitter** | Pings come later. |
| `scav` | Scavenger | **Scrap sniffer** | Bins come up empty less often. |
| `hands` | Fast hands | **Wired fingers** | Faster jack-ins and lifts. |
