// The static half of the look: houses, the café, street furniture and kerbs, all merged into the district's one mesh.
// Shapes, footprints and roof heights come from the same data as today's look (render.ts scene3D), so play is unchanged.
import { HOLE } from './frontDoor';
import { blend } from '../neon';
import { fenceLinks, FENCE_HALF, gateRunsNS, hash, isHedge, junkCell, parkClutter, PLANTERS, treesAt, wallJunk } from '../props';
import type { Bld, RecBox, Scene3D } from '../render3d';
import type { Piece } from '../dressing';
import { Clay, type GeoSink, type Paint, type V3 } from './clay';
import type { Steps } from '../work';
import { PAL } from './look';
import { bench, booth, boothDoor, boothReceiver, clothesBin, crates, cup, dumpster, dumpsterLid, fountain, lamp, parcels, planter, stool, terrace } from './props';
import { icon, screen, signFace, wallSign } from './signs';
import { quarter, pickOf, type Quarter } from './districts';
import { canvas, club, container, curtain, deck, finish, pillar, ribs, shed, tentTop } from './facade';
import { cableMast, crest, den as bedUnderTin, eave, hut, spike, topOff } from './rooftops';
import { board, junk, metro } from './kerbside';
import { landmark } from './landmarks';
import { bush, flowers, gate, hedge, picket, rock, tree, tub } from './nature';
import { pegLine } from './washing';
import { PLACES, type PlaceKind, stateAt, turn } from '../places';
import { doorFacing, type HqSide } from '../world';
import { HQ_SKIN, hqBay, hqRoom, hqTapes, hqTop, hqWall } from './hq';
import { glowCode, pieceAt } from './glow';
import { barLooks, isCafeKind, themeOf } from './trades';
import { fitOut, ROOMS, type Lit, type Room } from './rooms';

/** What scene3D adds for this look: the furniture by cell, rooms with their open sides (N 1, E 2, S 4, W 8), and kerbs. */
export type Town = {
  /** The district: its kind (city.ts KINDS order) and its cells, which say what grows and leans where (props.ts). */
  kind: number; rows: string[];
  props: { kind: 'B' | 'b' | 'T' | 'K' | 'C' | 'F' | 'V' | 'W'; x: number; y: number }[];
  /** `tm`: the cell's letter (`d` at the door); `room`: what kind of room it belongs to. */
  rooms: { x: number; y: number; tm: string; room: string; open: number; kind: PlaceKind }[];
  /** The hunters' HQ (hq.ts), a cell each: its letter, its sides (N, E, S, W), and whether it is the middle one. */
  hq?: { x: number; y: number; c: string; sides: HqSide[]; mid: boolean }[];
  /** The forecourt with their car's parking spot. */
  bay?: { x: number; y: number };
  kerbs: { x: number; y: number; side: 0 | 1 | 2 | 3; from: number; to: number }[];
  corners: { x: number; y: number }[];
};
export type Win = { x: number; z: number; h: number; c: string };
const SH = 0.2 / 0.61237;
const rnd = (a: number, b: number, c: number) => hash(a, b, 900 + c);

/** Buildings with a character of their own (city.ts LOOKS): today's colours, settled into this palette. [walls, roof] */
const LOOK: Record<string, [string[], string]> = {
  tower: [['#7f9cc4', '#93a8cc', '#8a93b8', '#a4b2cc'], '#454d6c'], container: [['#c25a45', '#3f7fa0', '#d99a3c', '#4f9070', '#a7a3b0', '#b8683c'], ''], shed: [['#8a9a90', '#a88f74', '#7f8d9a'], '#5f6272'], stone: [['#e8dcc2', '#dccfb8', '#f0e8d6'], '#5a8f82'],
  tent: [['#4f7fae', '#d08a3e', '#6a9a5a', '#94699c', '#b8584c'], ''], pillar: [['#9c98a4', '#928f98'], '#6f6b7c'], neon: [['#3b2f54', '#47305a', '#2c3a5c'], '#2a2140'], timber: [['#efdcba', '#f2e4c8', '#e8d2ac'], '#94483c'],
};
/** Three cafés from one hand: brick with teal, sage with timber, mustard with clay. [wall, joinery, awning] */
const CAFES = [['#b7664d', PAL.teal, PAL.leaf], ['#7f9c86', '#8a5232', PAL.clay], ['#d09a4c', '#8f3f34', PAL.teal]];

export class TownBuilder {
  k = new Clay(); /** Lamps and parasols: their own mesh, because they fade in front of people. */ thin = new Clay(); wins: Win[] = [];
  boothAt: { x: number; y: number }[] = [];
  private binAt: { x: number; y: number }[] = [];
  private cafe = new Map<string, number>(); private pads = 0;
  /** Walls that carry a ladder, a washing line, a neon sign, the backdoor or a front door: nothing else hangs there. */
  private q: Quarter; private quiet = new Set<string>(); private peak = '';
  private doorways = new Set<string>(); private homes = new Set<string>(); private ladders = new Set<string>(); private lines = new Set<string>(); private dens = new Set<string>(); private signAt = new Map<string, Piece>();
  constructor(private sc: Scene3D, private town: Town, private st: (x: number, y: number) => number, private pieces: readonly Piece[]) {
    this.q = quarter(town.kind);
    this.k.edge = this.thin.edge = [0.05, 0.062, 0.115];
    for (const l of sc.gear?.ladders ?? []) this.ladders.add(`${l.cell.x},${l.cell.y},${l.face === 'S' ? 0 : 1}`);
    for (const w of sc.gear?.bare ?? []) { const key = `${w.x},${w.y},${w.face === 'S' ? 0 : 1}`; this.ladders.add(key); this.doorways.add(key); if (w.home) this.homes.add(key); }
    for (const l of sc.gear?.lines ?? []) { const key = `${l.x},${l.y},${l.face === 'S' ? 0 : 1}`; this.ladders.add(key); this.lines.add(key); }
    for (const p of pieces) if (p.kind === 'sign' && p.glow) { const key = `${p.cell},${p.x0 >= p.cell[0] + 1 ? 1 : 0}`; if (!this.ladders.has(key)) this.signAt.set(key, p); }
    // Roofs with a way on or off keep their middle clear; the landmark takes the tallest of the others.
    const g = sc.gear; for (const c of [...(g?.ladders ?? []).map((l) => l.cell), ...(g?.cables ?? []).flatMap((c2) => [c2.fromCell, c2.toCell]), ...(g?.dens ?? []).map((n) => n.cell)]) this.quiet.add(`${c.x},${c.y}`);
    for (const n of g?.dens ?? []) this.dens.add(`${n.cell.x},${n.cell.y}`);
    let best = -1; for (const b of sc.blds) { const mid = Math.hypot(b.x + 0.5 - sc.CW / 2, b.y + 0.5 - sc.CH / 2), v = b.st + (b.look ? -3 : 0) - mid * 0.12 + rnd(b.x, b.y, 48) * 0.3; if (!b.shop && !this.quiet.has(`${b.x},${b.y}`) && b.x > 0 && b.y > 0 && b.x < sc.CW - 1 && b.y < sc.CH - 1 && v > best) { best = v; this.peak = `${b.x},${b.y}`; } }
    this.cafe = barLooks(town.rooms);
  }
  /** Is somebody's front door in this wall? */
  home(b: { x: number; y: number }, f: number) { return this.homes.has(`${b.x},${b.y},${f}`); }
  private paint(b: { x: number; y: number }) { return CAFES[(this.cafe.get(`${b.x},${b.y}`) ?? 0) % 3]; }
  isCafe(b: { x: number; y: number }) { return this.cafe.has(`${b.x},${b.y}`); }
  wallColour(b: Bld): string {
    if (b.look === 'hq') return HQ_SKIN[0];
    if (this.isCafe(b)) return this.paint(b)[0];
    const L = b.look ? LOOK[b.look] : null, own = b.look === 'container' || b.look === 'tent';
    if (L) return L[0][Math.floor(hash(own ? b.x : b.x >> 2, own ? b.y : b.y >> 2, this.town.kind + 941) * L[0].length)];
    if (this.den(b)) return ['#3d3258', '#31405f', '#4a3050'][this.town.kind % 3];
    const w = pickOf(this.q.walls, this.town.kind, b.x, b.y, 1); return b.shop ? blend(w, blend(b.stripe, PAL.cream, 0.3), 0.22) : w;
  }
  private den(b: Bld) { return !b.look && !b.shop && !b.noWin && !this.isCafe(b) && b.st > 1 && this.town.kind !== 9 && rnd(b.x, b.y, 71) < 0.13; }
  /** The flat top of a block whose walls are down: a quiet slab in a dusty shade of its own roof. */
  cutColour(b: Bld) { return b.look === 'hq' ? HQ_SKIN[2] : blend(blend(this.wallColour(b), this.roofColour(b), 0.6), PAL.plumMid, 0.35); }
  roofColour(b: Bld) { return b.look === 'hq' ? HQ_SKIN[1] : b.look ? LOOK[b.look][1] || blend(this.wallColour(b), PAL.plum, 0.28) : blend(pickOf(this.q.roofs, this.town.kind, b.x, b.y, 2), PAL.plumMid, 0.25); }
  /** Tiles on a pitched roof: the roof's colour with the sun in it. */
  private tileColour(b: Bld) { return blend(this.roofColour(b), pickOf([PAL.clay, this.q.wood[0], this.q.roofs[0], this.q.wood[1]], this.town.kind, b.x, b.y, 6), 0.42); }
  /** Draw in a wall's frame: u along it, v up, z out of it. Face 0 looks south, 1 east. */
  private wall(b: { x: number; y: number }, f: 0 | 1, draw: () => void) { this.k.at(f ? [b.x + 1, 0, b.y + 1] : [b.x, 0, b.y + 1], draw, [0, f ? Math.PI / 2 : 0, 0]); }
  private cellOf(b: { x: number; y: number }, mode: number): V3 { return [(b.x + 0.5) / this.sc.CW, (b.y + 0.5) / this.sc.CH, mode]; }

  /** The strip of wall that shows over a lower neighbour's roof, too low for a floor of windows: a creeper, attic lights, a painted
   *  sign or a run of pipes, so no big wall stands blank. */
  private gable(b: Bld, v0: number, v1: number, seed: number, trim: string) {
    const { k } = this, r = rnd(b.x, b.y, 61 + seed % 7), h = v1 - v0, mid = v0 + h * 0.5;
    if (r < 0.34) { for (let i = 0; i < 9; i++) { const u = 0.08 + rnd(b.x, i, 62) * 0.5 * (1 + (i % 2)), v = v0 + 0.03 + rnd(b.y, i, 63) * h * 0.8, q = 0.045 + rnd(i, seed % 31, 64) * 0.04; k.ball(Math.min(0.93, u), Math.min(v, v1 - 0.06), 0.012, q * 1.25, q, 0.03, { c: i % 3 ? PAL.leaf : PAL.leafLight, foot: 0.65 }, 8, 5); } k.bend([[0.1, v0, 0.01], [0.35, mid, 0.014], [0.8, v1 - 0.07, 0.01]], 0.008, { c: PAL.woodDark }, 6, 4); }
    else if (r < 0.7) { const q = Math.min(0.1, h * 0.28), lit = seed % 3 === 0; for (const u of [0.25, 0.5, 0.75]) k.at([u, mid, 0], () => { k.lathe(0, 0, [[q * 1.25, 0], [q * 1.25, 0.018], [q, 0.024]], { c: trim }, 16); k.lathe(0, 0, [[q, 0.012], [0, 0.014]], { c: PAL.glassDark, glow: lit ? PAL.room : '#141c30', foot: 1 }, 14); k.box(-q, 0.014, -0.006, q, 0.022, 0.006, { c: trim, r: 0.002 }); k.box(-0.006, 0.014, -q, 0.006, 0.022, q, { c: trim, r: 0.002 }); }, [Math.PI / 2, 0, 0]); }
    else { for (let i = 0; i < 3; i++) { const v = v0 + 0.05 + i * 0.045; k.tube([[0, v, 0.025], [0.62 - i * 0.09, v, 0.025], [0.62 - i * 0.09, v1 - 0.02, 0.025]], 0.013, { c: [PAL.steel, PAL.clay, PAL.steelLight][i], foot: 0.85 }, 6); } k.box(0.72, mid - 0.06, 0, 0.9, mid + 0.07, 0.05, { c: PAL.plumLight, r: 0.012, hi: 0.35 }); k.box(0.745, mid - 0.03, 0.045, 0.875, mid + 0.04, 0.054, { c: PAL.plum, r: 0.005 }); }
  }
  building(b: Bld) {
    const { k, st } = this, { x, y } = b, H = b.st * SH, wall = this.wallColour(b), cafe = this.isCafe(b), look = b.look ?? '', trim = cafe ? PAL.cream : look === 'neon' ? blend(wall, PAL.plumLight, 0.5) : look ? blend(wall, PAL.cream, 0.4) : blend(this.q.trim, wall, 0.3), neon = b.neon || PAL.cyan, dark = blend(wall, PAL.plum, 0.55);
    k.cell = this.cellOf(b, 1);
    if (look === 'hq') { this.hq(b, H); return; }
    // Cornice: a bevelled lip that overhangs a little, so every roofline has a soft, chunky edge.
    const low = (dx: number, dy: number) => st(x + dx, y + dy) < b.st, o = 0.022, t = 0.06, h = 0.055, c: Paint = { c: trim, r: 0.014, hi: 0.3, foot: 0.8 };
    if (look !== 'tent' && look !== 'container') {
    if (low(0, 1)) k.box(x - (low(-1, 0) ? o : 0), H - 0.03, y + 1 - t, x + 1 + (low(1, 0) ? o : 0), H + h, y + 1 + o, c);
    if (low(1, 0)) k.box(x + 1 - t, H - 0.03, y - (low(0, -1) ? o : 0), x + 1 + o, H + h, y + 1 - (low(0, 1) ? t : 0), c);
    if (low(0, -1)) k.box(x, H, y - o, x + 1, H + h, y + t, c);
    if (low(-1, 0)) k.box(x - o, H, y, x + t, H + h, y + 1, c);
    }
    // Some blocks run a neon line under the cornice, as today.
    if (b.neon && look !== 'tent' && look !== 'container' && look !== 'pillar') { const n: Paint = { c: blend(b.neon, '#ffffff', 0.25), glow: b.neon, foot: 1 }; if (low(0, 1)) k.tube([[x, H - 0.05, y + 1.028], [x + 1, H - 0.05, y + 1.028]], 0.011, n, 4); if (low(1, 0)) k.tube([[x + 1.028, H - 0.05, y + 1], [x + 1.028, H - 0.05, y]], 0.011, n, 4); }
    // Some houses wear a skirt of tiles (or tin, by the docks and yards) round their eaves.
    const own = pickOf(this.q.tops, this.town.kind, x, y, 5), skirt = !b.shop && !b.noWin && !cafe && !look && own !== 'step' && !this.den(b) && pickOf([1, 0, 1, 0, 1], this.town.kind, x, y, 8) > 0;
    // A dark-clad house or two in every quarter: the other city showing through.
    const den = this.den(b);
    const front = [st(x, y + 1), st(x + 1, y)];
    for (const f of [0, 1] as const) {
      const lo = front[f];
      if (lo >= b.st) continue;
      const seed = f ? b.seedR : b.seedL, side = f ? [st(x, y + 1), st(x, y - 1)] : [st(x - 1, y), st(x + 1, y)], t0 = k.corners;
      this.wall(b, f, () => {
        const key = `${x},${y},${f}`;
        if (look === 'container') { const C = LOOK.container[0], at = C.indexOf(wall); container(k, H, SH, [wall, C[(at + 2 + seed % 3) % C.length]], seed); return; }
        if (look === 'tent') { canvas(k, H, wall, rnd(x, y, 49 + f) < 0.45, seed); return; }
        if (look === 'pillar') { pillar(k, H, wall, seed); return; }
        if (skirt && !this.ladders.has(key)) eave(k, H, this.tileColour(b), trim, own === 'saw' || own === 'hut', [side[0] < b.st, side[1] < b.st]);
        // Quoins where the house ends, and a plinth.
        if (!side[0]) k.box(-0.012, lo * SH, -0.05, 0.055, H - 0.03, 0.014, { c: trim, r: 0.01, foot: 0.7 });
        if (!side[1]) k.box(0.945, lo * SH, -0.05, 1.012, H - 0.03, 0.014, { c: trim, r: 0.01, foot: 0.7 });
        if (!lo) { k.cell = this.cellOf(b, 0); k.box(side[0] ? 0 : -0.016, 0, -0.02, side[1] ? 1 : 1.016, 0.055, 0.02, { c: dark, r: 0.01, foot: 0.6 }); k.cell = this.cellOf(b, 1); }
        if (b.noWin) { if (lo && H - lo * SH > 0.16) this.gable(b, lo * SH, H, seed, trim); return; }
        if (b.shop) { if (cafe) this.cafeWall(b, f, H, f ? b.doorR : b.doorL); else this.shopWall(b, f, H, f ? b.doorR : b.doorL); return; }
        // Floors the height of people, not of today's half-size storeys.
        const n = Math.max(1, Math.round(H / 0.6)), fh = H / n, bare = this.ladders.has(key), sg = this.signAt.get(key), board = sg && n > 1 && !bare && (n - 1) * fh >= lo * SH ? n - 1 : -1;
        if (look === 'shed') { shed(k, H, wall, seed, blend(this.q.wood[seed % 3], wall, 0.2)); if (sg) wallSign(k, 0.93, H - 0.27, sg.glow!, sg.on ?? 0, x * 7 + y, false, this.q.signs, f); return; }
        if ((look === 'neon' || den) && !bare) { club(k, lo * SH, H, wall, neon, neon === PAL.magenta ? PAL.cyan : PAL.magenta, seed); if (sg) wallSign(k, 0.93, H - 0.27, sg.glow!, sg.on ?? 0, x * 7 + y, false, this.q.signs, f); return; }
        if (look === 'tower' && !bare) { curtain(k, lo * SH, H, wall, seed, neon); if (board >= 0) wallSign(k, 0.5, board * fh + fh * 0.52, sg!.glow!, sg!.on ?? 0, x * 7 + y, true, this.q.signs); return; }
        finish(k, look === 'stone' ? 7 : look === 'timber' ? 6 : b.face ?? 0, lo * SH, H, wall, trim, seed);
        if (this.lines.has(key)) k.at([0.5, 0, 0], () => pegLine(k));
        let shown = 0;
        for (let i = 0; i < n; i++) {
          const v0 = i * fh; if (v0 + 0.02 < lo * SH) continue;
          shown++;
          if (i > 0) k.box(0, v0 - 0.014, -0.02, 1, v0 + 0.014, 0.016, { c: trim, r: 0.008 });
          if (i > 0 && !bare && i !== board && fh > 0.42 && i === n - 1 && rnd(x, y, 72 + f) < 0.2) screen(k, 0.48, v0 + fh * 0.54, 0.62, fh * 0.6, x * 3 + y, this.q.signs);
          else if (i === board) wallSign(k, 0.5, v0 + fh * 0.52, sg!.glow!, sg!.on ?? 0, x * 7 + y, true, this.q.signs);
          else if (i === 0 && !f && this.town.rows[y + 1]?.[x] === 'S') { /* the metro's entrance stands against it: a window or a machine would come through its back wall */ }
          else if (i === 0 && this.doorways.has(key)) { /* a door hangs here (actors.ts): a window would shine through it as it opens */ }
          else if (i === 0 && fh > 0.4 && !bare) this.groundFloor(b, f, fh, seed, trim, dark); else this.window(b, f, 0.5, v0 + fh * 0.24, 0.42, fh * 0.54, seed + i * 13, trim, i, bare);
        }
        if (sg && board < 0) wallSign(k, 0.93, H - 0.27, sg.glow!, sg.on ?? 0, x * 7 + y, false, this.q.signs, f);
        if (!shown && !bare && board < 0 && H - lo * SH > 0.16) { this.gable(b, lo * SH, H, seed, trim); return; }
        if (bare || board >= 0) return;
        const r = rnd(x, y, 10 + f);
        if (r < 0.3 && !lo) { const u = side[0] ? 0.05 : 0.09; k.tube([[u, 0.02, 0.03], [u, H - 0.02, 0.03]], 0.016, { c: dark, foot: 0.8 }, 5); for (const v of [0.2, H * 0.6]) k.box(u - 0.026, v, 0, u + 0.026, v + 0.02, 0.05, { c: PAL.steel, r: 0.005 }); }
        else if (r < 0.52) this.cable(H, seed);
      });
      // A front door: whatever hangs on the wall there goes with it when it opens.
      if (this.home(b, f)) { const mid = f ? y + 0.5 : x + 0.5; k.opening(t0, f ? 2 : 0, mid - HOLE.half, mid + HOLE.half, 0, HOLE.h, (z) => (z > 0.5 && z < 1.5 ? 2.6 : 2.45)); }
    }
    if (look === 'tent') k.at([x, 0, y], () => tentTop(k, H, wall, x + y));
    if (this.peak === `${x},${y}`) k.at([x + 0.5, H, y + 0.5], () => landmark(k, this.q), [0, 0, 0], [1.2, this.q.landmark === 'spire' ? 1.9 : 1.3, 1.2]);
    else if (look === 'pillar') k.at([x, 0, y], () => deck(k, H, b.seedL)); else if (look === 'container') k.at([x, 0, y], () => ribs(k, H, this.roofColour(b))); else if (look !== 'tent') {
      // Roofs nobody can reach take a real shape; the ones you can walk carry it along their back edges.
      const shy = !b.shop && !b.noWin && !this.quiet.has(`${x},${y}`) && !this.pieces.some((p) => p.kind === 'billboard' && p.cell[0] === x && p.cell[1] === y), turn = hash(x >> 2, y >> 2, 77) < 0.5;
      if (shy && !this.sc.gear?.walk?.(x, y) && rnd(x, y, 57) < 0.8) k.at([x, H, y], () => topOff(k, own, this.q, wall, this.tileColour(b), turn, b.seedL));
      else {
        this.roof(b, H, wall, trim); const c = blend(trim, PAL.cream, 0.2);
        if (this.dens.has(`${x},${y}`)) k.at([x, H, y], () => bedUnderTin(k, wall, this.tileColour(b), c, b.seedR));
        else if (!b.noWin && !cafe && rnd(x, y, 58) < 0.5) { if (low(0, -1) && turn) k.at([x, H, y + 0.02], () => crest(k, own, wall, c, b.seedL)); else if (low(-1, 0)) k.at([x + 0.02, H, y + 1], () => crest(k, own, wall, c, b.seedL), [0, Math.PI / 2, 0]); }
        else if (shy && low(0, -1) && low(-1, 0) && rnd(x, y, 59) < 0.85) { if (rnd(x, y, 61) < 0.55) k.at([x + 0.24, H, y + 0.24], () => spike(k, Math.floor(rnd(x, y, 62) * 3), this.tileColour(b), this.q.wood[b.seedR % 3])); else k.at([x, H, y], () => hut(k, 0.06, 0.06, wall, this.tileColour(b), c, b.seedR), [0, 0, 0], [0.86, 0.9, 0.86]); }
      }
    }
    this.cap(b, H, trim);
  }
  /** One cell of the hunters' HQ from outside (hq.ts). */
  private hq(b: Bld, H: number) {
    const { x, y } = b, { k, st } = this, r = this.town.hq?.find((q) => q.x === x && q.y === y), end = (dx: number, dy: number) => st(x + dx, y + dy) < b.st;
    if (!r) return;
    for (const f of [0, 1] as const) { const lo = f ? st(x + 1, y) : st(x, y + 1); if (lo < b.st) this.wall(b, f, () => hqWall(k, H, lo * SH, r.sides[f ? 1 : 2] === 'door', f ? [end(0, 1), end(0, -1)] : [end(-1, 0), end(1, 0)], f, f ? b.seedR : b.seedL)); }
    k.at([x, H, y], () => hqTop(k, r.c, r.mid, [end(0, -1), end(1, 0), end(0, 1), end(-1, 0)]));
  }
  /** What you see when a block sinks out of the way: a cream rim, felt seams and one flat fitting, like the lid of a toy house. */
  private cap(b: Bld, H: number, trim: string) {
    const { k, st } = this, { x, y } = b, full = k.cell, edge = (dx: number, dy: number) => st(x + dx, y + dy) < b.st, w = 0.05, o = 0.016, r = ((x * 2 + y * 3) % 5) / 5 + 0.1, base = this.cutColour(b);
    // A half-sunk block still has a floor of windows under its lid, and the pipe that ran down it.
    k.cell = this.cellOf(b, 10 + H);
    for (const f of [0, 1] as const) if (edge(f, 1 - f) && !st(x + f, y + 1 - f)) this.wall(b, f, () => {
      if (b.noWin) {
        // Windowless walls carry a pipe and a poster somebody pasted up.
        const p = PAL[(['clay', 'teal', 'amber'] as const)[(x + y * 3 + f) % 3]]; k.tube([[0.1, -0.02, 0.03], [0.1, -0.36, 0.03]], 0.018, { c: PAL.plumLight }, 6); k.box(0.07, -0.16, 0, 0.13, -0.135, 0.055, { c: PAL.steel, r: 0.005 });
        k.box(0.42, -0.31, -0.005, 0.64, -0.07, 0.01, { c: PAL.cream, r: 0.004 }); k.box(0.44, -0.29, 0.0, 0.62, -0.16, 0.013, { c: p, r: 0.002 }); k.at([0.53, -0.225, 0.02], () => icon(k, ['heart', 'eye', 'moon'][(x + y) % 3], 0, 0, 0.1, PAL.cream, PAL.cream, 0, 0.005)); k.box(0.45, -0.13, 0.0, 0.58, -0.115, 0.013, { c: PAL.plum, r: 0.002 });
        return;
      }
      const c = blend(this.wallColour(b), PAL.cream, 0.3), lit = rnd(x, y, 38 + f) < 0.45; k.box(0, -0.4, -0.01, 1, -0.375, 0.016, { c, r: 0.008 });
      for (const u of [0.28, 0.72]) { k.box(u - 0.15, -0.325, -0.01, u + 0.15, -0.075, 0.018, { c, r: 0.01 }); const g = lit === u < 0.5; k.panel([u - 0.12, -0.3, 0.021], [u + 0.12, -0.3, 0.021], [u + 0.12, -0.1, 0.021], [u - 0.12, -0.1, 0.021], { c: g ? blend(PAL.glass, PAL.room, 0.35) : blend(PAL.glassDark, PAL.glass, 0.35), glow: g ? PAL.room : undefined, gloss: 0.8 }, [0.62, 0.62, 1.1, 1.1]); k.box(u - 0.01, -0.3, 0.015, u + 0.01, -0.1, 0.03, { c, r: 0.004 }); k.box(u - 0.17, -0.345, 0, u + 0.17, -0.32, 0.045, { c, r: 0.008, hi: 0.3, under: true }); }
    });
    k.cell = this.cellOf(b, 3 + H);
    const c: Paint = { c: blend(trim, PAL.cream, 0.4), r: 0.014, hi: 0.35, foot: 0.8 };
    if (edge(0, 1)) k.box(x - (edge(-1, 0) ? o : 0), -0.03, y + 1 - w, x + 1 + (edge(1, 0) ? o : 0), 0.03, y + 1 + o, c);
    if (edge(1, 0)) k.box(x + 1 - w, -0.03, y - (edge(0, -1) ? o : 0), x + 1 + o, 0.03, y + 1 - (edge(0, 1) ? w : 0), c);
    if (edge(0, -1)) k.box(x, 0, y - o, x + 1, 0.03, y + w, c);
    if (edge(-1, 0)) k.box(x - o, 0, y, x + w, 0.03, y + 1, c);
    const q = (x0: number, z0: number, x1: number, z1: number, cc: string, h: number) => k.panel([x + x0, h, y + z1], [x + x1, h, y + z1], [x + x1, h, y + z0], [x + x0, h, y + z0], { c: cc, out: [0, 1, 0] });
    for (const t of [0.25, 0.75]) q(0, t - 0.008, 1, t + 0.008, blend(base, PAL.ink, 0.35), 0.003);
    // A painted line inside the rim, and a patch where the felt was mended.
    const pale = blend(base, PAL.cream, 0.22);
    if (edge(0, 1)) q(0, 0.86, 1, 0.885, pale, 0.0035); if (edge(1, 0)) q(0.86, 0, 0.885, 1, pale, 0.0035); if (edge(0, -1)) q(0, 0.115, 1, 0.14, pale, 0.0035); if (edge(-1, 0)) q(0.115, 0, 0.14, 1, pale, 0.0035);
    if (rnd(x, y, 63) < 0.5) { const u = 0.16 + rnd(x, y, 64) * 0.35, w = 0.7 + rnd(x, y, 65) * 0.05; q(u, w, u + 0.26, w + 0.1, blend(base, PAL.ink, 0.18), 0.003); }
    if (r < 0.2) { k.box(x + 0.3, 0, y + 0.32, x + 0.7, 0.022, y + 0.68, { c: PAL.steel, r: 0.008, hi: 0.35 }); q(0.34, 0.36, 0.66, 0.64, blend(PAL.glass, PAL.plumLight, 0.4), 0.024); k.box(x + 0.492, 0.02, y + 0.36, x + 0.508, 0.03, y + 0.64, { c: PAL.steel, r: 0.003 }); }
    else if (r < 0.4) { k.box(x + 0.36, 0, y + 0.4, x + 0.62, 0.035, y + 0.6, { c: PAL.steelLight, r: 0.01, hi: 0.35 }); for (let i = 0; i < 4; i++) q(0.395 + i * 0.052, 0.43, 0.42 + i * 0.052, 0.57, PAL.plum, 0.037); }
    else if (r < 0.6) for (const u of [0.32, 0.68]) { k.box(x + u - 0.13, 0.004, y + 0.3, x + u + 0.13, 0.03, y + 0.7, { c: PAL.steelLight, r: 0.006, hi: 0.4 }); for (let i = 0; i < 3; i++) for (const v of [-0.062, 0.062]) q(u + v - 0.055, 0.32 + i * 0.122, u + v + 0.055, 0.43 + i * 0.122, '#3f78b5', 0.032); }
    else if (r < 0.8) { k.box(x + 0.22, 0, y + 0.36, x + 0.78, 0.05, y + 0.64, { c: PAL.wood, top: PAL.woodDark, r: 0.01, hi: 0.35 }); for (let i = 0; i < 10; i++) k.ball(x + 0.28 + (i % 5) * 0.11, 0.065 + (i % 3) * 0.008, y + 0.43 + Math.floor(i / 5) * 0.14, 0.055, 0.034, 0.055, { c: [PAL.leaf, PAL.leafLight, PAL.leafDark][(i * 2) % 3], sway: 0.1 }, 7, 4); for (const [u, w, c2] of [[0.34, 0.47, PAL.cream], [0.55, 0.53, '#d98aa8'], [0.68, 0.45, PAL.amber]] as const) k.ball(x + u, 0.1, y + w, 0.02, 0.016, 0.02, { c: c2 }, 6, 4); }
    else {
      // Somebody's sun spot: a striped towel, a cushion and a hatch left open.
      for (let i = 0; i < 6; i++) q(0.2 + i * 0.05, 0.3, 0.25 + i * 0.05, 0.74, i % 2 ? PAL.cream : this.q.wood[0], 0.006);
      k.box(x + 0.22, 0.004, y + 0.32, x + 0.48, 0.035, y + 0.42, { c: PAL.amber, r: 0.014, hi: 0.3 }); k.box(x + 0.62, 0, y + 0.42, x + 0.84, 0.03, y + 0.66, { c: PAL.steel, r: 0.01, hi: 0.35 }); q(0.645, 0.445, 0.815, 0.635, PAL.ink, 0.032);
    }
    k.cell = full;
  }
  /** One chunky window: frame, sill, two panes with a reflection by day and a room behind them at night. */
  private window(b: Bld, f: 0 | 1, u: number, v: number, w: number, h: number, seed: number, trim: string, floor: number, plain = false) {
    const { k } = this, lit = rnd(seed, floor, 1) < 0.5, cool = rnd(seed, floor, 2) < 0.14, g = lit ? (cool ? '#54b7c9' : PAL.room) : undefined, x0 = u - w / 2, x1 = u + w / 2, v1 = v + h;
    const win = b.look === 'timber' ? 'sash' : b.look === 'stone' ? 'arch' : this.q.win;
    k.box(x0 - 0.03, v - 0.015, -0.01, x1 + 0.03, v1 + 0.03, 0.018, { c: trim, r: 0.01, foot: 0.85 });
    if (win === 'arch') { const n = 9, R = w / 2 + 0.03; k.slab(Array.from({ length: n }, (_, i) => { const a = (i / (n - 1)) * Math.PI; return [u + Math.cos(a) * R, v1 + 0.025 + Math.sin(a) * 0.075] as [number, number]; }), -0.01, 0.018, { c: trim, r: 0.006, foot: 0.95 }, 0.006); k.box(u - 0.026, v1 + 0.035, 0, u + 0.026, v1 + 0.115, 0.034, { c: blend(trim, PAL.cream, 0.5), r: 0.007 }); }
    const pane = lit ? blend(PAL.glass, PAL.room, 0.35) : blend(PAL.glassDark, PAL.glass, 0.35);
    k.panel([x0, v, 0.021], [x1, v, 0.021], [x1, v1, 0.021], [x0, v1, 0.021], { c: pane, glow: g, gloss: 0.8 }, [0.62, 0.62, 1.1, 1.1]);
    if (lit && !cool) { const cc = blend(PAL.room, ['#c9583c', '#8a5a9c', '#f4e3c8'][seed % 3], 0.6), s = 0.07; for (const [a, e, q] of [[x0, x0 + s, 0.5], [x1 - s, x1, 0.5]]) k.panel([a, v, 0.023], [e, v, 0.023], [e, v1, 0.023], [a, v1, 0.023], { c: cc, glow: blend(cc, '#000000', q) }, [0.8, 0.8, 1, 1]); }
    else k.panel([x0 + w * 0.2, v + 0.01, 0.023], [x0 + w * 0.36, v + 0.01, 0.023], [x0 + w * 0.62, v1 - 0.01, 0.023], [x0 + w * 0.46, v1 - 0.01, 0.023], { c: PAL.glass, gloss: 0.8 });
    for (const t of win === 'wide' ? [1 / 3, 2 / 3] : win === 'grid' ? [0.25, 0.5, 0.75] : [0.5]) k.box(x0 + w * t - (win === 'sash' || win === 'arch' ? 0.011 : 0.007), v, 0.015, x0 + w * t + (win === 'sash' || win === 'arch' ? 0.011 : 0.007), v1, 0.03, { c: trim, r: 0.004 });
    for (const t of win === 'wide' ? [] : win === 'grid' ? [0.34, 0.67] : [0.62]) k.box(x0, v + h * t, 0.015, x1, v + h * t + (win === 'grid' ? 0.011 : 0.018), 0.029, { c: trim, r: 0.004 });
    if (win === 'sash' && !plain && rnd(seed, floor, 5) < 0.6) for (const s of [-1, 1]) { const e = u + s * (w / 2 + 0.065), c = blend(this.q.wood[seed % 3], trim, 0.12); k.box(e - 0.038, v - 0.005, -0.005, e + 0.038, v1 + 0.012, 0.022, { c, r: 0.007, hi: 0.3 }); for (let i = 0; i < 4; i++) k.box(e - 0.027, v + 0.02 + (i * h) / 4.4, 0.016, e + 0.027, v + 0.02 + ((i + 0.62) * h) / 4.4, 0.027, { c: blend(c, PAL.ink, 0.16), r: 0.003 }); }
    k.box(x0 - 0.05, v - 0.035, 0, x1 + 0.05, v - 0.006, 0.05, { c: trim, r: 0.01, hi: 0.3, under: true });
    const r = rnd(seed, floor, 3);
    if (plain) { /* a ladder climbs past: nothing in its way */ } else if (r < 0.24) { k.box(x0 - 0.01, v - 0.012, 0.03, x1 + 0.01, v + 0.04, 0.095, { c: PAL.woodDark, r: 0.01, under: true }); for (let i = 0; i < 5; i++) k.ball(x0 + 0.03 + (i * (w - 0.06)) / 4, v + 0.055 + (i % 2) * 0.014, 0.065, 0.045, 0.036, 0.034, { c: [PAL.leaf, PAL.leafLight, PAL.leafDark][i % 3], sway: 0.15 }, 6, 4); for (const i of [0, 2, 3]) k.ball(x0 + 0.05 + i * 0.1, v + 0.085, 0.085, 0.014, 0.014, 0.014, { c: seed % 2 ? '#f29bb8' : PAL.amber }, 5, 3); }
    else if (r < 0.44) this.aircon(u + (seed % 2 ? 0.08 : -0.08), v - 0.005, 0.02);
    if (lit) { const m: V3 = f ? [b.x + 1, 0, b.y + 1 - u] : [b.x + u, 0, b.y + 1]; this.wins.push({ x: m[0], z: m[2], h: (v + v1) / 2, c: cool ? '#5fe9ff' : '#ffd774' }); }
  }
  private aircon(u: number, v: number, z: number) {
    const { k } = this; k.box(u - 0.085, v, z, u + 0.085, v + 0.11, z + 0.085, { c: PAL.steelLight, r: 0.012, hi: 0.3, under: true, foot: 0.75 });
    k.at([u - 0.018, v + 0.055, z + 0.086], () => { k.lathe(0, 0, [[0.043, 0], [0.04, 0.004], [0, 0.002]], { c: PAL.plum, hi: 0, foot: 1 }, 9); k.box(-0.036, 0.003, -0.005, 0.036, 0.007, 0.005, { c: PAL.steel, r: 0.001 }); k.box(-0.005, 0.003, -0.036, 0.005, 0.007, 0.036, { c: PAL.steel, r: 0.001 }); }, [Math.PI / 2, 0, 0]);
    k.bend([[u + 0.07, v + 0.03, z + 0.03], [u + 0.12, v - 0.02, 0.02], [u + 0.11, v - 0.14, 0.012]], 0.008, { c: PAL.plum }, 5, 4);
  }
  private cable(H: number, seed: number) { const { k } = this, a = H * (0.72 + 0.2 * rnd(seed, 1, 4)); [PAL.plum, PAL.clay, PAL.tealLight].forEach((c, i) => k.bend([[0.02, a - i * 0.026, 0.018], [0.35, a - 0.05 - i * 0.021, 0.028], [0.7, a - 0.02 - i * 0.024, 0.024], [0.99, a - 0.07 - i * 0.022, 0.018]], 0.0105, { c }, 7, 5)); k.box(0.3, a - 0.09, 0, 0.38, a - 0.02, 0.035, { c: PAL.steel, r: 0.008, under: true }); }
  /** Street level: a door with a step, a roller shutter, a display window or a machine, by house. */
  private groundFloor(b: Bld, f: 0 | 1, fh: number, seed: number, trim: string, dark: string) {
    const { k } = this, r = rnd(b.x * 3 + f, b.y, 20), dh = Math.min(0.5, fh * 0.84);
    if (r < 0.26) {
      const c = blend(dark, this.q.wood[seed % 3], 0.75);
      k.box(0.32, 0, -0.01, 0.68, dh + 0.04, 0.025, { c: trim, r: 0.012 }); k.box(0.36, 0.02, 0.01, 0.64, dh, 0.036, { c, r: 0.012, foot: 0.7 });
      for (const [v, h2] of [[0.07, 0.11], [0.21, 0.09]]) k.box(0.4, v, 0.03, 0.6, v + h2, 0.042, { c: blend(c, '#ffffff', 0.12), r: 0.008 });
      k.panel([0.41, 0.34, 0.038], [0.59, 0.34, 0.038], [0.59, dh - 0.04, 0.038], [0.41, dh - 0.04, 0.038], { c: PAL.glassDark, gloss: 0.8 }, [0.8, 0.8, 1, 1]);
      k.ball(0.61, 0.25, 0.048, 0.012, 0.012, 0.012, { c: PAL.amber, gloss: 1 }, 6, 4); k.box(0.3, 0, 0.0, 0.7, 0.028, 0.1, { c: PAL.steelLight, r: 0.01 });
      k.box(0.73, 0.4, 0.0, 0.79, 0.46, 0.05, { c: PAL.plum, r: 0.012, under: true }); k.box(0.74, 0.385, 0.01, 0.78, 0.405, 0.045, { c: PAL.creamShade, r: 0.005, under: true });
    } else if (r < 0.46) {
      const c = blend(this.q.wood[seed % 3], blend(dark, PAL.steel, 0.5), 0.35);
      k.box(0.12, 0, -0.01, 0.88, dh + 0.05, 0.022, { c: PAL.plumMid, r: 0.012 }); for (let i = 0; i < 7; i++) k.box(0.16, 0.012 + (i * (dh - 0.06)) / 7, 0.01, 0.84, 0.012 + ((i + 1) * (dh - 0.06)) / 7 - 0.008, 0.032, { c, r: 0.008, hi: 0.35 });
      k.box(0.13, dh - 0.04, 0.0, 0.87, dh + 0.035, 0.065, { c: PAL.plum, r: 0.016, under: true });
      // A tag somebody sprayed on it.
      const q = PAL[(['magenta', 'cyan', 'amber'] as const)[seed % 3]], p = blend(q, c, 0.35); k.bend([[0.3, 0.14, 0.034], [0.36, 0.26, 0.034], [0.42, 0.13, 0.034], [0.5, 0.25, 0.034], [0.55, 0.15, 0.034], [0.66, 0.2, 0.034]], 0.011, { c: p, foot: 1 }, 12, 4);
    } else if (r < 0.58) {
      // Vending machine: the city's night light.
      this.window(b, f, 0.32, 0.17, 0.3, fh * 0.45, seed, trim, 0);
      const c = [PAL.clay, PAL.teal, '#7a4a86'][seed % 3]; k.box(0.62, 0, 0, 0.88, 0.44, 0.13, { c, r: 0.018, hi: 0.4, foot: 0.7 }); k.panel([0.65, 0.17, 0.132], [0.82, 0.17, 0.132], [0.82, 0.4, 0.132], [0.65, 0.4, 0.132], { c: '#dff3f5', glow: '#8fdbe6' });
      for (let i = 0; i < 9; i++) k.can(0.677 + (i % 3) * 0.055, 0.18 + Math.floor(i / 3) * 0.074, 0.134, 0.015, 0.045, { c: [PAL.clay, PAL.amber, PAL.leaf, PAL.teal, PAL.magenta][(i * 2 + seed) % 5], foot: 0.9 }, 5); k.box(0.655, 0.06, 0.125, 0.815, 0.12, 0.136, { c: PAL.ink, r: 0.006 }); k.box(0.835, 0.25, 0.128, 0.862, 0.33, 0.136, { c: PAL.mint, glow: PAL.mint, r: 0.003 });
    } else {
      this.window(b, f, 0.5, 0.17, 0.52, fh * 0.48, seed, trim, 0);
      if (r < 0.75) { // A cloth awning over the window, striped in the house's own joinery colour.
        const c = this.q.wood[seed % 3], v = 0.17 + fh * 0.48 + 0.045, n = 6, d = 0.13; for (let i = 0; i < n; i++) { const a = 0.18 + (i * 0.64) / n, e = a + 0.64 / n, cc = i % 2 ? PAL.cream : c; k.panel([a, v - 0.045, d], [e, v - 0.045, d], [e, v + 0.045, 0.012], [a, v + 0.045, 0.012], { c: cc, out: [0, 1, 0.5] }, [0.92, 0.92, 1.06, 1.06]); k.panel([a, v - 0.082, d], [e, v - 0.082, d], [e, v - 0.045, d], [a, v - 0.045, d], { c: cc, out: [0, 0, 1] }, [0.78, 0.78, 0.95, 0.95]); } for (const [u2, o] of [[0.18, -1], [0.82, 1]]) k.panel([u2, v - 0.045, 0.012], [u2, v - 0.045, d], [u2, v + 0.045, 0.012], [u2, v + 0.045, 0.012], { c, out: [o, 0, 0] }); }
    }
  }
  private roof(b: Bld, H: number, wall: string, trim: string) {
    // Felt seams and the odd mended patch, so a big roof isn't one flat colour.
    const { k } = this, { x, y } = b, base = this.roofColour(b), q = (x0: number, z0: number, x1: number, z1: number, c: string, h = 0.002) => k.panel([x + x0, H + h, y + z1], [x + x1, H + h, y + z1], [x + x1, H + h, y + z0], [x + x0, H + h, y + z0], { c, out: [0, 1, 0] });
    for (const t of [0.25, 0.75]) q(0, t - 0.008, 1, t + 0.008, blend(base, PAL.ink, 0.35)); if (rnd(x, y, 33) < 0.45) { const u = 0.1 + rnd(x, y, 34) * 0.45, w = 0.1 + rnd(x, y, 35) * 0.4; q(u, w, u + 0.32, w + 0.24, blend(base, '#cbb7d8', 0.16), 0.003); q(u, w + 0.22, u + 0.32, w + 0.24, blend(base, PAL.ink, 0.3), 0.004); }
    const r = rnd(x, y, 30), a = 0.24 + 0.3 * rnd(x, y, 31), e = 0.24 + 0.3 * rnd(x, y, 32), iron: Paint = { c: PAL.steelLight, r: 0.014, hi: 0.3, foot: 0.75 };
    if (b.noWin || this.dens.has(`${x},${y}`)) return;
    if (!this.isCafe(b) && rnd(x, y, 37) < 0.16) this.skyline(x, y, H);
    if (this.isCafe(b)) { if (!b.doorL && !b.doorR) { k.at([x + 0.2, H, y + 0.2], () => planter(k, 0, 0, 1.1, 0.2)); k.at([x, H, y], () => { this.stringLights(); }); } else k.at([x + 0.5, H, y + 0.5], () => { const v = this.cafe.get(`${x},${y}`); if (!v) this.holo(b.doorR && !b.doorL); else if (v === 1) this.bigCup(); else this.catSign(); }); return; }
    // Each district has its own things on its roofs; a landing pad is a rare sight (two to a district).
    let fit = r < 0.72 ? this.q.kit[Math.floor((r / 0.72) ** 1.4 * this.q.kit.length)] : ''; if (fit === 'drone' && ++this.pads > 2) fit = 'garden'; if (fit === 'tank' && b.st < 2) fit = 'fan';
    if (fit === 'fan') k.at([x + a, H, y + e], () => { k.block(0, 0.02, 0, 0.26, 0.15, 0.2, iron); k.at([0, 0.171, 0], () => { k.lathe(0, 0, [[0.075, 0], [0.072, 0.012], [0, 0.006]], { c: PAL.plum, hi: 0.1, foot: 1 }, 10); k.box(-0.065, 0.008, -0.008, 0.065, 0.014, 0.008, iron); k.box(-0.008, 0.008, -0.065, 0.008, 0.014, 0.065, iron); }); k.bend([[0.13, 0.08, 0.02], [0.2, 0.05, 0.04], [0.24, 0.0, 0.06]], 0.012, { c: PAL.plum }, 5, 4); });
    else if (fit === 'tank') k.at([x + a, H, y + e], () => { for (const u of [-0.08, 0.08]) for (const w of [-0.08, 0.08]) k.tube([[u, 0, w], [u * 0.9, 0.12, w * 0.9]], 0.012, { c: PAL.woodDark }, 4); k.lathe(0, 0, [[0.12, 0.11], [0.125, 0.18], [0.12, 0.3], [0.13, 0.302], [0.02, 0.37], [0, 0.38]], { c: PAL.wood, top: PAL.plumLight, foot: 0.7 }, 12); for (const v of [0.15, 0.25]) k.lathe(0, 0, [[0.128, v], [0.128, v + 0.014]], { c: PAL.plum, foot: 1 }, 12); });
    else if (fit === 'mast') k.at([x + a, H, y + e], () => { k.tube([[0, 0, 0], [0, 0.42, 0]], 0.012, { c: PAL.plum }, 5); for (const [v, w] of [[0.26, 0.1], [0.33, 0.07], [0.39, 0.04]]) k.tube([[-w, v, 0], [w, v, 0]], 0.007, { c: PAL.steel }, 4); k.ball(0, 0.43, 0, 0.016, 0.016, 0.016, { c: PAL.danger, glow: '#ff3b30' }, 6, 4); k.at([0.03, 0.14, 0.03], () => k.lathe(0, 0, [[0, 0], [0.05, 0.01], [0.085, 0.035]], { ...iron, under: true }, 10), [0.7, 0, -0.7]); });
    else if (fit === 'garden') k.at([x + 0.5, H, y + 0.5], () => { for (const [u, w, s] of [[-0.24, -0.2, 1.2], [0.1, -0.24, 1], [-0.2, 0.18, 0.9]]) planter(k, u, w, s, r * 9 + u); });
    else if (fit === 'stack') k.at([x + a, H, y + e], () => { k.block(0, 0, 0, 0.09, 0.16, 0.09, { c: wall, r: 0.01 }); k.block(0, 0.15, 0, 0.115, 0.025, 0.115, { c: trim, r: 0.008 }); k.can(0, 0.17, 0, 0.026, 0.05, { c: PAL.clay }, 7); });
    else if (fit === 'solar') k.at([x + 0.5, H, y + 0.5], () => { for (const u of [-0.2, 0.2]) this.solar(u); });
    else if (fit === 'laundry') k.at([x, H, y], () => this.laundry(x * 5 + y));
    else if (fit === 'deck') k.at([x, H, y], () => { this.stringLights(); this.deckChair(x + y); });
    else if (fit === 'duct') k.at([x, H, y], () => this.duct());
    else if (fit === 'drone') k.at([x + 0.5, H, y + 0.5], () => this.dronePad());
  }
  /** The skyline: one roof in three carries something tall, a relay mast or a cluster of flues. */
  private skyline(x: number, y: number, H: number) {
    const { k } = this, m: Paint = { c: PAL.plumMid, hi: 0.35, foot: 0.75 };
    if (rnd(x, y, 39) < 0.55) k.at([x + 0.8, H, y + 0.2], () => {
      for (const [u, w] of [[-0.07, -0.07], [0.07, -0.07], [0, 0.08]]) k.tube([[u, 0, w], [u * 0.2, 0.62, w * 0.2]], 0.01, m, 4);
      for (let i = 0; i < 4; i++) { const v = 0.08 + i * 0.13, s = 1 - v * 1.25; k.tube([[-0.07 * s, v, -0.07 * s], [0, v + 0.06, 0.08 * s], [0.07 * s, v, -0.07 * s], [-0.07 * s, v, -0.07 * s]], 0.006, { c: PAL.steel }, 3); }
      k.tube([[0, 0.6, 0], [0, 0.86, 0]], 0.009, m, 4); k.ball(0, 0.87, 0, 0.019, 0.019, 0.019, { c: PAL.magenta, glow: PAL.magenta, power: 1.5 }, 6, 4);
      for (const [v, a] of [[0.5, 0.3], [0.6, 2.2]]) k.at([Math.cos(a) * 0.05, v, Math.sin(a) * 0.05], () => k.lathe(0, 0, [[0, -0.02], [0.05, -0.008], [0.075, 0.018], [0.07, 0.02], [0, -0.006]], { c: PAL.cream, foot: 0.85, under: true }, 12), [Math.PI / 2 - 0.2, 0, -a + Math.PI / 2]);
      k.box(-0.05, 0.3, 0.02, 0.05, 0.42, 0.06, { c: '#e9b04a', r: 0.01, hi: 0.4, under: true }); k.box(-0.035, 0.32, 0.058, 0.035, 0.37, 0.064, { c: '#4fc9d8', glow: PAL.cyan, r: 0.003 });
    });
    else k.at([x + 0.78, H, y + 0.2], () => {
      k.block(0, 0, 0, 0.3, 0.07, 0.18, { c: PAL.plumMid, r: 0.012, hi: 0.3 });
      for (const [u, h, r] of [[-0.09, 0.42, 0.034], [0, 0.56, 0.038], [0.09, 0.34, 0.03]]) { k.lathe(u, 0, [[r, 0.06], [r, h], [r * 1.35, h + 0.015], [r * 1.35, h + 0.05], [r, h + 0.055], [r * 0.7, h + 0.03]], { c: PAL.steelLight, top: PAL.ink, foot: 0.7 }, 9); k.lathe(u, 0, [[r * 1.08, h * 0.55], [r * 1.12, h * 0.56], [r * 1.12, h * 0.62], [r * 1.08, h * 0.63]], { c: '#e0662f', foot: 1 }, 9); }
    });
  }
  /** Second café: a takeaway cup as tall as a person, on a plinth, steam and all. */
  private bigCup() {
    const { k } = this; k.lathe(0, 0, [[0.17, 0], [0.17, 0.03], [0.13, 0.045], [0, 0.045]], { c: PAL.woodDark, hi: 0.3 }, 30);
    k.lathe(0, 0, [[0.095, 0.045], [0.135, 0.4], [0.13, 0.41]], { c: PAL.cream, foot: 0.8 }, 30); k.lathe(0, 0, [[0.112, 0.14], [0.118, 0.142], [0.134, 0.29], [0.128, 0.295]], { c: PAL.clay, foot: 0.85 }, 30);
    k.lathe(0, 0, [[0.145, 0.4], [0.148, 0.425], [0.12, 0.435], [0.115, 0.465], [0, 0.465]], { c: PAL.woodDark, hi: 0.35, foot: 0.9 }, 30); k.at([0.088, 0.215, 0.088], () => k.at([0, 0, 0.004], () => icon(k, 'heart', 0, 0, 0.1, PAL.amber, PAL.amber, 0, 0.008)), [-0.1, Math.PI / 4, 0]);
    for (const s of [-1, 1]) k.bend([[s * 0.035, 0.5, 0], [s * 0.07, 0.56, 0], [s * 0.02, 0.62, 0], [s * 0.05, 0.69, 0]], 0.012, { c: '#ffd9a0', glow: PAL.bulb, power: 1.4, foot: 1 }, 8, 5, 0.006, true);
  }
  /** Third café: the house cat, in neon on a scaffold. */
  private catSign() {
    const { k } = this; k.at([0, 0, 0], () => {
      for (const u of [-0.15, 0.15]) { k.tube([[u, 0, 0], [u, 0.52, 0]], 0.012, { c: PAL.woodDark }, 5); k.tube([[u, 0, -0.14], [u, 0.3, 0]], 0.009, { c: PAL.woodDark }, 4); }
      k.box(-0.2, 0.12, -0.02, 0.2, 0.52, 0.02, { c: '#33405a', r: 0.03, hi: 0.3, under: true }); k.at([0, 0.32, 0.03], () => icon(k, 'cat', 0, 0, 0.32, PAL.amber, PAL.magenta, 0, 0.014));
    }, [0, Math.PI / 4, 0]);
  }
  /** Rooftop life, each in the roof's own frame (one cell, y = 0 on the felt). */
  private solar(u: number) {
    const { k } = this; k.at([u, 0.02, 0], () => {
      for (const a of [-0.13, 0.13]) k.tube([[a, -0.02, -0.16], [a, 0.13, -0.16]], 0.01, { c: PAL.steel }, 4);
      k.at([0, 0.075, 0], () => { k.box(-0.17, -0.012, -0.22, 0.17, 0.008, 0.22, { c: PAL.steelLight, r: 0.006, hi: 0.4, under: true }); for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) k.box(-0.157 + i * 0.16, 0.004, -0.205 + j * 0.139, -0.004 + i * 0.16, 0.012, -0.075 + j * 0.139, { c: '#2f5b8f', top: '#3f78b5', gloss: 0.9, r: 0.004, hi: 0.35 }); }, [0.42, 0, 0]);
    });
  }
  private laundry(seed: number) {
    const { k } = this, a: V3 = [0.12, 0.36, 0.78], b: V3 = [0.86, 0.36, 0.3], at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, 0.36 - Math.sin(t * Math.PI) * 0.035, a[2] + (b[2] - a[2]) * t];
    for (const p of [a, b]) { k.can(p[0], 0, p[2], 0.013, 0.38, { c: PAL.woodDark, foot: 0.8 }, 6); k.can(p[0], 0, p[2], 0.04, 0.02, { c: PAL.steel }, 8); }
    k.tube(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.004, { c: PAL.cream }, 3);
    ['#f4e3c8', PAL.clay, PAL.tealLight, '#e3a23a', '#d98aa8'].forEach((c, i) => {
      const t = 0.1 + i * 0.165, p = at(t), q = at(t + 0.13), h = 0.13 + ((i + seed) % 3) * 0.04, m: V3 = [(p[0] + q[0]) / 2 + 0.012, 0, (p[2] + q[2]) / 2 + 0.018], o = { c, sway: 0.35, out: [0.5, 0, 0.8] as V3 };
      k.panel([p[0], p[1] - h, p[2]], [m[0], p[1] - h - 0.006, m[2]], [m[0], p[1], m[2]], p, o, [0.78, 0.92, 1.05, 0.95]); k.panel([m[0], p[1] - h - 0.006, m[2]], [q[0], q[1] - h, q[2]], q, [m[0], p[1], m[2]], o, [0.92, 0.74, 0.9, 1.05]);
    });
  }
  private stringLights() {
    const { k } = this, P: V3[] = [[0.08, 0.3, 0.9], [0.5, 0.235, 0.9], [0.92, 0.3, 0.9], [0.92, 0.235, 0.5], [0.92, 0.3, 0.08]];
    for (const i of [0, 2, 4]) k.can(P[i][0], 0, P[i][2], 0.012, 0.31, { c: PAL.woodDark, foot: 0.8 }, 5);
    for (const [a, m, b] of [[P[0], P[1], P[2]], [P[2], P[3], P[4]]]) {
      k.bend([a, m, b], 0.0045, { c: PAL.plum }, 6, 3);
      for (let i = 1; i < 6; i++) { const t = i / 6, q = 4 * t * (1 - t); k.ball(a[0] + (b[0] - a[0]) * t, 0.3 - q * 0.065 - 0.016, a[2] + (b[2] - a[2]) * t, 0.014, 0.018, 0.014, { c: '#ffd890', glow: PAL.bulb, foot: 1 }, 6, 4); }
    }
  }
  private deckChair(seed: number) {
    const { k } = this, c = [PAL.clay, PAL.teal, '#e3a23a'][seed % 3];
    k.at([0.48, 0, 0.5], () => {
      for (const w of [-0.09, 0.09]) { k.tube([[0.17, 0, w], [-0.17, 0.175, w]], 0.011, { c: PAL.woodLight }, 5); k.tube([[-0.12, 0, w], [0.1, 0.12, w]], 0.011, { c: PAL.wood }, 5); }
      const S: [number, number][] = [[0.15, 0.05], [0.05, 0.055], [-0.06, 0.085], [-0.16, 0.17]];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const [x0, y0] = S[i], [x1, y1] = S[i + 1], z0 = -0.085 + j * 0.0425; k.panel([x0, y0, z0], [x0, y0, z0 + 0.0425], [x1, y1, z0 + 0.0425], [x1, y1, z0], { c: j % 2 ? PAL.cream : c, out: [0.4, 1, 0] }); }
    }, [0, Math.PI / 4, 0]);
    k.block(0.72, 0, 0.66, 0.12, 0.1, 0.12, { c: PAL.wood, r: 0.01 }); cup(k, 0.72, 0.1, 0.66, PAL.tealLight); planter(k, 0.24, 0.26, 1.3, seed * 0.3);
  }
  /** An air duct climbing out of the roof and across it, with a dish beside it. */
  private duct() {
    const { k } = this, m: Paint = { c: PAL.steelLight, r: 0.014, hi: 0.35, foot: 0.72 };
    k.box(0.16, 0, 0.2, 0.36, 0.2, 0.4, m); k.box(0.2, 0.06, 0.4, 0.33, 0.17, 0.86, m); for (const w of [0.5, 0.68]) k.box(0.19, 0.05, w, 0.34, 0.18, w + 0.025, { ...m, c: PAL.steel }); k.box(0.18, 0.2, 0.22, 0.34, 0.215, 0.38, { ...m, c: PAL.plum });
    k.box(0.21, 0.07, 0.855, 0.32, 0.16, 0.87, { c: PAL.ink, r: 0.004 });
    k.can(0.7, 0, 0.42, 0.018, 0.17, { c: PAL.plum }, 6); k.at([0.7, 0.2, 0.42], () => { k.lathe(0, 0, [[0, -0.03], [0.09, -0.012], [0.135, 0.028], [0.128, 0.032], [0.07, 0.002], [0, -0.012]], { c: PAL.cream, hi: 0.1, foot: 0.85, under: true }, 14); k.tube([[0, -0.01, 0], [0, 0.09, 0]], 0.007, { c: PAL.steel }, 4); k.ball(0, 0.095, 0, 0.016, 0.016, 0.016, { c: PAL.magenta, glow: PAL.magenta }, 6, 4); }, [0.75, 0.7, 0]);
  }
  /** A courier drone asleep on its lit pad. */
  private dronePad() {
    const { k } = this; k.lathe(0, 0, [[0.27, 0], [0.27, 0.025], [0.25, 0.035], [0, 0.035]], { c: PAL.plumMid, hi: 0.2 }, 16); k.lathe(0, 0, [[0.235, 0.0355], [0.225, 0.039], [0.205, 0.039], [0.195, 0.0355]], { c: '#5fdcea', top: '#5fdcea', glow: PAL.cyan, foot: 1 }, 20);
    k.box(-0.06, 0.06, -0.05, 0.06, 0.12, 0.05, { c: '#e9b04a', r: 0.02, hi: 0.4, under: true }); k.box(-0.045, 0.035, -0.045, 0.045, 0.06, 0.045, { c: PAL.wood, r: 0.006 }); k.box(0.055, 0.075, -0.025, 0.066, 0.1, 0.025, { c: PAL.cyan, glow: PAL.cyan, r: 0.004 });
    for (const a of [-1, 1]) for (const b of [-1, 1]) { k.tube([[a * 0.04, 0.1, b * 0.035], [a * 0.13, 0.115, b * 0.12]], 0.009, { c: PAL.plum }, 4); k.lathe(a * 0.13, b * 0.12, [[0.012, 0.1], [0.012, 0.13], [0.06, 0.132], [0.06, 0.137], [0, 0.139]], { c: PAL.steelLight, foot: 0.8 }, 10); }
  }
  /** The café's hologram: a cup of light over a small projector, big enough to find the place from two streets away. */
  private holo(east: boolean) {
    const { k } = this; k.at([east ? 0.12 : 0, 0, east ? 0 : 0.12], () => {
      k.lathe(0, 0, [[0.13, 0], [0.13, 0.03], [0.09, 0.055], [0.09, 0.07], [0, 0.07]], { c: PAL.plumMid, hi: 0.3, foot: 0.75 }, 12); k.lathe(0, 0, [[0.075, 0.071], [0.07, 0.076], [0.05, 0.076], [0.045, 0.071]], { c: '#5fdcea', top: '#5fdcea', glow: PAL.cyan, foot: 1 }, 14);
      k.at([0, 0.4, 0], () => { icon(k, 'cup', 0, 0, 0.5, PAL.cyan, PAL.magenta, 0, 0.02); for (let i = 0; i < 3; i++) k.tube([[-0.13 + i * 0.012, -0.115 + i * 0.05, 0], [0.09 + i * 0.012, -0.115 + i * 0.05, 0]], 0.006, { c: '#8feaf2', glow: '#1c8ea0', foot: 1 }, 3); }, [0, Math.PI / 4, 0]);
    });
  }
  /** Other shops: the café's joinery in their own colour, so a street of shops reads as one hand. */
  private shopWall(b: Bld, f: 0 | 1, H: number, door: boolean) { this.front(b, f, H, door, blend(b.stripe, PAL.plum, 0.35), b.stripe); }
  private cafeWall(b: Bld, f: 0 | 1, H: number, door: boolean) {
    const { k } = this; const [own, joinery, awning] = this.paint(b); this.front(b, f, H, door, joinery, awning);
    // Bricks showing through the plaster, laid in little groups.
    for (const [u, v] of door ? [] : [[0.06, 0.09], [0.13, 0.115], [0.08, 0.14], [0.86, 0.5], [0.8, 0.525], [0.87, 0.55]]) k.box(u, v, -0.005, u + 0.062, v + 0.02, 0.008, { c: blend(own, v * 97 % 2 < 1 ? PAL.cream : PAL.clayDark, 0.25), r: 0.004 });
  }
  private front(b: Bld, f: 0 | 1, H: number, door: boolean, joinery: string, stripe: string) {
    const { k } = this, cafe = this.isCafe(b), s = Math.min(1.12, H / 0.655), J: Paint = { c: joinery, r: 0.012, hi: 0.32, foot: 0.7 }, warm: Paint = { c: '#ffc98a', glow: PAL.room, gloss: 0.5 }, solid = k.cell;
    // Everything lit on this front follows the place's hours (glow.ts).
    const place = b.place, m0 = k.mark, tagged = () => { if (place) { const c = glowCode(place, { front: true }); k.tag(m0, (_x, _y, _z, on) => on || c); } };
    k.at([0, 0, 0], () => {
      if (!door) {
        if (place) this.shutters(place, 0.14, 0.86, 0.17, 0.49, 0.058);
        // Side of the shop: one long window onto the room, a flower box, and the works of the place on the wall.
        const w0 = 0.14, w1 = 0.86;
        k.box(w0 - 0.04, 0.13, -0.01, w1 + 0.04, 0.53, 0.024, J); this.room(w0, w1, 0.17, 0.49, warm, cafe, 0.026);
        for (const u of [w0, (w0 + w1) / 2, w1]) k.box(u - 0.012, 0.16, 0.012, u + 0.012, 0.5, 0.056, J); k.box(w0, 0.405, 0.012, w1, 0.42, 0.05, J);
        k.box(w0 - 0.06, 0.105, 0, w1 + 0.06, 0.14, 0.06, { ...J, under: true });
        for (let i = 0; i < 9; i++) { k.ball(w0 + 0.03 + i * 0.083, 0.155 + (i % 3) * 0.01, 0.062, 0.05, 0.035, 0.036, { c: [PAL.leaf, PAL.leafLight, PAL.leafDark][(i + b.x) % 3], sway: 0.15 }, 6, 4); if (i % 2) k.ball(w0 + 0.03 + i * 0.083, 0.187, 0.08, 0.015, 0.015, 0.015, { c: ['#f29bb8', PAL.amber, PAL.cream][i % 3] }, 5, 3); }
        return;
      }
      if (place) { for (const [a, e] of [[0.075, 0.3], [0.71, 0.925]]) this.shutters(place, a, e, 0.142, 0.54, 0.05); this.shutters(place, 0.385, 0.625, 0.03, 0.53, 0.034); }
      // Timber shopfront: stall riser, pilasters, fascia; a deep door between two windows full of light.
      k.box(0.02, 0, -0.01, 0.98, 0.13, 0.03, { ...J, foot: 0.6 }); for (const u of [0.02, 0.3, 0.655, 0.925]) k.box(u, 0, -0.01, u + 0.055, 0.57, 0.045, J);
      for (const [a, e] of [[0.075, 0.3], [0.71, 0.925]]) { k.box(a + 0.03, 0.03, 0.02, e - 0.03, 0.1, 0.038, { ...J, c: blend(joinery, '#ffffff', 0.12) }); this.room(a, e, 0.135, 0.54, warm, cafe); k.box(a, 0.125, 0, e, 0.142, 0.055, J); k.box(a, 0.44, 0.01, e, 0.453, 0.034, J); }
      k.panel([0.355, 0.02, 0.012], [0.655, 0.02, 0.012], [0.655, 0.56, 0.012], [0.355, 0.56, 0.012], { c: PAL.ink });
      // Every door you can use is the same clay red in a lit amber frame, with a lamp over it and light on the step.
      k.box(0.385, 0.015, 0.0, 0.625, 0.53, 0.024, { ...J, c: PAL.clay, hi: 0.4 }); k.panel([0.42, 0.17, 0.027], [0.59, 0.17, 0.027], [0.59, 0.5, 0.027], [0.42, 0.5, 0.027], warm, [0.85, 0.85, 1.1, 1.1]);
      k.tube([[0.368, 0.02, 0.034], [0.368, 0.552, 0.034], [0.642, 0.552, 0.034], [0.642, 0.02, 0.034]], 0.0125, { c: '#ffbe55', glow: PAL.amber, foot: 1 }, 5);
      k.panel([0.36, 0.0235, 0.115], [0.65, 0.0235, 0.115], [0.65, 0.0235, 0.02], [0.36, 0.0235, 0.02], { c: '#ffd9a0', glow: '#d98a2e', out: [0, 1, 0] });
      k.tube([[0.41, 0.14, 0.035], [0.41, 0.26, 0.035]], 0.009, { c: PAL.amber, gloss: 1 }, 5); k.box(0.47, 0.27, 0.027, 0.54, 0.31, 0.033, { c: PAL.cream, r: 0.003 }); k.box(0.345, 0, 0.0, 0.665, 0.022, 0.125, { c: PAL.steelLight, r: 0.008 });
      k.box(0.0, 0.56, -0.01, 1.0, 0.6, 0.05, { ...J, foot: 0.9 }); k.box(0.0, 0.59, -0.01, 1.0, 0.617, 0.075, { ...J, under: true }); k.box(0.05, 0.572, 0.045, 0.95, 0.58, 0.056, { c: PAL.cream, glow: PAL.bulb, r: 0.002 });
      // Awning: scalloped stripes on a shallow slope, so the door still shows from the game's camera.
      const n = 8, q0 = 0.598, q1 = 0.535, d = 0.155;
      for (let i = 0; i < n; i++) {
        if (i === 3 || i === 4) continue; // open over the door
        const a = 0.01 + (i * 0.98) / n, e = 0.01 + ((i + 1) * 0.98) / n, m = (a + e) / 2, c = i % 2 ? PAL.cream : stripe, p: Paint = { c, glow: blend(c, '#000000', 0.86) };
        k.panel([a, q1, d], [e, q1, d], [e, q0, 0.045], [a, q0, 0.045], { ...p, out: [0, 1, 0.4] }, [0.94, 0.94, 1.06, 1.06]);
        k.panel([a, q1 - 0.024, d], [m, q1 - 0.043, d], [m, q1, d], [a, q1, d], { ...p, out: [0, 0, 1] }, [0.8, 0.8, 0.95, 0.95]); k.panel([m, q1 - 0.043, d], [e, q1 - 0.024, d], [e, q1, d], [m, q1, d], { ...p, out: [0, 0, 1] }, [0.8, 0.8, 0.95, 0.95]);
      }
      for (const [u, o] of [[0.01, -1], [0.3775, 1], [0.6225, -1], [0.99, 1]]) k.panel([u, q1 - 0.024, d], [u, q1, d], [u, q0, 0.045], [u, q1 - 0.02, 0.045], { c: stripe, out: [o, 0, 0] });
      for (const [a, e] of [[0.005, 0.3775], [0.6225, 0.995]]) k.tube([[a, q1, d], [e, q1, d]], 0.007, { c: PAL.plum }, 4);
      if (cafe) {
        // The sign you find the place by: a cup in neon on a round board over the door, bulbs along the fascia.
        k.at([0.505, 0.74, 0.075], () => { k.at([0, 0, 0], () => k.lathe(0, 0, [[0.19, -0.03], [0.19, 0.0], [0.178, 0.012], [0, 0.012]], { c: PAL.ink, top: PAL.ink, foot: 1 }, 32), [Math.PI / 2, 0, 0]); k.tube(Array.from({ length: 17 }, (_, i) => [Math.cos((i / 16) * 6.2832) * 0.175, Math.sin((i / 16) * 6.2832) * 0.175, 0.016] as V3), 0.008, { c: PAL.magenta, glow: PAL.magenta, foot: 1 }, 4); k.at([0.02, -0.015, 0.024], () => icon(k, ['cup', 'heart', 'cat'][(this.cafe.get(`${b.x},${b.y}`) ?? 0) % 3], 0, 0, 0.25, PAL.amber, PAL.cyan, 0, 0.012)); });
        for (let i = 0; i < 8; i++) if (i < 2 || i > 5) k.ball(0.08 + i * 0.12, 0.632, 0.05, 0.015, 0.018, 0.015, { c: PAL.bulb, glow: PAL.bulb, foot: 1 }, 6, 4);
      } else if (place === 'boutique') {
        // A hanger in neon: the shop with something to wear.
        k.at([0.505, 0.72, 0.075], () => { k.box(-0.2, -0.13, -0.03, 0.2, 0.14, 0.006, { c: PAL.ink, r: 0.02, hi: 0.3, foot: 1 }); k.tube([[-0.18, -0.11, 0.012], [0.18, -0.11, 0.012], [0.18, 0.12, 0.012], [-0.18, 0.12, 0.012], [-0.18, -0.11, 0.012]], 0.007, { c: PAL.amber, glow: PAL.amber, foot: 1 }, 4); k.at([0, 0.01, 0.018], () => icon(k, 'hanger', 0, 0, 0.23, PAL.magenta, PAL.cyan, 0, 0.011)); });
      }
    }, [0, 0, 0], [1, s, 1]);
    if (door) {
      // Things standing on the pavement don't sink with the wall.
      k.cell = [-1, -1, 0]; planter(k, 0.1, 0.09, 0.95, b.x * 0.37); planter(k, 0.93, 0.1, 0.8, b.y * 0.61);
      if (cafe) { // Chalkboard with today's special.
        k.at([0.76, 0, 0.14], () => { for (const t of [-1, 1]) k.at([0, 0, t * 0.035], () => { k.box(-0.07, 0.01, -0.006, 0.07, 0.2, 0.006, { c: PAL.wood, r: 0.004 }); k.box(-0.056, 0.035, -0.008, 0.056, 0.185, 0.008, { c: '#2e3340', r: 0.002 }); if (t > 0) { for (const [v, w] of [[0.16, 0.035], [0.08, 0.04], [0.06, 0.028]]) k.tube([[-w, v, 0.01], [w, v, 0.01]], 0.0045, { c: PAL.cream }, 4); k.at([0, 0.12, 0.01], () => icon(k, 'cup', 0, 0, 0.05, PAL.amber, PAL.cream, 0, 0.004)); } }, [-t * 0.17, 0, 0]); }, [0, 0.25, 0]);
      }
      k.cell = solid;
    }
    tagged();
    // The wet street mirrors only fronts that are lit at night.
    if (place && stateAt(place, 23) === 'closed') return;
    const m: V3 = f ? [b.x + 1, 0, b.y + 0.5] : [b.x + 0.5, 0, b.y + 1]; this.wins.push({ x: m[0], z: m[2], h: 0.3, c: '#ffc070' }, { x: m[0], z: m[2], h: 0.2, c: '#ffc070' });
  }
  /** Rolled down while the place is closed. */
  private shutters(place: PlaceKind, a: number, e: number, v0: number, v1: number, z: number) {
    const { k } = this, shut = glowCode(place, { mode: 'closed' }), n = Math.round((v1 - v0) / 0.045);
    for (let i = 0; i < n; i++) { const v = v0 + ((v1 - v0) * i) / n; k.box(a, v + 0.003, z - 0.012, e, v + (v1 - v0) / n, z + (i % 2 ? 0.002 : 0), { c: i % 2 ? PAL.steel : blend(PAL.steel, PAL.plum, 0.25), on: shut, r: 0.004, foot: 0.9 }); }
  }
  /** A lit room seen through a shop window: gradient light, a shelf of goods, a pendant lamp. */
  private room(a: number, e: number, v0: number, v1: number, warm: Paint, cafe: boolean, z = 0.016) {
    const { k } = this, w = e - a; k.panel([a, v0, z], [e, v0, z], [e, v1, z], [a, v1, z], warm, [0.62, 0.62, 1.02, 1.02]);
    // A streak of sky on the glass.
    const g0 = a + w * 0.62, hh = v1 - v0; k.panel([g0, v0 + hh * 0.42, z + 0.002], [g0 + 0.035, v0 + hh * 0.42, z + 0.002], [g0 + 0.035 + hh * 0.3, v1 - 0.01, z + 0.002], [g0 + hh * 0.3, v1 - 0.01, z + 0.002], { c: '#fff4de', glow: blend(PAL.room, '#ffffff', 0.12), gloss: 0.9 });
    const dim = (c: string): Paint => ({ c, glow: blend(c, '#000000', 0.55), r: 0.004, foot: 0.9 }), sh = v0 + (v1 - v0) * 0.34; k.box(a, sh, z, e, sh + 0.01, z + 0.012, dim(PAL.woodDark));
    // Someone at the window table, in the lamplight.
    if (w > 0.4) for (const u of [a + w * 0.3]) { const sil: Paint = { c: '#b3683f', glow: blend(PAL.room, '#000000', 0.62), foot: 1, hi: 0 }; k.ball(u, v0 + 0.03, z + 0.002, 0.05, 0.062, 0.007, sil, 12, 6); k.ball(u + 0.004, v0 + 0.108, z + 0.003, 0.03, 0.033, 0.007, sil, 12, 6); }
    // Glow pooling from the floor up: the lower half of the room is deeper amber.
    k.panel([a, v0, z + 0.001], [e, v0, z + 0.001], [e, v0 + (v1 - v0) * 0.3, z + 0.001], [a, v0 + (v1 - v0) * 0.3, z + 0.001], { c: '#e8974a', glow: blend(PAL.room, '#000000', 0.3), gloss: 0.4 }, [0.75, 0.75, 1, 1]);
    const n = Math.floor(w / 0.062); for (let i = 0; i < n; i++) { const u = a + 0.035 + i * 0.062 + ((i * 5) % 3) * 0.005, c = [PAL.clay, PAL.cream, PAL.wood, PAL.teal, '#d98aa8'][(i * 3 + n) % 5]; if (i % 4 === 3) continue; if (cafe && i % 2) k.ball(u, sh + 0.028, z + 0.006, 0.026, 0.02, 0.007, dim(PAL.woodLight), 8, 5); else k.box(u - 0.018, sh + 0.01, z, u + 0.018, sh + 0.044 + (i % 3) * 0.016, z + 0.01, dim(c)); }
    for (const u of w > 0.4 ? [a + w * 0.25, a + w * 0.75] : [a + w * 0.5]) { k.tube([[u, v1, z + 0.004], [u, v1 - 0.045, z + 0.004]], 0.003, { c: PAL.plum }, 3); k.panel([u - 0.038, v1 - 0.075, z + 0.006], [u + 0.038, v1 - 0.075, z + 0.006], [u + 0.012, v1 - 0.042, z + 0.006], [u - 0.012, v1 - 0.042, z + 0.006], { c: PAL.clay }); k.panel([u - 0.03, v1 - 0.086, z + 0.006], [u + 0.03, v1 - 0.086, z + 0.006], [u + 0.034, v1 - 0.075, z + 0.006], [u - 0.034, v1 - 0.075, z + 0.006], { c: '#fff3d8', glow: '#fff0cc' }); }
  }

  /** Curled up grey on a red cushion: head, ears and tail stand clear of the body, so it reads as a cat at play size. */
  private cat([x, z]: [number, number]) {
    const { k } = this, lit: Lit = (c, q = 0.5, o = {}) => ({ c, glow: blend(blend(c, PAL.room, 0.35), '#000000', q), r: 0.008, hi: 0.22, foot: 0.78, ...o }), fur = lit('#8b8f9c'), dark = lit('#5f6472'), pale = lit('#dcdfe6');
    k.at([x, 0.012, z], () => {
      k.box(-0.095, 0, -0.085, 0.095, 0.036, 0.085, lit(PAL.clay, 0.58, { r: 0.018, hi: 0.3 }));
      k.ball(-0.018, 0.074, -0.012, 0.062, 0.04, 0.05, fur, 12, 8); for (const u of [-0.045, -0.015]) k.box(u, 0.098, -0.04, u + 0.012, 0.116, 0.02, dark);
      k.ball(0.058, 0.086, 0.03, 0.034, 0.031, 0.032, fur, 11, 8); k.ball(0.078, 0.076, 0.05, 0.014, 0.011, 0.012, pale, 7, 5);
      for (const [u, w] of [[0.038, 0.05], [0.078, 0.012]]) k.lathe(u, w, [[0.017, 0.106], [0, 0.148]], dark, 5);
      k.bend([[-0.076, 0.055, -0.02], [-0.1, 0.055, 0.03], [-0.06, 0.055, 0.078], [0.0, 0.055, 0.088]], 0.014, dark, 8, 6, 0.012, true);
    });
  }
  /** Every room with its roof off: a cutaway, tall at the back and knee-high in front, so you always see in. */
  *interior(): Steps {
    const { k } = this, lit: Lit = (c, q = 0.62, o = {}) => ({ c, glow: blend(blend(c, PAL.room, 0.35), '#000000', q), r: 0.008, hi: 0.22, foot: 0.78, ...o });
    for (const r of this.town.rooms) {
      yield;
      // Not there while the roof over it is on its way down, or lies low (render3d VERT_FAC).
      k.cell = this.cellOf(r, -1);
      const m0 = k.mark;
      k.at([r.x, 0, r.y], () => {
        const door = r.tm === 'd', kind = (r.room in ROOMS ? r.room : 'i') as Room, look = ROOMS[kind], own = themeOf(r.kind, this.cafe.get(`${r.x},${r.y}`) ?? 0), wallIn = own?.wall ?? look.wall, hi = 0.38, e = 0.05, low = 0.1, top = own?.top ?? look.top;
        // Boards underfoot, laid across the room.
        if (look.tiles) for (let i = 0; i < 25; i++) { const u = (i % 5) / 5, w = Math.floor(i / 5) / 5; k.box(u + 0.002, 0.001, w + 0.002, u + 0.198, 0.008, w + 0.198, { ...lit(blend(look.floor[(i % 5 + Math.floor(i / 5)) % 2], look.floor[0], 0.35 + 0.2 * rnd(r.x, r.y, 60 + i)), 0.64), r: 0.002, hi: 0.1 }); }
        else for (let i = 0; i < 7; i++) k.box(0.0, 0.001, i / 7, 1, 0.008, (i + 1) / 7, { ...lit(blend(kind === 'c' ? PAL.wood : blend(look.floor[0], look.floor[1], 0.3), i % 2 ? look.floor[0] : look.floor[1], 0.12 + 0.1 * rnd(r.x, r.y, 60 + i)), 0.66), r: 0.003, hi: 0.12 });
        const wl = (x0: number, z0: number, x1: number, z1: number, h: number) => { k.box(x0, 0, z0, x1, h, z1, lit(wallIn, 0.62, { top })); };
        if (!(r.open & 1)) wl(0, 0, 1, e, hi); if (!(r.open & 8)) wl(0, 0, e, 1, hi); if (!(r.open & 4)) wl(0, 1 - e, 1, 1, low); if (!(r.open & 2)) wl(1 - e, 0, 1, 1, low);
        // The front area is furnished with its room, as one plan (fronts.ts).
        if (door) return;
        const f = doorFacing(this.town.rows, r.x, r.y) ?? [1, 0];
        // Beside the restroom door the back wall stands taller, so the door is a full one.
        if (PLACES[r.kind]?.pieces.includes('restroom') && !(r.open & 1)) k.box(0.62, 0, 0, 0.96, 0.55, e, lit(wallIn, 0.62, { top }));
        const cafe = this.cafe.get(`${r.x},${r.y}`) ?? 0;
        if (kind !== 'c') k.box(e, 0, e, 1 - e, 0.05, e + 0.012, lit(top));
        fitOut(k, r, kind, f, cafe, lit, (mode, draw) => { const q = k.mark; draw(); const on = glowCode(r.kind, { mode }); k.tag(q, () => on); });
        if (kind !== 'c') return;
        // The cat of the café with the cat on its sign, asleep on a cushion by the window seat.
        if (isCafeKind(r.kind) && cafe % 3 === 2) this.cat(turn(1.5, 0.15, f));
      });
      // The furniture of a piece glows with it, the rest with the place.
      if (r.kind) { const codes = [0, 1, 2, 3].map((piece) => glowCode(r.kind, { piece })), door = r.tm === 'd', f = doorFacing(this.town.rows, r.x, r.y) ?? [1, 0]; k.tag(m0, (x, y, z, on) => on || codes[door ? 0 : pieceAt(r.kind, f, x - r.x, y, z - r.y)]); }
    }
  }

  /** The rooms of the hunters' HQ, all on one floor. */
  *hqRooms(): Steps { const { k } = this; for (const r of this.town.hq ?? []) { yield; k.cell = [-1, -1, 0]; k.at([r.x, 0, r.y], () => hqRoom(k, r.c, r.sides, r.mid)); } }
  /** The camera tapes on their shelf, for a small mesh of their own: gone once you took them. */
  tapes(g: GeoSink): boolean { const a = this.town.hq?.find((r) => r.c === 'a'); if (a) this.moving(g, a.x, a.y, hqTapes); return !!a; }

  /** What the whole district stands on: a chunky wooden tray with a brass line round it, like any good model town. */
  private base() {
    const { k } = this, { CW, CH } = this.sc, w = 0.5, g = 0.012, wood = blend(PAL.woodDark, PAL.plumMid, 0.35), f: Paint = { c: wood, top: PAL.wood, r: 0.04, hi: 0.3, foot: 0.72 }, l: Paint = { c: PAL.amber, glow: '#6a4312', r: 0.006, foot: 1 }, brass: Paint = { c: '#c99a45', r: 0.012, hi: 0.5, foot: 0.8 };
    k.box(-w, -0.9, CH + g, CW + w, 0.06, CH + w, f); k.box(CW + g, -0.9, -w, CW + w, 0.06, CH + w, f); k.box(-w, -0.9, -w, CW + w, 0.06, -g, f); k.box(-w, -0.9, -w, -g, 0.06, CH + w, f);
    k.box(-w, -0.2, CH + w - 0.01, CW + w, -0.15, CH + w + 0.012, l); k.box(CW + w - 0.01, -0.2, -w, CW + w + 0.012, -0.15, CH + w, l);
    // Brass corners, a joint every few cells, and a drawer pull on each side you see.
    k.box(CW + w - 0.5, -0.62, CH + w - 0.02, CW + w + 0.02, 0.07, CH + w + 0.02, brass); k.box(CW + w - 0.02, -0.62, CH + w - 0.5, CW + w + 0.02, 0.07, CH + w + 0.02, brass);
    const joint: Paint = { c: PAL.plum, foot: 1 }; for (let x = 5; x < CW; x += 6) k.box(x - 0.012, -0.9, CH + w - 0.005, x + 0.012, 0.062, CH + w + 0.004, joint); for (let y = 5; y < CH; y += 6) k.box(CW + w - 0.005, -0.9, y - 0.012, CW + w + 0.004, 0.062, y + 0.012, joint);
    for (let x = 8; x < CW; x += 12) { k.box(x - 0.3, -0.52, CH + w, x + 0.3, -0.36, CH + w + 0.02, brass); k.bend([[x - 0.2, -0.42, CH + w + 0.02], [x - 0.18, -0.5, CH + w + 0.12], [x + 0.18, -0.5, CH + w + 0.12], [x + 0.2, -0.42, CH + w + 0.02]], 0.03, brass, 8, 6); }
    for (let y = 8; y < CH; y += 12) { k.box(CW + w, -0.52, y - 0.3, CW + w + 0.02, -0.36, y + 0.3, brass); k.bend([[CW + w + 0.02, -0.42, y - 0.2], [CW + w + 0.12, -0.5, y - 0.18], [CW + w + 0.12, -0.5, y + 0.18], [CW + w + 0.02, -0.42, y + 0.2]], 0.03, brass, 8, 6); }
  }
  *street(): Steps {
    const { k } = this; k.cell = [-1, -1, 0];
    this.base();
    for (const p of this.town.props) { yield; k.at([p.x, 0, p.y], () => {
      if (p.kind === 'B') bench(k, p.x, p.y); else if (p.kind === 'T') { booth(k, p.x, p.y); this.boothAt.push({ x: p.x, y: p.y }); } else if (p.kind === 'K') clothesBin(k, p.x, p.y); else if (p.kind === 'C') { this.thin.cell = [-2.29 - p.x, -2.29 - p.y, 0]; const l = this.sc.lamps.find((q) => Math.hypot(q.x - p.x - 0.3, q.y - p.y - 0.3) < 0.42); this.thin.at([p.x, 0, p.y], () => terrace(this.thin, k, p.x, p.y, !!l)); } else if (p.kind === 'F') fountain(k); else if (p.kind === 'V') parcels(k, p.x, p.y); else if (p.kind === 'W') crates(k, p.x, p.y);
      else { dumpster(k, p.x, p.y); this.binAt.push({ x: p.x, y: p.y }); }
    }); }
    for (const l of this.sc.lamps) this.thin.cell = [-2 - l.x, -2 - l.y, 0], this.thin.at([l.x, 0, l.y], () => lamp(this.thin, 0.55 / 0.61237, hash(l.x * 8, l.y * 8, 3), this.inWay(l.x, l.y)));
    if (this.town.bay) k.at([this.town.bay.x, 0, this.town.bay.y], () => hqBay(k));
    yield* this.grow();
    // Kerbstones: a run of separate, slightly uneven stones along every street.
    for (const q of this.town.kerbs) { yield; k.at([q.x + 0.5, 0, q.y + 0.5], () => {
      const n = Math.max(2, Math.round((q.to - q.from) * 3)), w = (q.to - q.from) / n;
      for (let i = 0; i < n; i++) { const t = rnd(q.x * 4 + i, q.y * 4 + q.side, 70); k.box(q.from + i * w + 0.004, 0, 0.315, q.from + (i + 1) * w - 0.004, 0.02 + t * 0.006, 0.36, { c: blend(PAL.kerb, PAL.plumLight, 0.1 + t * 0.35), r: 0.007, hi: 0.4, foot: 0.7 }); }
    }, [0, [Math.PI, Math.PI / 2, 0, -Math.PI / 2][q.side], 0]); }
    for (const c of this.town.corners) k.block(c.x, 0, c.y, 0.17, 0.021, 0.17, { c: PAL.kerb, top: blend(PAL.paver, PAL.kerb, 0.4), r: 0.008, hi: 0.4, foot: 0.7 });
  }
  /** One piece that moves on its own, added whole to `g`; says where it starts. Its place is read off `g` itself, because `into`
   *  renumbers the vertices. */
  private moving(g: GeoSink, x: number, y: number, draw: (k: Clay) => void): number {
    const k = new Clay(), v0 = g.pos.length / 3;
    k.edge = this.k.edge; k.cell = [-1, -1, 0]; k.at([x, 0, y], () => draw(k)); k.into(g, true);
    return v0;
  }
  /** The dumpsters' lids, for a small mesh of their own: the one you peek out of lifts. Per dumpster, its vertices in `g`. */
  lids(g: GeoSink): { x: number; y: number; v0: number; n: number }[] {
    return this.binAt.map(({ x, y }) => { const v0 = this.moving(g, x, y, (k) => dumpsterLid(k, x, y)); return { x, y, v0, n: g.pos.length / 3 - v0 }; });
  }
  /** The phone booths' doors and receivers, for a small mesh of their own: the booth you use opens. Both sides of a door, since it
   *  swings. Per booth, where its door and its receiver start in `g`, and where they end. */
  booths(g: GeoSink): { x: number; y: number; door: number; hook: number; end: number }[] {
    const put = (x: number, y: number, draw: (k: Clay) => void) => this.moving(g, x, y, draw);
    return this.boothAt.map(({ x, y }) => ({ x, y, door: put(x, y, (k) => boothDoor(k, x, y)), hook: put(x, y, boothReceiver), end: g.pos.length / 3 }));
  }
  /** What the cells grow and hold (props.ts places all of it): parks, hedges, fences, gates, tubs, the metro, wall junk. */
  private *grow(): Steps {
    const { k, thin } = this, { rows, kind } = this.town, { leaves } = this.q;
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
      yield;
      const t = rows[y][x], h = (i: number) => hash(x, y, 300 + i), leaf = pickOf(leaves, kind, x, y, 3);
      k.at([x, 0, y], () => {
        if (t === 'P') {
          const c = parkClutter(x, y); if (c.rock) rock(k, c.rock.u, c.rock.w, c.rock.r, h(4)); if (c.bush) bush(k, c.bush.u, c.bush.w, c.bush.r, h(9), leaf); if (h(10) < 0.4) flowers(k, x, y);
          for (const q of treesAt(x, y)) { thin.cell = [-2 - x - q.u, -2 - y - q.w, 0]; thin.at([x + q.u, 0, y + q.w], () => tree(thin, q.seed, q.seed < 0.35 ? leaves[0] : leaf)); }
        } else if (t === 'f') { const hd = isHedge(rows, x, y); for (const [a, b, c, e] of fenceLinks(rows, x, y)) if (hd) hedge(k, a, b, c, e, FENCE_HALF.hedge, h(0), leaf); else picket(k, a, b, c, e, h(0)); }
        else if (t === 'd' && !this.town.rooms.some((r) => r.x === x && r.y === y)) gate(k, gateRunsNS(rows, x, y), h(0), leaf);
        else if (t === 'H' || t === 'O') PLANTERS[t]!.forEach(([u, w], i) => tub(k, u, w, (h(0) + i * 0.37) % 1, leaf));
        else if (t === 'S') metro(k); else if (t === 'N') board(k, x, y);
        if (junkCell(rows, x, y)) for (const side of [0, 1] as const) { const j = wallJunk(rows, x, y, side); if (j) k.at([0, 0, 0], () => k.at([j.u, 0, 0], () => junk(k, j.kind, x, y)), [0, side ? -Math.PI / 2 : 0, 0], side ? [1, 1, -1] : 1); }
      });
    }
  }
  /** Everything the look has no model for yet keeps its shape but gets the shared soft edge. */
  leftovers(boxes: readonly RecBox[]) {
    const { k } = this; k.cell = [-1, -1, 0];
    for (const b of boxes) {
      const e = (b.o ?? 0) * 0.0015, big = Math.min(b.x1 - b.x0, b.y1 - b.y0, b.h * SH);
      k.box(b.x0 - e, b.b * SH, b.y0 - e, b.x1 + e, (b.b + b.h) * SH + e * 0.5, b.y1 + e, { c: b.glow ? b.left : blend(b.left, '#a58fa0', 0.18), top: b.glow ? b.top : blend(b.top, '#a58fa0', 0.12), glow: b.glow, r: Math.min(0.02, big * 0.25), hi: 0.2, foot: b.b < 0.05 && b.h > 0.12 ? 0.74 : 0.95 });
    }
  }
  /** Does a lamp stand right in front of a hiding place (dumpster, phone booth, clothes bin)? Then it goes without its extras. */
  private inWay(x: number, y: number) { const cx = Math.floor(x), cy = Math.floor(y); return [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([dx, dy]) => this.town.props.some((p) => p.x === cx + dx && p.y === cy + dy && p.kind !== 'B' && p.kind !== 'C')); }
  /** Party bulbs along a cable, with a pennant between: a wire over a square is something put up for it, and shows where you can ride.
   *  Only towards its ends: over the middle of a street the bare line is enough, and nothing pulls the eye off the people below. */
  bunting(at: (t: number) => { x: number; y: number; z: number }, len: number) {
    const k = this.thin, n = Math.max(3, Math.round(len / 0.42)), C = [PAL.clay, PAL.tealLight, PAL.amber, PAL.cream]; k.cell = [-1, -1, 0];
    for (let i = 1; i < n * 2; i++) { if (Math.abs(i / n - 1) < 0.34) continue; const p = at(i / (n * 2)), q = at((i + 0.5) / (n * 2)); if (i % 2) k.ball(p.x, p.y - 0.026, p.z, 0.017, 0.022, 0.017, { c: '#ffe3ae', glow: PAL.bulb, foot: 1 }, 6, 4); else { const dx = (q.x - p.x) * 0.5, dz = (q.z - p.z) * 0.5, m = Math.hypot(dx, dz) || 1, a = 0.034 / m, o: V3 = [Math.abs(dz) + 0.01, 0, Math.abs(dx) + 0.01]; k.panel([p.x - dx * a, p.y, p.z - dz * a], [p.x + dx * a, p.y, p.z + dz * a], [p.x + dx * a * 0.1, p.y - 0.075, p.z + dz * a * 0.1], [p.x - dx * a * 0.1, p.y - 0.075, p.z - dz * a * 0.1], { c: C[(i >> 1) % 4], out: o, sway: 0.4 }, [1.05, 1.05, 0.9, 0.9]); } }
  }
  /** A cable's mast: tapered, footed, with ceramic insulators and a marker light, so the ride reads as city plumbing. */
  mast(x: number, y0: number, z: number, y1: number, on: { x: number; y: number } | null) {
    const k = on ? this.k : this.thin; if (on) { k.cell = this.cellOf(on, 3); k.can(x, 0, z, 0.012, y1, { c: PAL.plumLight, foot: 0.7 }, 7, 0.009); k.ball(x, y1 + 0.012, z, 0.017, 0.017, 0.017, { c: PAL.bulb, glow: PAL.bulb }, 6, 4); }
    k.cell = on ? this.cellOf(on, 1) : [-2 - x, -2 - z, 0];
    k.at([x, 0, z], () => cableMast(k, y0, y1));
  }
  /** Rooftop billboards (dressing.ts places them): a framed board on braced legs, an icon between rows of tube. */
  billboards() {
    const { k } = this;
    for (const p of this.pieces) {
      if (p.kind !== 'billboard' || !p.glow) continue;
      const [x, y] = p.cell, h = this.st(x, y) * SH, on = p.on ?? 0; k.cell = this.cellOf({ x, y }, 1);
      k.at([x + 0.44, h, y + 0.58], () => {
        for (const u of [-0.22, 0.22]) { k.tube([[u, 0, 0], [u, 0.2, 0]], 0.014, { c: PAL.steel }, 5); k.tube([[u, 0, -0.16], [u, 0.18, -0.02]], 0.01, { c: PAL.steel }, 4); }
        k.box(-0.31, 0.12, -0.03, 0.31, 0.4, 0.03, { c: PAL.ink, r: 0.02, hi: 0.3, under: true }); signFace(k, p.glow!, on, x * 5 + y, this.q.signs);
      });
    }
  }
}
