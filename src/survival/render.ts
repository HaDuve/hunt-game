// Isometric pseudo-3D renderer for the survival PoC. Draws one district on a canvas:
// ground tiles, extruded buildings, props, animated people, bubbles, fog and night light.
// Original art: flat-shaded boxes and simple vector figures, no sprites.
import { riseK, riseSink } from './follow';
import { ALARM_PANEL, FITS, type Facing, PLACES, type PieceId, type PlaceKind, turn, turnBox } from './places';
import { CITY, District, EDGE, GATES, LOOKS, Look as BlockLook, OUTWARD, Side, onStreetLine, roadAxis } from './city';
import { puddleDepth, underWater } from './puddles';
import { Cell, HQ, HQ_GAP, Pos, SCALE, cellOf, centre, doorFacing, hqSides, openSides, otherHalf, roomAt, roomDoorCell } from './world';
import { HQ_CELLS, HQ_SIZE } from './hq';
import { deskOn, held as heldBy, inHq, spotsOf } from './corp';
import { raysOf, watchRays, wedge } from './watchArea';
import { TAIL, lit, under } from './tail';
import { FLAT, HOST, coming, lightFan, lit as bugLit, sweeping } from './bugHunt';
import { type Zones, heatOf } from './odd';
import { guestPos, guestsOf } from './guests';
import { glassFor } from './glass';
import { SIGHT, easeSight, dimBox, roomBox, sightMap, type RoomBox } from './sight';
import { spotToCell } from './gpsPin';
import { sideOfBox, standOff } from './around';
import { BOOTH, FOOT, TERRACE, terraceAt, fenceLinks as fenceRuns, GATE_POLE, gatePosts, gateRunsNS, hash, HQ_RACK, INTERIOR, isHedge as hedgeAt, junkCell, parkClutter, treesAt, wallJunk } from './props';
import { Appearance, stranger, rngOf } from './meta';
import { SIT_DROP, drive, ease, playing, poseState, type PoseState, N as PN, WU as PWU, WL as PWL, LIFT as PLIFT, DROP as PDROP, SQ as PSQ, LEAN as PLEAN, LIE as PLIE, FX as PFX, FY as PFY, BX as PBX, BY as PBY, HX as PHX, HY as PHY } from './pose';
import { BOOTH_ANIM, boothStep, deskJack, type BoothView } from './booth';
import { SHARD, roundRect, shade } from './paint';
import { Bird, birds, flocksHere } from './pigeons';
import { portraitRim } from './portrait3d';
import { NEON } from './neon';
import { LADDER_BAR, LADDER_NIGHT_GLOW, RUNG, ladderPieces } from './ladder';
import { storiesAt } from './heights';
import { type Backdoor, DOOR, type Film, FILM, backdoorOf, doorOpen, filmFolk, filmMe } from './endfilm';
import { OUT, type OnLadder } from './climb';
import { CABLE_HANG, cableAt, climbAt, roofsOf, storeysAt as roofStoreys, overlook, seesAcross } from './roofs';
import { artOn, drawGlyph, drawLabel, labelWidth, sayParts } from './icons';
import { RadioLook, callsign, radioCrackle, radioLookFor, signalBars } from './radioLook';
import { bagOnYou, besideThem, carrier, swapping } from './bagSwap';
import { COVER, attends } from './cover';
import { talkNow } from './talkNow';
import { Anim, HeadPart, Look, RPS, actingPose, animate, anims, aimAt, faceTo, figure, headParts, headPlacement, partnerFor, partnerPose, pieceSpot, pointing, runnerPose } from './figure';
export { resetAnims, resetPoses } from './figure';
export type { Anim, Look } from './figure';
export { roundRect } from './paint';
import { BARS, type DoorSide, type IntroFrame, type News, type RunFrame } from './story';
/** What the stage needs of a frame: a run opening's (decision 159) or the intro's (decision 162). */
export type StageShot = Pick<IntroFrame, 'cam' | 'alarm' | 'seats' | 'sink'> & Partial<Pick<IntroFrame, 'shards'>> & { news: News | null; id: RunFrame['id'] | IntroFrame['id'] };
import type { Ball, Bld, RecBox, Renderer3D, Scene3D, Sign, VehBox, VehFrame } from './render3d';
import { pingRing } from './catch';
import type { PingMark } from './trail';
import { smokeFx } from './smoke';
import { smokeSprites } from './smoke2d';
import type { TitleScene } from './titleScene';
import { edgeFade, walkerFade, walkerSink } from './transit';
import { type Through, doorway, frontDoors, passing } from './homes';
import type { LightSource } from './night';
import { RIDE, VEH, VEH_PAINT, drawnAt, partCorners, riderOf, vehFade, vehParts, type Vehicle } from './traffic';
import { courierApp, courierSeed, crewAt, stowAt, vanRock } from './stowaway';
import { bagSpots } from './laundry';
import { shelfHere } from './tapes';
import { linesOut, washLines } from './washline';
import { spotWait, shutIn, inRestroom, binSide, BinSide, PEEK, binEdge, peekSees, BODY, shardsNeeded, doorIn, doorLead, bagReady, MOOD_ICON, PING, rivalColour, type Rival, inkOn, blackout, revealing, seesHunter, watchOf, VISION, crowdOutlined, Npc, SimState, exitOpen, grid, hour, huntersHere, mood, moodShown, npcInBed, runnerHidden, CALL, nightK as nightOf, eyesAt, roomIn, roomCell, locked, placeAt, pieceLit, shelterBed, alarmLeft, districtLight, faceOf, torchOn, inBeam, NIGHT, Hunter, inChase, lampAt, gpsGoal, goalIcon, GOAL_LEASH, roofs, sees, traversal, onRoof, roofHeat, huntHere, hunterRuns, runnerRuns, onboardK, FAST_FF, MIN_PER_SEC, breathMax, sprinting, passerBy, guestHere, turnedToYou, type Onboard } from './sim';
import { glide, hhmm, roadsShut, streetPing, threat } from './simCore';
import { searchRadius } from './pursuit';
import { drawHacks, track } from './hackFx';
import { JOKER_FX } from './jokers';
import { t } from './i18n';
import { Job, drain, part, type Steps } from './work';
import { quarter } from './dollhouse/districts';
import { PAL, dollhouse } from './dollhouse/look';
import { kerbs, paintGround } from './dollhouse/ground';
import { BAY, paintBay } from './dollhouse/hq';
import type { Extras, Fowl, Person, Van } from './dollhouse/actors';
import * as float from './dollhouse/bubbles';
import { fmtLeft } from './timeLeft';
import type { Town } from './dollhouse/town';
import { hackToys } from './dollhouse/hacks';
import * as sig from './dollhouse/signals';
import { npcPart } from './street';
import { HOME_BED, homeWay, npcSeat, onSeat, seatStep, settle, yourRest, type Seat, type SeatView } from './seat';
import { METRO_SIGN, stairCell, stairWalk, stairsUnder } from './stairs';
import { drawStreetSign, streetSign } from './streetSign';
import { type FxList, STOREY } from './dollhouse/marks';
import { BED, GUEST_SEAT, yourBed } from './places';
// ---------- render state: everything the renderer remembers, in one place with one reset ----------
const freshState = () => ({
  // Set up by the app (or a test): survives every reset.
  makeLayer: (() => document.createElement('canvas')) as () => Layer,
  R3: null as Renderer3D | null,
  /** Debug only: draw the hunters' plan after they lose you (decision 176's amber line, search circle and gap bar). */
  huntDebug: false,
  /** The red edges of a chase, 0..1, easing in and out. */
  huntA: 0,
  /** Forced wetness (tests and debug, `setWeather`): like huntDebug, a run doesn't undo it. */
  weatherForce: null as number | null,
  // This run: what the app hands over and what eases from frame to frame.
  /** Your hoodie colour this run (decision 131): set by the app when a run loads; the sim never needs it. */
  runnerHood: undefined as string | undefined,
  glows: [] as Glow[],
  /** The GPS goal on the ground (decision 138): a gold pin where it is and, while it waits for you, the street route there
   *  plus, with someone, the one block you may stray from them. The same gold ring marks it in every zoom-out. */
  /** A waypoint you set on the city map (interactability pass, Dec 2026): drawn like a goal when no goal is on your GPS. */
  /** `at`: the exact spot pressed (continuous tile units), null while the route only leads out of this district (arrows, no pin);
   *  `walk`: the street tile the route ends on. */
  pin: null as { at: Pos | null; walk: Pos } | null,
  weatherNow: { wet: 0, rain: 0 },
  fades: new Map<string, { a: number; lastSeen: number; touched: number }>(),
  /** When each person came into view (wall clock ms). Their mood only shows once you've watched them a moment. */
  inViewSince: new Map<string, number>(),
  gpsCache: null as { key: string; at: Pos; path: Pos[] } | null,
  sleepAlpha: 0,
  sleepAt: 0,
  /** Whether a speedhunt's barriers let you through, and since when (wall clock ms). */
  gate: { open: false, at: -1e9 },
  /** How far the lid is up (0..1) and over which edge; eased per frame. One dumpster at a time: yours. */
  /** The way down or up the metro steps you are drawn on. */
  onSteps: null as Onboard | null,
  peekA: { k: 0, side: 0 as BinSide, at: 0 },
  peekAnim: { x: 0, y: 0, phase: 0, face: 1, moving: 0 } as Anim,
  /** The dumpster you're peeking out of this frame (cell, how far its lid is up, over which edge), else null. */
  binOpen: null as { x: number; y: number; k: number; side: BinSide; lift: number; over?: number } | null,
  /** The dumpster you climb into or out of, and the side you do it from. */
  climb: null as { x: number; y: number; side: BinSide } | null,
  /** Which way you turned to the thing you use: kept till your hands are off it. */
  useYaw: undefined as number | undefined,
  /** How far back from it you are drawn (cells), eased. */
  back: { x: 0, y: 0 },
  /** The dumpster you dig in from outside, and the side you stand at. */
  dig: null as { x: number; y: number; side: BinSide } | null,
  /** The blanket of your bed in the shelter: whose bed (cells, district), and how far it is drawn up. */
  blanket: { x: 0, y: 0, d: -1, k: 0 },
  /** How far you are through the restroom's door (0..1). */
  wcK: 0,
  homeK: 0,
  /** Per building cell: current height factor (1 = full, small = walls down), animated. */
  wallF: new Map<string, number>(),
  wallN: new Map<number, number>(),
  // This frame: rebuilt by every draw.
  /** While set, `box` also records what it draws (in cell units and stories) for the 3D renderer. */
  REC: null as RecBox[] | null,
  /** Set each frame: most windows go dark in a blackout (decision 102). */
  blackoutNow: false,
  /** Points (cell units) that buildings must never hide: you, what you tapped, hunters after you. */
  foci: [] as Pos[],
  /** Per focus: how high it stands (storeys, decision 174). Up on a roof only taller buildings in front of you sink. */
  fociZ: [] as number[],
  /** How many of the first foci get your own clearance (you, then your waypoints): a wider cut and the soft sink ahead. */
  heroFoci: 1,
  /** You are up on the roofs: every building stays up. */
  fociUp: false,
  /** Which of them are hunters (Foci). */
  huntFoci: [0, 0] as [number, number],
  frameDt: 16,
  /** The scene `drawStage` last set the houses for. */
  stageClear: undefined as Pos[] | undefined,
  /** This frame's ladders (2D, night): their strokes and the outlines of the buildings drawn in front of them. */
  ladderGlow: [] as { pts: number[]; w: number; hulls: { x: number; y: number }[][] }[],
  beamView: null as View | null,
  // Offscreen layers (made by `makeLayer`) and their keys.
  rimA: null as Layer | null,
  rimB: null as Layer | null,
  /** What the hunters think you look like, drawn once per zoom: your known outfit tinted red, or a dark "?" silhouette while they have no description. */
  ghostCache: null as { key: string; L: Layer; w: number; h: number } | null,
  shadeLayer: null as Layer | null,
  lidLayer: null as Layer | null,
  shadeSig: '',
  atlas: null as Layer | null,
  atlasWho: '',
  atlasAt: 0,
  atlasHeads: [] as HeadEntry[],
  scene3: null as Scene3D | null,
  /** The next district, being made off stage (`prepareDistrict`). */
  next: null as Job<Scene3D> | null,
  /** One that failed to be made ahead of time. */
  unmade: '',
  fogBuf: null as Uint8Array | null,
  /** Light where you can see (sight.ts): what it should be, what shows now (eased), and which tile it was worked out for. */
  sightWant: null as Uint8Array | null, sightBuf: null as Uint8Array | null, sightKey: '', sightRev: 0,
  fogKey: '',
  // Plain data caches.
  styleCache: new Map<string, BldStyle>(),
  /** headParts, remembered per look: the same few dozen looks recur every frame, so nothing is rebuilt per figure per frame. */
  headCache: new Map<string, HeadPart[]>(),
});
type RenderState = ReturnType<typeof freshState>;
const RS: RenderState = freshState();
/** Read-only view of the renderer's memory (tests check what a reset clears). */
export const renderState: Readonly<RenderState> = RS;
const CONFIG: readonly (keyof RenderState)[] = ['makeLayer', 'R3', 'huntDebug', 'weatherForce'];
/** A district looks the same in every run (its key says which one it is), so one that is made stays made. */
const MADE: readonly (keyof RenderState)[] = ['scene3', 'next', 'unmade'];
const RESETS: Record<'run' | 'layer' | '3d', readonly (keyof RenderState)[]> = {
  /** A new run: forget everything but how the app set the renderer up. */
  run: (Object.keys(RS) as (keyof RenderState)[]).filter((k) => !CONFIG.includes(k) && !MADE.includes(k)),
  /** A new layer factory: every layer made by the old one goes. */
  layer: ['rimA', 'rimB', 'ghostCache', 'shadeLayer', 'lidLayer', 'shadeSig', 'atlas', 'atlasWho', 'atlasAt', 'atlasHeads', 'scene3', 'next', 'fogBuf', 'fogKey', 'sightWant', 'sightBuf', 'sightKey'],
  /** A new 3D renderer (or none): the figure atlas, the scene and the wall fades. */
  '3d': ['atlas', 'scene3', 'next', 'unmade', 'wallF', 'wallN'],
};
/** Put part of the renderer's memory back to how it starts: 'run' (a new run), 'layer' (new layer factory), '3d' (renderer switch). */
export function resetRender(scope: 'run' | 'layer' | '3d') {
  const f = freshState();
  for (const k of RESETS[scope]) (RS as Record<keyof RenderState, unknown>)[k] = f[k];
}
/** The decoy's hologram stands still, facing the camera. */
const DECOY_POSE: Anim = { x: 0, y: 0, phase: 0, face: 1, moving: 0 };
const PING_POSE: Anim = { x: 0, y: 0, phase: 0, face: 1, moving: 0 };


/** Camera: `cam` (cell units) is drawn at screen (w/2, cy). `top`/`bottom` are the HUD-free band of the screen. */
export type View = { /** The count before a run: the houses stay as the opening left them, clear of these (cells) and nobody else. The first is you. */ clear?: Pos[] | null; /** The headline or message under the status bar, in the middle: no bubble goes behind it. */ slot?: { w: number; bottom: number } | null; /** The console's corner plates on a wide screen: how far each reaches in, and down (screen points). */ plates?: { w: number; h: number } | null; /** The close camera's dark (decision 216): 0..1 how dark it is out of your sight, and the room you're in, 0..1 lit alone. */ dark?: number; /** How far the light goes (cells): further from a roof. */ far?: number; room?: RoomBox | null; roomK?: number; /** The piece of furniture the pill is on. */ pick?: PieceId | null; /** The pill stands on the backdoor and says what its sign would. */ doorPill?: boolean; /** The title's rainy night street (#62, titleScene.ts): rain, night and hour are forced, the sim clock is not. */ scene?: TitleScene; /** 0..1: the catch's cold grey grade (decision 163). */ caught?: number; w: number; h: number; tw: number; cam: Pos; cy: number; top: number; bottom: number; /** Where the action pill lies over the city (Mark.tsx): speech bubbles go round it. */ pill?: float.Box | null; /** false: no off-screen edge arrows (cover screens). */ marks?: boolean; /** The run is over: only the city and its people are drawn, no play marker, sign, plate or hack effect. */ over?: boolean; /** The hunter who spotted you a moment ago: they turn to you and point. */ spotter?: number | null; /** Time stands still because they did: the red edges wait. */ held?: boolean; /** The ending's film (endfilm.ts): who stands where, and the backdoor. */ film?: Film | null;
  /** The radar view: the screen between these is free, and names and plates stay off (hacking audit, 6). */ wide?: { top: number; bottom: number } | null;
  /** Standing in front of something you can use: which way you keep looking (radians, tiles). */ meYaw?: number;
  /** The setting is on: draw the ground each hunter in sight watches (decision 319). */
  watch?: boolean;
  /** Reduced motion is on: effects fade instead of moving (the smoke bomb's cloud keeps still, decision 175). */ calm?: boolean;
  /** The crew's hideout (decision 159): the world renders the server room set instead of the district. Cells, origin at the spot inside the door. */
  stage?: { ox: number; oz: number; frame: StageShot; /** Which near wall the door frame stands in (story.ts doorSide). */ side?: DoorSide;
    /** `act`: the action clip they play (pose.ts, as in a run), `run`: running, not walking. */
    crew: { name: string; col: string; x: number; z: number; face: 1 | -1; act?: string | null; run?: boolean; moving?: boolean; /** How solid, how high off the floor (cells), which way they lie (story.ts RunSeat). */ alpha?: number; lift?: number; yaw?: number; tag?: boolean; size?: number }[];
    /** What houses may not hide (cells), the first `clearBig` of it with room around. Fixed for the whole scene: houses that went down and up with everyone's steps flickered (owner, Dec 2026). */
    clear?: Pos[]; clearBig?: number; /** What trees may not hide, just as fixed. */ thin?: Pos[];
    /** A run opening's corp van and news drone (story.ts runFrame), relative to the set. */
    van?: NonNullable<RunFrame['van']>; drone?: NonNullable<RunFrame['drone']>; /** 0..1 black: your eyes are shut. */ dark?: number;
    /** The intro's last beats: the crew fading (0..1), the district's hunters fading in, and the light (night 0..1, hour). */
    crewAlpha?: number; hunters?: { id: number; pos: Pos; app?: Hunter['app']; nemesis?: boolean; alpha: number }[]; light?: { night: number; hour: number };
    /** What a crew seat is saying, in a bubble over their head. */
    say?: { seat: number; text: string; op: number } } };
/** How long a decoy flares after the ping took it (game minutes: 1.5 s at 1×). */
const DECOY_FLARE = 1.5 * MIN_PER_SEC;
export const th = (v: View) => v.tw / 2;

/** Cell coordinates (floats) → screen pixels at ground level. */
export function toScreen(v: View, cx: number, cy: number) {
  return { x: v.w / 2 + (cx - cy - (v.cam.x - v.cam.y)) * (v.tw / 2), y: v.cy + (cx + cy - (v.cam.x + v.cam.y)) * (th(v) / 2) };
}
/** Screen pixels → cell coordinates on the ground. */
export function toCell(v: View, sx: number, sy: number) {
  const a = (sx - v.w / 2) / (v.tw / 2) + (v.cam.x - v.cam.y);
  const b = (sy - v.cy) / (th(v) / 2) + (v.cam.x + v.cam.y);
  return { x: (a + b) / 2, y: (b - a) / 2 };
}
export const tileToCell = (p: Pos) => ({ x: (p.x + 0.5) / SCALE, y: (p.y + 0.5) / SCALE });
/** Base cell width on screen (decisions 121, 193): sized by the short side, so a resized window or a rotated tablet adapts
 *  by itself. A portrait phone (390) shows ~5.6 cells across (was 6.2); bigger screens show slightly *fewer* cells on their
 *  short side (cells × (short/390)^-0.05), so a 1440×900 browser sits ~31% closer and 1920×1080 ~35% closer than before
 *  (owner QA, Dec 2026: "zoom in more in-game, especially on web/desktop"). Cap 280 px (was 150: a 1440p screen hit it
 *  and showed ~17 cells across). */
export const ZOOM_BASE = { phone: 390, cells: 5.6, grow: -0.05, min: 46, max: 280 };
export function baseTw(w: number, h: number) {
  const short = Math.min(w, h), z = ZOOM_BASE;
  const cells = z.cells * Math.pow(Math.max(1, short / z.phone), z.grow);
  return Math.max(z.min, Math.min(z.max, short / cells));
}
/** Game speed steps: pause, normal, one fast forward (one step only: playtest feedback; 3× of the calm clock, decision 199). */
export const SPEED_MULT = [0, 1, FAST_FF];

// ---------- palette ----------
type Theme = { ground: string; walk: string; roofs: string[]; walls: string[]; glass: boolean; corrugated: boolean };
export const THEMES: Theme[] = [
  { ground: '#c9b89a', walk: '#d8ccb4', roofs: ['#b5553c', '#a04a3a', '#c46a45', '#8f5a44'], walls: ['#e8d3b0', '#dcc39a', '#efe0c4', '#d9b991'], glass: false, corrugated: false },
  { ground: '#aab3bf', walk: '#c3cad3', roofs: ['#5d6b7d', '#4d5a6b', '#6c7a8c', '#3f4a59'], walls: ['#8fb4d6', '#a7c4de', '#7ea4c8', '#b9cfe2'], glass: true, corrugated: false },
  { ground: '#a59a8a', walk: '#b8ae9e', roofs: ['#6f7f86', '#7d6a58', '#5e6f6a', '#8a7b66'], walls: ['#b0624a', '#5f8a8b', '#c18a52', '#7a8c6a'], glass: false, corrugated: true },
  { ground: '#b9c49c', walk: '#d3d7bd', roofs: ['#7a5c8a', '#4f7a5a', '#a0644a', '#5a6f8f'], walls: ['#f1e9d6', '#e6dcc6', '#efe4cf', '#dfe6d2'], glass: false, corrugated: false },
  // Market: lantern reds and saffron awnings over warm tiles.
  { ground: '#c7a98a', walk: '#dcc3a3', roofs: ['#b8322e', '#d0702a', '#9b2b3a', '#c9a227'], walls: ['#f0d9b5', '#e9c49a', '#f4e2c4', '#e3b98f'], glass: false, corrugated: false },
  // Campus: red brick, slate roofs, lawns.
  { ground: '#a9bf8e', walk: '#cfd6bf', roofs: ['#4a5563', '#5b4b44', '#3e4a58', '#6a5a50'], walls: ['#b4573f', '#a24a36', '#c06a4f', '#9a5a46'], glass: false, corrugated: false },
  // Central Station: concrete, steel and glass.
  { ground: '#9ea3a8', walk: '#b9bdc1', roofs: ['#3f4650', '#56606b', '#2f353d', '#6b7480'], walls: ['#c9ced3', '#9fb7c7', '#d7dadd', '#8ea7b8'], glass: true, corrugated: true },
  // Rail Yards (decision 130): rust, soot and oxide-red sheds on gravel.
  { ground: '#8f8778', walk: '#a39b8b', roofs: ['#7a4a32', '#5c5048', '#8b5a3c', '#4e4842'], walls: ['#9c5a3e', '#6e6a62', '#a8774f', '#585c60'], glass: false, corrugated: true },
  // Suburbs: pastel siding, shingle roofs, green lawns.
  { ground: '#a8c48e', walk: '#d9dcc8', roofs: ['#6a4e42', '#4f5a6a', '#8a5844', '#5a6b55'], walls: ['#f3e7d0', '#d6e4ec', '#f0d8d0', '#e4ecd4'], glass: false, corrugated: false },
  // Neon Strip: dark asphalt, black roofs, hot pink and electric blue fronts.
  { ground: '#6f6a78', walk: '#8c8697', roofs: ['#2a2433', '#3a2c44', '#22303f', '#40283a'], walls: ['#d8407a', '#3a7fd8', '#9b4fd0', '#e0a03a'], glass: true, corrugated: false },
  // Civic Quarter: pale limestone, copper-green roofs, wide paving.
  { ground: '#c8c3b6', walk: '#dedad0', roofs: ['#5f8a7a', '#4e7768', '#6c7b84', '#7a9a8a'], walls: ['#ece6d6', '#e0d8c4', '#f2eee2', '#d8d0bc'], glass: false, corrugated: false },
  // Underpass: stained concrete, tarps and patched roofs under the overpasses.
  { ground: '#8a8c86', walk: '#9fa19a', roofs: ['#4a5a6a', '#6a5a3a', '#3e4a40', '#7a4a3a'], walls: ['#8e928c', '#a49a82', '#7c8478', '#9a8070'], glass: false, corrugated: true },
];
export const setRunnerHood = (c: string | undefined) => { RS.runnerHood = c; };

/** The room you are in, and which of its pieces are lit for you (decision 223). `pick`: the piece the pill is on. It keeps
 *  its full light, the others step back. */
function roomLit(s: SimState, pick?: PieceId | null): { x: number; y: number; dx: number; dy: number; lit: number[] } | null {
  const c = roomIn(s), d = c && roomDoorCell(grid(s).rows, c.x, c.y);
  return c && { ...c, dx: d?.x ?? -9, dy: d?.y ?? -9, lit: PLACES[placeAt(CITY[s.d], c)!].pieces.map((id) => (!pieceLit(s, c, id) ? 0 : !pick || pick === id ? 1 : 0.4)) };
}
/** An indoor room (shop, café, laundromat, library, shelter), the door into one, or a room of the hunters' HQ: a building whose roof lifts. */
export function isShop(d: District, x: number, y: number) { return isHq(d, x, y) || roomAt(d.grid.rows, x, y) !== ''; }
const isHq = (d: District, x: number, y: number) => HQ.has(d.grid.rows[y]?.[x] as Cell);
/** Per room kind: floor colour, sign on the door, awning stripes. */
const ROOM: Record<string, { floor: string; sign: string; stripe: string }> = {
  i: { floor: '#c79a66', sign: 'shop', stripe: '#e2574c' },
  c: { floor: '#b9805a', sign: 'coffee', stripe: '#3aa76d' },
  l: { floor: '#cfd8e3', sign: 'washer', stripe: '#2f8fce' },
  y: { floor: '#9c6b4a', sign: 'library', stripe: '#7a5c8a' },
  z: { floor: '#c9b38f', sign: 'bed', stripe: '#f0b429' },
};
/** Awnings of their own, so you know the shop from down the street. */
const AWNING: Partial<Record<PlaceKind, string>> = { boutique: '#b0476e' };
/** Fences in a garden are hedges; elsewhere they're wooden boards. */
const isHedge = (d: District, x: number, y: number) => hedgeAt(d.grid.rows, x, y);
/** Wall finishes (decision 137): 0 plain render, 1 brick, 2 corrugated sheet, 3 clapboard siding, 4 concrete panels,
 *  5 ashlar stone, 6 half-timber, 7 pilasters, 8 painted plinth and cornice bands. */
export type Facade = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
/** Per district kind, the four finishes its blocks choose from (a block picks one; one cell in five picks again). */
const FACADES: Facade[][] = [
  [0, 6, 8, 1], [4, 7, 0, 4], [2, 1, 4, 1], [3, 0, 8, 3], [8, 0, 1, 6], [1, 1, 5, 1],
  [4, 5, 2, 7], [2, 1, 2, 4], [3, 3, 1, 0], [8, 4, 0, 8], [5, 7, 5, 0], [4, 2, 0, 4],
];
/** How one building cell is dressed, the same in 2D and 3D. */
export type BldStyle = { wall: string; roof: string; face: Facade; glass: boolean; per: number; noWin: boolean; neon: boolean };
export const BLOCK_PAL: Partial<Record<BlockLook, { walls: string[]; roofs: string[]; face: Facade; glass?: boolean; per?: number; noWin?: boolean; neon?: boolean }>> = {
  tower: { walls: ['#8fb4d6', '#7ea4c8', '#a7c4de', '#6f93b8'], roofs: ['#3f4a59', '#4d5a6b'], face: 4, glass: true, per: 3 },
  container: { walls: ['#c0392b', '#2f6fa8', '#d98c1f', '#3a8a5a', '#8a8f96', '#b5651d'], roofs: [], face: 2, noWin: true },
  shed: { walls: ['#7d8a80', '#8c7f6a', '#6f7c86'], roofs: ['#6b737b', '#5e666d'], face: 2, per: 1 },
  stone: { walls: ['#ece6d6', '#e2dac6', '#f2eee2'], roofs: ['#5f8a7a', '#4e7768'], face: 7, per: 3 },
  tent: { walls: ['#3f6fb0', '#d0802a', '#5a8a4a', '#8a5a9a', '#b04a3a'], roofs: [], face: 0, noWin: true },
  pillar: { walls: ['#9a9c96', '#8e908a'], roofs: ['#6c6e6a'], face: 4, noWin: true },
  neon: { walls: ['#2a2433', '#3a2c44', '#22303f'], roofs: ['#1c1824', '#241c2c'], face: 4, glass: true, neon: true },
  timber: { walls: ['#f1e6cf', '#efe0c4', '#f4ead8'], roofs: ['#8f3a2a', '#a04a3a', '#7a3a2e'], face: 6 },
};
export function bldStyle(d: District, x: number, y: number): BldStyle {
  const k = `${d.kind}:${x}:${y}`;
  const hit = RS.styleCache.get(k);
  if (hit) return hit;
  const th = THEMES[d.kind], bx = Math.floor(x / 4), by = Math.floor(y / 4), ci = Math.floor(hash(bx, by, d.kind + 5) * 4);
  const shop = d.grid.rows[y]?.[x] !== '#';
  const look = shop ? '' : LOOKS[d.looks?.[y * d.grid.CW + x] ?? 0];
  const pal = BLOCK_PAL[look];
  let out: BldStyle;
  if (pal) {
    // Containers and tents differ cell by cell; other looks by block.
    const each = look === 'container' || look === 'tent';
    const wall = pal.walls[Math.floor(hash(each ? x : bx, each ? y : by, d.kind + 41) * pal.walls.length)];
    const roof = pal.roofs.length ? pal.roofs[Math.floor(hash(bx, by, d.kind + 42) * pal.roofs.length)] : shade(wall, look === 'tent' ? 1.12 : 0.82);
    out = { wall, roof, face: pal.face, glass: pal.glass ?? false, per: pal.per ?? (pal.glass ? 3 : 2), noWin: pal.noWin ?? false, neon: pal.neon ?? false };
  } else {
    const list = FACADES[d.kind] ?? FACADES[0];
    const face = shop ? 0 : hash(x, y, d.kind + 32) < 0.2 ? list[Math.floor(hash(x, y, d.kind + 33) * 4)] : list[Math.floor(hash(bx, by, d.kind + 31) * 4)];
    out = { wall: th.walls[ci], roof: th.roofs[ci], face, glass: th.glass, per: th.glass ? 3 : 2, noWin: false, neon: false };
  }
  RS.styleCache.set(k, out);
  return out;
}
/** Building height in stories: moved to heights.ts (roofs read it in the sim). */
export { storiesAt };

// ---------- primitives ----------
function poly(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], fill: string, stroke?: string) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}
/** Where the free picture starts at the top at `x`: below the top bar, or below a corner plate over it. Pure. */
export const skyAt = (v: Pick<View, 'w' | 'top' | 'plates'>, x: number) => (v.plates && (x < v.plates.w || x > v.w - v.plates.w) ? Math.max(v.top, v.plates.h) : v.top);
function diamond(v: View, x: number, y: number, inset = 0) {
  return [toScreen(v, x + inset, y + inset), toScreen(v, x + 1 - inset, y + inset), toScreen(v, x + 1 - inset, y + 1 - inset), toScreen(v, x + inset, y + 1 - inset)];
}
const lift = (p: { x: number; y: number }, h: number) => ({ x: p.x, y: p.y - h });

/** A box on part of a cell: [x0,x1]×[y0,y1] in cell units, `h` pixels tall. */
function box(ctx: CanvasRenderingContext2D, v: View, x0: number, y0: number, x1: number, y1: number, h: number, top: string, left: string, right: string, opts: { hideLeft?: boolean; hideRight?: boolean; base?: number } = {}) {
  const b = opts.base ?? 0;
  if (RS.REC) RS.REC.push({ x0, y0, x1, y1, b: b / (v.tw * 0.2), h: h / (v.tw * 0.2), top, left });
  const N = lift(toScreen(v, x0, y0), b), E = lift(toScreen(v, x1, y0), b), S = lift(toScreen(v, x1, y1), b), W = lift(toScreen(v, x0, y1), b);
  if (!opts.hideLeft) poly(ctx, [W, S, lift(S, h), lift(W, h)], left);
  if (!opts.hideRight) poly(ctx, [S, E, lift(E, h), lift(S, h)], right);
  poly(ctx, [lift(N, h), lift(E, h), lift(S, h), lift(W, h)], top);
  return { N, E, S, W };
}


// ---------- ground ----------
function ground(ctx: CanvasRenderingContext2D, v: View, d: District, x: number, y: number, tm: Cell) {
  const th0 = THEMES[d.kind];
  const rows = d.grid.rows;
  const at = (xx: number, yy: number) => rows[yy]?.[xx] ?? '#';
  const street = (c: string) => c === '.' || c === 'G';
  const D = diamond(v, x, y);
  if (street(tm)) {
    poly(ctx, D, '#4b505c');
    // Sidewalk curbs along edges that meet blocks.
    const curb = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number) => {
      if (street(at(x + nx, y + ny))) return;
      const k = 0.16;
      const A = toScreen(v, ax, ay), B = toScreen(v, bx, by);
      const A2 = toScreen(v, ax - nx * k, ay - ny * k), B2 = toScreen(v, bx - nx * k, by - ny * k);
      poly(ctx, [A, B, B2, A2], th0.walk);
    };
    curb(x, y, x + 1, y, 0, -1);
    curb(x + 1, y, x + 1, y + 1, 1, 0);
    curb(x, y + 1, x + 1, y + 1, 0, 1);
    curb(x, y, x, y + 1, -1, 0);
    // Lane dashes and crosswalks.
    const hor = street(at(x - 1, y)) && street(at(x + 1, y));
    const ver = street(at(x, y - 1)) && street(at(x, y + 1));
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = Math.max(1, v.tw / 60);
    if (hor && ver) {
      for (let i = 0; i < 4; i++) {
        const a = toScreen(v, x + 0.2 + i * 0.18, y + 0.08), b = toScreen(v, x + 0.2 + i * 0.18, y + 0.2);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    } else if (hor || ver) {
      ctx.setLineDash([v.tw / 14, v.tw / 14]);
      const a = hor ? toScreen(v, x, y + 0.5) : toScreen(v, x + 0.5, y), b = hor ? toScreen(v, x + 1, y + 0.5) : toScreen(v, x + 0.5, y + 1);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.setLineDash([]);
    }
    return;
  }
  if (tm === 'P' || tm === 'F' || tm === 'B') {
    poly(ctx, D, hash(x, y, 3) < 0.5 ? '#6fae5a' : '#66a653');
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 4; i++) {
      const p = toScreen(v, x + hash(x, y, i) * 0.9 + 0.05, y + hash(y, x, i) * 0.9 + 0.05);
      ctx.fillRect(p.x, p.y, 2, 1);
    }
    return;
  }
  if ((tm === 'f' && isHedge(d, x, y)) || (tm === 'd' && !isShop(d, x, y))) {
    poly(ctx, D, hash(x, y, 3) < 0.5 ? '#6fae5a' : '#66a653');
    return;
  }
  if (isHq(d, x, y)) { poly(ctx, D, '#4b4664'); return; }
  const room = roomAt(d.grid.rows, x, y);
  if (room) {
    poly(ctx, D, tm === 'd' ? '#8d6b4b' : ROOM[room].floor);
    if (tm !== 'd') {
      ctx.strokeStyle = 'rgba(90,55,25,0.25)'; ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) { const a = toScreen(v, x + i / 5, y), b = toScreen(v, x + i / 5, y + 1); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
    return;
  }
  const paving: Partial<Record<Cell, string>> = { H: '#d9c3a0', C: '#d7b48e', O: '#c7d0da', W: '#a8a49c', S: '#c2c6cc', V: '#9c9a94', b: th0.walk, T: th0.walk, N: th0.walk, K: th0.walk, f: th0.walk, '#': shade(th0.ground, 0.8) };
  poly(ctx, D, paving[tm] ?? th0.ground);
  if (tm === 'C') {
    // checker tiles
    ctx.fillStyle = 'rgba(120,70,40,0.18)';
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) poly(ctx, [toScreen(v, x + i / 2, y + j / 2), toScreen(v, x + (i + 1) / 2, y + j / 2), toScreen(v, x + (i + 1) / 2, y + (j + 1) / 2), toScreen(v, x + i / 2, y + (j + 1) / 2)], 'rgba(120,70,40,0.14)');
  }
  if (tm === 'W' || tm === 'V') {
    ctx.strokeStyle = 'rgba(255,210,0,0.5)';
    ctx.lineWidth = 1;
    const a = toScreen(v, x + 0.1, y + 0.1), b = toScreen(v, x + 0.9, y + 0.1), c = toScreen(v, x + 0.9, y + 0.9), e = toScreen(v, x + 0.1, y + 0.9);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(e.x, e.y); ctx.closePath(); ctx.stroke();
  }
}

// ---------- tall things: buildings and props ----------
type Sprite = { depth: number; draw: () => void };
/** People drawn this frame and where (screen px): only these can be tapped. */
export const drawnNpcs: { id: number; x: number; y: number }[] = [];
/** Hunters and the other hackers drawn this frame, where on screen (for hovering and taps). */
export const drawnHunters: { id: number; x: number; y: number; /** Their sign, head and body on screen, while they carry one: nothing of ours goes over it. */ sign?: { x: number; y: number; w: number; h: number } }[] = [];
/** The biggest a hunter's sign gets (interface points), however close the camera is. */
export const SIGN_MAX = 36;
export const drawnRivals: { id: number; x: number; y: number }[] = [];
/** The guests of the room you are in. */
export const drawnGuests: { id: number; x: number; y: number }[] = [];
/** The passers-by on screen; never the hunters who walk off among them. */
export const drawnWalkers: { id: number; x: number; y: number }[] = [];
/** What glows this frame (interactability pass, Dec 2026): a thin rim around a person's drawn body, or a lit outline on
 *  the ground around a spot. White for what Ⓐ would act on, red on a hovered hunter, a hacker's own colour on the crew.
 *  `k` 0..1 is its strength (a thing out of reach only outlines faintly). */
export type Glow = ({ kind: 'npc' | 'hunter' | 'rival' | 'walker' | 'guest'; id: number } | { kind: 'spot'; p: Pos; shape?: { x: number; y: number }[][] }) & { col: string; k: number };
export function setGlows(g: Glow[]) { RS.glows = g; }
const glowFor = (kind: 'npc' | 'hunter' | 'rival' | 'walker' | 'guest', id: number) => RS.glows.find((g) => g.kind === kind && g.id === id) ?? null;
/** A rim light around a figure: the figure drawn off screen, grown by a pixel or two all round, the figure cut out of it,
 *  and what's left (the outline) laid over the scene with a soft bloom. */
function rimFigure(ctx: CanvasRenderingContext2D, v: View, p: { x: number; y: number }, look: Look, a: Anim, seed: number, o: Parameters<typeof figure>[6], g: Glow, now: number) {
  const scale = v.tw / 64, W = Math.ceil(110 * scale), H = Math.ceil(140 * scale);
  if (!RS.rimA || !RS.rimB || RS.rimA.width < W || RS.rimA.height < H) { RS.rimA = RS.makeLayer(); RS.rimA.width = W; RS.rimA.height = H; RS.rimB = RS.makeLayer(); RS.rimB.width = W; RS.rimB.height = H; }
  const ca = RS.rimA.getContext('2d'), cb = RS.rimB.getContext('2d');
  if (!ca || !cb) return;
  ca.clearRect(0, 0, RS.rimA.width, RS.rimA.height); cb.clearRect(0, 0, RS.rimB.width, RS.rimB.height);
  const ox = W / 2, oy = H - 16 * scale;
  figure(ca, v, { x: ox, y: oy }, look, a, seed, { ...o, alpha: 1 });
  const tm = Math.max(0.8, 0.9 * scale);
  for (let i = 0; i < 8; i++) cb.drawImage(RS.rimA as never, Math.round(Math.cos(i * Math.PI / 4) * tm), Math.round(Math.sin(i * Math.PI / 4) * tm));
  cb.globalCompositeOperation = 'source-in'; cb.fillStyle = g.col; cb.fillRect(0, 0, W, H);
  cb.globalCompositeOperation = 'destination-out'; cb.drawImage(RS.rimA as never, 0, 0);
  cb.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.globalAlpha = g.k * (0.85 + 0.15 * Math.sin(now / 260));
  ctx.shadowColor = g.col; ctx.shadowBlur = 3 * scale;
  ctx.drawImage(RS.rimB as never, p.x - ox, p.y - oy);
  ctx.restore();
}
/** A spot's glow: its cell's outline on the ground, lit, with a faint wash inside. */
function rimCell(ctx: CanvasRenderingContext2D, v: View, at: Pos, g: Glow, now: number) {
  const c = cellOf(at), scale = v.tw / 64;
  const pts = [toScreen(v, c.x, c.y), toScreen(v, c.x + 1, c.y), toScreen(v, c.x + 1, c.y + 1), toScreen(v, c.x, c.y + 1)];
  ctx.save();
  ctx.globalAlpha = g.k * (0.8 + 0.2 * Math.sin(now / 260));
  ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath();
  ctx.fillStyle = g.col; ctx.globalAlpha *= 0.12; ctx.fill(); ctx.globalAlpha /= 0.12;
  ctx.strokeStyle = g.col; ctx.lineWidth = Math.max(1, 1.1 * scale); ctx.shadowColor = g.col; ctx.shadowBlur = 4 * scale; ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}
/** An object's glow (QA, Dec 2026: the object, not its tile): a lit rim round its own outline on screen (hit.ts
 *  silhouette, one convex part each), the same light and faint wash as a cell's. */
function rimShape(ctx: CanvasRenderingContext2D, v: View, shape: { x: number; y: number }[][], g: Glow, now: number) {
  const scale = v.tw / 64;
  ctx.save();
  ctx.globalAlpha = g.k * (0.8 + 0.2 * Math.sin(now / 260));
  ctx.beginPath();
  for (const pts of shape) { pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); }
  ctx.fillStyle = g.col; ctx.globalAlpha *= 0.12; ctx.fill(); ctx.globalAlpha /= 0.12;
  ctx.strokeStyle = g.col; ctx.lineWidth = Math.max(1, 1.1 * scale); ctx.shadowColor = g.col; ctx.shadowBlur = 4 * scale; ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}
export const MOOD_AFTER_MS = 2000;
/** True once this person has been on screen for MOOD_AFTER_MS. */
export const moodKnown = (d: number, id: number, now: number) => { const t0 = RS.inViewSince.get(`${d}:${id}`); return t0 !== undefined && now - t0 >= MOOD_AFTER_MS; };

/** True when a focus (cell units) stands in a room of the same city block as shop cell x, y, so that room's roof lifts.
 *  Blocks are the 3×3 cells between streets, which start EDGE cells in (the ring of edge buildings), not at 0. */
export function roofLifted(d: District, x: number, y: number, at: Pos[]): boolean {
  const bx = Math.floor((x - EDGE) / 4) * 4 + EDGE, by = Math.floor((y - EDGE) / 4) * 4 + EDGE;
  return at.some((f) => {
    const fx = Math.floor(f.x), fy = Math.floor(f.y);
    return fx > bx && fx < bx + 4 && fy > by && fy < by + 4 && isShop(d, fx, fy);
  });
}
/** Where a hunter in their HQ sits down: the operator before the screens, two of those on a break at the table (dollhouse/hq.ts has the stools). */
function seatIn(s: SimState, h: Hunter): { act: 'sit' | 'cup'; h: number; yaw: number } | null {
  if (!h.base || h.mode !== 'patrol' || h.district !== s.d) return null;
  const spots = spotsOf(s), on = (p: Pos) => Math.hypot(h.pos.x - p.x, h.pos.y - p.y) < 0.6;
  if (!spots) return null;
  if (h.op) return deskOn(s) === h && on(spots.desk) ? { act: 'sit', h: 0.13, yaw: -Math.PI / 2 } : null;
  return h.base.why === 'rest' && spots.rest.slice(0, 2).some(on) ? { act: 'cup', h: 0.128, yaw: Math.PI } : null;
}
/** True while the shop cell under `p` (tile units) still has its roof on: people in there stay hidden until it lifts. */
const GUEST_LOOKS: Look[] = ['local', 'visitor', 'worker'];
function underRoof(d: District, p: Pos): boolean {
  const c = tileToCell(p), x = Math.floor(c.x), y = Math.floor(c.y);
  return isShop(d, x, y) && (RS.wallN.get(d.kind * 4096 + y * 64 + x) ?? 1) > 0;
}
/** What walls down works from: points buildings must not hide (cell units), how high each stands (storeys) and how
 *  many of the first get your own clearance (you, then your waypoints). */
export type Foci = { at: Pos[]; z: number[]; hero: number; /** You are up on the roofs (not on a ladder): nothing sinks or lifts. */ up?: boolean; /** The hunters among `at`: from the first to before the last. A closed place goes down for them alone. */ hunters?: [number, number] };
/**
 * Walls down, the target height factor for one building cell (1 = full, 0 = flat), before easing.
 * On the street (decision 137): buildings hiding you, what you tapped or a hunter you see (decision 355) sink; a shop's roof lifts
 * while someone is inside; houses just ahead of you sink softly so the street stays open.
 * Up on a roof (decision 329): everything stays as it is built. A taller building in front of you turns to glass where it
 * covers you and your roof (glass.ts). On a ladder only a building taller than where you hang, and in front of you, sinks; nothing on the street
 * (waypoints, people, a shop someone is in) lifts or sinks. The same goes for a hunter on a roof while you are on the street.
 * A closed place you are not in (`shut`, decision 329) keeps its roof on whatever is in it. Behind it, it makes way only for a hunter
 * you see, and its roof comes down with it (decision 355, `wallFactor`): lifted off, it would show its inside.
 * The city's two far edges (decision 310): the camera looks from the south, so the north and west rows have the whole
 * city before them and stay up. Only somebody inside a row, on a road out, can have its next house before them.
 */
export function wallTarget(v: View, d: District, x: number, y: number, shop: boolean, st: number, F: Foci, shut = false, whole = true): number {
  if (F.up) return 1;
  const sh = v.tw * 0.2, full = st * sh, up = (F.z[0] ?? 0) > 0, far = x < EDGE || y < EDGE;
  const before = (f: Pos, i: number) => {
    if (x + y + 1 <= f.x + f.y) return false; // it's behind the point
    if (far && (f.x >= x + 1 || f.y >= y + 1)) return false; // a far edge is behind everything on the city's side of it
    const fz = F.z[i] ?? 0;
    if (fz > 0) {
      // Up on a roof: its own roof and anything no taller stay up; only a taller building in front of it sinks.
      if (st <= fz + 0.01 || (Math.floor(f.x) === x && Math.floor(f.y) === y)) return false;
      const P = toScreen(v, f.x, f.y);
      if (P.x < toScreen(v, x, y + 1).x - 6 || P.x > toScreen(v, x + 1, y).x + 6) return false;
      return P.y - fz * sh > toScreen(v, x, y).y - full && P.y - fz * sh - v.tw * 0.55 < toScreen(v, x + 1, y + 1).y - fz * sh;
    }
    if (up) return false;
    const P = toScreen(v, f.x, f.y);
    // Around you, clear a little more: the whole patch of street in front of you stays readable.
    if (i < F.hero && !far) { const C = toScreen(v, x + 0.5, y + 0.5); if (Math.hypot(C.x - P.x, (C.y - P.y) * 1.6) < v.tw * 1.25) return true; }
    if (P.x < toScreen(v, x, y + 1).x - 6 || P.x > toScreen(v, x + 1, y).x + 6) return false;
    return P.y > toScreen(v, x, y).y - full && P.y - v.tw * 0.55 < toScreen(v, x + 1, y + 1).y;
  };
  if (shut) {
    if (F.hunters && F.at.some((f, i) => i >= F.hunters![0] && i < F.hunters![1] && !isShop(d, Math.floor(f.x), Math.floor(f.y)) && before(f, i))) return 0;
    // Room and door go down as one: a half still standing would show its inside over the lowered one.
    const o = whole ? otherHalf(d.grid.rows, x, y) : null;
    return o ? wallTarget(v, d, o.x, o.y, shop, storiesAt(d, o.x, o.y), F, true, false) : 1;
  }
  if ((!up && shop && roofLifted(d, x, y, F.at.filter((_, i) => !((F.z[i] ?? 0) > 0)))) || F.at.some(before)) return 0;
  if (up || shop || far) return 1;
  // Houses below you on screen sink too, fading out with distance, so the street ahead of you stays open.
  let soft = 1;
  for (let i = 0; i < Math.min(F.hero, F.at.length); i++) {
    const f = F.at[i];
    if ((F.z[i] ?? 0) > 0) continue;
    if (x + y + 1 <= f.x + f.y) continue;
    const P = toScreen(v, f.x, f.y), C = toScreen(v, x + 0.5, y + 0.5);
    const dy = C.y - P.y;
    if (dy > 0) {
      const e = Math.hypot((C.x - P.x) / (v.tw * 2.4), dy / (v.tw * 2.3));
      soft = Math.min(soft, e < 0.7 ? 0 : e < 1.2 ? (e - 0.7) / 0.5 : 1);
    }
  }
  return soft;
}
/** Walls down, as a height factor for one building cell (1 = full, 0 = flat), eased over time. */
function wallFactor(v: View, d: District, x: number, y: number, shop: boolean, st: number, shut = false) {
  const F: Foci = { at: RS.foci, z: RS.fociZ, hero: RS.heroFoci, up: RS.fociUp, hunters: RS.huntFoci }, c = isHq(d, x, y) ? d.hq : undefined;
  let want = wallTarget(v, d, x, y, shop, st, F, shut);
  // The hunters' HQ is one building: it goes down as a whole.
  if (c) for (let i = 0; i < HQ_SIZE * HQ_SIZE && want > 0; i++) { const X = c.x + (i % HQ_SIZE), Y = c.y + Math.floor(i / HQ_SIZE); if (isHq(d, X, Y)) want = Math.min(want, wallTarget(v, d, X, Y, shop, st, F, shut)); }
  const k = `${d.kind}:${x}:${y}`;
  const f0 = RS.wallF.get(k) ?? 1;
  const f1 = f0 + (want - f0) * Math.min(1, RS.frameDt / 160);
  if (Math.abs(f1 - 1) < 0.01) RS.wallF.delete(k); else RS.wallF.set(k, f1);
  // 3D: the same factor as a number-keyed height ratio, so the GPU texture is updated without building strings per cell.
  if (RS.R3) { const nk = d.kind * 4096 + y * 64 + x; if (Math.abs(f1 - 1) < 0.01) RS.wallN.delete(nk); else RS.wallN.set(nk, shop && !shut ? (f1 < 0.5 ? 0 : Math.max(0.2 / st, f1)) : Math.max(0.35 / st, f1)); }
  return f1;
}


/** A room's low walls once its roof lifts (decision 137): every side but the open ones (toward the door, and the door's
 *  face). `back` draws the two far sides (north, west), else the near ones, so the interior sits between them. */
function roomWalls(ctx: CanvasRenderingContext2D, v: View, d: District, x: number, y: number, sh: number, back: boolean) {
  const open = openSides(d.grid.rows, x, y);
  if (open === 15) return;
  const e = 0.07, hh = sh * 0.4, top = '#e9dcc3', side = '#b8a07c', side2 = '#9d875f';
  if (back) {
    if (!(open & 1)) box(ctx, v, x, y, x + 1, y + e, hh, top, side, side2);
    if (!(open & 8)) box(ctx, v, x, y, x + e, y + 1, hh, top, side, side2);
  } else {
    if (!(open & 4)) box(ctx, v, x, y + 1 - e, x + 1, y + 1, hh, top, side, side2);
    if (!(open & 2)) box(ctx, v, x + 1 - e, y, x + 1, y + 1, hh, top, side, side2);
  }
}
/** What you see inside a room once its roof lifts. */
/** What a place adds to its room and the front area before it (places.ts FITS), as plain boxes: the plain look's version of
 *  dollhouse/fronts.ts. */
function fitted(ctx: CanvasRenderingContext2D, v: View, x: number, y: number, kind: PlaceKind, f: Facing, sh: number) {
  const { room = [], turned } = FITS[kind];
  for (const [x0, y0, x1, y1] of [...room, ...turned.map((b) => turnBox(b, f))]) box(ctx, v, x + x0, y + y0, x + x1, y + y1, sh * 0.5, '#c9a57a', '#a9825c', '#8a6038');
}
function interior(ctx: CanvasRenderingContext2D, v: View, x: number, y: number, tm: Cell, sh: number) {
  const P = (u: number, w: number) => toScreen(v, x + u, y + w);
  if (tm === 'i') {
    box(ctx, v, x + 0.08, y + 0.08, x + 0.92, y + 0.22, sh * 0.9, '#e7d6b8', '#b98b5e', '#a0764f');
    for (let i = 0; i < 4; i++) box(ctx, v, x + 0.1 + i * 0.2, y + 0.09, x + 0.24 + i * 0.2, y + 0.2, sh * 0.2, ['#e2574c', '#2f8fce', '#f0b429', '#3aa76d'][i], '#ccc', '#bbb', { base: sh * 0.9 });
    box(ctx, v, x + 0.55, y + 0.5, x + 0.85, y + 0.65, sh * 0.55, '#f2f2f2', '#9a7a5a', '#86684b');
    const tap = P(0.15, 0.75);
    ctx.fillStyle = '#7fc6ff'; ctx.beginPath(); ctx.ellipse(tap.x, tap.y, v.tw * 0.06, v.tw * 0.03, 0, 0, 7); ctx.fill();
  }
  if (tm === 'c') {
    box(ctx, v, x + 0.08, y + 0.1, x + 0.2, y + 0.9, sh * 0.6, '#5a3d26', '#6d4a2e', '#5a3d26');
    for (const [u, w] of [[0.45, 0.3], [0.75, 0.3], [0.45, 0.7], [0.75, 0.7]]) {
      box(ctx, v, x + u - 0.08, y + w - 0.08, x + u + 0.08, y + w + 0.08, sh * 0.45, '#f2e6d0', '#c9b79a', '#b3a184');
      const c = P(u, w); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(c.x, c.y - sh * 0.5, v.tw * 0.02, 0, 7); ctx.fill();
    }
  }
  if (tm === 'l') {
    for (let i = 0; i < 4; i++) {
      box(ctx, v, x + 0.1 + i * 0.2, y + 0.08, x + 0.27 + i * 0.2, y + 0.25, sh * 0.8, '#f4f6f8', '#dde3ea', '#c6ced8');
      const c = P(0.185 + i * 0.2, 0.25); ctx.fillStyle = '#5b8fd0'; ctx.beginPath(); ctx.ellipse(c.x, c.y - sh * 0.4, v.tw * 0.04, v.tw * 0.04, 0, 0, 7); ctx.fill();
    }
    box(ctx, v, x + 0.3, y + 0.6, x + 0.85, y + 0.7, sh * 0.3, '#8a6a4a', '#6d5238', '#5a4430');
  }
  if (tm === 'y') {
    for (let i = 0; i < 3; i++) {
      box(ctx, v, x + 0.1, y + 0.12 + i * 0.28, x + 0.22, y + 0.3 + i * 0.28, sh * 1.0, '#6d4a2e', '#7b5434', '#5a3d26');
      for (let k = 0; k < 3; k++) box(ctx, v, x + 0.11, y + 0.14 + i * 0.28 + k * 0.05, x + 0.21, y + 0.17 + i * 0.28 + k * 0.05, sh * 0.15, ['#c0392b', '#2f8fce', '#f0b429'][k], '#888', '#777', { base: sh * (0.2 + k * 0.3) });
    }
    box(ctx, v, x + 0.45, y + 0.4, x + 0.85, y + 0.62, sh * 0.45, '#a07040', '#8a6038', '#74502e');
    const l = P(0.65, 0.5); ctx.fillStyle = '#7fc46b'; ctx.beginPath(); ctx.arc(l.x, l.y - sh * 0.7, v.tw * 0.03, 0, 7); ctx.fill();
  }
  if (tm === 'z') {
    for (const w of [0.12, 0.42, 0.72]) {
      box(ctx, v, x + 0.1, y + w, x + 0.45, y + w + 0.18, sh * 0.3, '#e8eef5', '#9aa8b8', '#8494a6');
      box(ctx, v, x + 0.1, y + w, x + 0.18, y + w + 0.18, sh * 0.12, '#ffffff', '#ddd', '#ccc', { base: sh * 0.3 });
    }
    box(ctx, v, x + 0.6, y + 0.3, x + 0.9, y + 0.5, sh * 0.5, '#d9c08a', '#b89a62', '#9e8352');
    const pot = P(0.75, 0.4); ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.ellipse(pot.x, pot.y - sh * 0.6, v.tw * 0.05, v.tw * 0.025, 0, 0, 7); ctx.fill();
  }
}
/** Fences are thin runs through the cell centre, joining neighbouring fences, gates and walls (decision 67). */
/** A proper street dumpster: green body, dark lid, wheels and a side bar. */
/** `part`: the body only (its inside dark: the lid is up), the lid only (raised by `open` 0..1 on the side away from
 *  edge `side`, as if hinged there), or both (the still sprite). */
function dumpster(ctx: CanvasRenderingContext2D, v: View, x: number, y: number, part: 'all' | 'body' | 'lid' = 'all', open = 0, side: BinSide = 0) {
  const sh = v.tw * 0.2;
  if (part === 'lid') { binLid(ctx, v, x, y, open, side); return; }
  for (const [u, w] of [[0.32, 0.86], [0.82, 0.86]]) { const p = toScreen(v, x + u, y + w); ctx.fillStyle = '#1d1f22'; ctx.beginPath(); ctx.ellipse(p.x, p.y, v.tw * 0.025, v.tw * 0.015, 0, 0, 7); ctx.fill(); }
  const c = box(ctx, v, x + 0.25, y + 0.38, x + 0.88, y + 0.82, sh * 0.95, part === 'body' ? '#0d1411' : '#2f6b45', '#3f8a5a', '#2f7049', { base: sh * 0.1 });
  if (part === 'all') box(ctx, v, x + 0.23, y + 0.36, x + 0.9, y + 0.84, sh * 0.12, '#24292e', '#33393f', '#2a3035', { base: sh * 1.05 });
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = Math.max(1, v.tw / 60);
  ctx.beginPath(); ctx.moveTo(c.W.x + (c.S.x - c.W.x) * 0.15, c.W.y + (c.S.y - c.W.y) * 0.15 - sh * 0.5); ctx.lineTo(c.W.x + (c.S.x - c.W.x) * 0.85, c.W.y + (c.S.y - c.W.y) * 0.85 - sh * 0.5); ctx.stroke();
}
/** The lid of the dumpster you're in, lifted on the edge you peek over (decision 173): that edge rises, the far one stays. */
function binLid(ctx: CanvasRenderingContext2D, v: View, x: number, y: number, open: number, side: BinSide) {
  const sh = v.tw * 0.2, [x0, y0, x1, y1] = [x + 0.23, y + 0.36, x + 0.9, y + 0.84], base = sh * 1.05, up = sh * PEEK_ANIM.lift * open;
  // How high each corner is: the peek edge's two corners go up by `up`.
  const n = [[1, 0], [0, 1], [-1, 0], [0, -1]][side];
  const hOf = (u: number, w: number) => base + up * Math.max(0, n[0] * (u === x1 ? 1 : -1) + n[1] * (w === y1 ? 1 : -1));
  const corner = (u: number, w: number, extra = 0) => lift(toScreen(v, u, w), hOf(u, w) + extra);
  const N = corner(x0, y0), E = corner(x1, y0), S = corner(x1, y1), W = corner(x0, y1), tm = sh * 0.12;
  poly(ctx, [W, S, lift(S, tm), lift(W, tm)], '#33393f');
  poly(ctx, [S, E, lift(E, tm), lift(S, tm)], '#2a3035');
  poly(ctx, [lift(N, tm), lift(E, tm), lift(S, tm), lift(W, tm)], '#24292e');
}
/** Inside a host's home (or your safehouse) for the night: floor, rug, lamp, couch with you on it, your host nearby. */
function livingRoom(ctx: CanvasRenderingContext2D, v: View, s: SimState, x: number, y: number, host: Npc | null, now: number, dtMs: number, people?: Fig[]) {
  const sh = v.tw * 0.2, st = s.stay!, scale = v.tw / 64;
  if (people) {
    if (sweeping(s)) {
      // You look for the bug (bugHunt.ts): you walk where the rules say, phone in hand, and your friend waits by the wall.
      const e = s.sweep!, a = animate('runner', s.runner.pos, dtMs), c = tileToCell(a), h = tileToCell(host!.pos), b = animate(`n${s.d}:${host!.id}`, host!.pos, dtMs), look = e.look && !e.way.length;
      faceTo(b, host!.pos, s.runner.pos);
      const P = drive(HOME.pose, look ? 'act:browse' : e.phase === 'hunt' && a.moving < 0.3 ? 'act:phone' : null, -1, now, a.moving > 0.3);
      people.push({ x: c.x, y: c.y, z: 0.04, look: s.runner.look, a, seed: 0.31, o: { me: true, solid: true, size: ROOMY, hood: RS.runnerHood, pose: P } });
      people.push({ x: h.x, y: h.y, z: 0.04, look: host!.role, a: b, seed: hash(host!.id, s.d, 1), o: { app: host!.app, size: ROOMY * 0.94 } });
      HOME.size = ROOMY;
      return;
    }
    // Dollhouse: the room is a model (dollhouse/rooms.ts `home`), so only who is in it and the snoring are placed here. You come in by the
    // door, walk round to the front of the sofa bed, sit down and lie back (seat.ts), in real time however fast the night runs.
    const { from, way } = homeWay({ x, y }, tileToCell(st.door)), at = st.from ?? { x: from.x * SCALE - 0.5, y: from.y * SCALE - 0.5 }, sofa = HOME_BED({ x, y }, st.way ? st.way.map((q) => ({ x: x + q.x, y: y + q.y })) : way), theirs = { id: 'host', front: { x: x + 0.93, y: y + 0.3 }, hip: from, yaw: Math.PI * 0.75, h: 0, way: () => way.slice(0, 2) }, hosted = st.from ? { x: (x + HOST.x) * SCALE - 0.5, y: (y + HOST.y) * SCALE - 0.5 } : at;
    if (HOME.since !== st.since) { const late = s.t - st.since > 30; Object.assign(HOME, { since: st.since, in: late || st.from ? 1 : 0, pose: poseState() }); for (const [k, q] of [['home:me', sofa], ['home:host', theirs]] as const) { seatStep(k, null, { x: -99, y: -99 }, 0, false); anims.delete(k); if (late || (st.from && k === 'home:host')) settle(k, q, k === 'home:me' ? at : hosted); } }
    HOME.in = Math.min(1, HOME.in + dtMs / 300); HOME.size = Math.min(1.15, HOME.size + dtMs / 2500);
    const put = (key: string, q: Seat, look: Look, seed: number, o: Fig['o']) => {
      const view = seatStep(key, { seat: q, lie: true }, key === 'home:me' ? at : hosted, dtMs, false)!, a = animate(key, view.stand, dtMs), mine = key === 'home:me', P = mine ? drive(HOME.pose, view.ready ? 'sleep:bench' : null, -1, now, !view.still) : null;
      const sat = mine ? onSeat(key, P, tileToCell(a), view) : null, cc = sat ?? tileToCell(a);
      people.push({ x: cc.x, y: cc.y, z: 0.04, look, a, seed, o: { ...o, pose: P, perch: sat?.perch, yaw: sat?.yaw ?? view.yaw, alpha: HOME.in, size: mine ? HOME.size : Math.min(1, HOME.size) } });
    };
    if (host) put('home:host', theirs, host.role, hash(host.id, s.d, 1), { app: host.app });
    put('home:me', sofa, s.runner.look, 0.31, { me: true, big: true, hood: RS.runnerHood });
    if (playing(HOME.pose) === 'sleep:bench' && HOME.pose.u >= 1) snore(ctx, toScreen(v, x + 0.42, y + 0.57), sh * 1.2, scale, now, !!v.calm);
    return;
  }
  poly(ctx, diamond(v, x, y), '#b98a5a');
  ctx.strokeStyle = 'rgba(80,45,20,0.25)'; ctx.lineWidth = 1;
  for (let i = 1; i < 6; i++) { const a = toScreen(v, x + i / 6, y), b = toScreen(v, x + i / 6, y + 1); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  // Low walls on the back two sides so it reads as a room.
  box(ctx, v, x, y, x + 1, y + 0.06, sh * 0.9, '#efe3cf', '#d9c7a8', '#cdb895');
  box(ctx, v, x, y, x + 0.06, y + 1, sh * 0.9, '#efe3cf', '#d9c7a8', '#cdb895');
  poly(ctx, [toScreen(v, x + 0.2, y + 0.35), toScreen(v, x + 0.8, y + 0.35), toScreen(v, x + 0.8, y + 0.85), toScreen(v, x + 0.2, y + 0.85)], '#a8424a');
  // Lamp with a warm glow.
  const lp = toScreen(v, x + 0.15, y + 0.15);
  const grd = ctx.createRadialGradient(lp.x, lp.y - sh, 0, lp.x, lp.y - sh, v.tw * 0.6);
  grd.addColorStop(0, 'rgba(255,210,130,0.55)'); grd.addColorStop(1, 'rgba(255,210,130,0)');
  ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(lp.x, lp.y - sh, v.tw * 0.6, 0, 7); ctx.fill();
  box(ctx, v, x + 0.12, y + 0.12, x + 0.18, y + 0.18, sh * 1.2, '#444', '#333', '#2a2a2a');
  box(ctx, v, x + 0.07, y + 0.07, x + 0.23, y + 0.23, sh * 0.35, '#ffe6a8', '#f3cf7f', '#e2b960', { base: sh * 1.2 });
  // Couch: seat, back and arms.
  box(ctx, v, x + 0.3, y + 0.45, x + 0.85, y + 0.7, sh * 0.35, '#5b7fc7', '#4a6bb0', '#3f5d9c');
  box(ctx, v, x + 0.3, y + 0.38, x + 0.85, y + 0.46, sh * 0.8, '#5b7fc7', '#4a6bb0', '#3f5d9c');
  box(ctx, v, x + 0.26, y + 0.38, x + 0.32, y + 0.7, sh * 0.55, '#5b7fc7', '#4a6bb0', '#3f5d9c');
  box(ctx, v, x + 0.83, y + 0.38, x + 0.89, y + 0.7, sh * 0.55, '#5b7fc7', '#4a6bb0', '#3f5d9c');
  // Walking in from the door for the first few minutes, then you lie down.
  const k = Math.min(1, (s.t - st.since) / 4);
  const door = toScreen(v, st.door.x / SCALE, st.door.y / SCALE), seat = toScreen(v, x + 0.58, y + 0.57), stand = toScreen(v, x + 0.75, y + 0.9);
  const lerp = (a: { x: number; y: number }, b: { x: number; y: number }, tm: number) => ({ x: a.x + (b.x - a.x) * tm, y: a.y + (b.y - a.y) * tm });
  const still: Anim = { x: 0, y: 0, phase: 0, face: 1, moving: 0 };
  const walking: Anim = { ...still, phase: now / 120, moving: 1 };
  if (host) figure(ctx, v, k < 1 ? lerp(door, stand, k) : stand, host.role, k < 1 ? walking : still, hash(host.id, s.d, 1), { app: host.app });
  const me = k < 1 ? lerp(door, seat, k) : { x: seat.x, y: seat.y - sh * 0.45 };
  figure(ctx, v, me, s.runner.look, k < 1 ? walking : still, 0.31, { lying: k >= 1, big: true, hood: RS.runnerHood });
  if (k >= 1) snore(ctx, me, 0, scale, now, !!v.calm);
}
/** The night indoors being drawn: which one, how far you have faded in at its door, and what you do. */
const HOME = { since: -1, in: 0, size: 1.15, pose: poseState() };
/** How big you are drawn while you look round in there: a cell is a small room to walk about in. */
const ROOMY = 0.86;
/** Three z's drifting up from a sleeper at `p`, `up` pixels above it. */
function snore(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, up: number, scale: number, now: number, calm: boolean) {
  if (dollhouse()) { float.snooze(ctx, p.x + 8 * scale, p.y - up - 14 * scale, now, calm); return; }
  ctx.font = `700 ${Math.round(11 * scale)}px system-ui`; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
  for (let i = 0; i < 3; i++) { const tm = ((now / 900 + i / 3) % 1); ctx.globalAlpha = 1 - tm; ctx.fillText('z', p.x + 8 * scale + tm * 10 * scale, p.y - up - 14 * scale - tm * 22 * scale); }
  ctx.globalAlpha = 1;
}
const fenceLinks = (d: District, x: number, y: number) => fenceRuns(d.grid.rows, x, y);
function fence(ctx: CanvasRenderingContext2D, v: View, d: District, x: number, y: number) {
  const sh = v.tw * 0.2, segs = fenceLinks(d, x, y);
  const slab = (x0: number, y0: number, x1: number, y1: number, half: number) =>
    x0 === x1 ? [x + x0 - half, y + y0, x + x1 + half, y + y1] as const : [x + x0, y + y0 - half, x + x1, y + y1 + half] as const;
  if (isHedge(d, x, y)) {
    const H = sh * 1.05;
    for (const sg of segs) {
      const [a, b, c2, e] = slab(...sg, 0.13);
      box(ctx, v, a, b, c2, e, H, '#4a8c41', '#3b7a35', '#2f672b');
      // Leafy bumps along the top so it reads as a hedge.
      const [x0, y0, x1, y1] = sg;
      for (let i = 0; i <= 4; i++) {
        const tm = i / 4, p = toScreen(v, x + x0 + (x1 - x0) * tm, y + y0 + (y1 - y0) * tm);
        ctx.fillStyle = hash(x + i, y, 4) < 0.5 ? '#5aa04e' : '#529648';
        ctx.beginPath(); ctx.ellipse(p.x, p.y - H, v.tw * 0.07, v.tw * 0.04, 0, 0, 7); ctx.fill();
      }
    }
    return;
  }
  // Wooden picket fence: thin posts and two rails, pickets between them.
  const H = sh * 1.25;
  for (const sg of segs) {
    const [x0, y0, x1, y1] = sg;
    const [a, b, c2, e] = slab(x0, y0, x1, y1, 0.025);
    box(ctx, v, a, b, c2, e, H * 0.18, '#a77b4f', '#8c6440', '#76543a', { base: H * 0.3 });
    box(ctx, v, a, b, c2, e, H * 0.18, '#a77b4f', '#8c6440', '#76543a', { base: H * 0.7 });
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) * 6));
    for (let i = 0; i <= n; i++) {
      const tm = i / n, px = x + x0 + (x1 - x0) * tm, py = y + y0 + (y1 - y0) * tm, post = i === 0 || i === n;
      const w = post ? 0.045 : 0.025;
      box(ctx, v, px - w, py - w, px + w, py + w, post ? H * 1.05 : H * 0.92, '#c29a6a', '#9c7347', '#86613c');
    }
  }
}
function gardenGate(ctx: CanvasRenderingContext2D, v: View, d: District, x: number, y: number) {
  const sh = v.tw * 0.2;
  // Hedge posts either side of the path, an arch with roses over it.
  const ns = gateRunsNS(d.grid.rows, x, y);
  const posts = gatePosts(ns);
  for (const [x0, y0, x1, y1] of posts) box(ctx, v, x + x0, y + y0, x + x1, y + y1, sh * 1.1, '#4a8c41', '#3b7a35', '#2f672b');
  const a = ns ? toScreen(v, x + 0.15, y + 0.5) : toScreen(v, x + 0.5, y + 0.15), b = ns ? toScreen(v, x + 0.85, y + 0.5) : toScreen(v, x + 0.5, y + 0.85);
  ctx.strokeStyle = '#7a5530'; ctx.lineWidth = Math.max(2, v.tw / 30);
  ctx.beginPath(); ctx.moveTo(a.x, a.y - sh * 1.5); ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - sh * 2.4, b.x, b.y - sh * 1.5); ctx.stroke();
  ctx.fillStyle = '#e46b8f';
  for (let i = 0; i < 5; i++) { const tm = i / 4; ctx.beginPath(); ctx.arc(a.x + (b.x - a.x) * tm, a.y + (b.y - a.y) * tm - sh * (1.5 + Math.sin(tm * Math.PI) * 0.45), v.tw * 0.025, 0, 7); ctx.fill(); }
}
function phoneBooth(ctx: CanvasRenderingContext2D, v: View, x: number, y: number, night: boolean) {
  const sh = v.tw * 0.2;
  box(ctx, v, x + 0.38, y + 0.38, x + 0.62, y + 0.62, sh * 2.3, '#2b5fb0', '#2f6fd0', '#2459a8');
  const c = toScreen(v, x + 0.62, y + 0.62), w = toScreen(v, x + 0.38, y + 0.62);
  ctx.fillStyle = night ? 'rgba(255,230,150,0.9)' : 'rgba(210,235,255,0.85)';
  ctx.fillRect(Math.min(w.x, c.x) + 2, Math.min(w.y, c.y) - sh * 1.9, Math.abs(c.x - w.x) - 4, sh * 1.3);
  const tm = toScreen(v, x + 0.5, y + 0.5);
  drawGlyph(ctx, WORLD_SIGN.phone, tm.x, tm.y - sh * 2.6, v.tw * 0.15, '#ffffff', Math.max(1.2, v.tw * 0.01));
}
function noticeBoard(ctx: CanvasRenderingContext2D, v: View, x: number, y: number) {
  const sh = v.tw * 0.2;
  for (const u of [0.3, 0.7]) box(ctx, v, x + u - 0.03, y + 0.5, x + u + 0.03, y + 0.55, sh * 1.6, '#6b4a2c', '#5a3d24', '#4b331e');
  box(ctx, v, x + 0.25, y + 0.5, x + 0.75, y + 0.55, sh * 0.8, '#c39b6a', '#b48a58', '#9e7748', { base: sh * 1.0 });
  const cols = ['#fff6c2', '#ffd0d0', '#d6f0ff', '#ffffff'];
  for (let i = 0; i < 4; i++) {
    const p = toScreen(v, x + 0.32 + i * 0.1, y + 0.55);
    ctx.fillStyle = cols[i]; ctx.fillRect(p.x - 3, p.y - sh * (1.65 - (i % 2) * 0.2), 6, 6);
  }
}
function clothesBin(ctx: CanvasRenderingContext2D, v: View, x: number, y: number) {
  const sh = v.tw * 0.2;
  box(ctx, v, x + 0.4, y + 0.4, x + 0.75, y + 0.7, sh * 1.3, '#4f9d6b', '#3f8a5a', '#347a4d');
  const p = toScreen(v, x + 0.57, y + 0.55);
  drawGlyph(ctx, WORLD_SIGN.clothes, p.x, p.y - sh * 1.8, v.tw * 0.14, '#ffffff', Math.max(1.2, v.tw * 0.01));
}
function fountain(ctx: CanvasRenderingContext2D, v: View, x: number, y: number, now: number) {
  const sh = v.tw * 0.2;
  box(ctx, v, x + 0.15, y + 0.15, x + 0.85, y + 0.85, sh * 0.35, '#9fd4f5', '#c9c4ba', '#aaa59b');
  const c = toScreen(v, x + 0.5, y + 0.5);
  // Rippling water and a jet.
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1;
  const r = ((now / 900) % 1) * v.tw * 0.25;
  ctx.beginPath(); ctx.ellipse(c.x, c.y - sh * 0.35, r, r / 2, 0, 0, 7); ctx.stroke();
  box(ctx, v, x + 0.45, y + 0.45, x + 0.55, y + 0.55, sh * 0.9, '#e8e3d8', '#c9c4ba', '#aaa59b');
  ctx.fillStyle = 'rgba(190,230,255,0.85)';
  const jet = sh * (1.3 + Math.sin(now / 200) * 0.08);
  ctx.beginPath(); ctx.ellipse(c.x, c.y - jet, v.tw * 0.05, sh * 0.35, 0, 0, 7); ctx.fill();
}
function bench(ctx: CanvasRenderingContext2D, v: View, x: number, y: number) {
  const sh = v.tw * 0.2;
  box(ctx, v, x + 0.25, y + 0.45, x + 0.75, y + 0.6, sh * 0.22, '#a0703f', '#8a5d33', '#734d2a');
  box(ctx, v, x + 0.25, y + 0.42, x + 0.75, y + 0.47, sh * 0.5, '#a0703f', '#8a5d33', '#734d2a');
}
function cafeTable(ctx: CanvasRenderingContext2D, v: View, x: number, y: number, seed: number) {
  const sh = v.tw * 0.2;
  // Where the dollhouse has its table, or its noodle cart (props.ts terraceAt).
  if (terraceAt(x, y).cart) { const [a, b, c, e] = FOOT.noodleCart; box(ctx, v, x + a, y + b, x + c, y + e, sh * 1.1, '#e2a24a', '#c98a3a', '#a8702e'); return; }
  const m = TERRACE.at, p = toScreen(v, x + m, y + m);
  box(ctx, v, x + m - 0.04, y + m - 0.04, x + m + 0.04, y + m + 0.04, sh * 0.55, '#eee', '#ccc', '#aaa');
  const cols = ['#e2574c', '#2f8fce', '#f0b429', '#3aa76d'];
  ctx.fillStyle = cols[Math.floor(seed * 4)];
  ctx.beginPath(); ctx.ellipse(p.x, p.y - sh * 1.25, v.tw * 0.2, v.tw * 0.08, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y - sh * 1.3, v.tw * 0.1, v.tw * 0.035, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#555'; ctx.beginPath(); ctx.moveTo(p.x, p.y - sh * 0.5); ctx.lineTo(p.x, p.y - sh * 1.2); ctx.stroke();
}
function planter(ctx: CanvasRenderingContext2D, v: View, x: number, y: number) {
  const sh = v.tw * 0.2;
  box(ctx, v, x, y, x + 0.22, y + 0.22, sh * 0.25, '#5b8f45', '#9b7a5a', '#7f6249');
  const p = toScreen(v, x + 0.11, y + 0.11);
  ctx.fillStyle = '#4c9a4a';
  ctx.beginPath(); ctx.arc(p.x, p.y - sh * 0.45, v.tw * 0.06, 0, 7); ctx.fill();
}
function crates(ctx: CanvasRenderingContext2D, v: View, x: number, y: number) {
  const sh = v.tw * 0.2;
  if (hash(x, y, 13) < 0.5) box(ctx, v, x + 0.55, y + 0.5, x + 0.85, y + 0.8, sh * 0.5, '#c79a5b', '#a8804a', '#8e6b3d');
  if (hash(x, y, 14) < 0.4) box(ctx, v, x + 0.2, y + 0.6, x + 0.45, y + 0.85, sh * 0.35, '#5f86a8', '#4b6e8c', '#3e5c75');
}
function subway(ctx: CanvasRenderingContext2D, v: View, x: number, y: number) {
  const sh = v.tw * 0.2;
  poly(ctx, diamond(v, x + 0.2, y + 0.2).map((p, i) => (i === 0 || i === 1 ? p : p)), '#2c3440');
  box(ctx, v, x + 0.15, y + 0.15, x + 0.85, y + 0.25, sh * 0.6, '#e6e9ee', '#c5cad2', '#a8aeb8');
  const p = toScreen(v, x + 0.85, y + 0.85);
  ctx.strokeStyle = '#667'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - sh * 2.2); ctx.stroke();
  ctx.fillStyle = '#1f6fff';
  ctx.beginPath(); ctx.arc(p.x, p.y - sh * 2.4, v.tw * 0.09, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `700 ${Math.round(v.tw * 0.11)}px system-ui`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('M', p.x, p.y - sh * 2.4);
}
/** What a courier unloads at a van bay: two stacks of parcels and a hand truck (the van itself is in the traffic). */
const PARCELS = [[0.17, 0.32, 0.3, 0.5, 0.42], [0.31, 0.33, 0.43, 0.5, 0.5], [0.46, 0.32, 0.59, 0.5, 0.56], [0.6, 0.33, 0.72, 0.5, 0.7], [0.7, 0.44, 0.8, 0.56, 0.6]] as const;
function parcels(ctx: CanvasRenderingContext2D, v: View, x: number, y: number) {
  const sh = v.tw * 0.2;
  PARCELS.forEach(([x0, y0, x1, y1, h], i) => box(ctx, v, x + x0, y + y0, x + x1, y + y1, sh * h, i % 2 ? '#d9b27c' : '#c79a62', i % 2 ? '#c79a62' : '#b98a55', i % 2 ? '#a97c4a' : '#96703f'));
}
/** How solid someone getting in or out of a ride looks (owner QA, Dec 2026): they fade into the door over the second half
 *  of getting in, and out of it over the first half of getting out; going down the metro stairs they fade as they sink. */
export function boardAlpha(s: SimState, o: Onboard): number {
  const k = onboardK(s, o);
  if (o.phase === 'drive') return 0;
  // Through the back doors of a van you are seen all the way (stowaway.ts).
  if (o.mode === 'van' && dollhouse()) return 1;
  const sm = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
  return o.phase === 'in' ? 1 - sm((k - 0.45) / 0.55) : sm(k / 0.55);
}
/** How far down the metro stairs you are (storeys, ≤ 0). */
export const stairsSink = (s: SimState, o: Onboard) => (o.mode !== 'subway' ? 0 : -RIDE.stairs * (o.phase === 'in' ? onboardK(s, o) : 1 - onboardK(s, o)));
/** A van's load bed above the street, in storeys (dollhouse/van.ts, drawn 1.28 as tall). */
const vanCell = (v: Vehicle) => { const c = tileToCell(drawnAt(v)); return { x: c.x, y: c.y }; };
const LOAD_BED = (0.85 * 0.16) / (0.2 / 0.61237);
/** Traffic on screen (decision 188): how long a honk's label stays up (game minutes), headlight pools at night. */
export const TRAFFIC_LOOK = { honk: 0.5, beam: 4, beamR: 6, beamK: 0.75, hazard: '#ffb020' } as const;
/** A vehicle's boxes where it stands; at night head and tail lamps glow, and a hacked alarm blinks them amber. */
function vehicleParts(veh: Vehicle, nightK: number, blink: boolean): VehBox[] {
  const at = drawnAt(veh);
  const out: VehBox[] = [{ q: partCorners(at, veh.dir, { a0: -VEH[veh.kind].len / 2 - 0.15, a1: VEH[veh.kind].len / 2 + 0.15, c0: -VEH[veh.kind].wid / 2 - 0.15, c1: VEH[veh.kind].wid / 2 + 0.15, b: 0, h: 0, top: '', side: '' }), b: 0.004, h: 0, top: '#0b0d12', side: '#0b0d12' }];
  for (const p of vehParts(veh.kind, veh.paint, veh.kind === 'bike' ? riderOf(veh.id) : undefined)) {
    const lit = p.light && (blink && p.light !== 'sign' ? TRAFFIC_LOOK.hazard : nightK > 0.3 ? (p.light === 'head' ? '#fff6d0' : p.light === 'tail' ? '#ff3030' : '#ffcf40') : undefined);
    out.push({ q: partCorners(at, veh.dir, p), b: p.b, h: p.h, top: lit && p.light !== 'sign' ? lit : p.top, side: lit ?? p.side, glow: lit });
  }
  return out;
}
/** Headlight pools ahead of a vehicle, in the night shade's light format (tiles). */
function headBeams(veh: Vehicle): LightSource[] {
  const ux = Math.cos(veh.dir), uy = Math.sin(veh.dir), a = VEH[veh.kind].len / 2 + TRAFFIC_LOOK.beam, p = drawnAt(veh);
  return [{ x: p.x + ux * a, y: p.y + uy * a, r: veh.kind === 'bike' ? TRAFFIC_LOOK.beamR * 0.6 : TRAFFIC_LOOK.beamR, k: TRAFFIC_LOOK.beamK, kind: 'lamp' }];
}
/** A road out (QA notes): a New York style street sign on a pole, green with a white rim, and an arrow that points the
 *  way the road leads on screen. In a speedhunt it says until when the road is shut, in danger red, without the arrow. */
function gateSign(ctx: CanvasRenderingContext2D, v: View, d: District, x: number, y: number, shutTill: string | null) {
  const side = (Object.keys(d.gates) as Side[]).find((k) => GATES[k].some((c) => c.x === x && c.y === y));
  if (!side) return;
  const to = CITY[d.gates[side]!], shut = shutTill !== null;
  const o = OUTWARD[side];
  const p = toScreen(v, x + 0.5 - o.x * GATE_POLE.back, y + 0.5 - o.y * GATE_POLE.back), q = toScreen(v, x + 0.5 + o.x * 0.65, y + 0.5 + o.y * 0.65);
  const ang = Math.atan2(q.y - p.y, q.x - p.x);
  const h = v.tw * 0.55, ph = v.tw * 0.2, fs = Math.round(v.tw * 0.12);
  ctx.save();
  ctx.strokeStyle = dollhouse() ? '#4c3f68' : '#4a515c'; ctx.lineWidth = Math.max(2, v.tw * 0.025);
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - h); ctx.stroke();
  ctx.font = `800 ${fs}px system-ui, sans-serif`;
  const label = shut ? `🚧 ${t('Closed till {0}', shutTill).toUpperCase()}` : `${to.icon} ${to.name.toUpperCase()}`;
  const tw = artOn() ? labelWidth(ctx, label, fs) : ctx.measureText(label).width, aw = shut ? 0 : ph; // the arrow gets a square at the end of the plate
  const w = tw + aw + ph * 0.8, x0 = p.x - w / 2, y0 = p.y - h - ph;
  const doll = dollhouse(); // plum enamel with a cyan line and cream letters: the same board as the city's neon
  ctx.fillStyle = doll ? '#2a2042' : '#0f6b3c';
  roundRect(ctx, x0, y0, w, ph, ph * (doll ? 0.3 : 0.14)); ctx.fill();
  ctx.strokeStyle = shut ? NEON.danger : doll ? NEON.cyan : '#fff'; ctx.lineWidth = Math.max(1, ph * (shut ? 0.1 : 0.07));
  roundRect(ctx, x0 + ph * 0.09, y0 + ph * 0.09, w - ph * 0.18, ph - ph * 0.18, ph * (doll ? 0.22 : 0.08)); ctx.stroke();
  ctx.fillStyle = doll ? '#fff4e2' : '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  if (artOn()) drawLabel(ctx, label, x0 + ph * 0.4, y0 + ph / 2 + 1, y0 + ph / 2, fs); else ctx.fillText(label, x0 + ph * 0.4, y0 + ph / 2 + 1);
  if (shut) { ctx.restore(); return; }
  // The arrow: a shaft and a head, turned the way the road goes.
  const ax = x0 + w - ph * 0.3 - aw / 2, ay = y0 + ph / 2, L = aw * 0.36;
  ctx.translate(ax, ay); ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(L, 0); ctx.lineTo(L * 0.1, -L * 0.75); ctx.lineTo(L * 0.1, -L * 0.3); ctx.lineTo(-L, -L * 0.3);
  ctx.lineTo(-L, L * 0.3); ctx.lineTo(L * 0.1, L * 0.3); ctx.lineTo(L * 0.1, L * 0.75); ctx.closePath(); ctx.fill();
  ctx.restore();
}


// ---------- people ----------
/**
 * Fading at the edge of sight (playtest feedback, owner QA Dec 2026): someone or something coming into view fades in over 0.3 s.
 * Once it drops out of view it stays for 0.5 s, still fading in if it had only just appeared, so even a glimpse ends up solid,
 * then fades out over 0.5 s. Coming back into view picks up from the alpha it has, so walking along the edge of sight never
 * makes a model blink. Keyed per person or thing; entries not touched for a while are dropped.
 */
export const FADE = { in: 300, hold: 500, out: 500 };
export function fadeOf(key: string, visible: boolean, now: number, dtMs: number): number {
  let f = RS.fades.get(key);
  if (visible) {
    if (!f) { f = { a: 0, lastSeen: now, touched: now }; RS.fades.set(key, f); }
    f.lastSeen = now; f.touched = now;
    f.a = Math.min(1, f.a + dtMs / FADE.in);
    return f.a;
  }
  if (!f) return 0;
  f.touched = now;
  if (now - f.lastSeen < FADE.hold) { f.a = Math.min(1, f.a + dtMs / FADE.in); return f.a; }
  f.a -= dtMs / FADE.out;
  if (f.a <= 0) { RS.fades.delete(key); return 0; }
  return f.a;
}
/** Forget every fade (tests). */
export const clearFades = () => RS.fades.clear();
const sweepFades = (now: number) => { for (const [k, f] of RS.fades) if (now - f.touched > 2000) RS.fades.delete(k); };

// ---------- dead drops (key shards) ----------
/** Where you're headed (a couch, the safehouse, a friend's car): its pin, route and rings share one gold (decision 138). */
export const GPS = '#ffd646';
/** The street route from `from` to the goal, re-planned only once you've moved off the last plan's start. */
function gpsPath(s: SimState, from: Pos, to: Pos): Pos[] {
  const key = `${s.d}|${to.x},${to.y}`;
  if (RS.gpsCache && RS.gpsCache.key === key && Math.hypot(RS.gpsCache.at.x - from.x, RS.gpsCache.at.y - from.y) < 2) return RS.gpsCache.path;
  RS.gpsCache = { key, at: { ...from }, path: grid(s).path(from, to) };
  return RS.gpsCache.path;
}
/** Is a point (cells) on screen, give or take a cell? */
const nearView = (v: View) => (x: number, y: number) => { const p = toScreen(v, x, y); return p.x > -v.tw && p.x < v.w + v.tw && p.y > -v.tw && p.y < v.h + v.tw * 2; };
export function setHuntDebug(on: boolean) { RS.huntDebug = on; }
export function setPin(p: { at: Pos | null; walk: Pos } | null) { RS.pin = p; }
function gpsGround(ctx: CanvasRenderingContext2D, v: View, s: SimState, now: number, L: FxList | null) {
  const g0 = gpsGoal(s), pinOnly = !g0 && RS.pin;
  const e = g0 ?? (RS.pin ? { npc: null, at: RS.pin.walk, since: 0, live: false } : null);
  if (!e) return;
  // On the way to another district there is no goal here: only the way into the road to take (owner, Dec 2026).
  const onward = !!pinOnly && !RS.pin!.at;
  if (L) {
    // The dollhouse look: the same leash, route and pin as paint and a pin on the street.
    const r = s.runner, exact = !g0 && RS.pin?.at ? RS.pin.at : null, gc = exact ? spotToCell(exact) : tileToCell(e.at);
    if (!e.live) {
      if (e.npc !== null) { const hc = tileToCell(s.npcs[e.npc].pos), k = Math.min(1, Math.max(0, (Math.hypot(r.pos.x - s.npcs[e.npc].pos.x, r.pos.y - s.npcs[e.npc].pos.y) / GOAL_LEASH - 0.6) / 0.4)); sig.leash(L, hc, GOAL_LEASH / SCALE, k, now); }
      sig.goldRoute(L, gpsPath(s, r.pos, e.at), nearView(v), now, onward);
    }
    if (onward) return;
    if (exact) { const wc = tileToCell(e.at), d = Math.hypot(wc.x - gc.x, wc.y - gc.y), n = Math.min(12, Math.floor(d / 0.22)); for (let i = 1; i < n; i++) L.floor('dot', wc.x + ((gc.x - wc.x) * i) / n, wc.y + ((gc.y - wc.y) * i) / n, 0, 0.04, sig.GOLD); }
    // In the HQ the tapes glow by themselves: no pin over them.
    if (!shelfHere(s)) sig.goalPin(L, gc, now, true);
    return;
  }
  const r = s.runner, ring = (p: Pos, R: number) => ctx.ellipse(p.x, p.y, (R * v.tw) / Math.SQRT2 / SCALE, (R * th(v)) / Math.SQRT2 / SCALE, 0, 0, 7);
  ctx.save();
  if (!e.live) {
    // Stay with them: a dashed leash around your host, warming to red as you near its edge.
    if (e.npc !== null) {
      const hc = tileToCell(s.npcs[e.npc].pos), hp = toScreen(v, hc.x, hc.y);
      const k = Math.min(1, Math.max(0, (Math.hypot(r.pos.x - s.npcs[e.npc].pos.x, r.pos.y - s.npcs[e.npc].pos.y) / GOAL_LEASH - 0.6) / 0.4));
      ctx.setLineDash([4, 7]); ctx.lineDashOffset = now / 90;
      ctx.strokeStyle = `rgba(255,${Math.round(214 - 150 * k)},${Math.round(70 - 10 * k)},${0.6 + 0.35 * k})`;
      ctx.lineWidth = 2 + k;
      ctx.beginPath(); ring(hp, GOAL_LEASH); ctx.stroke();
    }
    // The route: a gold dashed line along the streets, flowing towards the goal.
    const path = gpsPath(s, r.pos, e.at);
    if (path.length > 1) {
      ctx.setLineDash([7, 6]); ctx.lineDashOffset = -now / 45; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath();
      const rc = tileToCell(r.pos), p0 = toScreen(v, rc.x, rc.y);
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < path.length; i += 2) { const c = tileToCell(path[i]), p = toScreen(v, c.x, c.y); ctx.lineTo(p.x, p.y); }
      const lc = tileToCell(path[path.length - 1]), lp = toScreen(v, lc.x, lc.y); ctx.lineTo(lp.x, lp.y);
      ctx.strokeStyle = 'rgba(8,10,18,0.55)'; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = GPS; ctx.lineWidth = 2.5; ctx.stroke();
      if (onward) {
        // It ends in an arrowhead, pointing out along the road.
        const bc = tileToCell(path[Math.max(0, path.length - 4)]), bp = toScreen(v, bc.x, bc.y), a = v.tw * 0.11;
        ctx.setLineDash([]); ctx.translate(lp.x, lp.y); ctx.rotate(Math.atan2(lp.y - bp.y, lp.x - bp.x));
        ctx.fillStyle = GPS; ctx.beginPath(); ctx.moveTo(a, 0); ctx.lineTo(-a * 0.6, -a * 0.8); ctx.lineTo(-a * 0.6, a * 0.8); ctx.closePath(); ctx.fill();
      }
    }
  }
  if (onward) { ctx.restore(); return; }
  // The pin: a pulsing gold ring on the ground, on the exact spot pressed on the map when it's a map waypoint.
  const exact = pinOnly && RS.pin!.at ? RS.pin!.at : null;
  const gc = exact ? spotToCell(exact) : tileToCell(e.at), gp = toScreen(v, gc.x, gc.y), pulse = (Math.sin(now / 260) + 1) / 2;
  if (exact) {
    // Pressed inside a building or a park: the route ends at the nearest street; a fine gold line goes the last bit.
    const wc = tileToCell(e.at), wp = toScreen(v, wc.x, wc.y);
    if (Math.hypot(wp.x - gp.x, wp.y - gp.y) > v.tw * 0.15) {
      ctx.setLineDash([2, 4]); ctx.lineCap = 'round'; ctx.strokeStyle = GPS; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.moveTo(wp.x, wp.y); ctx.lineTo(gp.x, gp.y); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,214,70,0.14)'; ctx.beginPath(); ring(gp, 3.3); ctx.fill();
  ctx.strokeStyle = GPS; ctx.lineWidth = 2.5; ctx.beginPath(); ring(gp, 3.3); ctx.stroke();
  ctx.globalAlpha = 0.45 * (1 - pulse); ctx.lineWidth = 1.5; ctx.beginPath(); ring(gp, 3.3 + pulse * 4); ctx.stroke();
  ctx.restore();
}
/**
 * A dead drop: a scuffed black case wedged at the kerb with a blinking status LED, a cyan glow on the
 * ground, signal arcs rising from it and a holo tag of the shard floating above (playtest feedback:
 * the clues are hacker gear, not jigsaw pieces).
 */
/** One pigeon: a shadow on the ground, a grey body, darker head and an iridescent neck; wings beat when it flies. */
function pigeon(ctx: CanvasRenderingContext2D, v: View, b: Bird, now: number) {
  const g = toScreen(v, b.x, b.y), k = v.tw / 64, lift = b.z * v.tw;
  const x = g.x, y = g.y - lift, f = b.face;
  // Shadow: smaller and fainter the higher it is.
  ctx.fillStyle = `rgba(0,0,0,${Math.max(0.05, 0.22 - b.z * 0.12).toFixed(3)})`;
  ctx.beginPath(); ctx.ellipse(g.x, g.y, 2.6 * k, 1.2 * k, 0, 0, 7); ctx.fill();
  // Wings: two flicking strokes while flying.
  if (b.flap) {
    const w = Math.sin(now / 55 + b.x * 9) * 3.2 * k;
    ctx.strokeStyle = '#9aa0a9'; ctx.lineWidth = 1.6 * k; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 3.6 * k, y - 1 * k - w); ctx.lineTo(x, y - 1.6 * k); ctx.lineTo(x + 3.6 * k, y - 1 * k - w); ctx.stroke();
  }
  // Body and tail.
  ctx.fillStyle = '#8f949d';
  ctx.beginPath(); ctx.ellipse(x, y - 1.6 * k, 2.6 * k, 1.6 * k, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#5d626b';
  ctx.beginPath(); ctx.moveTo(x - f * 2 * k, y - 1.8 * k); ctx.lineTo(x - f * 4 * k, y - 1.2 * k); ctx.lineTo(x - f * 3.6 * k, y - 2.2 * k); ctx.closePath(); ctx.fill();
  // Neck sheen and head; the head dips to peck.
  const hx = x + f * 2.2 * k, hy = y - (3.2 - b.peck * 1.8) * k;
  ctx.fillStyle = (Math.floor(now / 1600 + b.x * 3) & 1) ? '#5f9a7e' : '#8a6ca6';
  ctx.beginPath(); ctx.ellipse(x + f * 1.6 * k, y - 2.4 * k, 1 * k, 0.9 * k, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#4f545c';
  ctx.beginPath(); ctx.arc(hx, hy, 1.1 * k, 0, 7); ctx.fill();
  ctx.fillStyle = '#d9a35a';
  ctx.fillRect(hx + f * 0.9 * k - (f < 0 ? 0.9 * k : 0), hy - 0.2 * k, 0.9 * k, 0.5 * k);
}
function deadDrop(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, scale: number, now: number, seed: number) {
  const s = scale, tm = now + seed * 4000;
  const pulse = 0.5 + 0.5 * Math.sin(tm / 420);
  ctx.save();
  // Ground glow.
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 16 * s);
  g.addColorStop(0, `rgba(46,230,255,${(0.28 + 0.14 * pulse).toFixed(3)})`); g.addColorStop(1, 'rgba(46,230,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(p.x, p.y, 16 * s, 8 * s, 0, 0, 7); ctx.fill();
  // The case: an isometric box (top, left and right faces).
  const w = 6.5 * s, h = 3.2 * s, z = 4 * s, y0 = p.y - 1 * s;
  ctx.fillStyle = '#0c1118'; ctx.beginPath(); ctx.moveTo(p.x - w, y0); ctx.lineTo(p.x, y0 + h); ctx.lineTo(p.x, y0 + h - z); ctx.lineTo(p.x - w, y0 - z); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#151c27'; ctx.beginPath(); ctx.moveTo(p.x + w, y0); ctx.lineTo(p.x, y0 + h); ctx.lineTo(p.x, y0 + h - z); ctx.lineTo(p.x + w, y0 - z); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#273244'; ctx.beginPath(); ctx.moveTo(p.x, y0 - h - z); ctx.lineTo(p.x + w, y0 - z); ctx.lineTo(p.x, y0 + h - z); ctx.lineTo(p.x - w, y0 - z); ctx.closePath(); ctx.fill();
  // Edge highlight and a vent stripe.
  ctx.strokeStyle = 'rgba(46,230,255,.55)'; ctx.lineWidth = 0.6 * s;
  ctx.beginPath(); ctx.moveTo(p.x - w, y0 - z); ctx.lineTo(p.x, y0 - h - z); ctx.lineTo(p.x + w, y0 - z); ctx.stroke();
  // Status LED: a double blink every 1.6 s.
  const ph = (tm % 1600) / 1600, on = ph < 0.08 || (ph > 0.16 && ph < 0.24);
  ctx.fillStyle = on ? '#7ff6ff' : '#0f5560';
  ctx.beginPath(); ctx.arc(p.x + w * 0.45, y0 - z * 0.45, 0.8 * s, 0, 7); ctx.fill();
  if (on) { ctx.fillStyle = 'rgba(127,246,255,.35)'; ctx.beginPath(); ctx.arc(p.x + w * 0.45, y0 - z * 0.45, 2.2 * s, 0, 7); ctx.fill(); }
  // Signal arcs rising and fading.
  ctx.lineWidth = 1.2 * s; ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const u = ((tm / 1300) + k / 3) % 1;
    ctx.strokeStyle = `rgba(46,230,255,${(0.7 * (1 - u)).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(p.x, y0 - z - 2 * s, (3 + u * 9) * s, Math.PI * 1.25, Math.PI * 1.75); ctx.stroke();
  }
  // Holo tag: a chip outline with the shard icon, bobbing.
  const ty = p.y - 24 * s - Math.sin(tm / 300) * 2.5 * s, r = 9 * s;
  ctx.fillStyle = 'rgba(8,22,30,.85)'; ctx.strokeStyle = SHARD; ctx.lineWidth = 1.4 * s;
  roundRect(ctx, p.x - r, ty - r, r * 2, r * 2, 3 * s); ctx.fill(); ctx.stroke();
  // Chip pins.
  ctx.strokeStyle = 'rgba(46,230,255,.7)'; ctx.lineWidth = 1 * s;
  for (const k of [-0.45, 0, 0.45]) {
    ctx.beginPath(); ctx.moveTo(p.x + k * r, ty - r); ctx.lineTo(p.x + k * r, ty - r - 2.2 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.x + k * r, ty + r); ctx.lineTo(p.x + k * r, ty + r + 2.2 * s); ctx.stroke();
  }
  drawGlyph(ctx, WORLD_SIGN.shard, p.x, ty + r * 0.08, r * 1.3, '#ffffff', Math.max(1.2, r * 0.12));
  ctx.restore();
}

// ---------- the hologram in a ping (playtest feedback) ----------
function ghostLayer(v: View, dpr: number) {
  const K = 1.7; // larger than life, so it reads as a projection, not a person
  const w = v.tw * 0.5 * K, h = v.tw * 0.62 * K;
  const hood = RS.runnerHood, key = `${v.tw.toFixed(2)}|${dpr}|${hood ?? ''}`;
  if (RS.ghostCache?.key === key) return RS.ghostCache;
  const L = RS.ghostCache?.L ?? RS.makeLayer();
  (L as { isolate?: boolean }).isolate = true;
  L.width = Math.ceil(w * dpr); L.height = Math.ceil(h * dpr);
  const c = L.getContext('2d')!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  const still: Anim = { x: 0, y: 0, phase: 0, face: 1, moving: 0 };
  figure(c, { ...v, tw: v.tw * K }, { x: w / 2, y: h * 0.97 }, 'hacker', still, 0.31, { big: true, hood });
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = tint(PAL.ping, 0.6);
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'source-over';
  RS.ghostCache = { key, L, w, h };
  return RS.ghostCache;
}
/** A glitching white hologram over a ping's centre: sliced, jittered and flickering, like a bad signal. */
function pingGhost(ctx: CanvasRenderingContext2D, v: View, p: { x: number; y: number }, fade: number, now: number) {
  const dpr = ctx.getTransform().a || 1;
  const g = ghostLayer(v, dpr);
  const x0 = p.x - g.w / 2, y0 = p.y - g.h + v.tw * 0.04;
  const tick = Math.floor(now / 90), burst = hash(tick, 3, 7) < 0.18;
  const bands = 5;
  ctx.save();
  ctx.globalAlpha = fade * (0.7 + 0.25 * hash(tick, 1, 2));
  for (let i = 0; i < bands; i++) {
    const by = y0 + (g.h * i) / bands, bh = g.h / bands + 0.5;
    const jx = (hash(tick, i, 11) - 0.5) * g.w * (burst ? 0.35 : 0.08);
    ctx.save();
    ctx.beginPath(); ctx.rect(x0 - g.w, by, g.w * 3, bh); ctx.clip();
    ctx.drawImage(g.L as unknown as CanvasImageSource, x0 + jx, y0, g.w, g.h);
    ctx.restore();
  }
  // Scanlines over it.
  ctx.globalAlpha = fade * 0.35;
  ctx.fillStyle = tint(PAL.ping, 0.6);
  for (let yy = y0 + ((now / 40) % 4); yy < y0 + g.h; yy += 4) ctx.fillRect(x0 + g.w * 0.15, yy, g.w * 0.7, 1);
  ctx.restore();
}
/** The faint outline round a local whose outfit counts toward crowd cover: a thin cyan capsule round the body (#63). */
export const CROWD_OUTLINE = { alpha: 0.5, width: 1.2, color: NEON.cyan };
function crowdOutline(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  ctx.save();
  ctx.globalAlpha *= CROWD_OUTLINE.alpha; ctx.strokeStyle = CROWD_OUTLINE.color; ctx.lineWidth = CROWD_OUTLINE.width * scale;
  roundRect(ctx, x - 6.5 * scale, y - 29 * scale, 13 * scale, 31 * scale, 6.5 * scale); ctx.stroke();
  ctx.restore();
}
// ---------- overlays above heads ----------
/** How big the words drawn in the world (speech bubbles, name plates) are, on top of the zoom: the app's Interface size
 *  setting sets it (1 = as designed), so text in the city grows with the menus. */
export const worldText = { k: 1 };
/** A contact's green, on their name plate. */
const CONTACT = '#1f7a4d';
/** Plate colours for the ranks: steel for the boss (the white kit's shadow side), bronze for elites. */
export const RANK_PLATE = { boss: '#4c5566', elite: '#8a5a14' };
/** A name plate over someone who matters: your nemesis (red) or a contact (green). */
function plate(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, scale: number, bg: string, icon?: string) {
  if (dollhouse()) { float.tag(ctx, x, y, text, bg, icon); return; }
  scale *= worldText.k;
  ctx.save();
  ctx.font = `800 ${Math.round(5.2 * scale)}px system-ui`;
  const ic = icon ? 6 * scale : 0, w = ctx.measureText(text).width + 7 * scale + ic, h = 8 * scale;
  ctx.fillStyle = bg; roundRect(ctx, x - w / 2, y - h, w, h, h / 2); ctx.fill();
  if (icon) drawGlyph(ctx, icon, x - w / 2 + 5 * scale, y - h / 2, 5.4 * scale, '#ffffff', Math.max(1, 0.8 * scale));
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + ic / 2, y - h / 2 + 0.5);
  ctx.restore();
}
/** The portrait's spotlight backdrop (`bare` has none), under the 3D snapshot (#57). */
export function portraitBackdrop(ctx: CanvasRenderingContext2D, W: number, H: number, opts: { nemesis?: boolean; tint?: string; bare?: boolean } = {}, look: Look = 'hunter') {
  if (opts.bare) return;
  // Friendly faces in the dollhouse look: a plum wall in lamplight, like the rooms round them.
  const home = dollhouse() && look !== 'hunter' && !opts.nemesis;
  const g = ctx.createRadialGradient(W / 2, H * 0.45, 2, W / 2, H * 0.5, W * 0.7);
  g.addColorStop(0, opts.tint ?? (opts.nemesis ? '#5a1a22' : home ? PAL.plumLight : '#24345a')); g.addColorStop(1, home ? PAL.plum : '#0c1020');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
/** Who is coming: a head and shoulders in shadow on the backdrop, until the real picture is there (decision 358). */
export function portraitShade(ctx: CanvasRenderingContext2D, W: number, H: number, opts: { bare?: boolean; full?: boolean } = {}) {
  if (opts.bare || opts.full) return;
  ctx.fillStyle = 'rgba(12,8,22,0.42)';
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.4, H * 0.155, H * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(W / 2, H * 1.04, H * 0.38, H * 0.4, 0, 0, Math.PI * 2); ctx.fill();
}
/** The neon rim round a framed portrait (NEON colours, #57), over the 3D snapshot. */
export function portraitFrame(ctx: CanvasRenderingContext2D, W: number, H: number, look: Look, opts: { nemesis?: boolean; bare?: boolean } = {}) {
  if (opts.bare) return;
  const rim = portraitRim(look, opts.nemesis), lw = Math.max(1.5, W * 0.025);
  ctx.save();
  if (rim !== PAL.cream) { ctx.shadowColor = rim; ctx.shadowBlur = lw * 3; } // a painted trim doesn't glow
  ctx.strokeStyle = rim; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.rect(lw / 2, lw / 2, W - lw, H - lw); ctx.stroke();
  ctx.restore();
}
function bubble(ctx: CanvasRenderingContext2D, x: number, y: number, say: string, scale: number, alpha = 1) {
  scale *= worldText.k;
  // The lead emoji becomes the game's own sprite; no emoji is ever drawn as text in the world (#63).
  const { icon, text } = sayParts(say);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `600 ${Math.round(12 * scale)}px system-ui, sans-serif`;
  const ic = icon ? 13 * scale : 0;
  const w = Math.min(200 * scale, ctx.measureText(text).width + 16 * scale + ic), h = 22 * scale;
  // A hard drop shadow, not a blurred one: canvas blur is costly every frame and bubbles come in bursts (QA notes).
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  roundRect(ctx, x - w / 2, y - h - 7 * scale + 2, w, h, 10 * scale); ctx.fill();
  ctx.fillStyle = '#fff';
  roundRect(ctx, x - w / 2, y - h - 7 * scale, w, h, 10 * scale); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 5 * scale, y - 7.5 * scale); ctx.lineTo(x, y); ctx.lineTo(x + 4 * scale, y - 7.5 * scale); ctx.fill();
  ctx.fillStyle = '#1d2330'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (icon) drawGlyph(ctx, icon, x - w / 2 + 5 * scale + ic / 2, y - h / 2 - 7 * scale, ic * 0.95, '#1d2330', Math.max(1.2, 1.7 * scale));
  ctx.fillText(text, x + ic / 2, y - h / 2 - 7 * scale, w - 10 * scale - ic);
  ctx.restore();
}
/** A card with its top-left and bottom-right corners cut: the radio's shape, unlike the round chat bubble. */
function chamfer(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number) {
  ctx.beginPath(); ctx.moveTo(x + c, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - c); ctx.lineTo(x + w - c, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + c); ctx.closePath();
}
/** What a radio call needs beyond its words: the look (rank hook), the callsign, when it started and the clock. */
export type RadioDraw = { look: RadioLook; call: string | null; at: number; now: number; calm: boolean; seed: number };
/**
 * A hunter's radio call (QA round, Dec 2026): a transmission, not a chat bubble. No icon: cut corners, a neon edge,
 * signal bars, the callsign on a tab, mono words, faint scanlines and a jagged stem down to the speaker. It crackles in
 * (alpha flicker, a sideways jitter) unless reduced motion is on. Every size goes through `scale`, so the Interface
 * size setting grows it with the rest of the world text.
 */
export function radioCard(ctx: CanvasRenderingContext2D, x: number, y: number, say: string, scale: number, alpha: number, r: RadioDraw) {
  scale *= worldText.k;
  const L = r.look, { text } = sayParts(say), cr = radioCrackle(r.now - r.at, r.calm);
  const big = L.weight === 800, fs = (big ? 13 : 12) * scale;
  ctx.save();
  ctx.globalAlpha = alpha * cr.alpha;
  x += cr.dx * scale;
  ctx.font = `${L.weight} ${Math.round(fs)}px ui-monospace, Menlo, Consolas, monospace`;
  const bw = 2.4 * scale, bg = 1.4 * scale, barsW = L.bars * bw + (L.bars - 1) * bg, padL = 7 * scale, gap = 6 * scale, padR = 9 * scale;
  const w = Math.min((big ? 250 : 220) * scale, ctx.measureText(text).width + padL + barsW + gap + padR), h = (big ? 26 : 22) * scale;
  const x0 = x - w / 2, bottom = y - 7 * scale, y0 = bottom - h, c = 5 * scale, cy = y0 + h / 2;
  // Hard shadow, then the card, then a wide faint edge under the sharp one for a cheap neon glow (no canvas blur).
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; chamfer(ctx, x0, y0 + 2, w, h, c); ctx.fill();
  ctx.fillStyle = L.bg; chamfer(ctx, x0, y0, w, h, c); ctx.fill();
  ctx.strokeStyle = L.edge; ctx.lineJoin = 'miter';
  ctx.globalAlpha = alpha * cr.alpha * 0.25; ctx.lineWidth = 3.5 * scale; ctx.stroke();
  ctx.globalAlpha = alpha * cr.alpha; ctx.lineWidth = Math.max(1, 1.3 * scale); ctx.stroke();
  // Scanlines across the card.
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let sy = y0 + 3 * scale; sy < bottom - 2 * scale; sy += 3 * scale) ctx.fillRect(x0 + c, sy, w - 2 * c, Math.max(0.6, 0.6 * scale));
  // The stem: a jagged signal line down to the speaker, not a speech tail.
  ctx.beginPath(); ctx.moveTo(x - 1.5 * scale, bottom); ctx.lineTo(x + 2 * scale, bottom + 2.6 * scale); ctx.lineTo(x - 1.6 * scale, bottom + 4.6 * scale); ctx.lineTo(x, y);
  ctx.lineWidth = Math.max(1, 1.4 * scale); ctx.stroke();
  // Signal bars, rising, bottoms on a line; an unlit bar is a dim outline of the edge colour.
  const lit = signalBars(L, r.now, r.seed, r.calm), bx = x0 + padL, bb = cy + 4 * scale;
  for (let i = 0; i < L.bars; i++) {
    const bh = (3 + (5.5 * i) / Math.max(1, L.bars - 1)) * scale;
    ctx.globalAlpha = alpha * cr.alpha * (i < lit ? 1 : 0.25);
    ctx.fillStyle = L.edge; ctx.fillRect(bx + i * (bw + bg), bb - bh, bw, bh);
  }
  ctx.globalAlpha = alpha * cr.alpha;
  // The callsign on a tab above the card's top edge.
  if (r.call) {
    ctx.font = `800 ${Math.round(6.5 * scale)}px ui-monospace, Menlo, Consolas, monospace`;
    const tw = ctx.measureText(r.call).width + 6 * scale, th = 8.5 * scale, tx = x0 + c, ty = y0 - th + 1;
    ctx.fillStyle = L.tag; ctx.fillRect(tx, ty, tw, th);
    ctx.fillStyle = L.tagInk; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(r.call, tx + 3 * scale, ty + th / 2 + 0.5);
    ctx.font = `${L.weight} ${Math.round(fs)}px ui-monospace, Menlo, Consolas, monospace`;
  }
  ctx.fillStyle = L.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const tx = bx + barsW + gap;
  ctx.fillText(text, tx, cy + 0.5, x0 + w - padR - tx);
  ctx.restore();
}
function badge(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, r: number, bg: string) {
  if (dollhouse()) { float.pin(ctx, x, y, text, r, bg); return; }
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  drawGlyph(ctx, text, x, y + r * 0.05, r * 1.35, '#000000', Math.max(1, r * 0.14));
}
/** The way out's own colour, on the street, the map and the console. */
export const DOOR_COL = '#3ddc84';
const tint = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`; };
/** The world's fixed signs and badges, as glyph names. */
export const WORLD_SIGN = { phone: 'phone', clothes: 'shirt', shard: 'shard', exitOpen: 'door', exitShut: 'lock', lift: 'car', reveal: 'ping', revealed: 'shield', chase: 'bang', look: 'ask', clue: 'signal', rival: 'walk', call: 'phone', contact: 'star', fixer: 'chat', card: 'shard', nemesis: 'skull', boss: 'crown', elite: 'rank' } as const;

/** The size range of chat bubbles and radio cards, as a multiple of their design size (12 px words). They no longer grow
 *  with the camera zoom past `max` (QA, Dec 2026): a desktop window zooms cells to ~2.5x and the words reached ~30 px,
 *  twice the HUD's. Capped, they read like the rest of the interface on every screen; the Interface size setting still
 *  grows them. */
export const BUBBLE_SCALE = { min: 0.85, max: 1.1 };
/** A bubble's scale for a camera `scale` (cell width / 64). */
export const bubbleScale = (scale: number) => Math.min(BUBBLE_SCALE.max, Math.max(BUBBLE_SCALE.min, scale));
/** How long a speech bubble takes to fade out at the end of its time (ms). */
export const BUBBLE_FADE = 400;
/** `catch`: the hunter's radio call when they grab you, louder than their other calls. `at`: when it was said (ms, the
 *  radio crackles in from then). A hunter's 📻 line and every `catch` are drawn as a radio card, not a chat bubble. */
export type Bubble = { who: { kind: 'npc' | 'hunter' | 'rival' | 'walker' | 'guest' | 'runner'; id: number }; say: string; until: number; tone?: 'catch'; at?: number; /** Heard from inside a shut dumpster: the words, without showing who or where. */ overheard?: boolean };

// ---------- frame ----------
/** An offscreen 2D layer: a canvas in the browser, a recorded Skia picture in the React Native port. */
export type Layer = { width: number; height: number; getContext(kind: '2d'): CanvasRenderingContext2D | null };
/** Swap how offscreen layers are made (the React Native port draws them with Skia). */
export function setLayerFactory(f: () => Layer) { RS.makeLayer = f; resetRender('layer'); }
// ---------- night (decisions 99–104) ----------
/** Dark over everything, with holes under every light and along every beam. Drawn at half resolution into its own layer. */
/** Ladder stroke widths on screen (decision 177): a rail and its outline, both growing with the zoom. */
export const ladderWidth = (tw: number) => { const fill = Math.max(1.6, tw / 34); return { fill, edge: fill + 2 * Math.max(1, tw / 90) }; };
function strokeLadder(ctx: CanvasRenderingContext2D, pts: number[], w: number, color: string) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'butt'; ctx.beginPath();
  for (let i = 0; i < pts.length; i += 4) { ctx.moveTo(pts[i], pts[i + 1]); ctx.lineTo(pts[i + 2], pts[i + 3]); }
  ctx.stroke(); ctx.restore();
}
/** Screen outlines of the buildings near cell (x, y) that are drawn after it (in front), at their current walls-down height. */
function frontHulls(v: View, d: District, x: number, y: number, sh: number) {
  const out: { x: number; y: number }[][] = [], rows = d.grid.rows;
  for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) {
    const X = x + i, Y = y + j;
    if (i + j === 0 || !rows[Y] || X >= rows[Y].length) continue;
    if (rows[Y][X] !== '#' && !isShop(d, X, Y)) continue;
    const h = storiesAt(d, X, Y) * sh * (RS.wallF.get(`${d.kind}:${X}:${Y}`) ?? 1);
    const N = toScreen(v, X, Y), E = toScreen(v, X + 1, Y), S = toScreen(v, X + 1, Y + 1), W = toScreen(v, X, Y + 1);
    out.push([W, S, E, lift(E, h), lift(N, h), lift(W, h)]);
  }
  return out;
}
function nightShade(ctx: CanvasRenderingContext2D, v: View, s: SimState, k: number, lights: { x: number; y: number; r: number; k: number }[], fans: { x: number; y: number }[][]) {
  const q = 0.34, w = Math.ceil(v.w * q), h = Math.ceil(v.h * q); // soft darkness needs few pixels (decision 74)
  const L = RS.shadeLayer ?? (RS.shadeLayer = RS.makeLayer());
  (L as { isolate?: boolean }).isolate = true;
  if (L.width !== w || L.height !== h) { L.width = w; L.height = h; RS.shadeSig = ''; }
  // Battery (decision 74): with no beam in view and the camera still, last frame's darkness is still right.
  const rc = tileToCell(s.runner.pos), rp = toScreen(v, rc.x, rc.y);
  const sig = fans.length ? '' : [Math.round(toScreen(v, 0, 0).x), Math.round(toScreen(v, 0, 0).y), v.tw.toFixed(2), k.toFixed(2), blackout(s) ? 1 : 0, lights.length, lights.reduce((a, l) => a + Math.round(l.x * 7 + l.y * 13), 0), RS.ladderGlow.length, Math.round(rp.x), Math.round(rp.y), v.w, v.h].join(',');
  if (sig && sig === RS.shadeSig) { ctx.drawImage(L as unknown as CanvasImageSource, 0, 0, v.w, v.h); return; }
  RS.shadeSig = sig;
  const c = L.getContext('2d')!;
  c.setTransform(q, 0, 0, q, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, v.w, v.h);
  // Deep blue night; a blackout is nearly black.
  c.fillStyle = blackout(s) ? `rgba(3,4,12,${0.84 * k})` : `rgba(6,10,30,${0.74 * k})`;
  c.fillRect(0, 0, v.w, v.h);
  c.globalCompositeOperation = 'destination-out';
  for (const l of lights) {
    const cc = tileToCell(l), p = toScreen(v, cc.x, cc.y), R = (l.r / SCALE) * v.tw * 0.8;
    if (p.x < -R || p.x > v.w + R || p.y < -R * 2 || p.y > v.h + R) continue;
    const grd = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
    grd.addColorStop(0, `rgba(0,0,0,${0.95 * l.k})`); grd.addColorStop(0.55, `rgba(0,0,0,${0.6 * l.k})`); grd.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = grd;
    // Taller than the ground pool: the light also falls on walls and people standing in it.
    c.beginPath(); c.ellipse(p.x, p.y - R * 0.2, R, R * 0.7, 0, 0, 7); c.fill();
  }
  // Ladders glow through the veil (reflective paint, decision 177), except where a building in front covers them.
  for (const lg of RS.ladderGlow) {
    c.save(); c.beginPath(); c.rect(-v.w, -v.h, v.w * 3, v.h * 3);
    for (const hl of lg.hulls) { c.moveTo(hl[0].x, hl[0].y); for (const p of hl.slice(1)) c.lineTo(p.x, p.y); c.closePath(); }
    c.clip('evenodd');
    strokeLadder(c, lg.pts, lg.w, `rgba(0,0,0,${LADDER_NIGHT_GLOW})`);
    c.restore();
  }
  for (const f of fans) {
    c.fillStyle = 'rgba(0,0,0,0.8)';
    c.beginPath(); c.moveTo(f[0].x, f[0].y); for (let i = 1; i < f.length; i++) c.lineTo(f[i].x, f[i].y); c.closePath(); c.fill();
  }
  // You always keep a faint outline of the street around you.
  const RR = v.tw * 0.9;
  const g2 = c.createRadialGradient(rp.x, rp.y, 0, rp.x, rp.y, RR);
  g2.addColorStop(0, 'rgba(0,0,0,0.35)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g2; c.beginPath(); c.ellipse(rp.x, rp.y, RR, RR * 0.6, 0, 0, 7); c.fill();
  c.globalCompositeOperation = 'source-over';
  ctx.drawImage(L as unknown as CanvasImageSource, 0, 0, v.w, v.h);
}
/** A flashlight beam as a fan of screen points, cut short where a wall or fence blocks it. */
export function beamFan(s: SimState, h: Hunter): { x: number; y: number }[] {
  const g = grid(s), f = faceOf(s, h), N = 10, pts: Pos[] = [{ ...h.pos }];
  for (let i = 0; i <= N; i++) {
    const a = f - NIGHT.beam.half + (2 * NIGHT.beam.half * i) / N;
    const cx = Math.cos(a), cy = Math.sin(a);
    let d = 1;
    for (; d < NIGHT.beam.reach; d += 0.25) {
      const tm = { x: Math.floor(h.pos.x + cx * d), y: Math.floor(h.pos.y + cy * d) };
      if (g.blocksSight(tm)) break;
    }
    pts.push({ x: h.pos.x + cx * d, y: h.pos.y + cy * d });
  }
  // It leaves the lamp where the hunter is drawn (between tiles).
  const at = h.climb ? h.pos : glide(h), ox = at.x - h.pos.x, oy = at.y - h.pos.y;
  return pts.map((p) => ({ x: p.x + ox, y: p.y + oy })); // tile space; converted per view in drawBeam / nightShade
}
const fanToScreen = (v: View, f: Pos[]) => f.map((p) => { const c = tileToCell(p); return toScreen(v, c.x, c.y); });
/** The ground a hunter watches, in the 2D look: three zones, green where nothing you do bothers them, amber to red where it does. */
function drawWatch(ctx: CanvasRenderingContext2D, v: View, at: Pos, rays: Float32Array, zones: Zones, heat: Zones, face: number, k: number) {
  const area = (most: number) => { rays.forEach((d, i) => { const a = (i / rays.length) * Math.PI * 2, off = Math.abs(Math.atan2(Math.sin(a - face), Math.cos(a - face))), q = Math.min(d, off <= VISION.half ? most : Math.min(most, VISION.round)) / SCALE, p = toScreen(v, at.x + Math.cos(a) * q, at.y + Math.sin(a) * q); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }); ctx.closePath(); };
  ctx.save(); ctx.lineWidth = 1.5;
  for (const z of [2, 1, 0] as const) {
    ctx.fillStyle = ctx.strokeStyle = heat[z] <= 0 ? NEON.mint : heat[z] < 0.45 ? NEON.amber : NEON.danger;
    // Each zone's own band only: the nearer one is left out.
    ctx.beginPath(); area(zones[z]); if (z) area(zones[z - 1]);
    ctx.globalAlpha = [0.3, 0.22, 0.14][z] * k; ctx.fill('evenodd');
    ctx.beginPath(); area(zones[z]); ctx.globalAlpha = [0.7, 0.5, 0.35][z] * k; ctx.stroke();
  }
  ctx.restore();
}
/** The beam itself: a cool white cone over the dark, brightest at the lamp, and a glare when it's on you. */
function drawBeam(ctx: CanvasRenderingContext2D, v: View, s: SimState, h: Hunter, fan: Pos[], onYou: boolean, now: number) {
  const pts = fanToScreen(v, fan), o = pts[0];
  // Raise the lamp to hand height.
  const lift0 = v.tw * 0.28;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const mid = pts[Math.floor(pts.length / 2)], len = Math.max(...pts.slice(1).map((p) => Math.hypot(p.x - o.x, p.y - o.y)), 1);
  const grd = ctx.createRadialGradient(o.x, o.y - lift0, 0, o.x, o.y - lift0, len * 1.05);
  grd.addColorStop(0, 'rgba(240,248,255,0.85)'); grd.addColorStop(0.3, 'rgba(220,235,255,0.42)'); grd.addColorStop(0.8, 'rgba(205,225,255,0.16)'); grd.addColorStop(1, 'rgba(200,220,255,0)');
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.moveTo(o.x, o.y - lift0); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.closePath(); ctx.fill();
  // Crisp edges, so the cone reads as a beam and you can judge where it ends.
  ctx.strokeStyle = 'rgba(230,240,255,0.28)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(o.x, o.y - lift0); ctx.lineTo(pts[1].x, pts[1].y); ctx.moveTo(o.x, o.y - lift0); ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y); ctx.stroke();
  // Where it lands: a bright oval on the ground.
  const hx = o.x + (mid.x - o.x) * 0.72, hy = o.y + (mid.y - o.y) * 0.72, HR = Math.max(10, len * 0.22);
  const hs = ctx.createRadialGradient(hx, hy, 0, hx, hy, HR);
  hs.addColorStop(0, 'rgba(255,255,245,0.45)'); hs.addColorStop(1, 'rgba(255,255,245,0)');
  ctx.fillStyle = hs; ctx.beginPath(); ctx.ellipse(hx, hy, HR, HR * 0.55, 0, 0, 7); ctx.fill();
  // The lamp.
  ctx.fillStyle = 'rgba(255,255,240,0.95)'; ctx.beginPath(); ctx.arc(o.x, o.y - lift0, v.tw * 0.03, 0, 7); ctx.fill();
  if (onYou) {
    // Glare: it's pointed straight at you.
    const R = v.tw * (0.45 + 0.08 * Math.sin(now / 90));
    const gl = ctx.createRadialGradient(o.x, o.y - lift0, 0, o.x, o.y - lift0, R);
    gl.addColorStop(0, 'rgba(255,255,255,0.9)'); gl.addColorStop(0.25, 'rgba(255,250,220,0.35)'); gl.addColorStop(1, 'rgba(255,250,220,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(o.x, o.y - lift0, R, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(o.x - R * 1.6, o.y - lift0); ctx.lineTo(o.x + R * 1.6, o.y - lift0); ctx.stroke();
  }
  ctx.restore();
  void s; void RS.beamView;
}
/** Cells whose things you can't see from inside a dumpster unless they're in the slit: props, interactables. */
const LID_HIDES = new Set<Cell>(['b', 'B', 'F', 'C', 'W', 'S', 'V', 'T', 'N', 'K']);
/** Peeking (decision 173): the head pops up and the lid lifts in `open` ms, ducks back in `shut` ms; the lid's front edge
 *  rises up to `lift` story heights (a story is 0.2 tile widths of screen height) and the view grows with it. */
export const PEEK_ANIM = { open: 220, shut: 160, lift: 0.8 };
/** The blanket is pulled up and thrown off, and you go through the restroom's door, in this many ms. */
const BLANKET = { up: 620, off: 260 }, WC_DOOR_MS = 260, DOORSTEP = 2.5;
/** The lid of the dumpster you climb into or out of (figure.ts): up before you go over the edge, down after you. */
function binClimb(): typeof RS.binOpen {
  const c = RS.climb, u = RPS.u, up = (a: number, b: number) => ease(0, (u - a) / (b - a));
  const k = !c ? 0 : playing(RPS) === 'hide' ? up(0.1, 0.5) : playing(RPS) === 'hideIn' ? 1 - up(0.45, 1) : playing(RPS) === 'emerge' ? up(0, 0.25) * (1 - up(0.7, 1)) : 0;
  // From behind it is thrown right over, to hang down the front: standing up it would be in the way of your head, and of the view.
  if (k > 0.01) return { ...c!, k, lift: 1.9, over: c!.side < 2 ? undefined : 4.3 };
  // Digging from outside: you push it up before you lean in and let it down as you come up with what you found.
  const q = RS.dig && playing(RPS)?.startsWith('search') ? up(0.06, 0.2) * (1 - up(0.8, 0.94)) : 0;
  // From behind it stays low, or it would hide you.
  return q > 0.01 ? { ...RS.dig!, k: q, lift: RS.dig!.side < 2 ? 1.9 : 0.3 } : null;
}
/** Your ear in a phone booth, from where you stand: the receiver's place while you call (cells; world height). */
const EAR = { x: -0.025, y: 0.053, h: 0.593 };
/** A dumpster's rim above its floor, in figure units of a big (hero) figure: 0.21 tile widths over 0.0155. */
const BIN_RIM = 13.5;
const PEEKP = new Float32Array(PN);
/** Your pose peeking out (decision 173): sunk under the rim with the lid down, head and hands up over it at `k` = 1,
 *  with a slow look left and right. */
function peekPose(rp: Float32Array | null, k: number, now: number) {
  const P = PEEKP;
  if (rp) P.set(rp); else P.fill(0);
  P[PWU] = 1; P[PWL] = 1;
  P[PLIFT] = -14 + 10 * k; P[PDROP] = 0; P[PSQ] = 0; P[PLEAN] = 0.15 * k; P[PLIE] = 0;
  P[PFX] = 2.4; P[PFY] = 1.2 - 3 * k; P[PBX] = 1.8; P[PBY] = 1.4 - 3 * k;
  P[PHX] = 0.25 * Math.sin(now / 900) * k; P[PHY] = 0;
  return P;
}
export function peekOpen(s: SimState, now: number) {
  const r = s.runner, want = r.hiding && r.peek != null && !s.travel ? 1 : 0, dt = Math.max(0, Math.min(100, now - RS.peekA.at));
  RS.peekA.at = now;
  if (r.peek != null && (RS.peekA.k < 0.05 || r.peek === RS.peekA.side)) RS.peekA.side = r.peek;
  else if (r.peek != null && r.peek !== RS.peekA.side) { RS.peekA.k = Math.max(0, RS.peekA.k - dt / PEEK_ANIM.shut); if (RS.peekA.k <= 0) RS.peekA.side = r.peek; return { k: RS.peekA.k, side: RS.peekA.side }; }
  RS.peekA.k = want ? Math.min(1, RS.peekA.k + dt / PEEK_ANIM.open) : Math.max(0, RS.peekA.k - dt / PEEK_ANIM.shut);
  if (!r.hiding) RS.peekA.k = 0;
  return { k: RS.peekA.k, side: RS.peekA.side };
}
/** The view from inside a dumpster (decision 173): with the lid down there is none; peeking, a cone
 *  from the middle of the edge you peek over, widening as the lid comes up. */
function lidView(s: SimState, now: number) {
  const g = grid(s), r = s.runner, bin = r.bin ?? r.pos;
  const pk = peekOpen(s, now), open = ease(2, pk.k), e = binEdge(bin, pk.side);
  const reach = PEEK.reach * open, half = PEEK.half * (0.35 + 0.65 * open);
  const has = (p: Pos) => {
    if (Math.hypot(p.x - bin.x, p.y - bin.y) < 2) return true;
    return open > 0.05 && peekSees(s, p, reach);
  };
  let fanTiles: Pos[] | null = null;
  const fanOf = () => {
    if (fanTiles) return fanTiles;
    const o = e.o, fan: Pos[] = [{ ...o }];
    for (let i = 0; i <= 12; i++) {
      const a = e.a - half + (2 * half * i) / 12, cx = Math.cos(a), cy = Math.sin(a);
      let d = 1;
      for (; d < reach; d += 1) { const tm = { x: Math.floor(o.x + cx * d), y: Math.floor(o.y + cy * d) }; if (d > 2 && g.blocksSight(tm)) break; }
      d = Math.min(d, Math.max(reach, 0.01));
      fan.push({ x: o.x + cx * d, y: o.y + cy * d });
    }
    return (fanTiles = fan);
  };
  // On screen the view starts at the rim of that edge, where your eyes are, not on the ground under it.
  const fanScreen = (v: View) => { const pts = fanToScreen(v, fanOf()); pts[0] = { x: pts[0].x, y: pts[0].y - v.tw * 0.2 * (1.17 + PEEK_ANIM.lift * open) }; return pts; };
  const draw = (ctx: CanvasRenderingContext2D, v: View) => {
    const pts = fanScreen(v);
    // Grey wash over everything outside the view: the map stays readable, nothing alive shows.
    const q = 0.5, w = Math.ceil(v.w * q), hh = Math.ceil(v.h * q);
    const L = RS.lidLayer ?? (RS.lidLayer = RS.makeLayer());
    (L as { isolate?: boolean }).isolate = true;
    if (L.width !== w || L.height !== hh) { L.width = w; L.height = hh; }
    const c = L.getContext('2d')!;
    c.setTransform(q, 0, 0, q, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, v.w, v.h);
    // Grey and still: buildings and streets stay readable, washed of colour; nothing alive shows. Darker with the lid down.
    c.fillStyle = `rgba(30,32,40,${0.84 - 0.22 * open})`; c.fillRect(0, 0, v.w, v.h);
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = '#000';
    if (open > 0.02) { c.beginPath(); c.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y); c.closePath(); c.fill(); }
    c.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.drawImage(L as unknown as CanvasImageSource, 0, 0, v.w, v.h);
    if (open > 0.02) {
    // Soft light through the lid: a warm glow fading with distance from the crack, a few slat shadows and a thin bright edge.
    const o = pts[0], far = pts[Math.floor(pts.length / 2)], reachPx = Math.max(Math.hypot(far.x - o.x, far.y - o.y), 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, reachPx * 1.1);
    glow.addColorStop(0, 'rgba(255,236,190,0.42)'); glow.addColorStop(0.5, 'rgba(255,220,170,0.14)'); glow.addColorStop(1, 'rgba(255,220,170,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.moveTo(o.x, o.y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(8,8,14,0.22)'; ctx.lineWidth = Math.max(1.5, v.tw * 0.04);
    for (let i = 2; i < pts.length - 1; i += 3) { ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,240,200,0.3)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(pts[1].x, pts[1].y); ctx.moveTo(o.x, o.y); ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y); ctx.stroke();
    }
    ctx.restore();
  };
  return { has, draw, fan: fanScreen, up: open > 0.05 };
}
/** Asleep (playtest feedback): eyes shut. The street goes dark around you; nobody alive shows, only the red pulse of
 *  footsteps you half hear when a hunter comes within 12 tiles. */
function sleepView(s: SimState, now: number) {
  const r = s.runner;
  if (now - RS.sleepAt > 500) RS.sleepAlpha = 0; // a fresh sleep fades in
  RS.sleepAt = now;
  RS.sleepAlpha = Math.min(1, RS.sleepAlpha + RS.frameDt / 900);
  const has = (p: Pos) => Math.hypot(p.x - r.pos.x, p.y - r.pos.y) < 1.5;
  const ring = (v: View) => { const c = tileToCell(r.pos), p = toScreen(v, c.x, c.y), R = v.tw * 0.55; return Array.from({ length: 12 }, (_, i) => ({ x: p.x + Math.cos((i / 12) * Math.PI * 2) * R, y: p.y + Math.sin((i / 12) * Math.PI * 2) * R * 0.5 })); };
  const draw = (ctx: CanvasRenderingContext2D, v: View) => {
    const b = shelterBed(s), c = b ? { x: b.x + 0.3, y: b.y + yourBed(b.x) } : tileToCell(r.pos), p = toScreen(v, c.x, c.y);
    ctx.save();
    const grd = ctx.createRadialGradient(p.x, p.y - 8 * (v.tw / 64), v.tw * 0.25, p.x, p.y - 8 * (v.tw / 64), v.tw * 1.4);
    grd.addColorStop(0, `rgba(2,3,8,${0.55 * RS.sleepAlpha})`); grd.addColorStop(1, `rgba(2,3,8,${0.96 * RS.sleepAlpha})`);
    ctx.fillStyle = grd; ctx.fillRect(0, 0, v.w, v.h);
    for (const h of huntersHere(s)) {
      const d = Math.hypot(h.pos.x - r.pos.x, h.pos.y - r.pos.y);
      if (d > 12) continue;
      const hc = tileToCell(h.pos), hp = toScreen(v, hc.x, hc.y);
      const ang = Math.atan2(hp.y - p.y, hp.x - p.x), R = v.tw * 0.9, k = (now / 700 + h.id * 0.3) % 1;
      ctx.strokeStyle = `rgba(${dangerRGB},${(1 - k) * (1 - d / 14) * 0.9 * RS.sleepAlpha})`; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(p.x + Math.cos(ang) * R, p.y + Math.sin(ang) * R * 0.6, 6 + k * 16, ang - 0.9, ang + 0.9); ctx.stroke();
    }
    ctx.restore();
  };
  return { has, draw, fan: ring, up: false };
}
/** `waypoints`: where you just sent the hero (tile units); buildings open up around them as they do around you. */
/** The drone (decision 174): a dark quadcopter hanging high over the roofs, its searchlight sweeping below; red and
 *  steady once it has you, then the zap. Drawn over the world (it flies above everything). */
function drawDrone(ctx: CanvasRenderingContext2D, v: View, s: SimState, me: { pos: Pos; h: number }, now: number) {
  const dr = s.drone!, scale = v.tw / 64, c = tileToCell(dr.pos), base = me.h, ground = lifted(v, c, base), air = { x: ground.x, y: ground.y - 7 * v.tw * 0.2 };
  const lock = dr.phase === 'lock', leave = dr.phase === 'leave', R = (16 / SCALE) * v.tw * 0.5 * (lock ? 0.35 : 1);
  ctx.save();
  if (!leave) {
    // The light: a cone down to a pool on the roofs.
    const col = lock ? '255,59,79' : '190,235,255', pulse = lock ? 0.75 + 0.25 * Math.sin(now / 90) : 1;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(${col},${(0.1 * pulse).toFixed(3)})`;
    ctx.beginPath(); ctx.moveTo(air.x - 4 * scale, air.y); ctx.lineTo(ground.x - R, ground.y); ctx.lineTo(ground.x + R, ground.y); ctx.lineTo(air.x + 4 * scale, air.y); ctx.closePath(); ctx.fill();
    const g = ctx.createRadialGradient(ground.x, ground.y, 0, ground.x, ground.y, R);
    g.addColorStop(0, `rgba(${col},${(0.35 * pulse).toFixed(3)})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ground.x, ground.y, R, R / 2, 0, 0, 7); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  // The body: four rotors blurring, a lamp underneath.
  const bob = Math.sin(now / 300) * 2 * scale;
  ctx.translate(air.x, air.y + bob);
  ctx.fillStyle = '#15121c'; ctx.strokeStyle = '#3a3448'; ctx.lineWidth = 2 * scale;
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(dx * 9 * scale, dy * 4.5 * scale); ctx.stroke();
    ctx.fillStyle = `rgba(200,210,230,${(0.25 + 0.15 * Math.sin(now / 25 + dx + dy)).toFixed(3)})`;
    ctx.beginPath(); ctx.ellipse(dx * 9 * scale, dy * 4.5 * scale - 1.5 * scale, 6 * scale, 2 * scale, 0, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#15121c'; ctx.beginPath(); ctx.ellipse(0, 0, 6 * scale, 3.5 * scale, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = lock ? NEON.danger : '#bfefff'; ctx.beginPath(); ctx.arc(0, 2.5 * scale, 1.8 * scale, 0, 7); ctx.fill();
  ctx.restore();
}
/** Roof heat over your head (decision 174): a drone sign that fills amber after two hours up and red as a drone gets likely. */
function heatMeter(ctx: CanvasRenderingContext2D, v: View, p: { x: number; y: number }, heat: number, now: number, doll = false) {
  if (heat < 0.25) return;
  const scale = v.tw / 64, k = Math.min(1, heat / 4), x = p.x - 22 * scale, y = p.y - 46 * scale, R = 8 * scale;
  const colr = heat >= 2.5 ? NEON.danger : heat >= 1 ? '#ffb02e' : 'rgba(255,255,255,0.75)';
  if (doll) { sig.heatGauge(ctx, x, y, scale, k, heat >= 1 ? colr : '#8d8aa6', (gx, gy, size, c) => drawGlyph(ctx, 'drone', gx, gy, size, c, Math.max(1.1, 1.4 * scale))); return; }
  ctx.save();
  ctx.globalAlpha = heat >= 1 ? 0.8 + 0.2 * Math.sin(now / (heat >= 2.5 ? 140 : 400)) : 0.7;
  ctx.fillStyle = 'rgba(8,10,18,0.7)'; ctx.beginPath(); ctx.arc(x, y, R + 2 * scale, 0, 7); ctx.fill();
  ctx.strokeStyle = colr; ctx.lineWidth = 2.5 * scale; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); ctx.stroke();
  drawGlyph(ctx, 'drone', x, y, 11 * scale, colr, Math.max(1.1, 1.4 * scale));
  ctx.restore();
}
/** Zapped: sparks crackle round you while you lie stunned. */
function stunSparks(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, scale: number, now: number) {
  ctx.save(); ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 1.6 * scale; ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const a = now / 120 + i * 1.26, r0 = 6 * scale, r1 = 14 * scale + 3 * scale * Math.sin(now / 50 + i);
    ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * r0, p.y - 12 * scale + Math.sin(a) * r0 * 0.6);
    ctx.lineTo(p.x + Math.cos(a + 0.3) * (r0 + r1) / 2, p.y - 12 * scale + Math.sin(a - 0.3) * r1 * 0.4); ctx.lineTo(p.x + Math.cos(a) * r1, p.y - 12 * scale + Math.sin(a) * r1 * 0.6); ctx.stroke();
  }
  ctx.restore();
}
/** Screen point of cell point `c` standing `h` storeys up. */
const lifted = (v: View, c: Pos, h: number) => { const p = toScreen(v, c.x, c.y); return h ? { x: p.x, y: p.y - h * v.tw * 0.2 } : p; };
/** Draw order for someone `h` storeys up: after the building they stand on, before the ones in front of it. */
const liftDepth = (c: Pos, h: number) => (h > 0.05 ? Math.max(c.x + c.y, Math.floor(c.x) + Math.floor(c.y) + 1.5) : c.x + c.y);
/** Where somebody is, how high (storeys), and their hold on the ladder they are on (climb.ts). */
type Level = { pos: Pos; h: number; climb?: OnLadder };
/** Between two levels (decision 174): where someone is along a climb or a cable ride, and how high (storeys). */
function between(from: Pos, to: Pos, h0: number, h1: number, k: number, verb: string, cable?: Parameters<typeof cableAt>[0]): Level {
  if (verb === 'ride' && cable) { const c = cableAt(cable, k); return { pos: { x: c.x * SCALE, y: c.y * SCALE }, h: Math.max(h1, c.h - CABLE_HANG) }; }
  // Ladders: out from the wall while you climb, then over the edge onto the roof; down is the same backwards.
  const up = h1 >= h0, foot = up ? from : to, top = up ? to : from, st = Math.abs(h1 - h0), base = Math.min(h0, h1), c = climbAt(k, st, up);
  const ax = Math.abs(top.x - foot.x) > Math.abs(top.y - foot.y), dx = ax ? Math.sign(top.x - foot.x) : 0, dy = ax ? 0 : Math.sign(top.y - foot.y) || -1, out = OUT * SCALE;
  // The ladder stands at the edge of the foot's tile, the figure in the middle of it.
  const hang = { x: foot.x - 0.5 - dx * out, y: foot.y - 0.5 - dy * out }, on = ease(0, Math.min(1, c.on / 0.6)), over = ease(0, Math.min(1, c.over / 0.95));
  const pos = c.over > 0 ? { x: hang.x + (top.x - hang.x) * over, y: hang.y + (top.y - hang.y) * over } : { x: foot.x + (hang.x - foot.x) * on, y: foot.y + (hang.y - foot.y) * on };
  return { pos, h: base + c.h, climb: { x: foot.x / SCALE, y: foot.y / SCALE, dx, dy, roof: Math.max(h0, h1) * STOREY, on: c.on, over: c.over, up } };
}
/** Where you are and how high (storeys), between levels too: the camera follows this. */
export function runnerLevel(s: SimState): Level {
  const r = s.runner, R = roofs(s), tm = traversal(s);
  if (!tm) return { pos: r.pos, h: r.z ? roofStoreys(R, r.pos) : 0 };
  const a = r.current?.action, cable = tm.verb === 'ride' && a?.kind === 'spot' ? R.cables[a.dest ?? -1] : undefined;
  return between(tm.from, tm.to, tm.fromZ, tm.toZ, tm.k, tm.verb, cable);
}
function hunterLevel(s: SimState, h: Hunter): Level {
  const R = roofs(s), c = h.climb;
  if (!c) return { pos: h.pos, h: h.z ? roofStoreys(R, h.pos) : 0 };
  const k = Math.min(1, Math.max(0, (s.t - c.t0) / Math.max(1e-6, c.until - c.t0)));
  const h0 = h.z ? roofStoreys(R, c.from) : 0, h1 = c.z ? roofStoreys(R, c.to) : 0;
  return between(c.from, c.to, h0, h1, k, 'climb');
}
/** Half a barrier's width, in cells. */
const BARRIER_HALF = 0.42;
/** Where a speedhunt's barriers stand in a district: the middle (cells) and the way the planks run. `open` 0..1 swings each
 *  on one end, out of the district (at the metro: off the stairs), till the way is clear. */
export function roadblocks(d: District, g: { rows: readonly string[]; CW: number; CH: number }, open = 0): { x: number; y: number; ax: number; ay: number }[] {
  const at = Object.keys(d.gates).flatMap((side) => GATES[side as Side].map((c) => { const o = OUTWARD[side as Side]; return { x: c.x + 0.5 - o.x * 0.2, y: c.y + 0.5 - o.y * 0.2, o }; }));
  if (d.hasSubway) for (let y = 0; y < g.CH; y++) { const x = g.rows[y].indexOf('S'); if (x >= 0) at.push({ x: x + 0.5, y: y + 0.93, o: { x: 0, y: 1 } }); }
  const c = Math.cos(open * SWING), k = Math.sin(open * SWING);
  return at.map(({ x, y, o }) => {
    const wx = Math.abs(o.y), wy = Math.abs(o.x), ax = wx * c + o.x * k, ay = wy * c + o.y * k;
    return { x: x + (ax - wx) * BARRIER_HALF, y: y + (ay - wy) * BARRIER_HALF, ax, ay };
  });
}
/** How far a barrier swings open (radians), and how long it takes (ms). */
const SWING = 1.45, SWING_MS = 450;
/** The same barrier in the classic look: two striped planks on posts, a lamp at each end. */
function plainBarrier({ x, y, ax, ay }: { x: number; y: number; ax: number; ay: number }, open: boolean, on: boolean): VehBox[] {
  const lamp = open ? NEON.mint : NEON.danger;
  const box = (u0: number, u1: number, w: number, b: number, h: number, c: string, glow?: string): VehBox => {
    const at = (u: number, q: number) => ({ x: x + u * ax - q * ay, y: y + u * ay + q * ax });
    return { q: [at(u0, -w), at(u1, -w), at(u1, w), at(u0, w)], b, h, top: c, side: c, glow };
  };
  const planks = [0.35, 0.85].flatMap((b) => Array.from({ length: 7 }, (_, i) => box(-0.42 + i * 0.12, -0.3 + i * 0.12, 0.02, b, 0.32, i % 2 ? '#f4f4f0' : '#ff7a1f')));
  return [...planks, ...[-0.32, 0.32].flatMap((u) => [box(u - 0.025, u + 0.025, 0.05, 0, 1.2, '#5a6172'), box(u - 0.04, u + 0.04, 0.04, 1.2, 0.2, on ? lamp : '#3a3148', on ? lamp : undefined)])];
}
/** The backdoor in the classic look, as plain boxes: a frame, the light behind it, the leaf on its hinge (and a shed). */
function plainDoor(D: Backdoor, open: number, way: boolean): VehBox[] {
  const w = DOOR.half, H = DOOR.h / STOREY, a = open * 1.75, at = (out: number, u: number) => ({ x: D.x + D.nx * out + D.ny * u, y: D.y + D.ny * out + D.nx * u });
  const box = (o0: number, o1: number, u0: number, u1: number, b: number, h: number, c: string, glow?: string): VehBox => ({ q: [at(o0, u0), at(o1, u0), at(o1, u1), at(o0, u1)], b, h, top: c, side: c, glow });
  // The hinge is on the post away from the camera, which lies at -w along the wall whichever way it faces.
  const hang = (out: number, u: number) => at(0.07 + out * Math.cos(a) + u * Math.sin(a), -w + u * Math.cos(a) - out * Math.sin(a));
  return [
    ...(D.shed ? [box(-0.36, 0, -w - 0.07, w + 0.07, 0, H + 0.3, '#8a90a2')] : []),
    box(0, 0.02, -w, w, 0.02, H, open > 0.02 ? '#fff0c4' : '#0b0e18', open > 0.02 ? '#fff0c4' : undefined),
    box(0, 0.11, -w - 0.06, -w, 0, H + 0.1, '#2b3146'), box(0, 0.11, w, w + 0.06, 0, H + 0.1, '#2b3146'), box(0, 0.13, -w - 0.06, w + 0.06, H, 0.34, '#232a3d'),
    box(0.13, 0.145, -w * 0.6, w * 0.6, H + 0.1, 0.14, way ? NEON.mint : NEON.amber, way ? NEON.mint : NEON.amber),
    { q: [hang(0, 0), hang(0.03, 0), hang(0.03, 2 * w), hang(0, 2 * w)], b: 0.05, h: H - 0.06, top: '#5a6480', side: '#5a6480' },
  ];
}
export function drawWorld(ctx: CanvasRenderingContext2D, v: View, s: SimState, now: number, dtMs: number, bubbles: Bubble[], target: Pos | null = null, spot: Pos | null = null, waypoints: Pos[] = []) {
  // The world is drawn in 3D only: until the renderer is up (native GL starts a moment after the first frame), nothing.
  if (!RS.R3) { ctx.clearRect(0, 0, v.w, v.h); return; }
  const d = CITY[s.d], g = grid(s);
  const nightK = v.scene ? Math.max(nightOf(s.t), v.scene.night) : nightOf(s.t);
  RS.blackoutNow = blackout(s);
  // Hiding in a dumpster (decision 104): only a slit of view from under the lid; the rest is a grey, still map.
  const lid = s.scout ? null : s.runner.hiding && !s.travel ? lidView(s, now) : s.runner.sleep && !s.travel ? sleepView(s, now) : null;
  const inLid = (p: Pos) => !lid || lid.has(p);
  { const r0 = s.runner, c0 = r0.bin && lid && r0.hiding ? cellOf(r0.bin) : null; RS.binOpen = c0 && RS.peekA.k > 0.01 ? { x: c0.x, y: c0.y, k: ease(0, RS.peekA.k), side: RS.peekA.side, lift: PEEK_ANIM.lift } : binClimb(); }
  ctx.clearRect(0, 0, v.w, v.h);
  if (dollhouse()) { float.begin(worldText.k, v.tw / 64); if (v.pill) float.reserve(v.pill); }
  if (v.stage) { drawStage(ctx, v, s, d, now, dtMs); return; }
  // The dollhouse look's effects are things in the 3D street (dollhouse/marks.ts); null = the classic look's canvas versions below.
  const L: FxList | null = dollhouse() ? RS.R3!.marks() : null, near = nearView(v);
  const people: Fig[] = [];
  const vis = sees(s);
  // A friend's flat (bugHunt.ts) is drawn over the cells round their house: whoever is on the street there would stand in it.
  const over = s.stay?.flat ? s.stay.house : null, inFlat = (p: Pos) => { if (!over) return false; const c = tileToCell(p); return c.x > over.x - 0.1 && c.y > over.y - 0.1 && c.x < over.x + FLAT + 0.1 && c.y < over.y + FLAT + 0.1; };
  const seen = (p: Pos) => !inFlat(p) && vis.has(g.key({ x: Math.round(p.x), y: Math.round(p.y) }));
  // A hunter shows as far off as they see you (decision 319), further than the street itself does.
  // In their HQ the walls are cut down to your knees, so you see who is in there with you, whatever room they are in.
  const inThere = inHq(s, s.runner.pos), hunterSeen = (h: Hunter) => seen(h.pos) || seesHunter(s, h) || (inThere && inHq(s, h.pos));
  // Someone up on a roof (decision 174): from the street you see them only along the roof's edge.
  const R = roofs(s), up = onRoof(s);
  // With the scout drone up (decision 228) you look down from it: roofs too, and the houses open round what it finds.
  const air = s.scout?.at ?? null, seenAt = (p: Pos, z: number) => (z > 0 && !up && !air ? seesAcross(R, g, s.runner.pos, 0, p, 1, 40) : seen(p));
  // Whoever is on a ladder hangs in front of the wall: you see them if you see its foot, up to the moment they step over the edge.
  const levelSeen = (l: Level) => (l.climb && l.climb.over < 0.6 ? seen({ x: l.climb.x * SCALE, y: l.climb.y * SCALE }) : seenAt(l.pos, l.h));
  const me = runnerLevel(s);
  RS.frameDt = dtMs;
  const wps = s.travel ? [] : waypoints.map(tileToCell);
  RS.heroFoci = 1 + wps.length; RS.fociUp = me.h > 0 && !me.climb && !s.travel && !v.over;
  // In a room the street keeps its signs, rings and name tags to itself (indoor audit): only what is in the room is said.
  const indoors = (v.roomK ?? 0) > 0.5 && !!v.room, sameRoom = (p: Pos) => { const q = v.room, c = tileToCell(p); return !!q && c.x >= q.x0 && c.x < q.x1 && c.y >= q.y0 && c.y < q.y1; };
  const inside = roomIn(s), centreOf = (c: Pos) => ({ x: c.x + 0.5, y: c.y + 0.5 });
  // The hunters you see: whatever house stands before one of them goes down (decision 355), and stays down for a moment after, so it
  // doesn't bob up and down while they walk along the edge of your sight.
  const inSight = s.travel ? [] : huntersHere(s).filter((h) => inLid(h.pos) && (hunterSeen(h) || now - (RS.fades.get(`h${h.id}`)?.lastSeen ?? -Infinity) < FADE.hold));
  RS.foci = s.travel ? [] : [tileToCell(me.pos), ...wps, ...(target ? [tileToCell(target)] : []), ...(spot ? [tileToCell(spot)] : []),
    ...inSight.map((h) => tileToCell(h.pos)),
    // The whole room you are in, its front area too: no house may stand before a part of it.
    ...(inside ? [centreOf(inside), centreOf(roomDoorCell(g.rows, inside.x, inside.y) ?? inside)] : []),
    // A night at a host's: their house opens up (decision 75).
    ...(s.stay ? [{ x: s.stay.house.x + 0.5, y: s.stay.house.y + 0.5 }] : []),
    // People around you stay visible too (decision 71).
    ...s.npcs.filter((n) => !npcInBed(s, n) && Math.hypot(n.pos.x - (air ?? s.runner.pos).x, n.pos.y - (air ?? s.runner.pos).y) < 24 && seen(n.pos)).map((n) => tileToCell(n.pos))];
  const first = 1 + wps.length + (target ? 1 : 0) + (spot ? 1 : 0); RS.huntFoci = v.clear ? [0, 0] : [first, first + inSight.length];
  if (v.clear) RS.foci = v.clear;
  // How high each focus stands (decision 174). Up on a roof, what you tapped and your waypoints are up there too (the
  // roof's height under them); hunters stand where they are; people and houses are on the street.
  const upHere = (p: Pos | null | undefined) => (me.h > 0 && p ? roofStoreys(R, p) : 0);
  RS.fociZ = s.travel ? [] : [me.h, ...wps.map((w) => upHere({ x: w.x * SCALE, y: w.y * SCALE })), ...(target ? [upHere(target)] : []), ...(spot ? [upHere(spot)] : []),
    ...inSight.map((h) => hunterLevel(s, h).h)];
  // Visible cell range (generous margin for tall buildings).
  const inView = (x: number, y: number) => {
    const p = toScreen(v, x + 0.5, y + 0.5);
    return p.x > -v.tw && p.x < v.w + v.tw && p.y > -v.tw * 0.5 && p.y < v.h + v.tw * 3;
  };
  // A closed place shows nothing of its inside unless you are in it (or have picked its lock).
  const shutFrom = (x: number, y: number) => { const c = roomCell(g, centre({ x, y })); return !!c && !(inside && inside.x === c.x && inside.y === c.y) && locked(s, c); };
  // What stays up in front of you turns to glass there: up on a roof a taller building, on the street a closed place. Asleep too, not in a dumpster.
  const glassMe = tileToCell(me.climb || me.h > 0 ? me.pos : anims.get('runner') ?? me.pos), glass = s.travel || s.stay || v.over || (lid && s.runner.hiding) || inside ? null
    : glassFor(g.CW, g.CH, glassMe, me.h, (x, y) => (me.h > 0 ? R.h[y * g.CW + x] === me.h : R.st[y * g.CW + x] === 0),
      (x, y) => { const st = R.st[y * g.CW + x]; return st > me.h + 0.01 && (RS.fociUp || (isShop(d, x, y) && shutFrom(x, y))) ? st : 0; });
  const sprites: Sprite[] = [];
  // With gatecrash.exe running the barriers let you through: they swing open, their lamps turn mint and the signs name the next district again.
  const barred = roadsShut(s) && !v.scene && !v.over, shutTill = barred && shutIn(s) ? hhmm(s.speed!.hunt!.until) : null;
  for (let k = 0; k < g.CW + g.CH - 1; k++)
    for (let x = Math.max(0, k - g.CH + 1); x <= Math.min(g.CW - 1, k); x++) {
      const y = k - x;
      if (!inView(x, y)) continue;
      const tm = g.rows[y][x] as Cell;
      if (lid && LID_HIDES.has(tm) && !lid.has({ x: (x + 0.5) * SCALE, y: (y + 0.5) * SCALE })) continue;
      // The geometry is already on the GPU; only the walls-down factors and the gate signs are worked out here.
      if (tm === '#' || isShop(d, x, y)) wallFactor(v, d, x, y, tm !== '#', storiesAt(d, x, y), tm !== '#' && shutFrom(x, y));
      else if (tm === 'G' && !indoors && !v.scene && !v.over) sprites.push({ depth: x + y + 1, draw: () => gateSign(ctx, v, d, x, y, shutTill) });
    }
  // Roof gear without 3D (decision 174): ladders as two rails up the wall, cables as a sagging line between masts.
  // Ladders (decision 177): safety yellow over a near-black outline, so they stand out on every wall; at night their
  // strokes are also cut out of the night veil (nightShade), where no building in front covers them.
  RS.ladderGlow = [];
  for (const l of R.ladders) {
    const c = tileToCell(l.foot), hgt = storiesAt(d, l.cell.x, l.cell.y);
    if (!inView(Math.floor(c.x), Math.floor(c.y))) continue;
    const strokes = () => {
      // Where the 3D ladder is (render3d.ts roofGear), rung for rung: at the wall, its middle on the tile's edge.
      const sh = v.tw * 0.2, o = l.face === 'S' ? { x: 0.08, y: 0 } : { x: 0, y: 0.08 }, at = { x: l.foot.x / SCALE + (l.face === 'E' ? LADDER_BAR.d : 0), y: l.foot.y / SCALE + (l.face === 'S' ? LADDER_BAR.d : 0) };
      const a0 = toScreen(v, at.x - o.x, at.y - o.y), a1 = toScreen(v, at.x + o.x, at.y + o.y), up = sh / STOREY;
      const pts: number[] = [];
      for (const q of [a0, a1]) pts.push(q.x, q.y, q.x, q.y - hgt * sh - RUNG.over * up);
      for (const [, , y0, y1] of ladderPieces(hgt * STOREY).slice(2)) { const y = ((y0 + y1) / 2) * up; pts.push(a0.x, a0.y - y, a1.x, a1.y - y); }
      return { pts, sh, w: ladderWidth(v.tw) };
    };
    // 3D draws the ladder itself; its glow still has to get through the veil laid over the 3D view.
    if (nightK > 0) { const k = strokes(); RS.ladderGlow.push({ pts: k.pts, w: k.w.edge, hulls: frontHulls(v, d, l.cell.x, l.cell.y, k.sh) }); }
  }
  // Lamps, lit doorways and phone booths throw pools of light on the ground (the same sources the rules use, decision 99).
  // A copy: headlights (decision 188) join the district's lamps for this frame.
  const lights = nightK > 0 && !RS.blackoutNow ? [...districtLight(s.d, s.t).sources] : [];
  // Rumoured clue areas, path preview, fog on the ground.
  // The backdoor's area looks and works the same, in the colour of the way out.
  const areas = s.clues.filter((c) => c.d === s.d && c.known).map((c) => ({ hint: c.hint, r: c.r, col: SHARD }));
  if (s.exit.d === s.d && doorLead(s) === 'signal') areas.push({ hint: s.exit.hint!, r: s.exit.r!, col: DOOR_COL });
  if (!lid && !v.over) for (const c of areas) {
    const cc = tileToCell(c.hint), p = toScreen(v, cc.x, cc.y);
    const R = c.r / SCALE;
    if (L) { sig.signalArea(L, cc, R, now, c.col); continue; }
    // A shard's signal: a cyan search area with a radar sweep turning inside it.
    const rx = (R * v.tw) / Math.SQRT2, ry = (R * th(v)) / Math.SQRT2;
    ctx.save();
    ctx.fillStyle = tint(c.col, 0.08);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rx, ry, 0, 0, 7); ctx.fill();
    ctx.save();
    ctx.translate(p.x, p.y); ctx.scale(1, ry / rx);
    const a0 = (now / 1400) % (Math.PI * 2);
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = tint(c.col, 0.16 * (1 - k / 6));
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, rx, a0 - (k + 1) * 0.12, a0 - k * 0.12); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -now / 60;
    ctx.strokeStyle = tint(c.col, 0.85); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rx, ry, 0, 0, 7); ctx.stroke();
    ctx.restore();
  }
  if (dollhouse() && !s.travel) float.keepClear('runner', lifted(v, tileToCell(anims.get('runner') ?? me.pos), me.h));
  // Every ping reads the same (owner, Dec 2026): a white ring, a white hologram and a ping pin over it (below, with the
  // people). Another hacker's has a tag with their name, and that is the only difference.
  const pings: { c: { x: number; y: number }; r: number; fade: number; who?: Rival }[] = [];
  const ping = (q: PingMark, who?: Rival) => { pings.push({ c: tileToCell(q.at), r: q.r / SCALE, fade: 1 - (s.t - q.t) / PING.shown, who }); };
  const fresh = (q: PingMark) => q.d === s.d && s.t - q.t < PING.shown && !lid;
  if (!v.over && !v.wide && !indoors) for (const x of s.rivals ?? []) {
    const sp = s.ping.speed, last = sp?.rival === x.id && sp.t > (x.last?.t ?? -1) ? sp : x.last;
    if (!last || x.caught !== null || !fresh(last)) continue;
    ping(last, x);
  }
  // The last ping: where the hunters think you are.
  const pg = v.over ? null : streetPing(s);
  if (pg && fresh(pg) && !(pg === s.ping.speed && s.ping.speed.rival !== undefined)) ping(pg);
  for (const q of pings) {
    if (L) { sig.pingRing3(L, q.c, q.r, q.fade, now, !!v.calm); continue; }
    // An outline with a soft edge and no fill, so the street under it stays readable (decision 163).
    const p = toScreen(v, q.c.x, q.c.y), ring = pingRing((q.r * v.tw) / Math.SQRT2, (q.r * th(v)) / Math.SQRT2, q.fade, now);
    ctx.save();
    ctx.setLineDash(ring.dash); ctx.lineDashOffset = ring.dashOffset;
    ctx.strokeStyle = ring.stroke;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, ring.rx, ring.ry, 0, 0, 7);
    ctx.globalAlpha = ring.edge.alpha; ctx.lineWidth = ring.edge.lineWidth; ctx.stroke();
    ctx.globalAlpha = ring.alpha; ctx.lineWidth = ring.lineWidth; ctx.stroke();
    ctx.restore();
  }
  // The hunt after they lost you (decision 176), in amber: a debug view only since the owner's QA round (the hero can't
  // see the hunters' plan). Closing in: a dashed line from where they last saw you to where they expect you, and a mark
  // on that spot. Searching: a dashed circle that widens round the spot, and a bar where a hunter holds the gap behind you.
  const hu = RS.huntDebug ? huntHere(s) : null;
  if (hu && !lid) {
    const at = tileToCell(hu.at), p = toScreen(v, at.x, at.y);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,214,70,0.8)'; ctx.fillStyle = 'rgba(255,214,70,0.08)'; ctx.lineWidth = 1.5;
    if (hu.phase === 'pursuit') {
      const sc = tileToCell(hu.seen), q = toScreen(v, sc.x, sc.y);
      ctx.setLineDash([3, 5]); ctx.lineDashOffset = -now / 50;
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.setLineDash([]);
      const k = v.tw * 0.18;
      ctx.beginPath(); ctx.moveTo(p.x, p.y - k); ctx.lineTo(p.x + k * 1.6, p.y); ctx.lineTo(p.x, p.y + k); ctx.lineTo(p.x - k * 1.6, p.y); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      const R = searchRadius(s.t - hu.searchSince) / SCALE;
      ctx.setLineDash([4, 7]); ctx.lineDashOffset = now / 70;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, (R * v.tw) / Math.SQRT2, (R * th(v)) / Math.SQRT2, 0, 0, 7); ctx.fill(); ctx.stroke();
      if (hu.cut && huntersHere(s).some((h) => h.role === 'cutoff')) {
        const cc = tileToCell(hu.cut), c = toScreen(v, cc.x, cc.y), w = v.tw * 0.3;
        ctx.setLineDash([]); ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(c.x - w, c.y); ctx.lineTo(c.x + w, c.y); ctx.stroke();
      }
    }
    ctx.restore();
  }
  const r = s.runner;
  // Steering by stick or keys (direct movement) has no goal to mark: only a walk you tapped shows its way.
  const way = r.path.length > 0 && !r.drive && !v.over;
  if (L && way) sig.walkPath(L, r.path, me.h);
  else if (way) {
    ctx.fillStyle = 'rgba(255,225,77,0.9)';
    for (let i = 3; i < r.path.length; i += 4) {
      const c = tileToCell(r.path[i]), p = toScreen(v, c.x, c.y);
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 2.5, 1.4, 0, 0, 7); ctx.fill();
    }
    const ec = tileToCell(r.path[r.path.length - 1]), end = toScreen(v, ec.x, ec.y);
    ctx.strokeStyle = 'rgba(255,225,77,0.95)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(end.x, end.y, 8, 4, 0, 0, 7); ctx.stroke();
  }
  // Fog of war: what you can see, as a small texture the 3D renderer smooths over the ground.
  const high = me.h > 0 && !air ? me : null;
  fog3(s, g, vis, !!high);
  sight3(s, g, vis, dtMs, v.dark ?? 0, high);
  if (!lid && !s.travel && !v.over) gpsGround(ctx, v, s, now, L);

  // People.
  const scale = v.tw / 64;
  const exitShown = !v.over && doorLead(s) === 'found' && s.exit.d === s.d;
  if (!v.over) for (const c of s.clues) if (c.d === s.d && inLid(c.at)) {
    const fa = fadeOf(`c${s.d}:${c.at.x},${c.at.y}`, seen(c.at), now, dtMs);
    if (fa <= 0.01) continue;
    const cc = tileToCell(c.at);
    if (L) { sig.shardCase(L, cc, fa, now, hash(c.at.x, c.at.y, 5)); continue; }
    sprites.push({ depth: cc.x + cc.y, draw: () => { ctx.save(); ctx.globalAlpha = fa; deadDrop(ctx, toScreen(v, cc.x, cc.y), scale, now, hash(c.at.x, c.at.y, 5)); ctx.restore(); } });
  }
  // The camera tapes, from every room of the HQ (its roof is off as one).
  const shelf = L && !v.over ? shelfHere(s) : null;
  if (L && shelf) sig.tapesGlow(L, cellOf(shelf), now, !!v.calm);
  // The one bag waiting on a laundromat's floor (decision 220).
  if (L && !s.travel) for (const q of bagSpots(s)) if (inLid(q.bag)) {
    const cc = tileToCell(q.bag), fa = fadeOf(`l${s.d}:${q.site}`, seen(q.bag), now, dtMs);
    if (fa > 0.02) sig.laundryBag(L, cc, q.owner, fa);
  }
  // Washing on the lines at night (decision 331), until you take it. It goes with its wall when that folds down.
  if (L && !s.travel && !v.over) for (const q of washLines(d)) {
    const out = linesOut(s.t) && spotWait(s, 'unpeg', q.at).wait <= 0, fa = fadeOf(`w${s.d}:${q.id}`, out && inLid(q.at) && seen(q.at), now, dtMs) * Math.max(0, wallStands(d, q.x, q.y) * 4 - 3);
    if (fa > 0.02) sig.washingOut(L, q.face === 'S' ? { x: q.x + 0.5, y: q.y + 1 } : { x: q.x + 1, y: q.y + 0.5 }, q.id + s.d, q.face === 'E', fa);
  }
  // Pigeons (decision 152): perched, circling or pecking; small grey birds with a green-violet neck so they read as pigeons.
  const fowl: Fowl[] = [], more: Extras = { birds: fowl, home: s.stay && dollhouse() ? { ...s.stay.house, flat: s.stay.flat } : null, plain: v.over };
  const film = v.film ?? null, filmed = film ? filmMe(film) : null;
  // In a shelter bed you lie under the blanket, head on the pillow (indoor audit). Hidden from hunters is not hidden from you.
  // You pull it up once you lie there, and throw it off to get up.
  const bed = L && !film && !s.stay && !s.travel ? shelterBed(s) : null, laid = !!bed && playing(RPS) === 'sleep:bench' && RPS.u >= 1, cover = RS.blanket;
  if (bed) { cover.x = bed.x; cover.y = bed.y + yourBed(bed.x); cover.d = s.d; }
  cover.k = cover.d !== s.d ? 0 : v.calm ? (laid ? 1 : 0) : Math.max(0, Math.min(1, cover.k + (laid ? dtMs / BLANKET.up : -dtMs / BLANKET.off)));
  // Drawn up over your knees it stands higher for a moment than it lies in the end.
  if (cover.k > 0) more.blanket = { x: cover.x, y: cover.y, rise: Math.max(0.02, 1.6 * ease(0, cover.k / 0.6) - 0.6 * ease(0, (cover.k - 0.6) / 0.4)) };
  const pillow = bed && laid ? { x: cover.x, y: cover.y } : null;
  RS.wcK = Math.max(0, Math.min(1, RS.wcK + (inRestroom(s) ? dtMs : -dtMs) / WC_DOOR_MS));
  RS.homeK = s.stay ? 1 : Math.max(0, RS.homeK - dtMs / WC_DOOR_MS);
  if (!lid && !s.travel) for (const f of flocksHere(s)) {
    const fc = { x: (f.cell.x + 0.5) * SCALE, y: (f.cell.y + 0.5) * SCALE };
    if (!inView(f.cell.x, f.cell.y)) continue;
    const fa = fadeOf(`b${s.d}:${f.key}`, seen(fc), now, dtMs);
    if (fa <= 0.01) continue;
    for (const b of birds(s, f, now)) if (dollhouse()) {
      // Modelled: they fly round their spot, and on the ground each looks its own way (`face` picks left or right on screen).
      const air = b.z > 0.95, a = Math.atan2(b.y - f.cell.y - 0.5, b.x - f.cell.x - 0.5);
      fowl.push({ x: b.x, y: b.y, z: b.z, dir: air ? a + Math.PI / 2 : (b.face < 0 ? Math.PI * 0.75 : -Math.PI / 4) + a * 0.25, flap: b.flap, peck: b.peck, alpha: fa });
    } else sprites.push({ depth: b.x + b.y + (b.z > 0.3 ? 1 : 0), draw: () => { ctx.save(); ctx.globalAlpha = fa; pigeon(ctx, v, b, now); ctx.restore(); } });
  }
  // A speedhunt shuts every way out: a barrier across each road at its mouth, and one before the metro stairs.
  const blocks: VehBox[] = [], passes = barred && !shutTill;
  if (RS.gate.open !== passes) RS.gate = { open: passes, at: barred ? now : -1e9 };
  const swung = v.calm ? 1 : ease(2, Math.min(1, (now - RS.gate.at) / SWING_MS));
  if (barred && !lid && !s.travel) for (const b of roadblocks(d, g, passes ? swung : 1 - swung)) {
    if (!inView(Math.floor(b.x), Math.floor(b.y))) continue;
    if (L) sig.roadblock(L, b, passes, now, !!v.calm); else blocks.push(...plainBarrier(b, passes, (now / 420) % 1 < 0.58));
  }
  let doorBoxes: VehBox[] | null = null;
  // Everybody's front doors (homes.ts), and whoever goes through one: it stands open for them, with the light of the house behind it.
  const ajar = new Map<number, number>();
  const throughDoor = (th: Through | undefined, pos: Pos) => {
    const w = !lid && th && passing(th, s.t) ? doorway(d, th, pos, s.t) : null;
    if (w) ajar.set(w.door.id, Math.max(ajar.get(w.door.id) ?? 0, w.open));
    return w && { ...w, step: th!.at, alpha: L && wallStands(d, w.door.cell.x, w.door.cell.y) > 0.9 ? 1 : Math.min(1, w.k * 3) };
  };
  const homeward = new Map<object, NonNullable<ReturnType<typeof throughDoor>>>();
  if (!s.travel) for (const m of [...s.npcs, ...(s.walkers ?? [])]) { const w = throughDoor(m.through, m.pos); if (w) homeward.set(m, w); }
  if (!lid && !s.travel) {
    const own = s.exit.d === s.d ? backdoorOf(s) : null, plain: VehBox[] = [];
    more.fronts = [];
    for (const q of frontDoors(d)) {
      if (!inView(q.cell.x, q.cell.y) || (own && own.x === q.x && own.y === q.y)) continue;
      const open = ajar.get(q.id) ?? 0, alpha = Math.max(0, wallStands(d, q.cell.x, q.cell.y) * 4 - 3);
      if (alpha <= 0.02) continue;
      if (!L) { if (alpha > 0.9) plain.push(...plainDoor(q, open, false)); continue; }
      more.fronts.push({ ...q, open, alpha });
      if (open > 0.02) L.floor('pool', q.x + q.nx * 0.3, q.y + q.ny * 0.3, 0, 0.4, PAL.bulb, (seen(q.step) ? 0.6 : 0.25) * open * alpha);
    }
    if (plain.length) doorBoxes = plain;
  }
  // The backdoor itself, in the wall by the exit, from the moment you have seen it (endfilm.ts).
  if ((v.over ? r.clues >= shardsNeeded(s) : doorLead(s) === 'found') && s.exit.d === s.d && !s.travel && !lid) {
    const D = backdoorOf(s), open = doorOpen(film), way = exitOpen(s);
    if (L) {
      more.door = { ...D, open, way };
      const spill = (k: number, out: number, q: number) => L.bit('glow', D.x + D.nx * out, D.y + D.ny * out, 0.02, q, '#fff0c4', k, 0, 1);
      if (open > 0.02) { spill(0.7 * open, 0.3, 0.5); spill(0.45 * open, 0.65, 0.6); L.bit('glow', D.x + D.nx * 0.12, D.y + D.ny * 0.12, 0.42, 0.55, '#fff0c4', 0.5 * open, 0, 1); }
    } else doorBoxes = [...(doorBoxes ?? []), ...plainDoor(D, open, way)];
    if (nightK > 0.3 && open > 0.1) lights.push({ x: (D.x + D.nx * 0.5) * SCALE, y: (D.y + D.ny * 0.5) * SCALE, r: 8 * open, k: 1, kind: 'lamp' });
  }
  if (exitShown && !v.doorPill && inLid(s.exit.at)) {
    const cc = tileToCell(s.exit.at);
    // Locked, it says how long still: the hours are the thing to plan by.
    if (L && !exitOpen(s)) sprites.push({ depth: cc.x + cc.y, draw: () => { const D = backdoorOf(s), p = toScreen(v, D.x, D.y); float.tag(ctx, p.x, p.y - 47 * scale, fmtLeft(doorIn(s)), '#ffb02e', WORLD_SIGN.exitShut); } });
    else sprites.push({ depth: cc.x + cc.y, draw: () => { const D = backdoorOf(s), p = toScreen(v, D.x, D.y); badge(ctx, p.x, p.y - 47 * scale, exitOpen(s) ? WORLD_SIGN.exitOpen : WORLD_SIGN.exitShut, 13 * scale, exitOpen(s) ? DOOR_COL : '#ffb02e'); } });
  }
  const overlays: (() => void)[] = [];
  // In each ping stands a white hologram of a hacker, never red: that is a hunter. The pin over it says what it is.
  if (!s.travel) for (const q of pings) {
    const p = toScreen(v, q.c.x, q.c.y), alpha = Math.min(0.97, 0.35 + q.fade);
    if (L) people.push({ x: q.c.x, y: q.c.y, look: 'hacker', a: PING_POSE, seed: 0.31, o: { big: true, alpha, hood: q.who ? rivalColour(q.who) : RS.runnerHood, holo: { c: PAL.ping } } });
    const y = p.y - 38 * scale;
    overlays.push(() => {
      if (!L) pingGhost(ctx, v, p, q.fade, now);
      ctx.save(); ctx.globalAlpha *= alpha;
      badge(ctx, p.x, y, WORLD_SIGN.reveal, 6 * scale, PAL.ping);
      if (q.who) plate(ctx, p.x, y - 9 * scale, q.who.name, scale, rivalColour(q.who));
      ctx.restore();
    });
  }
  drawnNpcs.length = 0; drawnHunters.length = 0; drawnRivals.length = 0; drawnWalkers.length = 0; drawnGuests.length = 0;
  for (const gl of RS.glows) if (gl.kind === 'spot' && inLid(gl.p)) { if (L) { const c = cellOf(gl.p); if (gl.shape) overlays.push(() => sig.rimOutline(ctx, gl.shape!, gl.col, gl.k, v.tw / 64, now)); else L.floor('plate', c.x + 0.5, c.y + 0.5, me.h * STOREY, 0.48, gl.col, gl.k, gl.col === NEON.rim ? 0.6 : 2.4, 0.16); } else overlays.push(() => (gl.shape?.length ? rimShape(ctx, v, gl.shape, gl, now) : rimCell(ctx, v, gl.p, gl, now))); }
  const stillInView = new Set<string>();
  // A friend's car, waiting at the curb where you're both walking to (lift): a real car in the traffic (sim.ts liftCar),
  // drawn with the rest; its pin's badge goes over the meeting point.
  const goal = s.travel ? null : gpsGoal(s);
  if (goal?.lift !== undefined && !lid) {
    const cc = tileToCell(goal.at);
    sprites.push({ depth: cc.x + cc.y + 0.2, draw: () => { const p = toScreen(v, cc.x, cc.y); overlays.push(() => badge(ctx, p.x, p.y - v.tw * 0.42, WORLD_SIGN.lift, 7 * scale, GPS)); } });
  } else if (goal && !lid && !(goal.tapes && shelfHere(s))) {
    // A couch or the safehouse: the pin's badge over the front door.
    const cc = tileToCell(goal.at);
    sprites.push({ depth: cc.x + cc.y + 0.2, draw: () => { const p = toScreen(v, cc.x, cc.y); overlays.push(() => badge(ctx, p.x, p.y - v.tw * 0.42, goalIcon(goal), 7 * scale, GPS)); } });
  }
  if (s.stay) {
    const st = s.stay, host = st.npc === null ? null : s.npcs[st.npc], hx = st.house.x, hy = st.house.y;
    if (L && sweeping(s) && !v.scene && !v.over) sig.sweep3(L, st.house, s.sweep!, s.t, lightFan(s), coming(s), bugLit(s), now, !!v.calm);
    sprites.push({ depth: hx + hy + 1.6, draw: () => livingRoom(ctx, v, s, hx, hy, host, now, dtMs, dollhouse() ? people : undefined) });
  }
  partnerPose(s, now);
  const outlined = new Set(v.over ? [] : crowdOutlined(s).map((x) => x.id));
  for (const n of s.npcs) {
    if (s.stay?.npc === n.id) continue;
    const thru = homeward.get(n) ?? null;
    if ((n.indoors ?? npcInBed(s, n)) && thru?.way !== 'in') continue; // gone in for the night
    // Driving you (owner QA, Dec 2026): they get in with you, then they're in the car.
    const drives = s.onboard?.driver === n.id ? s.onboard : null;
    if (drives && drives.phase !== 'in') continue;
    if (!inLid(n.pos)) continue;
    // Indoors, people only show (and can be tapped) once the roof is off: near you, or in your room (decision 73).
    // The test is the roof as drawn, so a person never shows through it, and they go as soon as it closes (no fade-out hold).
    if (underRoof(d, n.pos)) { RS.fades.delete(`n${s.d}:${n.id}`); continue; }
    const fa = fadeOf(`n${s.d}:${n.id}`, seen(thru?.step ?? n.pos), now, dtMs) * (drives ? boardAlpha(s, drives) : 1) * (thru?.alpha ?? 1);
    if (fa <= 0) continue;
    const vk = `${s.d}:${n.id}`;
    stillInView.add(vk);
    if (!RS.inViewSince.has(vk)) RS.inViewSince.set(vk, now);
    const staged = filmFolk(film, `n${n.id}`), nk = `n${s.d}:${n.id}`, part = npcPart(s, n), rest = L && part && !staged && !thru ? npcSeat(s, n.id) : null, sits = L && (part?.act === 'sit' || part?.act === 'cup');
    const seat = staged || thru || !L ? null : seatStep(nk, rest, glide(n), dtMs, false), a = animate(nk, staged?.pos ?? thru?.pos ?? seat?.stand ?? glide(n), dtMs);
    // The one you're talking to turns to you and listens.
    // Whoever is calling you in holds the receiver to their ear, and faces you.
    const calls = s.callWarn?.npc === n.id && s.callWarn.d === s.d;
    if (calls || talkNow(s)?.npc === n.id || attends(s, n)) faceTo(a, n.pos, r.pos);
    // Whoever sits does so on the bench, a stool of the terrace or the grass (seat.ts), once they are there.
    const acts = actingPose(vk, calls ? 'phone' : sits && !(rest && seat?.ready) ? null : part?.act ?? null, a, now, seat?.still ? false : a.moving > 0.3), np = acts ?? partnerFor(n);
    const sat = onSeat(nk, acts, tileToCell(a), seat), cc = sat ?? tileToCell(a);
    // A friend pointing out a hunter turns that way; else the person you talk to faces you.
    const aim = np && !acts && s.talk?.npc === n.id ? pointing(s) : null;
    if (np && !acts) faceTo(a, n.pos, aim ?? r.pos);
    // Someone with a laundry bag is worth finding: they swap looks (decision 209).
    if (L && bagReady(s, n) && fa > 0.02) sig.bagAtHip(L, cc, a.face, n.id, fa, now, !!v.calm);
    // The bag you came for, once you know who has it; on the bench both stand before you two and change sides (bagSwap.ts).
    if (L && carrier(s) === n) {
      if (!besideThem(s)) sig.bagAtHip(L, cc, a.face, n.id, fa, now, !!v.calm);
      else sig.bagsSwap(L, cellOf(s.errand!.bench), n.id, swapping(s) ?? 0);
    }
    sprites.push({
      depth: cc.x + cc.y,
      draw: () => {
        const p = toScreen(v, cc.x, cc.y);
        const gl = glowFor('npc', n.id), pick = !L ? undefined : gl ? { c: gl.col, k: gl.k } : outlined.has(n.id) ? { c: CROWD_OUTLINE.color, k: 0.2 } : undefined;
        people.push({ x: cc.x, y: cc.y, look: n.role, a, seed: hash(n.id, s.d, 1), o: { app: n.app, alpha: fa, pose: np, pick, perch: sat?.perch, yaw: sat?.yaw ?? seat?.yaw ?? (aim ? Math.atan2(aim.y - n.pos.y, aim.x - n.pos.x) : staged?.yaw) } });
        if (fa > 0.5 && !thru) drawnNpcs.push({ id: n.id, x: p.x, y: p.y });
        if (gl && !L) overlays.push(() => rimFigure(ctx, v, p, n.role, a, hash(n.id, s.d, 1), { app: n.app, pose: np }, { ...gl, k: gl.k * fa }, now));
        const faded = (f: () => void) => overlays.push(() => { ctx.save(); ctx.globalAlpha = fa; float.over(`npc${n.id}`, p); f(); float.done(); ctx.restore(); });
        if (outlined.has(n.id) && !L) faded(() => crowdOutline(ctx, p.x, p.y, scale));
        if (n.contact && !v.wide) faded(() => plate(ctx, p.x, p.y - 36 * scale, n.name, scale, CONTACT, WORLD_SIGN.contact));
        if (n.fixer && !n.contact) faded(() => plate(ctx, p.x, p.y - 36 * scale, t('Fixer'), scale, NEON.magentaDeep, WORLD_SIGN.fixer));
        if (Math.hypot(n.pos.x - r.pos.x, n.pos.y - r.pos.y) < 30 && moodKnown(s.d, n.id, now) && moodShown(s, n) && !thru && s.tail?.npc !== n.id && !(n.inside && s.t < n.inside[0]) && !(s.bye?.film && n.asked !== undefined) && !(talkNow(s)?.npc === n.id && talkNow(s)!.answers.length)) faded(() => badge(ctx, p.x + 8 * scale, p.y - 31 * scale, MOOD_ICON[mood(s, n)], 6 * scale, 'rgba(255,255,255,0.92)'));
      },
    });
  }
  // The guests of a room (guests.ts): they show like the people in a room do, once its roof is off.
  if (L && !lid && !s.travel) guestsOf(g, hour(s.t)).forEach((q) => {
    const p = guestPos(q), i = q.id;
    if (!inView(Math.floor(q.x), Math.floor(q.y)) || underRoof(d, p)) return;
    const key = `g${s.d}:${i}`, fa = fadeOf(key, seen({ x: Math.round(p.x), y: Math.round(p.y) }), now, dtMs), seed = hash(i, s.d, 3);
    if (fa <= 0) return;
    const a = animate(key, p, dtMs);
    a.face = q.act !== 'dance' ? q.face : seed < 0.5 ? -1 : 1;
    const gl = glowFor('guest', i);
    // Nobody dances quite in step.
    const pose = actingPose(key, q.act, a, v.calm ? 0 : now + seed * 5000);
    // At a table, on a bench or in the back row they sit on what stands there, turned to what they are at.
    const h = GUEST_SEAT[q.act], perch = h !== undefined && pose ? { h, k: Math.min(1, pose[PDROP] / SIT_DROP) * pose[PWL], lie: 0 } : undefined;
    people.push({ x: q.x, y: q.y, look: GUEST_LOOKS[Math.floor(hash(i, s.d, 4) * GUEST_LOOKS.length)], a, seed, o: { app: { ...stranger(rngOf(i * 7919 + s.d)), work: 'guest' }, alpha: fa, pose, pick: gl ? { c: gl.col, k: gl.k } : undefined, perch, yaw: turnedToYou(s, q) ? Math.atan2(r.pos.y - p.y, r.pos.x - p.x) : perch ? q.yaw : undefined } });
    if (fa > 0.5 && guestHere(s, i)) { const at = toScreen(v, q.x, q.y); drawnGuests.push({ id: i, x: at.x, y: at.y }); }
  });
  for (const k of [...RS.inViewSince.keys()]) if (!stillInView.has(k)) RS.inViewSince.delete(k);
  sweepFades(now);
  // Behind a lock at night: the panel by the door blinks faster and its dial runs out until it calls a hunter (indoor audit).
  const alarm = indoors ? alarmLeft(s) : null, den = alarm === null ? null : roomIn(s), face = den && doorFacing(g.rows, den.x, den.y);
  if (den && face && alarm !== null) overlays.push(() => {
    const [u, w] = turn(ALARM_PANEL.u, ALARM_PANEL.v, face), foot = toScreen(v, den.x + u, den.y + w), p = { x: foot.x, y: foot.y - (ALARM_PANEL.y / STOREY) * v.tw * 0.2 }, on = v.calm || Math.floor(now / (120 + 480 * alarm)) % 2 === 0;
    if (on) { ctx.save(); const q = 6 * scale, h = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, q); h.addColorStop(0, 'rgba(255,70,80,0.95)'); h.addColorStop(0.3, 'rgba(255,60,70,0.5)'); h.addColorStop(1, 'rgba(255,60,70,0)'); ctx.fillStyle = h; ctx.beginPath(); ctx.arc(p.x, p.y, q, 0, 7); ctx.fill(); ctx.restore(); }
    float.warning('alarm', { x: p.x, y: p.y + 24 * scale }, alarm, 'bang', now, !!v.calm);
  });
  // A local about to call you in (decision 103): a phone over their head and a ring running out.
  const cw = s.callWarn;
  if (cw && cw.d === s.d && s.npcs[cw.npc] && seen(s.npcs[cw.npc].pos) && inLid(s.npcs[cw.npc].pos)) {
    const n = s.npcs[cw.npc], left = Math.max(0, Math.min(1, (cw.until - s.t) / CALL.warn));
    overlays.push(() => {
      const a = anims.get(`n${s.d}:${n.id}`) ?? n.pos, cc = tileToCell(a), p = toScreen(v, cc.x, cc.y);
      if (dollhouse()) { float.warning(`npc${n.id}`, p, left, WORLD_SIGN.call, now, !!v.calm); return; }
      const R = 11 * scale, y = p.y - 58 * scale, pulse = 1 + 0.08 * Math.sin(now / 80);
      ctx.save();
      ctx.fillStyle = 'rgba(20,10,14,0.85)'; ctx.beginPath(); ctx.arc(p.x, y, R * pulse, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 3 * scale; ctx.beginPath(); ctx.arc(p.x, y, R, 0, 7); ctx.stroke();
      ctx.strokeStyle = left < 0.35 ? NEON.danger : '#ffb02e'; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(p.x, y, R, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2); ctx.stroke();
      drawGlyph(ctx, WORLD_SIGN.call, p.x, y + 0.5, 13 * scale, '#ffffff', Math.max(1.1, 1.5 * scale));
      ctx.restore();
    });
  }
  // Waiting for your answer (cover.ts): the same ring runs out.
  const cv = s.cover, asks = cv?.phase === 'ask' && cv.d === s.d ? s.npcs[cv.npc] : null;
  if (cv && asks && inLid(asks.pos)) overlays.push(() => { const cc = tileToCell(anims.get(`n${s.d}:${asks.id}`) ?? asks.pos); if (dollhouse()) float.warning(`npc${asks.id}`, toScreen(v, cc.x, cc.y), Math.max(0, Math.min(1, (cv.until - s.t) / COVER.answer)), cv.called ? WORLD_SIGN.call : 'ask', now, !!v.calm); });
  const rev = !v.over && revealing(s), followed = (h: Hunter) => !v.over && s.t < (h.tailUntil ?? 0);
  const danger = threat(s), youAt = tileToCell(anims.get('runner') ?? r.pos), youP = toScreen(v, youAt.x, youAt.y), sg = Math.min(scale, (SIGN_MAX * worldText.k) / sig.SIGN_TALL);
  for (const h of huntersHere(s)) {
    if (!inLid(h.pos)) continue;
    // Coming in from next door: fading in as they walk up the road-out pocket (owner, Dec 2026).
    const hl = hunterLevel(s, h);
    const staged = filmFolk(film, `h${h.id}`, h.climb ? hl : undefined);
    const up = h.rise ? riseK(s, h) : 1, hfa = (up < 1 ? Math.min(1, up / 0.55) : 1) * (staged ? 1 : fadeOf(`h${h.id}`, levelSeen(hl) || (!h.climb && hunterSeen(h)), now, dtMs) * edgeFade(s.d, h.pos));
    if (!hunterSeen(h) && (rev || followed(h))) {
      // Reveal joker: hunters out of sight show as red ghosts.
      const cc = tileToCell(h.pos);
      if (L) people.push({ x: cc.x, y: cc.y, look: 'hunter', a: animate(`h${h.id}`, h.pos, 0), seed: hash(h.id, 9, 2), o: { app: h.app, nemesis: !!h.nemesis, holo: { c: NEON.danger, x: true } } });
      overlays.push(() => { const p = toScreen(v, cc.x, cc.y); if (!L) figure(ctx, v, p, 'hunter', animate(`h${h.id}`, h.pos, 0), hash(h.id, 9, 2), { alpha: 0.55, app: h.app, nemesis: !!h.nemesis }); badge(ctx, p.x, p.y - 34 * scale, WORLD_SIGN.reveal, 6 * scale, NEON.danger); });
      continue;
    }
    if (!staged && !hl.h && underRoof(d, h.pos)) { RS.fades.delete(`h${h.id}`); continue; }
    if (hfa <= 0) continue;
    const a = animate(`h${h.id}`, staged?.pos ?? (h.climb ? hl.pos : glide(h)), dtMs, !staged && hunterRuns(s, h));
    const cc = tileToCell(a);
    // Whoever just spotted you turns to you and points: the body says it before any sign does.
    const spots = !staged && v.spotter === h.id && !h.climb, still = spots && a.moving <= 0.3, sits = staged || spots || a.moving > 0.3 ? null : seatIn(s, h), pose = staged ? undefined : actingPose(`h${h.id}`, spots ? 'point' : sits?.act ?? null, a, now);
    const perch = sits && pose ? { h: sits.h, k: Math.min(1, pose[PDROP] / SIT_DROP) * pose[PWL], lie: 0 } : undefined;
    if (still) faceTo(a, h.pos, r.pos);
    // The ground they watch, if the setting is on. A hunter you only see through the reveal hack or who watches nobody has none.
    const eyes = v.watch && !v.scene && !v.over && !film && !staged && !indoors && !r.hiding && !s.stay ? watchOf(s, h) : null;
    const watched = eyes && ((k: number) => {
      const rays = raysOf(h.id, g, h.pos, eyes.zones[2], hl.h > 0), heat = heatOf(eyes.odds);
      if (L) L.watch(cc.x, cc.y, rays, 1 / SCALE, eyes.zones, heat, faceOf(s, h), k); else drawWatch(ctx, v, cc, rays, eyes.zones, heat, faceOf(s, h), k);
    });
    sprites.push({
      depth: liftDepth(cc, hl.h),
      draw: () => {
        const p = lifted(v, cc, hl.h);
        const gl = glowFor('hunter', h.id);
        people.push({ x: cc.x, y: cc.y, z: staged && h.climb ? staged.h : hl.h + (up < 1 ? riseSink(s, h) : 0), look: 'hunter', a, seed: hash(h.id, 9, 2), o: { app: h.app, nemesis: !!h.nemesis, alpha: hfa, pose, perch, climb: staged ? undefined : hl.climb, yaw: hl.climb && !staged ? Math.atan2(hl.climb.dy, hl.climb.dx) : still ? Math.atan2(r.pos.y - h.pos.y, r.pos.x - h.pos.x) : staged ? staged.yaw : perch ? sits!.yaw : a.moving <= 0.3 && h.heading !== undefined ? faceOf(s, h) : undefined, pick: L && gl ? { c: gl.col, k: gl.k } : undefined } });
        if (gl && !L) overlays.push(() => rimFigure(ctx, v, p, 'hunter', a, hash(h.id, 9, 2), { app: h.app, nemesis: !!h.nemesis }, { ...gl, k: gl.k * hfa }, now));
        // In the dollhouse look a hunter's sign sits between head and plates, so the stack starts above it.
        const barUp = h.suspicion > 5 && h.mode === 'patrol', street = s.street ? streetSign(h, s.t) : null, signUp = !!L && (!!street || barUp || h.mode !== 'patrol' || h.prey !== undefined);
        // The sign stands on their head, below the top bar; within reach of you it stands over both heads, so yours stays in view.
        const close = Math.hypot(cc.x - youAt.x, cc.y - youAt.y) <= 1.5 && Math.abs(p.x - youP.x) < 22 * scale, headY = Math.min(p.y - 29 * scale, close ? youP.y - 39 * scale : Infinity);
        const signY = Math.max(headY - 0.48 * sig.SIGN_TALL * sg, skyAt(v, p.x) + (0.62 * sig.SIGN_TALL + 2) * sg), signTop = signY - 0.62 * sig.SIGN_TALL * sg;
        if (watched) watched(hfa);
        if (hfa > 0.5) drawnHunters.push({ id: h.id, x: p.x, y: p.y, sign: signUp ? { x: p.x - 11 * scale, y: signTop, w: 22 * scale, h: p.y - signTop } : undefined });
        const faded = (f: () => void) => overlays.push(() => { ctx.save(); ctx.globalAlpha = hfa; float.over(`hunter${h.id}`, p, signUp ? Math.max(29, (p.y - signTop) / scale) : barUp ? 34 : 29); f(); float.done(); ctx.restore(); });
        // Rank on the street (owner QA, Dec 2026): the boss under a crown, elites under two chevrons, your nemesis in red
        // with their rank's mark. Rookies carry none, so an officer reads at a glance.
        const rk = h.rank ?? 0, plates: [string, string, string][] = [];
        // In the radar view the ring round them carries the name (game.ts).
        if (v.wide) { /* no plates */ } else if (h.nemesis) plates.push([h.name, '#a3141c', rk === 2 ? WORLD_SIGN.boss : rk === 1 ? WORLD_SIGN.elite : WORLD_SIGN.nemesis]);
        else if (rk === 2) plates.push([t('Boss {0}', h.name), RANK_PLATE.boss, WORLD_SIGN.boss]);
        else if (rk === 1) plates.push([t('Elite {0}', h.name), RANK_PLATE.elite, WORLD_SIGN.elite]);
        if (h.card && !v.wide) plates.push([t('Keycard'), NEON.amberDeep, WORLD_SIGN.card]);
        plates.forEach(([tm, bg, ic], i) => faded(() => plate(ctx, p.x, p.y - (40 + 18 * i) * scale, tm, scale, bg, ic)));
        // Vision cone hint when alert.
        // After another hacker (decision 154): their alarm in that hacker's colour, so you can tell it isn't you they want.
        const prey = h.prey !== undefined ? s.rivals?.[h.prey] : undefined;
        if (street) faded(() => drawStreetSign(ctx, p.x, p.y - 42 * scale, scale, street, now + h.id * 300, !!v.calm));
        else if (L) {
          if (prey || h.mode !== 'patrol') faded(() => sig.alertSign(ctx, p.x, signY, sg, prey || h.mode === 'chase' ? 'chase' : 'look', prey ? rivalColour(prey) : h.mode === 'chase' ? NEON.danger : NEON.amber, now + h.id * 300, !!v.calm));
          else if (h.suspicion > 5) faded(() => sig.eyeMeter(ctx, p.x, signY, sg, h.suspicion));
        } else if (prey) faded(() => badge(ctx, p.x, p.y - 34 * scale, WORLD_SIGN.chase, 6.5 * scale, rivalColour(prey)));
        else if (h.mode !== 'patrol') faded(() => badge(ctx, p.x, p.y - 34 * scale, h.mode === 'chase' ? WORLD_SIGN.chase : WORLD_SIGN.look, 6.5 * scale, h.mode === 'chase' ? NEON.danger : '#ffd646'));
        if (barUp && !L) faded(() => {
          ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(p.x - 10 * scale, p.y - 32 * scale, 20 * scale, 3 * scale);
          ctx.fillStyle = h.suspicion >= 50 ? '#ffb02e' : '#ffe14d'; ctx.fillRect(p.x - 10 * scale, p.y - 32 * scale, 20 * scale * (h.suspicion / 100), 3 * scale);
        });
      },
    });
  }
  // The other hackers on your streets (decision 154): a hoodie in their colour, their handle over it, running for a road out.
  if (!s.travel) for (const x of s.rivals ?? []) {
    const b = x.body;
    if (!b || x.d !== s.d || !inLid(b.pos)) continue;
    const bl = b.move ? between(b.move.from, b.move.to, b.move.h0, b.move.h1, Math.min(1, Math.max(0, (s.t - b.move.t0) / Math.max(1e-6, b.move.until - b.move.t0))), b.move.verb, b.move.cable !== undefined ? R.cables[b.move.cable] : undefined)
      : { pos: b.pos, h: b.z ? roofStoreys(R, b.pos) : 0 } as Level;
    if (!bl.h && underRoof(d, b.pos)) { RS.fades.delete(`x${x.id}`); continue; }
    // On the way to the cells they walk behind whoever has them.
    const cuffed = heldBy(s, x.id), held = cuffed || b.caughtAt === undefined ? 1 : Math.max(0, 1 - (s.t - b.caughtAt) / BODY.held);
    // Waiting for GO they are there from the first frame: the opening has just shown them on the same spot.
    const fa = Math.max(b.hold ? 1 : 0, fadeOf(`x${x.id}`, levelSeen(bl), now, dtMs)) * Math.min(1, held * 3) * edgeFade(s.d, b.pos);
    if (fa <= 0) continue;
    const a = animate(`x${x.id}`, bl.pos === b.pos ? glide(b) : bl.pos, dtMs, (b.speed > BODY.walk || !!b.roof) && b.caughtAt === undefined && !b.hold);
    // Held: face the hunter who has them; waiting at the door: face the street like you.
    const ch = b.chaser !== null ? huntersHere(s).find((h) => h.id === b.chaser) : undefined;
    if (b.caughtAt !== undefined && ch && !(cuffed && a.moving > 0.3)) faceTo(a, b.pos, ch.pos);
    const cc = tileToCell(a), hood = rivalColour(x);
    sprites.push({
      depth: liftDepth(cc, bl.h),
      draw: () => {
        const p = lifted(v, cc, bl.h);
        const gl = glowFor('rival', x.id);
        people.push({ x: cc.x, y: cc.y, z: bl.h, look: 'hacker', a, seed: hash(x.id, 5, 3), o: { hood, alpha: fa, climb: bl.climb, yaw: bl.climb ? Math.atan2(bl.climb.dy, bl.climb.dx) : undefined, pick: L && gl ? { c: gl.col, k: gl.k } : undefined } });
        if (fa > 0.5 && b.caughtAt === undefined) drawnRivals.push({ id: x.id, x: p.x, y: p.y });
        if (gl && !L) overlays.push(() => rimFigure(ctx, v, p, 'hacker', a, hash(x.id, 5, 3), { hood }, { ...gl, k: gl.k * fa }, now));
        if (!v.wide && (!indoors || sameRoom(b.pos))) overlays.push(() => { ctx.save(); ctx.globalAlpha = fa; float.over(`rival${x.id}`, p); plate(ctx, p.x, p.y - 36 * scale, x.name, scale, hood); float.done(); ctx.restore(); });
      },
    });
  }
  // The hackers they have caught, behind the bars of the HQ.
  if (!s.travel && s.corp?.d === s.d && d.hq) s.corp.cells.slice(-HQ_CELLS.length).forEach((id, i) => {
    const x = s.rivals?.[id], cc = { x: d.hq!.x + HQ_CELLS[i][0], y: d.hq!.y + HQ_CELLS[i][1] }, at = { x: cc.x * SCALE - 0.5, y: cc.y * SCALE - 0.5 };
    if (!x || underRoof(d, at) || !inLid(at)) return;
    const a = animate(`x${id}`, at, dtMs), hood = rivalColour(x);
    sprites.push({ depth: liftDepth(cc, 0), draw: () => {
      const p = toScreen(v, cc.x, cc.y);
      people.push({ x: cc.x, y: cc.y, look: 'hacker', a, seed: hash(id, 5, 3), o: { hood, yaw: Math.PI / 2 } });
      if (!v.wide) overlays.push(() => { float.over(`rival${id}`, p); plate(ctx, p.x, p.y - 36 * scale, x.name, scale, hood); float.done(); });
    } });
  });
  // People crossing between districts (owner, Dec 2026): passers-by, and hunters walking off to another district, fading
  // out down the road-out pocket under its sign (or into the metro). A hunter keeps their own key, so the hand-off is seamless.
  if (!s.travel) for (const w of s.walkers ?? []) {
    if (!inLid(w.pos) || underRoof(d, w.pos)) continue;
    const thru = homeward.get(w) ?? null;
    const key = w.kind === 'hunter' ? `h${w.id}` : w.crew !== undefined ? `crew${w.crew}` : `p${w.id}`;
    const fa = fadeOf(key, seen(w.pos), now, dtMs) * walkerFade(s.d, w) * (thru?.alpha ?? 1);
    if (fa <= 0.01) continue;
    const a = animate(key, thru?.pos ?? glide(w), dtMs), cc = tileToCell(a), seed = w.kind === 'hunter' ? hash(w.id, 9, 2) : w.crew !== undefined ? courierSeed(w.app) : hash(w.id, 77, 4);
    const o = { app: w.app, nemesis: !!w.nemesis, alpha: fa }, sink = walkerSink(w);
    sprites.push({
      depth: cc.x + cc.y,
      draw: () => {
        const gl = w.kind === 'npc' ? glowFor('walker', w.id) : null;
        people.push({ x: cc.x, y: cc.y, z: sink, look: w.look, a, seed, o: { ...o, pick: L && gl ? { c: gl.col, k: gl.k } : undefined } });
        if (w.kind !== 'npc') return;
        const p = toScreen(v, cc.x, cc.y);
        if (fa > 0.5 && !thru) drawnWalkers.push({ id: w.id, x: p.x, y: p.y });
        if (gl && !L) overlays.push(() => rimFigure(ctx, v, p, w.look, a, seed, { app: w.app }, { ...gl, k: gl.k * fa }, now));
      },
    });
  }
  // Traffic (decision 188): cars, taxis, vans and bikes on the streets, with their lights on at night.
  const vehs3: VehFrame[] = [], vans: Van[] = [], modelVans = dollhouse();
  if (doorBoxes) vehs3.push({ parts: doorBoxes, alpha: 1 });
  if (blocks.length) vehs3.push({ parts: blocks, alpha: 1 });
  const myVan = !s.travel && s.onboard?.mode === 'van' ? s.traffic?.cars.find((x) => x.id === s.onboard!.car) : undefined, stow = myVan ? stowAt(s.onboard!, myVan, s.t) : null;
  if (!s.travel && s.traffic?.d === s.d) for (const veh of s.traffic.cars) {
    // The driver of a courier van on foot: at the parcels, getting out, or on the way back.
    const crew = veh.kind === 'van' ? crewAt(s.d, veh, s.t) : null, driver = `crew${veh.id}`;
    if (crew && inLid(crew.pos)) {
      const fa = fadeOf(driver, seen(crew.pos), now, dtMs) * crew.alpha * vehFade(s.d, veh, s.t), a = animate(driver, crew.pos, dtMs), cc = tileToCell(crew.pos), app = courierApp(veh.paint);
      if (fa > 0.01) sprites.push({ depth: cc.x + cc.y, draw: () => { people.push({ x: cc.x, y: cc.y, z: dollhouse() ? 0 : crew.lift * LOAD_BED, look: 'worker', a, seed: courierSeed(app), o: { app, alpha: fa, yaw: crew.yaw, solid: !!crew.body, hold: crew.body && dollhouse() ? { body: crew.body, ...vanCell(veh), dir: veh.dir } : null } }); } });
    }
    if (!inLid(veh.pos)) continue;
    // The hunters' car shows as soon as its nose or tail does: standing in its spot, its middle is round the corner from their door.
    const end = (k: number) => seen({ x: veh.pos.x + Math.cos(veh.dir) * k, y: veh.pos.y + Math.sin(veh.dir) * k }), L2 = VEH.corp.len / 2;
    const fa = fadeOf(`v${veh.id}`, seen(veh.pos) || (veh.kind === 'corp' && (end(L2) || end(-L2))), now, dtMs) * vehFade(s.d, veh, s.t);
    if (fa <= 0.01) continue;
    const cc = tileToCell(drawnAt(veh)), alarm = veh.alarm !== undefined && s.t < veh.alarm, blink = alarm && Math.floor(now / 260) % 2 === 0;
    const parts = vehicleParts(veh, nightK, blink);
    if (nightK > 0.3) for (const l of headBeams(veh)) lights.push(l);
    sprites.push({
      depth: cc.x + cc.y,
      draw: () => {
        if (modelVans) {
          // Dollhouse traffic is modelled, with its own soft shade (dollhouse/actors.ts).
          const [body, stripe] = VEH_PAINT[veh.kind][veh.paint % VEH_PAINT[veh.kind].length];
          vans.push({ kind: veh.kind, rider: veh.kind === 'bike' ? riderOf(veh.id) : undefined, x: cc.x, y: cc.y, dir: veh.dir, body, stripe, alpha: fa, lamp: nightK > 0.3 ? 1 : 0, hazard: alarm, seed: veh.id, rear: veh === myVan ? stow?.doors : 0, cab: crew?.cab, side: crew?.side, rock: veh === myVan && !v.calm ? vanRock(s.onboard!, s.t) : undefined });
        } else vehs3.push({ parts, alpha: fa });
        const p = toScreen(v, cc.x, cc.y), top = (VEH[veh.kind].tall ? 1.4 : 0.9) * v.tw * 0.2;
        if (alarm) overlays.push(() => { ctx.save(); ctx.globalAlpha = fa * (blink ? 1 : 0.55); plate(ctx, p.x, p.y - top - 10 * scale, t('ALARM'), scale, NEON.danger, 'bang'); ctx.restore(); });
        else if (s.t - veh.honkAt < TRAFFIC_LOOK.honk) overlays.push(() => { ctx.save(); ctx.globalAlpha = fa; plate(ctx, p.x, p.y - top - 10 * scale, t('HONK!'), scale, '#c98a12'); ctx.restore(); });
      },
    });
  }
  let booth: BoothView | null = null, held: { x: number; y: number; h: number } | null = null;
  if (!s.travel) {
    // Using a phone booth you are drawn going in and standing inside it (booth.ts).
    // Down the metro steps, or up them (stairs.ts): from the pavement to inside the passage, wherever on them you stood when you set off.
    const steps = L && !filmed && s.onboard && stairCell(s.onboard) ? stairWalk(s, s.onboard, stairCell(s.onboard)!) : null, stepAt = steps && { x: steps.x * SCALE - 0.5, y: steps.z * SCALE - 0.5 };
    // Coming up you were nowhere before; going down you have walked to the first step already (sim.ts stationTop).
    if (stepAt && RS.onSteps !== s.onboard && !steps!.down) { const q = anims.get('runner'); if (q) { q.x = stepAt.x; q.y = stepAt.y; } }
    RS.onSteps = stepAt ? s.onboard! : null;
    // The morning after a night in: out of the front door, not up off the pavement.
    if (s.stay && !s.sweep) { const q = anims.get('runner'), d = s.stay.door, h = s.stay.house, u = (h.x + 0.5) * SCALE - 0.5 - d.x, w = (h.y + 0.5) * SCALE - 0.5 - d.y, l = Math.hypot(u, w) || 1; if (q) { q.x = d.x + (u / l) * DOORSTEP; q.y = d.y + (w / l) * DOORSTEP; } }
    const at0 = filmed ? filmed.pos : stepAt ?? (me.pos === r.pos ? glide(r) : me.pos), high = filmed ? filmed.h : me.h;
    booth = L && !v.scene && !filmed ? boothStep(s, at0, now, dtMs) : null;
    // Sitting, lying down or climbing into something you are drawn walking up to it, and then on it (seat.ts).
    const rest = L && !v.scene && !filmed && !booth ? yourRest(s) : null, seat: SeatView | null = L && !v.scene && !filmed && !booth ? seatStep('runner', rest, at0, dtMs, !!r.drive || sprinting(s) || inChase(s)) : null;
    const a = animate('runner', booth?.pos ?? seat?.stand ?? at0, dtMs, filmed ? filmed.run : runnerRuns(s));
    // Out of a van you end up standing: the shuffle to the kerb is no walk to finish.
    if (stow && s.onboard?.phase === 'out') a.moving = 0;
    const rp = runnerPose(s, a, now, booth, filmed && film!.ms >= FILM.act ? filmed.act : undefined, seat), sat = onSeat('runner', rp, tileToCell(a), seat, RPS), bk = booth?.inside ?? 0, bz = (bk * BOOTH.floor) / STOREY + (stow && !dollhouse() ? stow.lift * LOAD_BED : 0);
    // At the phone you face it; once the call is on you turn round to look out.
    const byaw = booth && booth.busy >= 0 ? (booth.verb === 'jack' || booth.busy < BOOTH_ANIM.lift ? -Math.PI / 2 : 0.75) : undefined;
    if (L && booth && booth.busy >= 0 && booth.verb === 'jack') sig.boothHack(L, booth, BOOTH.floor, now, !!v.calm, booth.step);
    // At a computer indoors: the same stages on its screen, and you turn to it.
    const desk = !booth && !filmed ? deskJack(s) : null, screen = desk && pieceSpot(s, desk.piece);
    if (L && desk && screen) sig.deskHack(L, tileToCell(screen), desk.piece === 'computer' ? 0.22 : 0.28, now, !!v.calm, desk.step);
    // Whatever you use from its side, you turn to it, and stay turned till the last beat of the clip is over.
    const act = r.current?.action, aim = !booth && !filmed && L ? aimAt(s) : null, busy = !!playing(RPS) && a.moving <= 0.3;
    if (aim) RS.useYaw = Math.atan2(aim.y - r.pos.y, aim.x - r.pos.x); else if (!busy || (act && act.kind !== 'walk')) RS.useYaw = undefined;
    if (act?.kind === 'spot' && act.verb === 'search' && !r.hiding && act.spot === 'bin') { const c = cellOf(act.at); RS.dig = { ...c, side: sideOfBox(c, FOOT.dumpster, r.pos) }; } else if (!busy) RS.dig = null;
    { const at = act?.kind === 'spot' ? act : r.idle, to = aim && at && !at.piece ? standOff(d.grid, at.at, r.pos) : { x: 0, y: 0 }, k = 1 - Math.exp(-dtMs / 90); if (aim || !busy) { RS.back.x += (to.x - RS.back.x) * k; RS.back.y += (to.y - RS.back.y) * k; } }
    const dyaw = screen ? Math.atan2(screen.y - r.pos.y, screen.x - r.pos.x) : undefined;
    // The receiver goes from its hook to your ear with your hand.
    if (booth?.verb === 'tip' && booth.busy >= BOOTH_ANIM.grab) { const [x, h, y] = BOOTH.hook, c = tileToCell(a), k = ease(0, (booth.busy - BOOTH_ANIM.grab) / BOOTH_ANIM.raise); held = { x: x + booth.x + (c.x + EAR.x - x - booth.x) * k, y: y + booth.y + (c.y + EAR.y - y - booth.y) * k, h: h + (BOOTH.floor + EAR.h - h) * k }; }
    const clip = playing(RPS);
    // The title shows you in your hood whatever you wore last (titleScene.figure): the hooded hacker look, only while the scene is up.
    const rlook: Look = v.scene?.figure === 'you-hooded' ? 'hacker' : r.look;
    // In a dumpster (decision 173) you are drawn in it: your ring round it, and your head over the edge you peek over.
    const inBin = !filmed && r.hiding && r.bin && clip !== 'hideIn' ? r.bin : null;
    const peekK = inBin ? ease(0, RS.peekA.k) : 0, pe = inBin ? binEdge(inBin, RS.peekA.side) : null;
    const cc = inBin && pe ? tileToCell({ x: inBin.x + (pe.o.x - inBin.x) * 0.85, y: inBin.y + (pe.o.y - inBin.y) * 0.85 }) : sat ?? (seat || booth || filmed ? tileToCell(a) : ((q) => ({ x: q.x + RS.back.x, y: q.y + RS.back.y }))(tileToCell(a)));
    // Climbing into a bin you're already hidden, but we still see you sink in; popping out fades you back in.
    if (seat?.seat?.bin) { const f = seat.seat.front, h = seat.seat.hip; RS.climb = { ...cellOf({ x: h.x * SCALE, y: h.y * SCALE }), side: binSide({ x: f.x - h.x, y: f.y - h.y }) }; }
    const inBed = !!bed && !!seat, hidden = runnerHidden(s) && clip !== 'hideIn' && !inBed && (!inRestroom(s) || RS.wcK >= 1) && !(filmed && film!.ms >= FILM.act);
    if (inBin && pe && peekK > 0.01) {
      const pa = RS.peekAnim, P = peekPose(rp, peekK, now);
      pa.x = cc.x; pa.y = cc.y; faceTo(pa, inBin, { x: pe.o.x + pe.n.x * 4, y: pe.o.y + pe.n.y * 4 });
      const bc = cellOf(inBin);
      sprites.push({
        depth: bc.x + 0.6 + bc.y + 0.6 + 0.01,
        draw: () => { people.push({ x: cc.x, y: cc.y, look: rlook, a: pa, seed: 0.31, o: { big: true, hood: RS.runnerHood, pose: P, rim: BIN_RIM } }); },
      });
    }
    // Getting in or out of your ride (owner QA, Dec 2026): you fade into the door, or down the metro stairs.
    const ob = s.onboard, sink = steps ? steps.y / STOREY : ob ? stairsSink(s, ob) : L && !filmed && !high ? stairsUnder(d.grid.rows, cc.x, cc.y) / STOREY : 0;
    // Into the restroom you go through its door, and out of it again.
    const ra = (seat?.seat?.bin ? 1 : clip === 'hideIn' ? 1 - RPS.u : clip === 'emerge' ? Math.min(1, RPS.u / 0.15) : 1) * (1 - RS.wcK) * (1 - RS.homeK) * (steps ? steps.alpha : stow && dollhouse() ? stow.show : ob ? boardAlpha(s, ob) : 1) * (filmed?.alpha ?? 1);
    sprites.push({
      depth: liftDepth(cc, high),
      draw: () => {
        const p = lifted(v, cc, high + sink);
        // While you run your ring is your breath: in a chase, on a sprint and until it is back.
        const breath = Math.min(1, (r.breath ?? breathMax(s)) / breathMax(s)), gauge = inChase(s) || sprinting(s) || breath < 1;
        if (!hidden) {
          // In a booth its floor is under you, not the pavement.
          if (v.scene || v.over || steps || (stow && stow.lift > 0.05) || (seat?.seat?.bin && sat) || (me.climb && me.climb.over < 0.7 && me.h > 0)) { /* no ring under you on the title, in an ending or on a ladder */ } else if (L) { if (bk < 0.5) { if (gauge) sig.breathRing(L, cc, me.h + sink, breath, !!r.winded, danger, now, !!v.calm); else sig.youDisc(L, cc, me.h + sink, danger, now, !!v.calm); } }
          else {
          // Selection disc under you, in the colour of your cover; while you run it is your breath.
          const col = danger === 'hunted' ? dangerRGB : gauge && danger !== 'dodging' ? '46,230,255' : danger === 'safe' ? '61,220,132' : '255,176,46';
          const pulse = v.calm ? 1 : 1 + Math.sin(now / 350) * 0.06, left = gauge ? (r.winded ? (v.calm || Math.floor(now / 340) % 2 ? 1 : 0) : breath) : 1;
          ctx.fillStyle = `rgba(${col},0.22)`; ctx.strokeStyle = `rgba(${col},0.95)`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(p.x, p.y, 11 * scale * pulse, 5.5 * scale * pulse, 0, 0, 7); ctx.fill();
          if (left > 0) { ctx.beginPath(); ctx.ellipse(p.x, p.y, 11 * scale * pulse, 5.5 * scale * pulse, 0, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2); ctx.stroke(); }
          }
          if (L && bagOnYou(s) && !s.stay && !high && !s.travel && !v.scene && !v.over && ra > 0.5) sig.bagAtHip(L, cc, a.face, sig.YOUR_BAG, ra, now, !!v.calm);
          if (!s.stay && ra > 0.02) people.push({ x: cc.x, y: cc.y, z: high + sink + bz, look: rlook, a, seed: 0.31, o: { me: bk < 0.5 && RS.useYaw === undefined && !(seat?.seat?.bin && sat) && film?.kind !== 'win' && !steps && !stow, solid: !!steps || !!stow, climb: filmed ? undefined : me.climb, hold: stow && myVan && dollhouse() ? { body: stow.body, ...vanCell(myVan), dir: myVan.dir } : null, yaw: steps ? steps.yaw : stow ? stow.yaw : me.climb && !filmed ? Math.atan2(me.climb.dy, me.climb.dx) : byaw ?? dyaw ?? filmed?.yaw ?? sat?.yaw ?? seat?.yaw ?? RS.useYaw ?? (RS.wcK > 0 ? -Math.PI / 2 : undefined) ?? (a.moving <= 0.3 ? v.meYaw : undefined), perch: sat?.perch, lying: !!r.sleep && !filmed && !seat, abed: inBed && RS.blanket.k > 0.6, big: true, hood: RS.runnerHood, pose: rp, alpha: ra } });
        }
        // Nothing floats over your head: the ring is the only mark on you. In a dumpster it goes round the dumpster.
        if (inBin && !s.stay && !v.scene && !v.over) {
          const bc = cellOf(inBin), b = { x: bc.x + 0.5, y: bc.y + 0.5 };
          if (L) sig.binDisc(L, b, me.h, danger, now, !!v.calm);
          else overlays.push(() => { const q = toScreen(v, b.x, b.y); ctx.strokeStyle = danger === 'hunted' ? NEON.danger : danger === 'safe' ? '#3ddc84' : '#ffb02e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(q.x, q.y, 27 * scale, 13.5 * scale, 0, 0, 7); ctx.stroke(); });
        }
        overlays.push(() => {
          if (pillow) snore(ctx, toScreen(v, pillow.x + 0.16, pillow.y), v.tw * 0.05, scale, now, !!v.calm);
          else if (r.sleep && !s.stay && !filmed && dollhouse()) float.snooze(ctx, p.x + 8 * scale, p.y - 20 * scale, now, !!v.calm);
          else if (r.sleep && !s.stay) {
            ctx.font = `700 ${Math.round(11 * scale)}px system-ui`; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
            for (let i = 0; i < 3; i++) { const tm = ((now / 900 + i / 3) % 1); ctx.globalAlpha = 1 - tm; ctx.fillText('z', p.x + 8 * scale + tm * 10 * scale, p.y - 20 * scale - tm * 22 * scale); }
            ctx.globalAlpha = 1;
          }
        });
      },
    });
  }
  // Smoke bomb clouds (decision 175): the GPU draws them in 3D; here (2D, or 3D with effects off) puffs sort with the people.
  const smoke = s.travel ? [] : smokeFx(s.smoke, s.d, s.t);
  if (smoke.length && !RS.R3!.fxOn) smokeSprites(ctx, (x, y) => toScreen(v, x, y), v.tw, smoke, now, nightK, !!v.calm, sprites);
  sprites.sort((a, b) => a.depth - b.depth);
  for (const sp of sprites) sp.draw();
  // Whoever crosses the metro's entrance is on its steps, not in the air over them.
  if (L && !s.travel) for (const p of people) if ((p.z ?? 0) <= 0) { const y = stairsUnder(d.grid.rows, p.x, p.y); if (y < 0) p.z = y / STOREY; }

  // Night: darkness everywhere except under the lights and in flashlight beams (decisions 99, 100). Under a lid or asleep you
  // see no beam either; peeking, of every beam the part that falls in your view (decision 321).
  const beams = nightK > 0 && (!lid || lid.up) ? huntersHere(s).filter((h) => torchOn(s, h) && !filmFolk(film, `h${h.id}`) && (seen(h.pos) || Math.hypot(h.pos.x - r.pos.x, h.pos.y - r.pos.y) < 70)).map((h) => ({ h, fan: beamFan(s, h) })) : [];
  const huntK = s.travel ? 0 : huntersHere(s).some((h) => h.mode === 'chase') ? 1 : 0, watchK = s.travel ? 0 : Math.max(0, ...huntersHere(s).map((h) => h.suspicion));
  let white = 0, dim = 0;
  // The house you spend the night in comes off entirely: its room stands in its place (dollhouse/rooms.ts `home`).
  if (more.home) for (let i = 0, n = more.home.flat ? 2 : 1; i < n * n; i++) RS.wallN.set(d.kind * 4096 + (more.home.y + Math.floor(i / n)) * 64 + more.home.x + (i % n), 0);
  if (L) {
    L.view = lid ? lid.fan(v).map((p) => ({ x: (p.x / v.w) * 2 - 1, y: 1 - (p.y / v.h) * 2 })) : null;
    for (const b of beams) { L.beam(b.fan.map(tileToCell), 1); if (!film && inBeam(s, b.h, r.pos) && !runnerHidden(s)) { const c = tileToCell(b.h.pos); L.bit('glow', c.x, c.y, 0.3, 0.55 + 0.08 * Math.sin(now / 90), '#ffe9bf', 1); L.bit('spark', c.x, c.y, 0.3, 0.24, '#fff4da', 1, now / 1400, 1, 1); } }
    if (s.drone && !s.travel) sig.drone3(L, s.drone, me.h, now);
    if (s.tail && s.tail.d === s.d && !v.scene && !v.over) sig.tail3(L, s.tail, s.t, tileToCell(anims.get('runner') ?? me.pos), wedge(watchRays(g, g.nearestWalkable(s.tail.drone), TAIL.sight), s.tail.face, TAIL.half + 0.04), under(s) && !lit(s), now, !!v.calm);
    const bye = s.bye && s.bye.d === s.d && !s.travel && !v.scene && !v.over ? s.bye : null, chased = bye?.hunter === undefined ? undefined : huntersHere(s).find((h) => h.id === bye.hunter);
    if (bye) sig.bye3(L, bye, s.t, tileToCell(anims.get('runner') ?? me.pos), chased ? tileToCell(anims.get(`h${chased.id}`) ?? chased.pos) : null, bye.film ? wedge(watchRays(g, g.nearestWalkable(bye.at), TAIL.sight), bye.face, TAIL.half + 0.04) : null, now, !!v.calm);
    for (const h of huntersHere(s)) if (s.t < (h.tailUntil ?? 0) && !(bye?.hunter === h.id && s.t - bye.t < TAIL.bye) && !s.travel && !v.scene && !v.over) sig.tailing(L, tileToCell(anims.get(`h${h.id}`) ?? h.pos), now, !!v.calm);
    if (r.stun && !s.travel) sig.stun3(L, tileToCell(me.pos), me.h, now);
    if (!s.travel && !v.scene && !v.over) {
      const rc = tileToCell(anims.get('runner') ?? me.pos), at = (q: { kind: string; id: number }, p: Pos) => tileToCell(anims.get(q.kind === 'npc' ? `n${s.d}:${q.id}` : `h${q.id}`) ?? p);
      const st = { x: rc.x, y: rc.y, h: me.h, hidden: runnerHidden(s) || !!r.sleep };
      track(st, now);
      const o = hackToys(L, { now, calm: !!v.calm, me: st, near, hunters: drawnHunters.map((h) => ({ id: h.id, ...at({ kind: 'hunter', id: h.id }, s.hunters[h.id]?.pos ?? me.pos) })),
        npcs: drawnNpcs.filter((n) => { const q = s.npcs[n.id]; return !!q && Math.hypot(q.pos.x - r.pos.x, q.pos.y - r.pos.y) <= JOKER_FX.gift.range; }).map((n) => ({ id: n.id, ...at({ kind: 'npc', id: n.id }, s.npcs[n.id].pos) })) }, s);
      white = o.white; dim = o.dim;
      // The decoy a ping just hit flares once, then it is gone.
      const hit = streetPing(s), hu = hit?.decoy && hit.d === s.d ? (s.t - hit.t) / DECOY_FLARE : 1; if (hu < 1) sig.decoyHit(L, tileToCell(hit!.decoy!), hu);
      const dc = s.ping.decoy ?? (hu < 0.7 ? { d: s.d, at: hit!.decoy! } : null); if (dc && dc.d === s.d) { const q = tileToCell(dc.at); people.push({ x: q.x, y: q.y, look: r.look, a: DECOY_POSE, seed: 0.31, o: { big: true, hood: RS.runnerHood, holo: { c: NEON.magenta } } }); }
    }
  }
  // The chase and the stares redden and warm the edges in the last pass, instead of a full-screen gradient on the canvas.
  // They wait until time runs again after a hunter spots you: that moment belongs to the hunter.
  RS.huntA += ((huntK && !v.held ? 1 : 0) - RS.huntA) * Math.min(1, dtMs / 200);
  RS.R3!.danger = L ? RS.huntA * 0.5 : 0;
  const eyes = eyesAt(s), sightAt = tileToCell(eyes === s.runner.pos ? anims.get('runner') ?? me.pos : eyes);
  RS.R3!.frame(scene3D(d, ownDoor(s, d)), {
    w: v.w, h: v.h, tw: v.tw, camX: v.cam.x, camY: v.cam.y, cy: v.cy, nightK, blackout: RS.blackoutNow, caught: v.caught, now, dt: dtMs, figs: dollhouse() ? shadows3(v, people) : atlas3(v, people), people: dollhouse() ? inFrame(v, people) : undefined, fog: RS.fogBuf, fogKey: RS.fogKey,
    sight: RS.sightBuf && !s.travel ? { map: RS.sightBuf, rev: RS.sightRev, x: sightAt.x, y: sightAt.y, far: v.far ?? SIGHT.far, dark: v.dark ?? 0, room: v.room ?? null, roomK: v.roomK ?? 0, own: !!s.stay?.flat } : null,
    glass,
    booth: booth && { x: booth.x, y: booth.y, door: booth.door, held },
    binLid: RS.binOpen, tapes: s.corp?.tapes === undefined,
    walls: RS.wallN, kind: d.kind, smoke, calm: !!v.calm, room: roomLit(s, v.pick), vehicles: vehs3, vans, more, ...(v.scene ? { wet: v.scene.wet, rain: v.scene.rain } : weatherAt(s.t)), hour: v.scene ? v.scene.hour : (s.t / 60) % 24,
  });
  // The dollhouse beam lies on the street in 3D. Cutting it out of this flat veil too would light the low roofs in front of it.
  // 3D lights the night itself; a lighter veil of the same darkness keeps the rules' light and shadow readable (decision 99).
  if (nightK > 0) nightShade(ctx, v, s, nightK * (dollhouse() ? 0.2 : NIGHT3D), lights, [...(L || lid ? [] : beams.map((b) => fanToScreen(v, b.fan))), ...(lid ? [lid.fan(v)] : [])]);
  if (dim > 0) { ctx.fillStyle = `rgba(16,9,30,${dim.toFixed(3)})`; ctx.fillRect(0, 0, v.w, v.h); }
  if (white > 0) { const p = toScreen(v, me.pos.x / SCALE, me.pos.y / SCALE), g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(v.w, v.h) * 0.62); g.addColorStop(0, `rgba(255,250,236,${(1.3 * white).toFixed(3)})`); g.addColorStop(0.45, `rgba(255,222,150,${(0.62 * white).toFixed(3)})`); g.addColorStop(1, 'rgba(255,196,110,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, v.w, v.h); }
  if (!L && beams.length) {
    ctx.save();
    if (lid) { ctx.beginPath(); lid.fan(v).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.clip(); }
    for (const b of beams) drawBeam(ctx, v, s, b.h, b.fan, inBeam(s, b.h, r.pos) && !runnerHidden(s), now);
    ctx.restore();
  }
  if (!L && s.drone && !s.travel) drawDrone(ctx, v, s, me, now);
  // The drone after your friend: no bubble may cover it.
  if (s.tail && s.tail.phase !== 'come' && s.tail.d === s.d && !s.travel && !v.scene && !v.over && dollhouse()) { const p = lifted(v, tileToCell(s.tail.drone), 2.1), k = v.tw; float.keepBox('tail', { x: p.x - 0.42 * k, y: p.y - 0.25 * k, w: 0.84 * k, h: 0.46 * k }); }
  if (up && !s.travel && !r.stun && !v.over) heatMeter(ctx, v, lifted(v, tileToCell(me.pos), me.h), roofHeat(s), now, !!L);
  if (!L && r.stun && !s.travel) { const p = lifted(v, tileToCell(me.pos), me.h); stunSparks(ctx, p, v.tw / 64, now); }
  if (lid) lid.draw(ctx, v);
  // Vision: the world beyond what you can see fades into dusk (the close camera's own dark, sight.ts, takes over from it).
  const dusk = 0.5 * (1 - Math.max(Math.min(1, (v.dark ?? 0) / SIGHT.roof), v.roomK ?? 0));
  if (!s.travel && dusk > 0.01) {
    const c = tileToCell(air ?? glide(r)), p = toScreen(v, c.x, c.y);
    const R = (40 / SCALE) * v.tw / Math.SQRT2;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, 0.5);
    const grd = ctx.createRadialGradient(0, 0, R * 0.75, 0, 0, R * 1.25);
    grd.addColorStop(0, 'rgba(8,12,26,0)');
    grd.addColorStop(1, `rgba(8,12,26,${dusk.toFixed(3)})`);
    ctx.fillStyle = grd;
    ctx.fillRect(-v.w * 3, -v.h * 6, v.w * 6, v.h * 12);
    ctx.restore();
  }
  // At night you carry a little pool of light, so you never lose yourself.
  if (nightK > 0 && !s.travel && !L) {
    const c = tileToCell(glide(r)), p = toScreen(v, c.x, c.y);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const R = v.tw * 0.7;
    const grd = ctx.createRadialGradient(p.x, p.y - 10 * scale, 0, p.x, p.y - 10 * scale, R);
    grd.addColorStop(0, `rgba(120,255,180,${0.22 * nightK})`); grd.addColorStop(1, 'rgba(120,255,180,0)');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(p.x, p.y - 10 * scale, R, 0, 7); ctx.fill();
    ctx.restore();
  }
  // Every hack you run shows while it runs (hackFx.ts, owner QA Dec 2026): on you, or on what it acts on.
  if (!s.travel && !v.scene && !L && !v.over) {
    const ra = anims.get('runner'), rc = tileToCell(ra ?? me.pos);
    drawHacks({
      ctx, now, calm: !!v.calm, w: v.w, h: v.h, tw: v.tw,
      at: (x, y, h = 0) => lifted(v, { x, y }, h),
      me: { x: rc.x, y: rc.y, h: me.h, hidden: runnerHidden(s) || !!r.sleep },
      hunters: drawnHunters, npcs: drawnNpcs.filter((n) => { const q = s.npcs[n.id]; return !!q && Math.hypot(q.pos.x - r.pos.x, q.pos.y - r.pos.y) <= JOKER_FX.gift.range; }), seen,
      ghost: (p, alpha) => figure(ctx, v, p, r.look, DECOY_POSE, 0.31, { alpha, big: true, hood: RS.runnerHood }),
    }, s);
  }
  // Danger: the screen edges glow while you're being chased or watched.
  const chase = huntK > 0, watch = watchK;
  if (!s.travel && (L ? !chase && watch >= 50 : (chase && !v.held) || watch >= 50)) {
    const a = chase ? 0.35 + (v.calm ? 0 : Math.sin(now / 160) * 0.12) : 0.18;
    const col = chase ? '255,40,40' : '255,170,40';
    const grd = ctx.createRadialGradient(v.w / 2, v.h / 2, Math.min(v.w, v.h) * 0.45, v.w / 2, v.h / 2, Math.max(v.w, v.h) * 0.75);
    grd.addColorStop(0, `rgba(${col},0)`); grd.addColorStop(1, `rgba(${col},${a})`);
    ctx.fillStyle = grd; ctx.fillRect(0, 0, v.w, v.h);
  }
  // No signs, name plates or markers over the title or an ending: only the city and its people.
  if (!v.scene && !v.over) for (const o of overlays) o();
  // Speech bubbles.
  for (const b of bubbles) {
    if (now > b.until) continue;
    const rv = b.who.kind === 'rival' ? s.rivals?.[b.who.id] : undefined;
    const sat = b.who.kind === 'guest' ? guestHere(s, b.who.id) : null;
    const who = sat ? { pos: guestPos(sat) } : b.who.kind === 'guest' ? null : b.who.kind === 'runner' ? r : b.who.kind === 'npc' ? s.npcs[b.who.id] : b.who.kind === 'rival' ? (rv?.d === s.d ? rv.body : null) : b.who.kind === 'walker' ? passerBy(s, b.who.id) : s.hunters.find((h) => h.id === b.who.id && h.district === s.d);
    // Heard, not seen: the words stand over the dumpster you sit in, with an ear, and don't say where they come from. That is for your ears.
    if (b.overheard && who && r.hiding && !(seen(who.pos) && inLid(who.pos))) {
      const bc = tileToCell(r.bin ?? r.pos), bp = toScreen(v, bc.x, bc.y), fade = Math.min(1, (b.until - now) / BUBBLE_FADE), sky = skyAt(v, bp.x), say = `👂 ${sayParts(b.say).text}`;
      if (dollhouse()) float.speech(ctx, { key: `heard${b.who.id}`, foot: { x: bp.x, y: bp.y + 24 * scale }, say, alpha: fade, view: { x: 0, y: sky, w: v.w, h: v.bottom - sky }, now });
      else bubble(ctx, bp.x, bp.y - 36 * scale, say, bubbleScale(scale), fade);
      continue;
    }
    if (!who || (b.who.kind !== 'runner' && !(b.who.kind === 'npc' && s.stay?.npc === b.who.id) && !seen(who.pos)) || !inLid(who.pos)) continue;
    const a = anims.get(b.who.kind === 'runner' ? 'runner' : b.who.kind === 'npc' ? `n${s.d}:${b.who.id}` : b.who.kind === 'rival' ? `x${b.who.id}` : b.who.kind === 'walker' ? `p${b.who.id}` : b.who.kind === 'guest' ? `g${s.d}:${b.who.id}` : `h${b.who.id}`) ?? who.pos;
    const cc = tileToCell(a), p = toScreen(v, cc.x, cc.y);
    // Sized like the interface, not the camera: the catch call under the end zoom and every line on a desktop window.
    const sc = bubbleScale(scale), fade = Math.min(1, (b.until - now) / BUBBLE_FADE);
    const hu = b.who.kind === 'hunter' ? (who as Hunter) : null;
    if (dollhouse()) {
      // Laid out (dollhouse/bubbles.ts): over their name and badge, on the roof they stand on, inside the frame.
      const up1 = hu ? hunterLevel(s, hu).h : b.who.kind === 'runner' ? me.h : rv?.body?.z ? roofStoreys(R, rv.body.pos) : 0, n = b.who.kind === 'npc' ? s.npcs[b.who.id] : null;
      // Between the corner plates a line stays between them; under one it stays below it.
      const slot = v.slot && Math.abs(p.x - v.w / 2) < v.slot.w / 2 + 100 * worldText.k ? v.slot.bottom : 0;
      const roof = skyAt(v, p.x), sky = Math.max(roof, slot), side = v.plates && roof === v.top ? v.plates.w : 0;
      const q: float.Say = { key: b.who.kind === 'runner' ? 'runner' : `${b.who.kind}${b.who.id}`, foot: lifted(v, cc, up1), say: b.say, alpha: fade, view: { x: side, y: sky, w: v.w - 2 * side, h: v.bottom - sky }, now };
      if (hu && (b.tone === 'catch' || sayParts(b.say).radio)) float.radio(ctx, q, radioLookFor(hu, b.tone), hu.name ? callsign(hu.name, hu.id) : null, now - (b.at ?? -1e9), !!v.calm, hu.id);
      else float.speech(ctx, q, hu ? NEON.danger : rv ? rivalColour(rv) : b.who.kind === 'runner' ? RS.runnerHood : n?.contact ? CONTACT : n?.fixer ? NEON.magentaDeep : undefined);
      continue;
    }
    if (hu && (b.tone === 'catch' || sayParts(b.say).radio)) {
      radioCard(ctx, p.x, p.y - 36 * scale, b.say, sc, fade, { look: radioLookFor(hu, b.tone), call: hu.name ? callsign(hu.name, hu.id) : null, at: b.at ?? -1e9, now, calm: !!v.calm, seed: hu.id });
    } else bubble(ctx, p.x, p.y - 36 * scale, b.say, sc, fade);
  }
  // Edge arrows: things that matter but are off screen (hunters after you, rumoured clues, the exit).
  if (!s.travel && !lid && v.marks !== false && !v.over && !sweeping(s)) {
    // Pulled back to the radar view, the arrows run round what the card leaves free.
    const vt = v.wide?.top ?? v.top, vb = v.wide?.bottom ?? v.bottom;
    // A hunter you can see needs no pin: it would land on their feet.
    const bodyInView = (h: Hunter) => { const c = tileToCell(anims.get(`h${h.id}`) ?? h.pos), q = toScreen(v, c.x, c.y), y = q.y - 14 * scale; return q.x > 0 && q.x < v.w && y > v.top && y < v.bottom; };
    const marks: { p: Pos; cell?: { x: number; y: number }; icon: string; col: string }[] = [];
    if (pg && pg.d === s.d && s.t - pg.t < PING.shown) marks.push({ p: pg.at, icon: WORLD_SIGN.reveal, col: PAL.ping });
    for (const h of huntersHere(s)) if ((rev || followed(h)) && (v.wide || !hunterSeen(h))) marks.push({ p: h.pos, icon: rev ? WORLD_SIGN.revealed : 'drone', col: NEON.danger });
    if (!v.wide) for (const h of huntersHere(s)) if (h.mode !== 'patrol' && hunterSeen(h) && !bodyInView(h)) marks.push({ p: h.pos, icon: h.mode === 'chase' ? WORLD_SIGN.chase : WORLD_SIGN.look, col: h.mode === 'chase' ? NEON.danger : '#ffd646' });
    for (const c of s.clues) if (c.d === s.d && c.known) marks.push({ p: c.hint, icon: WORLD_SIGN.clue, col: SHARD });
    // The backdoor: the middle of its search area, and once you have seen it the door, as soon as you hold the key to it.
    if (s.exit.d === s.d && (doorLead(s) === 'signal' || (doorLead(s) === 'found' && r.clues >= shardsNeeded(s)))) marks.push({ p: doorLead(s) === 'found' ? s.exit.at : s.exit.hint!, icon: WORLD_SIGN.exitOpen, col: DOOR_COL });
    if (goal) marks.push({ p: goal.at, icon: goalIcon(goal), col: GPS });
    // Your map waypoint off screen: the arrow points at the exact spot. In another district the street arrows do it.
    else if (RS.pin?.at) marks.push({ p: RS.pin.at, cell: spotToCell(RS.pin.at), icon: 'pin', col: GPS });
    // Another hacker with a hunter on their heels, off screen: look that way (decision 154).
    if (!v.wide) for (const x of s.rivals ?? []) if (x.body && x.d === s.d && x.body.chaser !== null && x.body.caughtAt === undefined) marks.push({ p: x.body.pos, icon: WORLD_SIGN.rival, col: rivalColour(x) });
    const cx = v.w / 2, cy = (vt + vb) / 2, hw = v.w / 2 - 22, hh = (vb - vt) / 2 - 22;
    const drops: (float.Mark & { side: boolean })[] = [];
    for (const m of marks) {
      const c = m.cell ?? tileToCell(m.p), q = toScreen(v, c.x, c.y);
      const dx = q.x - cx, dy = q.y - cy;
      if (Math.abs(dx) < hw + 10 && Math.abs(dy) < hh + 10) continue;
      const k = Math.min(hw / Math.abs(dx || 1e-6), hh / Math.abs(dy || 1e-6));
      const x = cx + dx * k, y = cy + dy * k, ang = Math.atan2(dy, dx);
      if (dollhouse()) { drops.push({ x, y, ang, icon: m.icon, col: m.col, side: hw / Math.abs(dx || 1e-6) <= hh / Math.abs(dy || 1e-6) }); continue; }
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = 'rgba(15,20,32,0.8)'; ctx.beginPath(); ctx.arc(0, 0, 15, 0, 7); ctx.fill();
      ctx.strokeStyle = m.col; ctx.lineWidth = 2; ctx.stroke();
      ctx.rotate(ang);
      ctx.fillStyle = m.col; ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(15, -6); ctx.lineTo(15, 6); ctx.closePath(); ctx.fill();
      ctx.rotate(-ang);
      drawGlyph(ctx, m.icon, 0, 0.5, 16, '#ffffff', 1.7);
      ctx.restore();
    }
    if (drops.length) { float.spread(drops, 36 * worldText.k, { x: cx - hw, y: cy - hh }, { x: cx + hw, y: cy + hh }); for (const m of drops) float.arrow(ctx, m); }
  }
  if (dollhouse()) {
    for (const h of drawnHunters) { float.keepClear(`hunter${h.id}`, h); if (h.sign) float.keepBox(`hunter${h.id}`, h.sign); }
    float.talk(ctx);
  }
  void hour; void (null as unknown as Npc);
}

/** One frame of someone mid-stride (previews and tests of the walk and run cycles). */
export function figureFrame(ctx: CanvasRenderingContext2D, x: number, y: number, tw: number, look: Look, phase: number, run: number, app?: Appearance) {
  figure(ctx, { tw } as View, { x, y }, look, { x: 0, y: 0, phase, face: 1, moving: 1, run }, 0.31, { app });
}
/** One frame of an action pose (frame strips of the animation clips). */
export function poseFrame(ctx: CanvasRenderingContext2D, x: number, y: number, tw: number, look: Look, pose: Float32Array | null, hood?: string, alpha = 1) {
  figure(ctx, { tw } as View, { x, y }, look, { x: 0, y: 0, phase: 0, face: 1, moving: 0 }, 0.31, { pose, big: true, hood, alpha });
}
/** A dead drop on its own (previews). */
export const deadDropFrame = (ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, now: number) => deadDrop(ctx, { x, y }, scale, now, 0);
// ---------- 3D (decision 93, proof): the same district handed to the Three.js renderer ----------
/** The intro and the hideout are the same night (23:47 in the corp tower): their stage is pinned to a late-night hour, so the
 *  dusk grade of the run's clock (golden to violet, 17:00-21:30) never reaches them. */
export const STAGE_HOUR = 23.8;
/** The crew's hideout (decision 159): the 3D renderer shows the server room set and the four of you as figures; only the name plates are 2D. */
function drawStage(ctx: CanvasRenderingContext2D, v: View, s: SimState, d: District, now: number, dtMs: number) {
  const st = v.stage!, f = st.frame, g = d.grid;
  fog3(s, g, g.fov(eyesAt(s)));
  RS.frameDt = dtMs;
  // The crew move and act like people in a run: the same walk and run cycles (animate) and the same action clips (pose.ts).
  const ca = st.crewAlpha ?? 1;
  const people: Fig[] = ca <= 0.02 ? [] : st.crew.map((c, k) => {
    const a = animate(`stage${k}`, { x: (st.ox + c.x) * SCALE - 0.5, y: (st.oz + c.z) * SCALE - 0.5 }, dtMs, !!c.run);
    if (!(c.moving ?? f.seats[k]?.moving)) a.face = c.face;
    const ps = STAGE_PS[k] ?? (STAGE_PS[k] = poseState());
    const pose = drive(ps, a.moving > 0.3 ? null : c.act ?? null, -1, now, a.moving > 0.3);
    const cc = tileToCell(a);
    return { x: cc.x, y: cc.y, z: dollhouse() && c.lift ? c.lift / STOREY : undefined, look: 'hacker' as Look, a, seed: hash(k, 5, 3), o: { hood: c.col, alpha: ca * (c.alpha ?? 1), pose, yaw: c.yaw, size: c.size } };
  });
  for (const h of st.hunters ?? []) {
    if (h.alpha <= 0.02) continue;
    const a = animate(`stageH${h.id}`, h.pos, dtMs, false), cc = tileToCell(a);
    people.push({ x: cc.x, y: cc.y, look: 'hunter', a, seed: hash(h.id, 9, 2), o: { app: h.app, nemesis: !!h.nemesis, alpha: h.alpha } });
  }
  // Out on the street the district behaves as in a run: the walls in front of the four of you go down, a shop's roof lifts
  // while someone is inside, and anyone under a roof that is still on stays hidden.
  if (f.sink > 0.12) {
    RS.foci = st.clear ?? people.map((p) => ({ x: p.x, y: p.y })); RS.fociZ = []; RS.huntFoci = [0, 0]; RS.heroFoci = st.clear ? st.clearBig ?? 0 : RS.foci.length; RS.fociUp = false;
    // The first frame of a scene already has its houses where they will be.
    if (st.clear !== RS.stageClear) RS.frameDt = 1e6;
    RS.stageClear = st.clear;
    for (let k = 0; k < g.CW + g.CH - 1; k++)
      for (let x = Math.max(0, k - g.CH + 1); x <= Math.min(g.CW - 1, k); x++) {
        const y = k - x, tm = g.rows[y][x] as Cell, p = toScreen(v, x + 0.5, y + 0.5);
        if (p.x < -v.tw * 2 || p.x > v.w + v.tw * 2 || p.y < -v.tw || p.y > v.h + v.tw * 4) continue;
        if (tm === '#' || isShop(d, x, y)) wallFactor(v, d, x, y, tm !== '#', storiesAt(d, x, y));
      }
    RS.frameDt = dtMs;
    for (let i = people.length - 1; i >= 0; i--) if (underRoof(d, { x: people[i].x * SCALE - 0.5, y: people[i].y * SCALE - 0.5 })) people[i] = { ...people[i], o: { ...people[i].o, alpha: 0 } };
  }
  // The corp van of a run's opening: the city's own van in the corp's paint.
  const cv = st.van, veh = cv && cv.alpha > 0.02 ? { id: 0, kind: 'van', paint: 4, pos: { x: (st.ox + cv.x) * SCALE - 0.5, y: (st.oz + cv.z) * SCALE - 0.5 }, dir: cv.dir } as Vehicle : null, [body, stripe] = VEH_PAINT.van[4];
  RS.R3!.frame(scene3D(d, ownDoor(s, d)), {
    ...(cv && veh ? dollhouse() ? { vans: [{ kind: 'corp' as const, open: cv.door, x: st.ox + cv.x, y: st.oz + cv.z, dir: cv.dir, body, stripe, alpha: cv.alpha, lamp: 1, hazard: cv.hazard, seed: 0 }] } : { vehicles: [{ parts: vehicleParts(veh, 1, cv.hazard && Math.floor(now / 260) % 2 === 0), alpha: cv.alpha }] } : {}),
    w: v.w, h: v.h, tw: v.tw, camX: v.cam.x, camY: v.cam.y, cy: v.cy, nightK: st.light?.night ?? 0.4, blackout: false, now, dt: dtMs, figs: dollhouse() ? shadows3(v, people) : atlas3(v, people), people: dollhouse() ? inFrame(v, people) : undefined, fog: RS.fogBuf, fogKey: RS.fogKey,
    walls: RS.wallN, kind: d.kind, hour: st.light?.hour ?? STAGE_HOUR,
    stage: { ox: st.ox, oz: st.oz, alarm: f.alarm, side: st.side, sink: f.sink, now, news: f.news, shards: f.shards, who: st.crew, drone: st.drone, thin: st.thin },
  });
  const scale = v.tw / 64;
  // The intro's hunters: a red pulse round each, so they read as hunters from up over the district.
  for (const p of people) {
    if (p.look !== 'hunter') continue;
    const q = toScreen(v, p.x, p.y), k = (now / 900 + p.seed) % 1, al = p.o.alpha ?? 1;
    ctx.save(); ctx.globalAlpha = al * (1 - k) * 0.9; ctx.strokeStyle = NEON.danger; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(q.x, q.y, (10 + 26 * k) * scale * 2, (5 + 13 * k) * scale * 2, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  st.crew.forEach((c, k) => {
    if (!people[k] || people[k].look !== 'hacker') return;
    const p = toScreen(v, people[k].x, people[k].y), fa = (c.tag ? 1 : 1 - f.sink) * (st.crewAlpha ?? 1) * (c.alpha ?? 1) * (1 - (st.dark ?? 0));
    if (fa < 0.05 || !c.name) return;
    ctx.save(); ctx.globalAlpha = fa; if (dollhouse()) float.over(`stage${k}`, p, 29 * (c.size ?? 1)); plate(ctx, p.x, p.y - 36 * scale * (c.size ?? 1), c.name, scale, c.col); if (dollhouse()) float.done(); ctx.restore();
  });
  if (st.dark) { ctx.save(); ctx.globalAlpha = st.dark; ctx.fillStyle = '#06070d'; ctx.fillRect(0, 0, v.w, v.h); ctx.restore(); }
  // The line being said, over the head of whoever says it, inside the bars.
  const bar = BARS, sy = st.say, by = sy ? people[sy.seat] : undefined;
  if (sy && by) {
    const p = toScreen(v, by.x, by.y);
    if (dollhouse()) float.speech(ctx, { key: `stage${sy.seat}`, foot: p, say: sy.text, alpha: sy.op, view: { x: 0, y: v.h * bar, w: v.w, h: v.h * (1 - 2 * bar) }, now }, st.crew[sy.seat].col);
    else bubble(ctx, p.x, p.y - 46 * scale, sy.text, bubbleScale(scale), sy.op);
  }
  if (dollhouse()) float.talk(ctx);
}
/** The crew's action clips on the stage, one per seat. */
const STAGE_PS: PoseState[] = [];
/** Hand the world drawing to the Three.js renderer (`null` while there is none: nothing is drawn). Overlays stay on the 2D canvas. */
export function set3D(r: Renderer3D | null) { RS.R3 = r; resetRender('3d'); }
/** A person to draw this frame: the original 2D figure, placed in the 3D world as a sprite. */
type Fig = { x: number; y: number; /** Storeys up (roofs, ladders, cables). */ z?: number; look: Look; a: Anim; seed: number; o: NonNullable<Parameters<typeof figure>[6]> };
type HeadEntry = { parts: HeadPart[]; face: 1 | -1 } & ReturnType<typeof headPlacement>;
export function headPartsFor(app: Appearance | undefined, nemesis: boolean, look: Look, hood?: string): HeadPart[] {
  const k = `${app ? `${app.skin},${app.hair},${app.len},${app.beard ? 1 : 0}` : '-'}|${nemesis ? 1 : 0}|${look}|${hood ?? ''}`;
  let p = RS.headCache.get(k);
  if (!p) { p = headParts(app, nemesis, look, hood); if (RS.headCache.size > 500) RS.headCache.clear(); RS.headCache.set(k, p); }
  return p;
}
/** The people on screen this frame, nearest last, at most as many as the renderer draws. */
const inFrame = (v: View, all: Fig[]): Person[] => all.filter((f) => { const p = toScreen(v, f.x, f.y); return p.x > -v.tw && p.x < v.w + v.tw && p.y > -v.tw && p.y < v.h + v.tw; })
  .sort((p, q) => p.x + p.y - (q.x + q.y)).slice(-60);
/** The dollhouse look poses real models (dollhouse/actors.ts): the sheet only keeps where people stand, for their shadows. */
function shadows3(v: View, all: Fig[]) {
  if (!RS.atlas) { RS.atlas = RS.makeLayer(); RS.atlas.width = RS.atlas.height = 2; }
  RS.atlasWho = '';
  return { canvas: RS.atlas, cols: 1, rows: 1, at: inFrame(v, all).filter((f) => (f.o.alpha ?? 1) > 0.5 && !f.o.holo && (f.z ?? 0) > -0.15).map((f) => ({ x: f.x, y: f.y, z: f.z ?? 0 })), fresh: false, hidden: true };
}
/** Draw every visible person with the 2D `figure` into one sheet; the 3D renderer shows each cell as a lit, camera-facing sprite. */
function atlas3(v: View, all: Fig[]) {
  const figs = all.filter((f) => { const p = toScreen(v, f.x, f.y); return p.x > -v.tw && p.x < v.w + v.tw && p.y > -v.tw && p.y < v.h + v.tw; })
    .sort((p, q) => p.x + p.y - (q.x + q.y)).slice(-60);
  const dpr = RS.R3!.sceneDpr(), tw = v.tw * dpr, cw = Math.ceil(tw * 0.8), ch = Math.ceil(tw * 0.55);
  const cols = 6, rows = Math.max(2, Math.ceil(figs.length / cols / 2) * 2);
  const at = figs.map((f) => ({ x: f.x, y: f.y, z: f.z ?? 0 }));
  // The head is drawn in 3D (lit, posed with the body) when the sprite is solid; fading or sinking people keep their sprite head.
  const place = figs.map((f) => headPlacement(f.a, f.o));
  const heads = figs.map((f, i) => ({ parts: headPartsFor(f.o.app, !!f.o.nemesis, f.look, f.o.hood), face: f.a.face, ...place[i] }));
  // Same people in the same cells and the last sheet is recent: keep it (the host uploads nothing). Its heads stay too: the sprite
  // under them was not redrawn, so the head keeps the pose that sprite has.
  const who = `${tw.toFixed(1)}|${figs.map((f, i) => `${f.seed}${f.look}${f.o.hood ?? ""}${place[i].show ? 1 : 0}`).join(',')}`, now = performance.now();
  if (RS.atlas && who === RS.atlasWho && now - RS.atlasAt < RS.R3!.figEveryMs && RS.atlasHeads.length === heads.length) return { canvas: RS.atlas, cols, rows, at, heads: RS.atlasHeads, fresh: false };
  RS.atlasHeads = heads;
  RS.atlasWho = who; RS.atlasAt = now;
  RS.atlas ??= RS.makeLayer();
  if (RS.atlas.width !== cols * cw || RS.atlas.height !== rows * ch) { RS.atlas.width = cols * cw; RS.atlas.height = rows * ch; }
  const c = (RS.atlas as HTMLCanvasElement).getContext('2d', { willReadFrequently: true })!;
  c.clearRect(0, 0, RS.atlas.width, RS.atlas.height);
  figs.forEach((f, i) => figure(c, { tw } as View, { x: ((i % cols) + 0.5) * cw, y: (Math.floor(i / cols) + 0.9) * ch }, f.look, f.a, f.seed, place[i].show ? { ...f.o, noHead: true } : f.o));
  return { canvas: RS.atlas, cols, rows, at, heads };
}
/** Fog of war as a small texture: two samples per cell each way, smoothed on the GPU. Up high there is none: `sight3` has the view from there. */
function fog3(s: SimState, g: ReturnType<typeof grid>, vis: { has(k: number): boolean }, high = false) {
  const k = `${s.d}|${Math.round(s.runner.pos.x)},${Math.round(s.runner.pos.y)}${s.scout ? `|${Math.round(s.scout.at.x)},${Math.round(s.scout.at.y)}` : ''}${high ? '|up' : ''}`, W = g.CW * 2, H = g.CH * 2;
  if (k === RS.fogKey && RS.fogBuf?.length === W * H) return;
  RS.fogKey = k;
  if (RS.fogBuf?.length !== W * H) RS.fogBuf = new Uint8Array(W * H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = i >> 1, y = j >> 1, c = g.rows[y][x];
      RS.fogBuf[j * W + i] = high || c === '#' || c === 'f' || vis.has(g.key({ x: Math.floor((x + (i & 1 ? 0.75 : 0.25)) * SCALE), y: Math.floor((y + (j & 1 ? 0.75 : 0.25)) * SCALE) })) ? 255 : 0;
    }
}
/** The light where you can see (sight.ts), followed smoothly as you walk; a new district or a first look starts settled. */
function sight3(s: SimState, g: ReturnType<typeof grid>, vis: { has(k: number): boolean }, dt: number, dark: number, high: Level | null) {
  const n = g.CW * g.CH * 4, k = high ? `${RS.fogKey},${Math.round(high.pos.x)},${Math.round(high.pos.y)},${Math.round(high.h * 2)}` : RS.fogKey, fresh = RS.sightBuf?.length !== n || RS.sightKey.split('|')[0] !== k.split('|')[0] || dark < 0.02;
  if (RS.sightWant?.length !== n) RS.sightWant = new Uint8Array(n);
  if (fresh && RS.sightBuf?.length !== n) RS.sightBuf = new Uint8Array(n);
  if (RS.sightKey !== k) {
    RS.sightKey = k;
    const tile = (i: number, j: number) => ({ x: Math.floor(((i + 0.5) / 2) * SCALE), y: Math.floor(((j + 0.5) / 2) * SCALE) });
    if (high) RS.sightWant!.set(overlook(roofs(s), high.pos, high.h));
    else sightMap(g.rows, (i, j) => vis.has(g.key(tile(i, j))), tileToCell(eyesAt(s)), RS.sightWant!, (i, j) => g.blocksSight(tile(i, j)));
    // From the window seat the street has the light and the room behind you goes dim.
    const c = eyesAt(s) === s.runner.pos ? null : roomIn(s), box = c && roomBox(g.rows, c.x, c.y);
    if (box) dimBox(RS.sightWant!, g.CW, box);
    if (fresh) { RS.sightBuf!.set(RS.sightWant!); RS.sightRev++; }
  }
  if (easeSight(RS.sightBuf!, RS.sightWant!, dt)) RS.sightRev++;
}
/** The danger red as `r,g,b` for rgba() strings. */
const dangerRGB = [1, 3, 5].map((i) => parseInt(NEON.danger.slice(i, i + 2), 16)).join(',');
const NEON_CYCLE = ['#22e6ff', '#ff3fd0', '#ffb02e', '#3dff9a'];
/** A district's static scene as the 3D renderer builds it (tests read the boxes props draw: what you see is what you get). */
export const staticScene = (d: District): Scene3D => scene3D(d);
/** Is there a puddle at `p` (tiles), as the picture shows it now? None before the district was drawn. */
export function puddleAt(d: District, p: Pos, wet: number) {
  const sc = RS.scene3, x = p.x / SCALE, y = p.y / SCALE;
  return !!sc?.surf && wet > 0 && sc.key.includes(`${d.id}|${d.key}|`) && underWater(puddleDepth(x, y, sc.surf[Math.floor(y) * sc.CW + Math.floor(x)] ?? 3), wet);
}
/** The boxes, balls and signs a street object you can use is built from (fountain, bench, bin, café table, metro, van,
 *  phone booth, notice board, clothes bin). The 3D scene builds them from this, and so do the hit shapes (`propBoxes`):
 *  what you see is what you point at. */
function useProps(fake: CanvasRenderingContext2D, rv: View, x: number, y: number, tm: Cell, boxes: RecBox[], balls: Ball[], signs: Sign[]) {
  const SHW = 0.2 / 0.61237, KX = 0.70711;
  if (tm === 'F') { fountain(fake, rv, x, y, 0); balls.push({ x: x + 0.5, y: y + 0.5, z: 1.25 * SHW, rx: 0.07, ry: 0.4 * SHW, color: '#bee6ff' }); }
  if (tm === 'B') bench(fake, rv, x, y);
  if (tm === 'b') { dumpster(fake, rv, x, y); boxes[boxes.length - 1].lid = [x, y]; }
  if (tm === 'C') {
    cafeTable(fake, rv, x, y, 0);
    if (terraceAt(x, y).cart) return;
    const m = TERRACE.at;
    const cc = ['#e2574c', '#2f8fce', '#f0b429', '#3aa76d'][Math.floor(hash(x, y, 5) * 4)];
    boxes.push({ x0: x + m - 0.01, y0: y + m - 0.01, x1: x + m + 0.01, y1: y + m + 0.01, b: 0.5, h: 0.75, top: '#555555', left: '#555555' });
    balls.push({ x: x + m, y: y + m, z: 1.25 * SHW, rx: 0.2 / KX, ry: 0.05, color: cc }, { x: x + m, y: y + m, z: 1.36 * SHW, rx: 0.045, ry: 0.035, color: '#f4f4f4' });
  }
  if (tm === 'S') {
    subway(fake, rv, x, y);
    boxes.push({ x0: x + 0.2, y0: y + 0.27, x1: x + 0.8, y1: y + 0.8, b: 0, h: 0.04, top: '#2c3440', left: '#2c3440' }, { x0: x + 0.84, y0: y + 0.84, x1: x + 0.87, y1: y + 0.87, b: 0, h: 0.5, top: '#666677', left: '#666677' }, { x0: x + 0.485, y0: y + 0.185, x1: x + 0.515, y1: y + 0.215, b: 0.6, h: 2.9, top: '#666677', left: '#666677' });
    signs.push({ x: x + METRO_SIGN.x, y: y + METRO_SIGN.y, z: METRO_SIGN.z * SHW, text: 'M', size: METRO_SIGN.r, disc: '#1f6fff' });
  }
  if (tm === 'V') parcels(fake, rv, x, y);
  if (tm === 'T') {
    phoneBooth(fake, rv, x, y, false);
    boxes.push({ x0: x + 0.41, y0: y + 0.62, x1: x + 0.59, y1: y + 0.628, b: 0.55, h: 1.3, top: '#d2ebff', left: '#d2ebff', glow: '#ffe696' }, { x0: x + 0.62, y0: y + 0.41, x1: x + 0.628, y1: y + 0.59, b: 0.55, h: 1.3, top: '#d2ebff', left: '#d2ebff', glow: '#ffe696' });
    signs.push({ x: x + 0.5, y: y + 0.5, z: 2.65 * SHW, text: WORLD_SIGN.phone, size: 0.14 });
  }
  if (tm === 'N') {
    noticeBoard(fake, rv, x, y);
    ['#fff6c2', '#ffd0d0', '#d6f0ff', '#ffffff'].forEach((col, i) => boxes.push({ x0: x + 0.3 + i * 0.1, y0: y + 0.55, x1: x + 0.37 + i * 0.1, y1: y + 0.556, b: 1.25 + (i % 2) * 0.18, h: 0.3, top: col, left: col }));
  }
  if (tm === 'K') { clothesBin(fake, rv, x, y); signs.push({ x: x + 0.57, y: y + 0.55, z: 1.85 * SHW, text: WORLD_SIGN.clothes, size: 0.13 }); }
}
/** A blank 2D context: prop functions draw into nothing while `box` records what they draw. */
const blankCtx = () => new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 0 }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => undefined), set: () => true }) as unknown as CanvasRenderingContext2D;
/** The boxes a usable street object at cell (x, y) is drawn with, cell units and stories (balls and signs as their
 *  bounding boxes): the object's own visible shape, for pointing at it (hit.ts). Empty for a cell with nothing to use. */
export function propBoxes(d: District, x: number, y: number): RecBox[] {
  const tm = d.grid.rows[y]?.[x] as Cell, boxes: RecBox[] = [], balls: Ball[] = [], signs: Sign[] = [];
  if (!tm || isShop(d, x, y)) return boxes;
  const SHW = 0.2 / 0.61237, rv: View = { w: 0, h: 0, tw: 5, cam: { x: 0, y: 0 }, cy: 0, top: 0, bottom: 0 };
  RS.REC = boxes;
  try { useProps(blankCtx(), rv, x, y, tm, boxes, balls, signs); } finally { RS.REC = null; }
  for (const b of balls) boxes.push({ x0: b.x - b.rx, y0: b.y - b.rx, x1: b.x + b.rx, y1: b.y + b.rx, b: (b.z - b.ry) / SHW, h: (2 * b.ry) / SHW, top: b.color, left: b.color });
  for (const g of signs) boxes.push({ x0: g.x - g.size / 2, y0: g.y - g.size / 2, x1: g.x + g.size / 2, y1: g.y + g.size / 2, b: (g.z - g.size / 2) / SHW, h: g.size / SHW, top: '', left: '' });
  return boxes;
}
/** How far a building cell stands this frame: 1 all of it, 0 sunk out of the way (walls down). */
export const wallStands = (d: District, x: number, y: number) => RS.wallF.get(`${d.kind}:${x}:${y}`) ?? 1;
/** A room of the hunters' HQ as plain boxes (the look without models): its walls and what INTERIOR (props.ts) puts in it. */
function hqPlain(boxes: RecBox[], x: number, y: number, tm: Cell, sides: NonNullable<ReturnType<typeof hqSides>>) {
  const put = (x0: number, y0: number, x1: number, y1: number, h: number, top: string, left: string) => boxes.push({ x0: x + x0, y0: y + y0, x1: x + x1, y1: y + y1, b: 0, h, top, left });
  const e = 0.06, g0 = HQ_GAP[0] / SCALE, g1 = (HQ_GAP[HQ_GAP.length - 1] + 1) / SCALE;
  sides.forEach((s, i) => {
    if (s === 'open' || s === 'none') return;
    const z = i === 0 || i === 3 ? 0 : 1 - e, h = i === 0 || i === 3 ? 0.9 : 0.35;
    for (const [a, b] of s === 'wall' ? [[0, 1]] : [[0, g0], [g1, 1]]) if (i % 2) put(z, a, z + e, b, h, '#8d86ad', '#6a6488'); else put(a, z, b, z + e, h, '#8d86ad', '#6a6488');
  });
  const looks: Partial<Record<Cell, [number, string, string]>> = { o: [0.6, '#5a6ec0', '#33284a'], a: [1.1, '#c3c1d6', '#57506f'], j: [1.2, '#8d8aa6', '#4c3f68'], u: [0.6, '#dba062', '#6e4229'] }, k = looks[tm];
  if (k) for (const b of INTERIOR[tm]) put(b[0], b[1], b[2], b[3], k[0], k[1], k[2]);
  if (tm === 'a') put(HQ_RACK[0], HQ_RACK[1], HQ_RACK[2], HQ_RACK[3], 1.3, '#c3c1d6', '#57506f');
}
/** Everything static in a district, described once: ground texture, buildings, and every box the prop functions draw. */
/** `door`: this run's backdoor, if it is in this district: its wall is built bare, so no window or shop front runs into it. */
/** What tells one district's static picture from another's. */
const sceneKey = (d: District, door?: Backdoor) => `${door ? `${door.x},${door.y}|` : ''}${d.hq ? `hq${d.hq.x},${d.hq.y}|` : ''}${d.id}|${d.key}|${Object.keys(d.gates).join('')}${dollhouse() ? '|dollhouse' : ''}`;
function scene3D(d: District, door?: Backdoor): Scene3D {
  const key = sceneKey(d, door), next = RS.next;
  if (RS.scene3?.key === key) return RS.scene3;
  // Asked for before it was ready: the rest of it is done at once.
  if (next?.key === key) { RS.next = null; return (RS.scene3 = next.finish()); }
  return (RS.scene3 = drain(sceneSteps(d, door)));
}
/** A district's static picture, and its models off stage where there is a 3D world. */
function* districtSteps(d: District, door?: Backdoor): Steps<Scene3D> {
  const sc = yield* part(0, 0.25, sceneSteps(d, door)), r = RS.R3;
  if (r) yield* part(0.25, 1, r.prepare(sc));
  return sc;
}
/** Get a district ready off stage, `ms` of work at a time: 0 to 1, 1 when showing it costs no more than a frame. One at a time:
 *  asking for another drops the first. */
export function prepareDistrict(d: District, door: Backdoor | undefined, ms: number): number {
  const key = sceneKey(d, door);
  if (!RS.R3 || RS.unmade === key || (RS.scene3?.key === key && RS.R3.ready(key))) return 1;
  if (RS.next?.key !== key) RS.next = new Job(key, districtSteps(d, door));
  // If it can't be made ahead nobody waits for it: drawing it makes it on the spot, and what is wrong shows there.
  try { RS.next.run(ms); return RS.next.k; } catch (e) { console.warn('district not made ahead:', e); RS.next = null; RS.unmade = key; return 1; }
}
/** Make one of the things a run will ask for soon (Renderer3D.warm). */
export const warmWorld = () => !!RS.R3?.warm();
/** The door a run's district is built with: its backdoor, if it is there. */
export const ownDoor = (s: SimState, d: District) => (s.exit.d === d.id ? backdoorOf(s) : undefined);
function* sceneSteps(d: District, door?: Backdoor): Steps<Scene3D> {
  const key = sceneKey(d, door);
  const g = d.grid, rows = g.rows, th0 = THEMES[d.kind], CW = g.CW, CH = g.CH;
  // Ground: the 2D ground painter, un-projected so it lands top-down in a texture.
  const R0 = RS.R3?.groundRes ?? 64, R = dollhouse() && R0 === 64 ? 96 : R0, c = RS.makeLayer();
  c.width = CW * R; c.height = CH * R;
  const gx = c.getContext('2d')!, fv: View = { w: 0, h: 0, tw: 64, cam: { x: 0, y: 0 }, cy: 0, top: 0, bottom: 0 };
  gx.setTransform(R / 64, -R / 64, (2 * R) / 64, (2 * R) / 64, 0, 0);
  for (let y = 0; y < CH; y++) { yield 0.1 * (y / CH); for (let x = 0; x < CW; x++) ground(gx, fv, d, x, y, rows[y][x] as Cell); }
  const surf = yield* decals3(gx, d, R), doll = dollhouse(), town: Town | undefined = doll ? { kind: d.kind, rows, props: [], rooms: [], kerbs: [], corners: [] } : undefined;
  if (town) {
    // Dollhouse look: streets are the lines cars drive on; other open cells are paved squares (visual only).
    const road = (x: number, y: number) => (rows[y]?.[x] === '.' || rows[y]?.[x] === 'G') && onStreetLine(x, y);
    const plan = { rows, CW, CH, road, axis: roadAxis, shop: (x: number, y: number) => isShop(d, x, y), stone: quarter(d.kind).stone };
    yield 0.35; yield* paintGround(gx, R, plan); yield 0.8; Object.assign(town, kerbs(plan));
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (surf[y * CW + x] === 0 && !road(x, y)) surf[y * CW + x] = 1;
  }
  if (d.hq) {
    // The parking spot of the hunters' car on their forecourt, and a gap in the kerb before it.
    const x = d.hq.x + 2, y = d.hq.y + 2; paintBay(gx, R, x, y);
    if (town) { town.bay = { x, y }; town.kerbs = town.kerbs.flatMap((q) => (q.x === x && q.y === y + 1 && q.side === 0 ? [{ ...q, to: BAY[0] - 0.5 }, { ...q, from: BAY[1] - 0.5 }] : [q])); }
  }
  // Props: run the 2D prop functions against a blank context and keep the boxes they draw.
  const fake = blankCtx();
  const rv: View = { ...fv, tw: 5 };
  const SHW = 0.2 / 0.61237, KX = 0.70711;
  const boxes: RecBox[] = [], blds: Bld[] = [], balls: Ball[] = [], signs: Sign[] = [], trees: Scene3D['trees'] = [], lamps: Scene3D['lamps'] = [], neon: Scene3D['neon'] = [];
  for (let y = 0; y < CH; y++) {
    // Other work may draw between two slices: only this one's boxes are recorded.
    RS.REC = null; yield 0.8 + 0.2 * (y / CH); RS.REC = boxes;
    for (let x = 0; x < CW; x++) {
      const tm = rows[y][x] as Cell, shop = tm !== '#' && isShop(d, x, y), first = boxes.length;
      if (isHq(d, x, y)) {
        blds.push({ x, y, st: storiesAt(d, x, y), wall: '#3d3754', roof: '#322d47', cut: '#4b4465', shop: true, glass: true, per: 3, seedL: x * 31 + y, seedR: x * 17 + y * 3, doorL: false, doorR: false, stripe: '', sign: '', roofBox: 0, neon: town ? '' : NEON.danger, face: 0, look: 'hq' });
        const sides = hqSides(rows, x, y)!;
        if (town) (town.hq ??= []).push({ x, y, c: tm, sides, mid: x === d.hq!.x + 1 && y === d.hq!.y + 1 }); else hqPlain(boxes, x, y, tm, sides);
        continue;
      }
      if (tm === '#' || shop) {
        const bx = Math.floor(x / 4), by = Math.floor(y / 4), bs = bldStyle(d, x, y), wall = bs.wall;
        const rm = ROOM[roomAt(rows, x, y)] ?? ROOM.i, f = shop && tm === 'd' ? doorFacing(rows, x, y) : null;
        // The door only on the side it faces (decision 137).
        const rc = shop ? roomCell(d.grid, { x: x * SCALE + SCALE / 2, y: y * SCALE + SCALE / 2 }) : null, place = (rc && placeAt(d, rc)) || undefined;
        const doorL = !!f && f[1] === 1, doorR = !!f && f[0] === 1, stripe = (place && AWNING[place]) || rm.stripe;
        blds.push({
          x, y, st: storiesAt(d, x, y), wall, roof: bs.roof, cut: shade(wall, 0.55), shop, glass: bs.glass, per: bs.per,
          seedL: x * 31 + y, seedR: x * 17 + y * 3, doorL, doorR, stripe, sign: rm.sign, place,
          roofBox: bs.noWin ? 0 : hash(x, y, 11) < 0.3 ? 1 : !bs.glass && hash(x, y, 12) < 0.25 ? 2 : 0,
          face: bs.face, noWin: bs.noWin, look: shop ? '' : LOOKS[d.looks?.[y * CW + x] ?? 0],
          neon: !shop && (bs.neon || hash(bx, by, d.kind + 21) < 0.4) ? NEON_CYCLE[Math.floor(hash(bx, by, d.kind + 22) * 4)] : '',
        });
        if (doorL) neon.push({ x: x + 0.5, y: y + 1.3, color: stripe, place });
        if (doorR) neon.push({ x: x + 1.3, y: y + 0.5, color: stripe, place });
        if (town && shop) { town.rooms.push({ x, y, tm, room: roomAt(rows, x, y), kind: place!, open: openSides(rows, x, y) }); continue; }
        if (shop) { roomWalls(fake, rv, d, x, y, 1, true); roomWalls(fake, rv, d, x, y, 1, false); }
        if (shop && tm !== 'd') { if (!place || !FITS[place].room) interior(fake, rv, x, y, tm, 1); if (place) fitted(fake, rv, x, y, place, doorFacing(rows, x, y) ?? [1, 0], 1); }
        for (let i = first; i < boxes.length; i++) boxes[i].o = i - first;
        continue;
      }
      if (tm === 'P') for (const { u, w, seed } of treesAt(x, y)) trees.push({ x: x + u, y: y + w, seed });
      if (!town) scatter3(d, x, y, tm, boxes, balls);
      if (town && (tm === 'B' || tm === 'b' || tm === 'T' || tm === 'K' || tm === 'C' || tm === 'F' || tm === 'V' || tm === 'W')) {
        town.props.push({ kind: tm, x, y });
        if (tm === 'F') balls.push({ x: x + 0.5, y: y + 0.5, z: 1.25 * SHW, rx: 0.05, ry: 0.12, color: '#bee6ff' });
        if (tm === 'T') signs.push({ x: x + 0.5, y: y + 0.5, z: 3.37 * SHW, text: WORLD_SIGN.phone, size: 0.14 });
        if (tm === 'K') signs.push({ x: x + 0.57, y: y + 0.55, z: 1.85 * SHW, text: WORLD_SIGN.clothes, size: 0.13 });
      } else if (town) {
        // Everything else has a model that reads the same cells (dollhouse/town.ts grow).
        if (tm === 'S') signs.push({ x: x + METRO_SIGN.x, y: y + METRO_SIGN.y, z: METRO_SIGN.z * SHW, text: 'M', size: METRO_SIGN.r, disc: '#1f6fff' });
      } else useProps(fake, rv, x, y, tm, boxes, balls, signs);
      const bush = (px: number, py: number) => { planter(fake, rv, px, py); balls.push({ x: px + 0.11, y: py + 0.11, z: 0.45 * SHW, rx: 0.06 / KX, ry: 0.06 / KX, color: '#4c9a4a', sway: 0.25 }); };
      if (town) { if (tm === '.' && lampAt(x, y, d.lamps)) lamps.push({ x: x + 0.15, y: y + 0.15 }); continue; }
      if (tm === 'H') bush(x + 0.2, y + 0.2);
      if (tm === 'O') { bush(x + 0.15, y + 0.6); bush(x + 0.6, y + 0.15); }
      if (tm === 'W') crates(fake, rv, x, y);
      if (tm === 'f') {
        fence(fake, rv, d, x, y);
        if (isHedge(d, x, y)) for (const [x0, y0, x1, y1] of fenceLinks(d, x, y)) for (let i = 0; i <= 4; i++) balls.push({ x: x + x0 + (x1 - x0) * (i / 4), y: y + y0 + (y1 - y0) * (i / 4), z: 1.05 * SHW, rx: 0.1, ry: 0.07, color: hash(x + i, y, 4) < 0.5 ? '#5aa04e' : '#529648', sway: 0.2 });
      }
      if (tm === 'd') {
        gardenGate(fake, rv, d, x, y);
        const ns = rows[y]?.[x - 1] === 'f' || rows[y]?.[x + 1] === 'f';
        const at = (k: number) => ns ? { x: x + 0.15 + 0.7 * k, y: y + 0.5 } : { x: x + 0.5, y: y + 0.15 + 0.7 * k };
        const hi = (k: number) => 1.5 + 4 * k * (1 - k) * 0.45;
        for (let i = 0; i < 8; i++) {
          const a = at(i / 8), b = at((i + 1) / 8), h0 = Math.min(hi(i / 8), hi((i + 1) / 8));
          boxes.push({ x0: Math.min(a.x, b.x) - (ns ? 0 : 0.02), y0: Math.min(a.y, b.y) - (ns ? 0.02 : 0), x1: Math.max(a.x, b.x) + (ns ? 0 : 0.02), y1: Math.max(a.y, b.y) + (ns ? 0.02 : 0), b: h0 - 0.06, h: 0.12, top: '#7a5530', left: '#7a5530' });
        }
        for (let i = 0; i < 5; i++) { const p = at(i / 4); balls.push({ x: p.x, y: p.y, z: (hi(i / 4) + 0.08) * SHW, rx: 0.04, ry: 0.04, color: '#e46b8f' }); }
      }
      if (tm === '.' && lampAt(x, y, d.lamps)) lamps.push({ x: x + 0.15, y: y + 0.15 });
      for (let i = first; i < boxes.length; i++) boxes[i].o = i - first;
    }
  }
  RS.REC = null; yield;
  const rf = roofsOf(d);
  return { key, CW, CH, ground: c, glassy: th0.glass, boxes, blds, balls, signs, trees, lamps, neon, surf, town, gear: { ladders: rf.ladders, cables: rf.cables, dens: rf.dens, lines: washLines(d), walk: (x, y) => { const i = rf.island[y * CW + x]; return i >= 0 && rf.down[i] > 0; }, bare: [...(door && !door.shed ? [{ x: Math.floor(door.x - door.nx), y: Math.floor(door.y - door.ny), face: door.nx ? 'E' as const : 'S' as const }] : []), ...frontDoors(d).map((q) => ({ ...q.cell, face: q.face, home: true as const }))] } };
}
/**
 * 3D only: what each cell's surface is (0 street, 1 paved, 2 grass, 3 solid building, 4 room), and wear painted onto the
 * top-down ground texture: cracks, oil, patches, manholes and drains on streets; joints and stains on paving; tufts, clover,
 * flowers, bare earth and fallen leaves on grass. Costs nothing per frame: it is part of the one ground texture.
 */
function* decals3(gx: CanvasRenderingContext2D, d: District, R: number): Steps<Uint8Array> {
  const rows = d.grid.rows, CW = d.grid.CW, CH = d.grid.CH, surf = new Uint8Array(CW * CH);
  const grass = (tm: string, x: number, y: number) => tm === 'P' || tm === 'F' || tm === 'B' || (tm === 'f' && isHedge(d, x, y)) || (tm === 'd' && !isShop(d, x, y));
  for (let y = 0; y < CH; y++)
    for (let x = 0; x < CW; x++) {
      const tm = rows[y][x];
      surf[y * CW + x] = isShop(d, x, y) ? 4 : tm === '#' ? 3 : tm === '.' || tm === 'G' ? 0 : grass(tm, x, y) ? 2 : 1;
    }
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= CW || y >= CH ? 3 : surf[y * CW + x]);
  gx.save();
  gx.setTransform(R, 0, 0, R, 0, 0);
  gx.lineCap = 'round';
  const blob = (px: number, py: number, r: number, rgb: string, a: number) => {
    const g = gx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    gx.fillStyle = g; gx.fillRect(px - r, py - r, r * 2, r * 2);
  };
  for (let y = 0; y < CH; y++)
    for (let x = 0; x < CW; x++) {
      const s = surf[y * CW + x], h = (i: number) => hash(x, y, 200 + i);
      if (s > 2) continue;
      yield;
      gx.save(); gx.beginPath(); gx.rect(x, y, 1, 1); gx.clip();
      if (s === 0) {
        // Asphalt: mottling, cracks, patches, oil, a manhole now and then, leaves blown in from the park.
        blob(x + h(0), y + h(1), 0.5, '20,22,30', 0.16); blob(x + h(2), y + h(3), 0.4, '150,155,170', 0.07);
        if (h(4) < 0.3) {
          gx.strokeStyle = 'rgba(18,20,26,0.5)'; gx.lineWidth = 0.012; gx.beginPath();
          let px = x + h(5), py = y + h(6); gx.moveTo(px, py);
          for (let i = 0; i < 4; i++) { px += (h(7 + i) - 0.5) * 0.4; py += (h(11 + i) - 0.5) * 0.4; gx.lineTo(px, py); }
          gx.stroke();
        }
        if (h(15) < 0.09) { gx.fillStyle = 'rgba(30,32,40,0.35)'; gx.fillRect(x + 0.25 + h(16) * 0.3, y + 0.25 + h(17) * 0.3, 0.2 + h(18) * 0.2, 0.15 + h(19) * 0.2); }
        if (h(20) < 0.12) blob(x + 0.3 + h(21) * 0.4, y + 0.3 + h(22) * 0.4, 0.1 + h(23) * 0.1, '8,8,14', 0.5);
        if (h(24) < 0.045) {
          const mx = x + 0.35 + h(25) * 0.3, my = y + 0.35 + h(26) * 0.3;
          gx.fillStyle = '#2c2f38'; gx.beginPath(); gx.arc(mx, my, 0.085, 0, 7); gx.fill();
          gx.strokeStyle = '#6a6f7a'; gx.lineWidth = 0.014; gx.beginPath(); gx.arc(mx, my, 0.078, 0, 7); gx.stroke();
          gx.lineWidth = 0.008; gx.beginPath(); gx.moveTo(mx - 0.05, my); gx.lineTo(mx + 0.05, my); gx.moveTo(mx, my - 0.05); gx.lineTo(mx, my + 0.05); gx.stroke();
        } else if (h(24) < 0.09 && at(x, y - 1) !== 0) {
          // Drain grate at the kerb.
          gx.fillStyle = '#23262e'; gx.fillRect(x + 0.4, y + 0.17, 0.2, 0.07);
          gx.strokeStyle = '#5b606b'; gx.lineWidth = 0.008; gx.beginPath();
          for (let i = 1; i < 5; i++) { gx.moveTo(x + 0.4 + i * 0.04, y + 0.175); gx.lineTo(x + 0.4 + i * 0.04, y + 0.235); }
          gx.stroke();
        }
        if (at(x - 1, y) === 2 || at(x + 1, y) === 2 || at(x, y - 1) === 2 || at(x, y + 1) === 2)
          for (let i = 0; i < 7; i++) { gx.fillStyle = ['#c98a2b', '#a8612a', '#d9b340', '#7f8f3a'][i % 4]; gx.fillRect(x + h(30 + i), y + h(40 + i), 0.035, 0.022); }
      } else if (s === 1) {
        // Paving: slab joints, a stain, a little grit.
        gx.strokeStyle = 'rgba(60,50,40,0.1)'; gx.lineWidth = 0.01; gx.beginPath();
        gx.moveTo(x + 0.5, y); gx.lineTo(x + 0.5, y + 1); gx.moveTo(x, y + 0.5); gx.lineTo(x + 1, y + 0.5); gx.moveTo(x, y + 0.004); gx.lineTo(x + 1, y + 0.004); gx.moveTo(x + 0.004, y); gx.lineTo(x + 0.004, y + 1); gx.stroke();
        if (h(0) < 0.3) blob(x + h(1), y + h(2), 0.22 + h(3) * 0.2, '50,40,30', 0.14);
        if (h(4) < 0.12) blob(x + h(5), y + h(6), 0.07, '20,18,16', 0.4);
        if (h(7) < 0.1) { gx.strokeStyle = 'rgba(40,34,28,0.35)'; gx.lineWidth = 0.008; gx.beginPath(); gx.moveTo(x + h(8), y + h(9)); gx.lineTo(x + h(8) + (h(10) - 0.5) * 0.4, y + h(9) + (h(11) - 0.5) * 0.4); gx.stroke(); }
      } else {
        // Grass: light and dark patches, tufts, clover, flowers, a worn bit of earth.
        blob(x + h(0), y + h(1), 0.45, '40,90,40', 0.22); blob(x + h(2), y + h(3), 0.4, '170,210,110', 0.16);
        if (h(4) < 0.1) blob(x + 0.3 + h(5) * 0.4, y + 0.3 + h(6) * 0.4, 0.2, '120,95,60', 0.5);
        gx.lineWidth = 0.014;
        for (let i = 0; i < 14; i++) {
          const px = x + hash(x * 7 + i, y, 231), py = y + hash(x, y * 7 + i, 232), k = hash(x + i, y + i, 233);
          gx.strokeStyle = k < 0.5 ? 'rgba(52,110,48,0.7)' : 'rgba(150,200,105,0.65)';
          gx.beginPath(); gx.moveTo(px, py); gx.lineTo(px + 0.03, py - 0.045); gx.moveTo(px + 0.02, py); gx.lineTo(px + 0.01, py - 0.05); gx.stroke();
        }
        if (h(7) < 0.4) {
          const fc = ['#ffffff', '#ffe066', '#ff8fb0', '#c9a0ff'][Math.floor(h(8) * 4)];
          for (let i = 0; i < 5; i++) {
            const px = x + 0.1 + hash(x + i, y, 241) * 0.8, py = y + 0.1 + hash(x, y + i, 242) * 0.8;
            gx.fillStyle = fc; gx.beginPath(); gx.arc(px, py, 0.02, 0, 7); gx.fill();
            gx.fillStyle = '#f0b429'; gx.beginPath(); gx.arc(px, py, 0.008, 0, 7); gx.fill();
          }
        }
        for (let i = 0; i < 3; i++) if (h(50 + i) < 0.35) { gx.fillStyle = ['#c98a2b', '#a8612a', '#d9b340'][i]; gx.fillRect(x + h(53 + i), y + h(56 + i), 0.035, 0.022); }
      }
      gx.restore();
    }
  gx.restore();
  return surf;
}
/** 3D only: small set dressing: rocks, bushes and flower heads in parks; bins, boxes, hydrants and sacks hard against walls.
 *  The rocks, bushes and wall junk are solid (props.ts places them for both this and the walkable grid); flowers aren't. */
function scatter3(d: District, x: number, y: number, tm: string, boxes: RecBox[], balls: Ball[]) {
  const SHW = 0.2 / 0.61237, rows = d.grid.rows;
  if (tm === 'P') {
    // Where they stand comes from props.ts, which the walkable grid also reads (what you see is what you get).
    const h = (i: number) => hash(x, y, 300 + i), k = parkClutter(x, y);
    if (k.rock) balls.push({ x: x + k.rock.u, y: y + k.rock.w, z: k.rock.r * 0.35, rx: k.rock.r, ry: k.rock.r * 0.6, color: h(4) < 0.5 ? '#8c8f94' : '#9a968c', lo: true });
    if (k.bush) balls.push({ x: x + k.bush.u, y: y + k.bush.w, z: k.bush.r * 0.7, rx: k.bush.r, ry: k.bush.r * 0.8, color: h(9) < 0.5 ? '#4c9a4a' : '#5aa85a', sway: 0.3 });
    if (h(10) < 0.3) {
      const fc = ['#ffffff', '#ffe066', '#ff8fb0', '#c9a0ff'][Math.floor(h(11) * 4)];
      for (let i = 0; i < 4; i++) balls.push({ x: x + 0.2 + hash(x + i, y, 312) * 0.6, y: y + 0.2 + hash(x, y + i, 313) * 0.6, z: 0.05, rx: 0.022, ry: 0.022, color: fc, lo: true, sway: 0.25 });
    }
    return;
  }
  if (!junkCell(rows, x, y)) return;
  // A wall behind this cell on the far-left (the building at y-1) or far-right (the building at x-1): things lean against it.
  for (const side of [0, 1] as const) {
    const j = wallJunk(rows, x, y, side);
    if (!j) continue;
    const u = j.u;
    // q(a along the wall, b out from it)
    const bx = (a0: number, a1: number, b0: number, b1: number, z0: number, hh: number, top: string, left: string) =>
      boxes.push(side === 0 ? { x0: x + a0, y0: y + b0, x1: x + a1, y1: y + b1, b: z0, h: hh, top, left } : { x0: x + b0, y0: y + a0, x1: x + b1, y1: y + a1, b: z0, h: hh, top, left });
    const ball = (a: number, b: number, z: number, rx: number, ry: number, color: string) => balls.push({ x: side === 0 ? x + a : x + b, y: side === 0 ? y + b : y + a, z, rx, ry, color, lo: true });
    if (j.kind === 'bin') {
      const c = hash(x, y, 324) < 0.5 ? ['#3e7d54', '#2f6443'] : ['#4a5563', '#394350'];
      bx(u, u + 0.13, 0.02, 0.13, 0, 0.55, c[0], c[1]); bx(u - 0.008, u + 0.138, 0.012, 0.138, 0.55, 0.05, '#2a2f38', '#23272f');
    } else if (j.kind === 'boxes') {
      bx(u, u + 0.14, 0.02, 0.13, 0, 0.3, '#c9a26b', '#a98452'); bx(u + 0.02, u + 0.12, 0.03, 0.11, 0.3, 0.22, '#d4b07a', '#b08a58');
      bx(u + 0.17, u + 0.27, 0.02, 0.1, 0, 0.2, '#bf9960', '#9d7a4a');
    } else if (j.kind === 'hydrant') {
      bx(u, u + 0.05, 0.05, 0.1, 0, 0.34, '#d9483b', '#b4382e'); ball(u + 0.025, 0.075, 0.37 * SHW, 0.032, 0.03, '#e2574c');
    } else if (j.kind === 'sacks') {
      ball(u, 0.08, 0.045, 0.06, 0.05, '#2b2e36'); ball(u + 0.1, 0.07, 0.04, 0.05, 0.045, '#343842'); if (hash(x, y, 325) < 0.5) ball(u + 0.05, 0.13, 0.035, 0.045, 0.04, '#23262d');
    } else {
      bx(u, u + 0.2, 0.02, 0.16, 0, 0.08, '#b08a58', '#8a6a40'); bx(u + 0.03, u + 0.16, 0.035, 0.14, 0.08, 0.3, '#8fa0b0', '#73828f');
    }
  }
}
// ---------- weather (3D): rain comes and goes with the day number; the 3D world shows wet ground, the rain itself is drawn elsewhere ----------
/** Force how wet the world is (0 dry .. 1 soaked, raining); `null` follows the game's own weather. */
export function setWeather(v: number | null) { RS.weatherForce = v; }
/** The weather last shown: `wet` 0..1 (puddles, reflections), `rain` 0..1 (falling right now). */
export function getWeather() { return RS.weatherNow; }
/** Share of days with a shower, and the shape of one (cosmetic only: no rule reads the weather). */
export const WEATHER = { rainyDays: 0.8, from: 7, startSpan: 10, minHours: 3, maxExtra: 4, build: 20, dry: 120, nightWet: 0.7, nightFrom: 21, nightTo: 5 };
/** Streets stay wet from dusk to dawn: 0 by 19:00, `nightWet` from 21:00 to 05:00 (so reflections always have something), dry again by 08:00. */
const nightWet = (hour: number) => WEATHER.nightWet * Math.max(0, Math.min(1, hour >= 12 ? (hour - 19) / 2 : (8 - hour) / 3));
/**
 * Deterministic weather from the game clock (minutes): about 80% of days (never the first, which opens dry) get one shower of 3 to 7 hours that starts between
 * 07:00 and 17:00 and is over by midnight. Rain builds over 20 minutes; the ground dries over 2 hours after it stops, and
 * every night is wet whatever the day did. Looks only.
 */
export function weatherAt(tm: number) {
  if (RS.weatherForce !== null) { RS.weatherNow.wet = RS.weatherForce; RS.weatherNow.rain = RS.weatherForce > 0.5 ? RS.weatherForce : 0; return RS.weatherNow; }
  let wet = nightWet(((tm / 60) % 24 + 24) % 24), rain = 0;
  const day = Math.floor(tm / 1440);
  for (let dd = day - 1; dd <= day; dd++) {
    if (dd < 1 || hash(dd, 7, 401) >= WEATHER.rainyDays) continue; // day 0 opens dry: the opening hideout scene (08:00) is never in a shower
    const start = dd * 1440 + (WEATHER.from + hash(dd, 7, 403) * WEATHER.startSpan) * 60;
    const end = Math.min(start + (WEATHER.minHours + hash(dd, 7, 404) * WEATHER.maxExtra) * 60, (dd + 1) * 1440);
    if (tm < start || tm > end + WEATHER.dry) continue;
    const r = tm > end ? 0 : Math.min(1, (tm - start) / WEATHER.build, (end - tm) / WEATHER.build + 0.3);
    rain = Math.max(rain, r);
    wet = Math.max(wet, tm > end ? 1 - (tm - end) / WEATHER.dry : Math.min(1, (tm - start) / 30));
  }
  RS.weatherNow.wet = wet; RS.weatherNow.rain = rain;
  return RS.weatherNow;
}
/** How much of the 2D night darkness is laid over the 3D world (which is already lit for night). */
const NIGHT3D = 0.45;
