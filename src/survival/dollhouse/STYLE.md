# Dollhouse: the art guide

Cyberpunk meets The Sims. A warm dollhouse full of small lives, standing in a wet neon city. **Charming first, gritty second.**

The look is a trial behind a switch, **off by default**. Turn it on in the web app with `?look=dollhouse`, or with `localStorage.stc_look = 'dollhouse'`. Rules, walkable cells, hit shapes, sight and roof heights are the same in both looks.

## 1. Rules that win every argument

1. **Play reads first.** You, hunters, doors, hiding places and roads out must read at phone size in under a second. If a detail competes with them, the detail goes.
2. **Warm means "people live here", neon means "the city wants something".** Never swap them.
3. **Chunky, soft, a bit worn.** Every hard edge has a bevel. Every object has one small story (a coffee left on the bench, a sleeve stuck in the clothes bank).
4. **People set the scale.** A person is 0.55 of a cell. Doors, windows, seats and phones are sized to them, not to the old half-size storeys.

## 2. Palette and roles

| Role | Hex | Where |
|---|---|---|
| Ink, plum, plum mid, plum light | `#1f1830` `#33284a` `#4c3f68` `#766a96` | Metal, roofs, tyres, frames. Replaces every pure black and grey |
| Steel, steel light | `#8d8aa6` `#c3c1d6` | Machines, steps, castors |
| Cream, cream shade | `#f4e3c8` `#d9bd98` | Trims, cornices, crockery |
| Wood light, wood, wood dark | `#dba062` `#b9783f` `#6e4229` | What hands touch |
| Clay | `#c9583c` | Pots, booths, seats |
| Teal light, teal, teal dark | `#37a69c` `#1f7f80` `#145258` | Joinery, the café |
| Leaf (3) | `#86c65f` `#4f9f55` `#2c6b48` | Plants, the clothes bank |
| Bulb, room | `#ffd08a` `#ff9f45` | Lamps, lit rooms |
| Neon: magenta, cyan, amber, mint | `#ff2bd6` `#2ee6ff` `#ffc847` `#4fe3a0` | Signs, screens, status lights (`neon.ts`) |
| Danger | `#ff3b5c` | **Hunters and warnings only** |
| Asphalt, paver, warm paver, kerb | `#474459` `#9a8da0` `#bca499` `#c6bac6` | Ground. Warm pavers only beside a shop |

House walls keep their district's colour, pulled 42 % toward dusty plaster, so neighbours stay one family and the signs do the shouting.

## 3. Light

| | Day | Night |
|---|---|---|
| Key | Warm sun from the upper left, long soft shadows | Lamps: warm pools on wet stone |
| Fill | Violet sky, light bounced off the paving | Blue-violet, never black |
| Accents | Cyan and amber in small trims | Rooms glow amber, neon switches on between 19:00 and 21:00 |
| Rim on people | Thin and pale | Stronger, coloured by role: own colour for you, danger red for hunters, warm for citizens |

## 4. Shape and bevel

- Build only from the kit in `clay.ts`: block, turned form, ball, tube, slab, panel. No bare primitives.
- Bevel 8 to 20 thousandths of a cell; bigger for softer materials. Faces keep flat normals and the bevel carries the turn, so a few triangles read as rounded.
- The top edge is lighter (sun-worn), the foot is darker (baked shade). Both live in the vertex colours. There are no textures on models.
- Silhouette before detail: each object needs one thing that breaks its outline (antenna, awning, plant, handle).

## 5. Proportions

| Thing | Size |
|---|---|
| Person | 0.55 cell tall, with a big head, hands and shoes so moods and steps read small |
| Door | 0.44 to 0.50 |
| Seat, table, counter | 0.13 to 0.15, 0.20 to 0.25, 0.22 |
| Lamp head | 0.90 (the light the renderer already uses) |
| Parasol | Starts at 0.55, so heads show under it |
| House floor | About 0.6 (today's storeys, grouped in twos) |
| Van | 0.74 long: short, tall, loaf-shaped |

## 6. Materials

| Material | Recipe |
|---|---|
| Painted metal | bevel .014, light edge 30 %, foot 72 %, sheen .2 |
| Wood | bevel .010, light edge 28 %, planks alternate three browns |
| Plaster | flat, foot 76 %, cream quoins and cornice |
| Glass | dark blue or lit amber gradient, one diagonal streak, sheen .8 to 1 |
| Cloth | no sheen, big soft folds, cuffs in the trim colour |
| Neon tube | .013 thick, pale by day, own colour at night, always on a dark board |

## 7. Neon budget

- At most one sign per wall and three per block (the existing caps in `dressing.ts`).
- A sign is one icon in one colour plus a thin frame in a second. No letters, no bars of random glow.
- Glow never covers a face, a door or a hunter.
- Danger red never appears on scenery bigger than an antenna light.

## 8. Cutaways

When a roof lifts, back walls stand tall (0.38), front walls are knee-high (0.10), as in a dollhouse. The room lights itself, so it stays warm at night.

## 9. Never

Pure black or grey. Unbevelled boxes. Danger red as decoration. Glow on everything. Noise textures. Readable brand names. Shapes, icons or characters taken from another game.

## 10. Asset manifest

| Asset | Code | Triangles | Notes |
|---|---|---|---|
| Hacker (hero) | `people.ts` `hackerMesh` | 8,932 | 15 bones, every pose of today's figure |
| Corp hunter | `people.ts` `hunterMesh` | 6,300 | Kit colours tint per hunter |
| Citizen | `people.ts` `citizenMesh` | 6,840 | Skin, hair and clothes tint per person |
| Delivery van | `van.ts` | 2,814 | Driving and parked |
| Café outside and inside | `town.ts` `front`, `interior` | in the district mesh | Works for doors facing south or east |
| Houses, other shop fronts, roofs | `town.ts` `building` | in the district mesh | Neighbours, so the corner holds together |
| Dumpster and lid, bench, lamp, phone booth, clothes bank, parasol table, fountain, planter, crates | `props.ts` | in the district mesh | Same footprint as before |
| Neon signs (7 icons, 2 mounts) | `signs.ts` | in the district mesh | Placed by `dressing.ts` |
| Street, pavement, kerbstones | `ground.ts`, `town.ts` `street` | ground texture plus kerbs | |

Everything is original work drawn in code. No files, fonts, generators or third-party models.

## 11. Research: what was taken, and what was left

Principles only. No design, icon or character was copied.

| Source | Taken |
|---|---|
| [The Sims 4: Character Art and gamescom](https://www.theaveragegamer.com/?p=20217) (2013) | "Stylised realism": simplify the shape, push colour, light and mood, tell a small story |
| [Sims 4 Paranormal Stuff dev blog, part 2](https://forums.ea.com/discussions/the-sims-4-general-discussion-en/paranormal-stuff-pack-dev-blog-part-2/1247455) | Break any theme down and pass it through one simplified lens, so a new style still belongs |
| [80.lv: mixing cosiness with cyberpunk vibes](https://80.lv/articles/how-to-design-an-environment-mixing-coziness-with-cyberpunk-vibes) | Many small warm lamps, bounced fill, no pitch black, props that tell who lives there |
| [80.lv: top 3D cyberpunk scenes](https://80.lv/articles/80-level-3d-metasites-digest-top-3d-cyberpunk-metasites) | One warm diner makes a cold wet street colder |
| [Polycount: face-weighted normals on bevelled props](https://polycount.com/discussion/comment/2622952/) | Bevel plus flat face normals instead of baked normal maps |

## 12. Choices made without asking

| Question | Choice | Why |
|---|---|---|
| Sprites, models or a generator? | 3D models written in code | The renderer is already 3D; no keys, no downloads, tints and poses stay free |
| One café or the whole corner? | The whole corner, simple houses included | One new café among old boxes can't be judged |
| Do shop icons above doors stay? | Yes, except the café's, which is a real sign now | Players read shops by them |
| Phones that count triangles? | Faces the fixed camera never sees are dropped, and off-screen tiles are not drawn | Half the vertices, nothing visible lost |
