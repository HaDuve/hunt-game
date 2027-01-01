# Dollhouse: the art guide

Cyberpunk meets The Sims. A warm dollhouse full of small lives, standing in a wet neon city. **Charming first, gritty second.**

This is the game's look, **on by default** wherever the device can draw it. The classic look stays one switch away: Settings, "New look" (web and apps), or `?look=classic` in the web app; whoever set the switch keeps their choice. Rules, walkable cells, hit shapes, sight and roof heights are the same in both looks.

## 1. Rules that win every argument

1. **Play reads first.** You, hunters, doors, hiding places and roads out must read at phone size in under a second. If a detail competes with them, the detail goes.
2. **Warm means "people live here", neon means "the city wants something".** Never swap them.
3. **Chunky, soft, a bit worn.** Every hard edge has a bevel. Every object has one small story (a coffee left on the bench, a sleeve stuck in the clothes bank).
4. **People set the scale.** A person is 0.55 of a cell. Doors, windows, seats and phones are sized to them, not to the old half-size storeys.

## 2. Palette and roles

This table is the **city's** (`PAL`, `NEON`): walls, rooms, props, neon signs. Everything the interface draws, and everything it draws into the street (tags, bubbles, rings, pins, icons), wears the **brand's** colours instead: `src/survival/brand.ts`, sections 16 to 20 and `docs/brand/README.md`.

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
| Ping | `#eef4ff` | Every ping on the street, on anyone: circle, hologram, pin. Never on a person or a hunter. The city map shows other hackers' only, as thin dashed rings in their own colour |
| Asphalt, paver, warm paver, kerb | `#37344a` `#a497a9` `#c4ab9e` `#c6bac6` | Ground. Warm pavers only beside a shop |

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
| Person | 0.55 cell tall, grown-up proportions; hats, hair and packs carry the outline. Eye line at 1.606 m, a low brow, hats pulled down to it |
| Door | 0.50 to 0.55 |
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
- Danger red never appears on scenery bigger than an antenna light. Every hunter wears it: visor, chest chevron, shoulder slash, ring on the ground.
- Two things that are the hunters' own wear it too, so you read them from a roof away: their HQ (one line round the crown, the eye over the door and on the car's parking spot, thin lines inside) and their car (the bar on the roof, the line along the sides). Nothing else in the city does.
- Violet and cyan clothes are the hero's. Citizens' scarves, caps and bags are warm, and their clothes are toned down, so you and the hunters stay the brightest people in the street.
- Doors you can use are clay red in a lit amber frame. Doors you can't are dark and unlit.

## 8. Cutaways

When a roof lifts, back walls stand tall (0.38), front walls are knee-high (0.10), as in a dollhouse. The room lights itself, so it stays warm at night.

A block that sinks out of the way keeps a cream rim, roof seams and one flat fitting, like the lid of a toy house.

You show through whatever stands in front, in slightly dimmed colours with a lit outline. Nobody else does, except hunters a hack shows you: a house before a hunter you see goes down instead. A closed place comes down with its roof on, so nobody sees in. In an outfit you keep your own head: only the clothes change. Lamps and parasols thin out while anyone stands behind them.

## 9. Never

Pure black or grey. Unbevelled boxes. Danger red as decoration. Glow on everything. Noise textures. Readable brand names. Shapes, icons or characters taken from another game.

## 10. Asset manifest

| Asset | Code | Triangles | Notes |
|---|---|---|---|
| Hackers, nine of them | `crew.ts` | 6,300 to 11,200 (phone set 5,300 to 7,900) | A scanned body each, dyed, with their own gear on top; 20 bones, every pose of the classic figure |
| Corp hunters | `corps.ts` `CORPS` | 13,000 to 15,900 (phone set 9,700 to 11,200) | Four hats and packs, kit colours tint per hunter |
| Citizens, twelve trades | `crowd.ts` `CROWD` | 4,300 to 7,000 (phone set 4,100 to 6,000) | A woman and a man each. Skin, hair, clothes, height and build vary per person |
| Staff, twelve uniforms | `staff.ts` `STAFF` | 4,700 to 6,900 (phone set 4,400 to 5,900) | A woman and a man each, a lit name badge, the tool of the trade in hand |
| Delivery van | `van.ts` | 3,334 | Driving and parked |
| Hunters' car | `corpCar.ts` | 2,706 (phone set 1,761) | Black, square and higher than the rest; bars on the back window, where a prisoner sits. The driver is never drawn |
| Hunters' HQ | `hq.ts` (`town.ts` `hq`) | in the district mesh; the tapes one small mesh | One a run. Dark fins and glass, helipad, mast; inside a hall, the operator's screens, archive, cells, canteen. All of it opens when you go in |
| Operator | `../cast.ts` `desk` | as a corp hunter | Black plates, no helmet, at the screens or on a round |
| Café outside and inside | `town.ts` `front`, `interior` | in the district mesh | Works for doors facing south or east |
| Houses, other shop fronts, roofs | `town.ts` `building` | in the district mesh | Neighbours, so the corner holds together |
| Dumpster and lid, bench, lamp, clothes bank, parasol table, fountain, planter, crates | `props.ts` | in the district mesh | Same footprint as before; what people sit on is in `../props.ts` and `../places.ts`, so a seat and whoever is on it can't drift apart (`../seat.ts`) |
| Phone booth | `props.ts` `booth`, `boothDoor`, `boothReceiver` | district mesh; doors and receivers one small mesh | Tall enough to stand in; the door faces the camera's left and swings out (booth.ts) |
| Rooftop life: solar panels, washing line, deck chair, string lights, duct and dish, drone pad, water tank, café hologram | `town.ts` | in the district mesh | One per roof |
| Neon signs (7 icons, 2 mounts) | `signs.ts` | in the district mesh | Placed by `dressing.ts` |
| Street, pavement, kerbstones | `ground.ts`, `town.ts` `street` | ground texture plus kerbs | |

Everything is original work drawn in code, with one exception: the people's bodies, clothes and faces in `folk/` are made from Microsoft Rocketbox avatars (MIT; notice in `LICENSE-Rocketbox.md`, which ships with the code). Everything they wear or carry on top is drawn in code. No fonts, generators or other third-party models.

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

## 13. Where it stands

Six rounds, each scored by a fresh reviewer who saw only the pictures and this guide. 8 means "would ship it in a good commercial indie game".

| Round | Cohesion | Silhouette | Colour | Craft | Cyberpunk meets Sims | Readability | Average |
|---|---|---|---|---|---|---|---|
| 1 | 7 | 6.5 | 7 | 6.5 | 7 | 5.5 | 6.6 |
| 2 | 7 | 7.5 | 7.5 | 7 | 7.5 | 6.5 | 7.2 |
| 3 | 8 | 7 | 7.5 | 7 | 7.5 | 7 | 7.3 |
| 4 | 8 | 7.5 | 8 | 7.5 | 7.5 | 7 | 7.6 |
| 5 | 8 | 8 | 8 | 7.5 | 8 | 7.5 | 7.8 |
| 6 (final) | 8 | 7.5 | 8 | 7.5 | 8 | 7.5 | 7.8 |

The target was 8 everywhere. Silhouette, craft and readability stopped at 7.5. After round 6 four small fixes went in without a new score: more night light on people, a smaller cap, a darker roof duct, a simpler cat sign.

This was the trial's one corner. For the whole city see the section "City" at the end. Still open then: large plazas are sparse, citizens need idle poses and more builds, lamps can stand in front of hiding places, wires cross open squares, hair is still a little plastic.

## 14. Frame cost

Same scene, phone size (390 x 844 at 2x), one street corner. No graphics chip was available, so whole-frame time comes from a software renderer: read it as a ratio, not as milliseconds on a phone.

| | Today, day | Dollhouse, day | Today, night | Dollhouse, night |
|---|---|---|---|---|
| Draw calls | 24 | 39 | 29 | 44 |
| Triangles drawn | 61,122 | 288,403 | 70,148 | 297,429 |
| Script time per frame, drawing left out (ms, median, two runs) | 0.7 to 0.8 | 0.3 to 0.4 | 0.7 | 0.6 |
| Whole frame in software (ms, median, two runs) | 277 to 322 | 355 to 460 | 388 to 400 | 472 to 605 |

Not tested on a real phone. People need float textures read in the vertex shader, which has to be checked on native iOS and Android first.

## 15. What a full rollout takes

Built since: vehicles, greenery, rooms, every shop kind, all 12 districts, characters, title scene, portraits, a lower-detail set for phones and the setting. On for everyone since decision 197. What is left:

| Step | Size |
|---|---|
| Run it on one real iPhone and one mid-range Android | small, do first |

## 16. Icons

`iconArt.ts` holds every icon as flat layers on a 24-unit grid. `<Icon>`, `<IconG>` and `<IconText>` in the UI and `drawGlyph` in the world draw it by themselves when the look is on, so call sites never change. Names are the ones in `../icons.ts`; `VERB_ART` is the one table for what each action shows.

| Rule | How |
|---|---|
| A cut-out, not a line drawing | `clay` body: ink edge 2, corners rounded 1.2, two flat tones, no gradient |
| One object, one idea | Three to six layers. It has to read at 16 px; whatever doesn't, goes |
| Same palette, same roles | The brand's (`UI`): bone, red, teal, lamp gold, with violet and rain blue between them. Bodies stay light enough for a dark panel |
| Danger red | Hunters, alarms and an angry face only. Other reds are clay |
| Moods | One face each, told apart by colour and expression: teal likes you, sand neutral, amber suspicious, red hostile, pink loyal, violet tired |
| Simple signs (chevron, check, plus, star, play…) | One chunky shape in the caller's colour (`TONE`) |
| State | Muted fades a little, faint fades a lot, danger adds a red rim, dark ink on a bright button gets the one-colour glyph |
| Never | Letters, gradients across a face, detail thinner than 1 unit, a system emoji |

Adding one: draw it in `ICON_ART`, map its emoji in `EMOJI_ART` if it has one, and run `icons.test.ts` (it checks the grid, the coverage of every hack, mod and implant, and that menus and the progress ring agree).

Scores by a fresh reviewer who saw only the pictures (8 = would ship). Eight more icons were redrawn after round 2 without a new score.

| Round | Cohesion | Silhouette | Colour | Craft | Cyberpunk meets Sims | Small sizes |
|---|---|---|---|---|---|---|
| 1 | 8.5 | 7.5 | 8 | 7.5 | 7.5 | 7 |
| 2 | 8.5 | 8 | 8 | 8 | 7.5 | 7.5 |

Cost: 0.08 ms to paint one clay icon in the world against 0.01 ms for a line glyph (software canvas), so ten mood badges add about 0.7 ms a frame.

## 17. Bubbles and labels

Code: `bubbles.ts`. The renderer says what floats over whom; that file stacks, places and draws it.

| Thing | Look | Says |
|---|---|---|
| Speech | Cream card, plum ink, fat bent tail | The foot and tail are the speaker's colour: bone for passers-by, teal for a contact, violet for the fixer, hood colour for hackers, danger red for hunters |
| Radio | Ink handset, red edge, cut corners, mono words, antenna with a blinking lamp, jagged stem | Only hunters. The flash at the top of the screen is the same handset |
| Name | Flat tag: one colour, dark foot | Ink is white or plum, whichever reads on that colour |
| Mood, sign | Enamel pin: cream face, coloured rim, a point down | Teal friendly, violet loyal, amber wary or worn, clay angry, cream neutral |
| Time running out | Dial: dark face, lit ring | Teal is yours, amber then red is a local calling you in |
| Off-screen | A drop of colour that points the way | Never on top of another one |
| Talk meters | Shallow dark wells, never raised | Readouts, not keys |

1. **Interface size, not camera size.** A tag is 10.5 px and a line 12.5 px of the interface at any zoom; only the Interface size setting grows them.
2. **Nothing covers what it talks about.** Order over a head: pin, name, bubble. A bubble moves up or aside for names, other bubbles, arrows, you and hunters, and stays on screen.
3. **Words wrap, they are never squeezed.** Up to three lines.
4. **Tails go under tags, tags under cards.**
5. No blur and no gradients here: these are drawn every frame, on phones too.

## 18. Menus and full screens

Title, save slots, settings, leaderboard, loadout, deploy map, city map, level-up, debrief, spoils, finale, intro frame. Tokens in `mobile/src/ui/theme.ts` switch by themselves; `DOLL` is only for shape and layout.

A flat thriller poster (decision 367): four colours, hard edges, no glow, no gradient, no bevel. The classic look shares the colours and keeps its own shapes.

| Piece | Rule |
|---|---|
| Surfaces | Flat ink or plum without an outline (`panel`, `card`, `slab`, `keycap`). Corners 2, 4 or 6, never a pill round a panel. Opaque: a backdrop never shows through behind text. Raised means a hard lip underneath, never a soft shadow |
| Colours, one job each | **Red**: the one thing to press, and hunters. **Bone**: words, and what you picked. **Teal**: you, safe, done. **Light teal**: shards and technology. **Gold**: a prize, or running out. **Violet**: epic and the fixer |
| Outlines | They mean something: bone (`T.pick`) is picked, red is danger, a dashed line is an empty place. Nothing at rest has one |
| Signs | One colour on keys, panels and rows (`mono`). Painted signs are for things: a hack, a mod, food |
| Words | One heading per group, no small heading over it. Say it in words ("9 runs · 6/12 districts"), not in dots, medals or file numbers |
| Motion | Arrives and stops (`EASE_OUT`). No overshoot, no flicker, no glitch |
| Main button | One red key per screen (`T.act`), poster capitals in ink, always the lowest thing on it |
| Results | A quiet ink column behind the stack |
| Backdrops | `DollScene`, the poster's city cut from paper: `street` dark red for results and saves, `room` teal for the loadout (your side), `office` red for the hunters. Roofs, two searchlights, a few lit windows, rain. Nothing of ours has a gradient, except the soft light behind the title |
| Frames | A bone border round maps, camera pictures and the news (`FRAME`). Portraits stand on one flat colour: hunters on red, everybody else on teal. A face that still loads is that colour, breathing |
| Type | Anton capitals, the logo's letters, for titles and main buttons (`type.display`); the system face for names, other buttons, sentences and numbers; mono capitals only for readouts. Nothing under 11 pt except the city map's signs. Small red print uses `dangerSoft` |
| City map | A board game: painted districts, bone street signs. Paints are mixed in `mapInk.ts`, never in the drawing |
| Width | One 400 pt column. The loadout widens to 636 from 1200 pt so nothing scrolls; settings and the guide stand in two columns from 820 pt |
| Readable | `mobile/test/brandUi.test.ts` measures every pair of word and ground: 4.5 to 1, red marks 3 to 1 |

Pictures of every screen: `mobile/test/e2e/menus.cjs`.

## 19. HUD

The bars, dock, choice sheet, thumb controls, log, hack hand, tips and hover cards. Parts live in `mobile/src/ui/hudLook.tsx`, on top of the shared surfaces and keys in `theme.ts` and `kit.tsx`.

| Rule | How |
|---|---|
| One console, not three strips | Clock and place, needs, and level share one ink plate; the city never shows between rows. From 900 points wide it is two corner plates, tools bottom right, and the top middle is city |
| Three depths, one meaning each | Raised key: press it. Sunk well: read it, or it is locked. Flat plate: neither |
| Bone for hands | The parts you hold (speed switch, stick cap) are bone. Stars, shards and ping sit on a dark board and light up only when something is on |
| One thing leads | The ring round a need's icon is how much is left, in its colour (teal, amber, red); its bar opens at 55 or less. Empty: steady danger red with the time left in ink, only its edge pulses. Stars show once there is one |
| Your outfit badge says whether you are hidden | The ring: red known, cream nothing to act, amber you could act here, teal while you do. The largest mark on the console |
| The implants of this run stand at the end of the needs' row | Small sockets, the rarest first, edge lit for a one-of-a-kind or a full rank. They take what room the needs leave: they close up, then the plain ones become a count. A tap lists them all |
| Teal is safe, bone is yours | Level and XP are bone. Text on danger red is ink, never white |
| A tap on the console names every sign | One card, fed by `readouts.ts`; the log opens the same one |
| A filled sign means "now" | Lit stars, a ping landing, an outfit the hunters know. A key that is merely ready gets a coloured edge |
| Fits at 200 % and in German | Below 350 points wide the sun icon goes and the board tightens; long district names step down in size and are never cut |
| Free places in the thumb menu show as empty sockets; up to six choices take two wide columns, up to four also grow taller, so words fit | The box never changes size, so it should not look unfinished |

## 20. Effects

Hacks, signals, weather and the big moments. Street effects are things in the 3D scene (`marks.ts` draws them, `toys.ts` holds the models, `hacks.ts` and `signals.ts` say what goes where); the interface's are in `mobile/src/ui/dollhouseFx.tsx`, the camera's in `shots.ts`.

| Rule | How |
|---|---|
| An effect is an object, not a filter | Prefer a clay toy (coin, cage, pin, crate) or enamel paint on the ground. Loose light is only for what is light: lamps, sparks, the flashlight |
| Every running hack is told apart by its shape | One toy or motion per hack. Toys float in fixed places round you (`HOLD` in `hacks.ts`); a second hack takes the next free one, so they never overlap. Colour comes second: it must still read in greyscale |
| Paint lies on the street | Ground marks go under people and dim behind walls. Nothing is drawn over a face |
| Ink edge, one bevel, one light | Every mark has an ink edge and is lit from the upper left, like the props. Toys are about as wide as your shoulders, so they read on a phone |
| Your marker is ours | A turned clay arrow with a cream collar, never a crystal. Teal: safe, amber: watched, red: hunted |
| Red means a hunter knows something | The ping, a chase, a hunter's sign, a speedhunt's barriers and its row on the console (red until you know it is after somebody else). A hack may use its own red only on its toy, never on a ring in the street |
| People who are not there are projections | Decoy, ping suspect, traced hunters: one colour, scan lines, no shadow |
| Air is made of balls | Smoke, steam and dust are solid billows that swell and shrink. Rain is fat drops. The front of a cloud stays see-through so you find yourself |
| Big moments are signs and toys | Poster letters with an ink edge, flat plates, paper confetti, the poster's two searchlights for a level and a prize. Reduced motion keeps the sign and drops the throw |
| Cheap | Everything is instanced: a handful of draws in all, none while nothing runs |

Scores by a fresh reviewer each round who saw only still pictures (8 = would ship). It stops short of 8: the reviewer still wants the blackout to switch lights off instead of dimming, smoke that covers you more, and denser GPS arrows.

| Round | Cohesion | Silhouette | Colour | Craft | Cyberpunk meets Sims | Readability | Average |
|---|---|---|---|---|---|---|---|
| 1 | 7 | 6 | 7 | 6.5 | 7 | 6 | 6.6 |
| 2 | 7.5 | 7 | 7.5 | 7 | 8 | 6.5 | 7.25 |
| 3 | 7.5 | 7 | 7.5 | 7 | 7.5 | 7 | 7.25 |
| 4 | 7.5 | 7.5 | 7.5 | 7 | 7.5 | 7 | 7.3 |
| 5 | 8 | 7.5 | 7.5 | 7 | 8 | 7.5 | 7.6 |
| 6 | 7.5 | 7.5 | 7.5 | 7.5 | 8 | 7 | 7.5 |

Cost at 390 × 844 @2x against the look before this section: 5 more draw calls and 0.3 % more triangles in a quiet street, 20 more draws and 2 % with seven hacks on, 6 to 9 % more time per frame in a software renderer. Not measured on a phone.

## 21. City

Everything outdoors beyond the first corner, the rooms, and the crew's hideout.

| Rule | How | Code |
|---|---|---|
| A district is a recipe, not a new kit | Walls, roofs, trim, wood, leaves, paving, sign icons, window shape, roof shapes and one landmark. A district adds rows, never new building code | `districts.ts`, `landmarks.ts` |
| One landmark each, seen first | It stands on the district's peak and is the only thing that tall there | `landmarks.ts` |
| Roofs you can walk stay flat and clear | Shape goes to the two back edges (`crest`), the back corner (`hut`, `spike`) and the skirt over the wall (`eave`). Only roofs nobody can reach get gables, domes, glass | `rooftops.ts` |
| The other city shows through | About one house in eight is clad dark with a neon figure, six patterns | `facade.ts` `club` |
| A sunken block is a lid, not a hole | Its roof's colour, dusty, with a painted border and one flat fitting | `town.ts` `cap` |
| Rides are amber | Cables glow at night; nothing else in the street is a long amber line | `render3d.ts` `roofGear` |
| A crown is one mass | Balls pushed into each other are lit as one round shape (`melt`) | `nature.ts` |
| The district is a toy on a table | A wooden tray with brass corners on a cutting mat | `town.ts` `base`, `fx3d.ts` |
| Rooms show who lives there | Furnished by kind. The house you sleep in opens fully | `rooms.ts` |
| Vehicles share one body language | Same footprint, speed and seats as before | `vehicles.ts` |

**Phones** draw a lighter set: `Opts3D.detail` 0.62 cuts round shapes coarser and drops small bevels; people get the same cut. **A device that can't read float textures in the vertex shader** never sees the switch: `canDollhouse()` draws one test pixel and checks it.

**Changing the switch** changes the city at once. Menus take their colours when the app loads, so they follow at the next start (`mobile/index.ts`).

Six rounds, scored by fresh reviewers who saw only pictures and this guide:

| Round | Cohesion | Silhouette | Colour | Craft | Cyberpunk meets Sims | Readability | Average |
|---|---|---|---|---|---|---|---|
| 1 | 8 | 7 | 7.5 | 7.5 | 7.5 | 7 | 7.4 |
| 2 | 8 | 7.5 | 8 | 7.5 | 7.5 | 7 | 7.6 |
| 3 | 8.5 | 7.5 | 8 | 7.5 | 8 | 7.5 | 7.8 |
| 4 | 8.5 | 7.5 | 8 | 7.5 | 8 | 7.5 | 7.8 |
| 5 | 8.5 | 7.5 | 8 | 7.5 | 8 | 7.5 | 7.8 |
| 6 (final) | 8.5 | 7.5 | 8 | 7.5 | 8 | 7.5 | 7.8 |

The target was 8 everywhere. Silhouette, craft and readability stopped at 7.5. Still open: low districts repeat the same flat box between landmarks, warm shop floors swallow warm-dressed citizens on a phone, big squares are plain, a fence stays tall beside a sunken block, a faded tree shows its inner balls.

Cost per frame, whole district in view, no graphics chip available (counts, not milliseconds):

| | Trial look on `main` | City |
|---|---|---|
| Desktop, 1100 x 760, 12 districts: draw calls | 39 to 49 | 42 to 53 |
| Desktop: triangles | 273k to 386k | 324k to 479k |
| Phone set, 390 x 844: draw calls | | 26 to 30 |
| Phone set: triangles (full set on the same view: 238k to 254k) | | 174k to 200k |

## 22. Comic chrome

People are drawn like a street comic with chrome in it, and the city carries a light touch of the same hand (owner's choice, Dec 2026).

| Rule | How | Code |
|---|---|---|
| People: three flat tones, hatching in the shade, a thin contour | The contour is a dark shell a hair wider than the body. Thin on purpose: a thick one reads as a sticker | `comic.ts` |
| Chrome is painted, not mirrored | Hard bands of sky, horizon and ground on implants, visors, buckles | `comic.ts` |
| People are real people | Scanned bodies on the game's bones, cut to 3,500 to 6,200 triangles, their photos smoothed into paint. A mask says what is skin, hair or cloth, so each wearer brings their own colours | `folk.ts`, `folk/`, `scripts/folk` |
| Gear sits on the body | Straps, plates, visors and hats are placed by rays shot at the real body, so one design fits everyone. Hair lies flat under a hat | `fit.ts`, `wear.ts` |
| Whoever runs a place looks like it | Each kind of work has a uniform nobody else wears, readable from across the street by its outline and colour, not by a label | `staff.ts`, `Appearance.work` |
| A person is fetched when needed | Web: a file of about 100 KB each, all of them while the menus are up. Phones: in the app, pictures at half size. A stand-in of the same kind of person shows until then | `folk.ts` `gather`, `gl3d.ts` |
| City: thin plum ink where two surfaces meet, sunlight in soft steps | Each surface writes its facing and depth into the scene's alpha; the last pass draws a line where neighbours differ. Fine detail fades out before it turns to noise. Anything see-through on the ground (shadows, rings) must leave that alpha alone (`blendSrcAlpha` zero, `blendDstAlpha` one), or it gets lines of its own | `render3d.ts` `vInk`, `post3d.ts` `ink` |
| No ink on people, smoke, dust, neon or paint on the street | They leave the alpha alone. Without 3D effects there are no lines | `fx3d.ts`, `marks.ts` |

Pieces: `sculpt.ts` is the kit (lofts, straps), `fit.ts` puts it on a body, `wear.ts` the wardrobe, `crew.ts`, `corps.ts`, `crowd.ts` and `staff.ts` what each wears, `casting.ts` who plays whom. Not measured on a real phone.

To add or change a person: `scripts/folk/people.json` says which avatar and what counts as cloth; `extract.py` reads the avatar (needs Blender's `bpy`), `bake.py` writes `folk/<name>.ts` and the index. Bare arms need `"bare": ["hand", "neck", "arm"]`, or they keep the tone they were scanned in; `arms.py` lists who that is true for and mends a baked file without the avatar.

## 23. Laundry

One bag model for the hand and for the laundromat's floor (`toys.ts` `laundry`, 2,868 triangles; placed by `signals.ts` `laundryBag` and `actProp`).

| Rule | Why |
|---|---|
| The whole sack is in its owner's colour: clay, teal, amber, leaf or rose | Warm means people live here. Violet, cyan and magenta stay the hero's and the city's |
| Wide lumpy foot, tied neck, wavy ruffle | Those three say "laundry sack" at phone size |
| No loop strap and no arch in the outline | The first version had a loop, a pale body and a sock standing off the other side: in the street it read as a teapot |
| Cream for the cord, the patch and the sock, with clay stripes | One small story: a sock that did not make it in |
| 0.5 in the hand, 0.62 on the floor; the ink line is 0.0045 of a cell, as round people | Owner: "a bit too big and definitely have too much black border". The fat line (0.0125) is for marks and effects that float over the city |
| One bag per laundromat, none in the street | Owner. A thing you can use stands alone, where you look for it |
| A washing line (`washing.ts`) hangs on a bare wall: two wooden brackets, a cream line, at night a shirt in one of the bags' colours, a towel, trousers and socks | The line is there by day too, empty, so you know where to come back at night. The pieces have clear outlines: at phone size a row of shirts reads as bunting |

The room: a wire cart with shirts on its rail, a folded stack and a box of powder on the bench, a neon washer in amber and cyan on the wall. The cart stands in the front corner, out of the way people walk. The clothes container lost the sack beside it and the sleeve in its hatch (owner: "remove this tube hanging out of the container"): nothing is left in the street, and at play size the sleeve read as a pipe. The icon (`iconArt.ts` `laundry`) is the same sack in clay with a cream cord and patch.

| Source | Taken (principles only) |
|---|---|
| [Staples: laundry bags](https://www.staples.com/buy/durable-laundry-bags-0aoz00a), [eBay: laundry bags](https://www.ebay.com/b/Bra-Ball/43516/bn_7023271286) | Nearly every bag is a kind of drawstring sack, so the tied neck is the sign to draw |
| [Zoro: chrome laundry cart with pole rack](https://www.zoro.com/rb-wire-products-economy-rolling-wire-laundry-cart-with-double-pole-rack-25-bushel-chrome-96cbc58c/i/G508330408) | Wire basket on castors, rail above it, about three times as tall as the basket is deep |
| [Utopia: a full clothes container](https://utopia.de/ratgeber/altkleidercontainer-voll-kleidersack-daneben-stellen-oder-wieder-mitnehmen_928729/) | Bags do not belong beside a container: they go in or go home |
| [Unreal forums: stylized bags pack](https://forums.unrealengine.com/t/goe-realms-studio-stylized-medieval-bags-pack/2745641) | A tied top and few readable folds; 2,000 to 3,000 triangles for a bag |

## 24. The metro ride

`carriage.ts` (decision 277) is a small scene of its own, on its own canvas: `survival/carriage.ts` says who is where, this file draws it with the game's own people, light and camera angle.

- **One red thing.** The inspector has the red contour and the red light on the floor. Nobody else on the train wears a cap or a uniform colour near it (most riders are `GUESTS`), the seats are teal and the adverts quiet.
- **You** carry the mint marker, as in the street. The end of the bench is yours, so nobody hides the space between you and the inspector.
- **The picture closes in** from three carriages to one as the inspector comes. Distance is the message, so it must read with all text hidden.
- **No signs behind the windows:** they sat on people's heads.
- Cost: 23 draw calls, about 185,000 triangles; 134,000 with the phone set.

## 25. The metro's entrance

`metro()` in `kerbside.ts` (decision 285) is a real stairwell: `stairs.ts` holds its shape and who stands how deep, `openGround` cuts the street open over it.

- **Steps first.** They read by their amber edges. The wall beside them is one quiet tile; no pattern, no blue checker, or it wins over the steps.
- **Warm at the bottom.** The street is cool, so the lit passage is where the eye goes, day and night.
- **Nothing in front.** The M stands on a mast behind the house, not at the corner, where its pole hid whoever walked down.
- **Headroom.** People are up to 0.78 cells tall with antennas, and the frame is measured against all nine hackers (`stairs.test.ts`). At the bottom you turn right, behind the wall: straight on you would walk through the back of the house. A house wall behind the entrance has no window or machine on its ground floor, they came through too.
- **Shallow outside, steep inside.** The camera sees a point at depth d only 1.22 d away from the front and right edge. Deeper steps outside would show only the wall.
- **The shot:** 2.4 s down, 1.9 s up, whatever the speed key says. It ends when the house hides you, then a short dark, then the carriage. Reduced motion keeps the shot still.
