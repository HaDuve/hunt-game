// The crew's hideout as a set in the world renderer (decision 159, #58): a server room with racks, a table of four sticks,
// the corp trace on a big screen and a door, built from boxes in cell units around the spot just inside the door. The
// renderer shows it (and the crew, as ordinary figures) instead of the district for the first shots, then lets it sink into
// the street so the camera walks out with no cut. Geometry is plain arrays so tests can read it without a GL context.
import * as THREE from 'three';
import { NEON } from './neon';
import { DoorSide, ERASED, HIDEOUT_SEATS, HIDEOUT_TABLE, LIST_ROWS } from './story';
import { t } from './i18n';
import { dollhouse } from './dollhouse/look';
import { withDetail } from './dollhouse/clay';
import { hideoutParts } from './dollhouse/hideout';

export type RGB = [number, number, number];
export type Part = { pos: number[]; col: number[]; idx: number[] };
/** Everything the renderer needs of the set each frame. */
export type StageFrame = { ox: number; oz: number; trace: number; alarm: boolean; sticks: boolean[]; door: number; sink: number; now: number;
  /** The intro's extras (decision 162): the screen shows this download instead of the trace, and this many key shards stand on the table. */
  screen?: { title: string; pct: number; note: string } | null; shards?: number;
  /** The file in the intro: its first row up, whether it has stopped on the crew, and who they are (they come last on it). */
  list?: { row: number; hit: boolean } | null; who?: { name: string; col: string }[];
  /** How far the shell game has moved each stick from its place, [x, z] in cells. */
  stickAt?: [number, number][];
  /** Which near wall the door is in: the side the hideout's real door faces, so the crew walk out where the frame stands. */
  side?: DoorSide };
/** Room extents (local cells), wall height and the big screen. */
export const STAGE = { x0: -6, x1: 1, z0: -6, z1: 1, wall: 1.9, screen: { x0: -5.1, x1: -1.7, y0: 0.85, y1: 1.65 }, table: HIDEOUT_TABLE };

const hex = (c: string): RGB => { const n = parseInt(c.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const mul = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const part = (): Part => ({ pos: [], col: [], idx: [] });
/** A box with only the three faces the camera sees (+y top, +z left, +x right), flat-shaded. */
function box(p: Part, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: RGB, shade: [number, number, number] = [1, 0.78, 0.58]) {
  const q = (a: number[], b: number[], d: number[], e: number[], k: number) => {
    const i = p.pos.length / 3;
    for (const v of [a, b, d, e]) { p.pos.push(v[0], v[1], v[2]); p.col.push(c[0] * k, c[1] * k, c[2] * k); }
    p.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], shade[0]);
  q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], shade[1]);
  q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], shade[2]);
}

export type StageParts = { solid: Part; ledA: Part; ledB: Part; door: Part; doorS: Part; beacon: Part; sticks: Part[]; floorGrid: Part; shards: Part[] };
/** The whole set. Pure: same arrays every call. */
export function stageParts(): StageParts {
  const S = STAGE, solid = part(), ledA = part(), ledB = part(), door = part(), doorS = part(), beacon = part(), floorGrid = part();
  const floor = hex('#0b1020'), wall = hex('#141c33'), rack = hex('#0e1426'), steel = hex('#26304f');
  // Floor and the two back walls (the near sides are cut away, the way the district's walls drop).
  box(solid, S.x0, -0.1, S.z0, S.x1, 0, S.z1, floor);
  box(solid, S.x0 - 0.15, 0, S.z0 - 0.15, S.x1, S.wall, S.z0, wall);
  box(solid, S.x0 - 0.15, 0, S.z0, S.x0, S.wall, S.z1, wall);
  // Floor grid in cyan, dim.
  const cy = mul(hex(NEON.cyanDeep), 0.5);
  for (let k = S.x0 + 1; k < S.x1; k++) box(floorGrid, k - 0.012, 0, S.z0, k + 0.012, 0.004, S.z1, cy);
  for (let k = S.z0 + 1; k < S.z1; k++) box(floorGrid, S.x0, 0, k - 0.012, S.x1, 0.004, k + 0.012, cy);
  // Racks along the left wall and the back wall's right end, LEDs blinking in two phases.
  const racks: [number, number, number, number][] = [];
  for (let z = -5.6; z < 0.4; z += 1.05) racks.push([S.x0 + 0.02, z, S.x0 + 0.62, z + 0.85]);
  for (const [x0, z0, x1, z1] of racks) {
    box(solid, x0, 0, z0, x1, 1.45, z1, rack, [1, 0.8, 0.6]);
    for (let r = 0; r < 7; r++) for (let c = 0; c < 2; c++) {
      const y = 0.15 + r * 0.18, led = (r + c + Math.round(z0 * 3)) & 1 ? ledA : ledB, g = (r * 3 + c) % 3 ? hex(NEON.mint) : hex(NEON.cyan);
      box(led, x1, y, z0 + 0.14 + c * 0.35, x1 + 0.012, y + 0.05, z0 + 0.34 + c * 0.35, mul(g, 2));
    }
  }
  // The back wall: a console shelf under the big screen, and a bezel round it.
  box(solid, S.screen.x0 - 0.12, S.screen.y0 - 0.12, S.z0, S.screen.x1 + 0.12, S.screen.y1 + 0.12, S.z0 + 0.04, steel);
  box(solid, S.x0 + 0.7, 0, S.z0, S.x1, 0.4, S.z0 + 0.5, rack, [1, 0.8, 0.6]);
  // The table: top and legs; on it, four identical sticks.
  const T = S.table, wood = hex('#33405f');
  box(solid, T.x0, T.h - 0.07, T.z0, T.x1, T.h, T.z1, wood);
  for (const [x, z] of [[T.x0 + 0.06, T.z0 + 0.06], [T.x1 - 0.14, T.z0 + 0.06], [T.x0 + 0.06, T.z1 - 0.14], [T.x1 - 0.14, T.z1 - 0.14]]) box(solid, x, 0, z, x + 0.08, T.h - 0.07, z + 0.08, steel);
  const stick = hex(NEON.amber), sticks = HIDEOUT_SEATS.map(([x]) => {
    const p = part(); box(p, x - 0.13, T.h, -3.7, x + 0.13, T.h + 0.05, -3.52, mul(stick, 1.6)); return p;
  });
  // The intro's three key shards (decision 162): cyan crystals standing on the table, lit.
  const shardCol = mul(hex(NEON.cyan), 2), shards = [0, 1, 2].map((k) => {
    const p = part(), x = -4.5 + k * 1.1; box(p, x - 0.07, T.h, -3.72, x + 0.07, T.h + 0.34, -3.58, shardCol); box(p, x - 0.12, T.h, -3.67, x + 0.12, T.h + 0.1, -3.63, shardCol); return p;
  });
  // The door out: a lit frame in one of the two near walls (the one the real door faces), opening wide once the alarm goes.
  // `door` stands in the near right wall (+x), `doorS` in the near left wall (+z), both straight out from the origin.
  const amber = mul(hex(NEON.amber), 1.8);
  box(door, S.x1 - 0.12, 0, -0.62, S.x1 - 0.04, 1.25, -0.5, amber); box(door, S.x1 - 0.12, 0, 0.5, S.x1 - 0.04, 1.25, 0.62, amber); box(door, S.x1 - 0.12, 1.25, -0.62, S.x1 - 0.04, 1.33, 0.62, amber);
  box(doorS, -0.62, 0, S.z1 - 0.12, -0.5, 1.25, S.z1 - 0.04, amber); box(doorS, 0.5, 0, S.z1 - 0.12, 0.62, 1.25, S.z1 - 0.04, amber); box(doorS, -0.62, 1.25, S.z1 - 0.12, 0.62, 1.33, S.z1 - 0.04, amber);
  // Alarm beacons on the back wall corners.
  const red = mul(hex(NEON.danger), 2.4);
  box(beacon, S.x0 + 0.1, 1.55, S.z0 + 0.05, S.x0 + 0.34, 1.75, S.z0 + 0.3, red); box(beacon, S.x1 - 0.5, 1.55, S.z0 + 0.05, S.x1 - 0.26, 1.75, S.z0 + 0.3, red);
  return { solid, ledA, ledB, door, doorS, beacon, sticks, floorGrid, shards };
}

const geo = (p: Part) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
  g.setIndex(p.idx);
  return g;
};

/** The trace as the screen shows it: quantised to 4% steps (100 stays 100), so the big canvas is not repainted and re-uploaded every percent. */
export const TRACE_STEP = 4;
export const traceStep = (tm: number): number => (tm >= 100 ? 100 : Math.floor(tm / TRACE_STEP) * TRACE_STEP);

/** The set as three.js objects; one group, moved to the door and sunk with `sink`. */
export class Stage3D {
  readonly group = new THREE.Group();
  /** Which look the set was built in; it is rebuilt when that changes (dollhouse/hideout.ts has the other one). */
  private doll = false;
  private mats!: Record<'ledA' | 'ledB' | 'door' | 'beacon', THREE.MeshBasicMaterial>;
  private sticks: THREE.Mesh[] = [];
  private doors: { e: THREE.Mesh; s: THREE.Mesh } | null = null;
  private shards: THREE.Mesh[] = [];
  private screen: { c: { width: number; height: number; getContext(k: '2d'): CanvasRenderingContext2D | null }; tex: THREE.Texture; key: string } | null = null;
  private screenMat!: THREE.MeshBasicMaterial;
  /** Dollhouse look: seen close, so cut finer than the street; the renderer lowers it for phones. */
  detail = 1.35;
  constructor(private tex: { surface: () => { width: number; height: number; getContext(k: '2d', o?: unknown): CanvasRenderingContext2D | null }; texture: (s: never) => THREE.Texture; refresh: (tm: THREE.Texture, s: never) => void }) { this.build(); }
  private build() {
    this.doll = dollhouse();
    const P = this.doll ? withDetail(this.detail, hideoutParts) : stageParts(), mk = () => new THREE.MeshBasicMaterial({ vertexColors: true });
    const add = (p: Part, m: THREE.Material) => { const o = new THREE.Mesh(geo(p), m); o.frustumCulled = false; this.group.add(o); return o; };
    add(P.solid, mk()); add(P.floorGrid, mk());
    this.mats = { ledA: mk(), ledB: mk(), door: mk(), beacon: mk() };
    add(P.ledA, this.mats.ledA); add(P.ledB, this.mats.ledB); this.doors = { e: add(P.door, this.mats.door), s: add(P.doorS, this.mats.door) }; add(P.beacon, this.mats.beacon);
    this.sticks = P.sticks.map((p) => add(p, mk()));
    this.shards = P.shards.map((p) => add(p, mk()));
    // The big screen: a plane on the back wall carrying the corp trace.
    const S = STAGE.screen, plane = new THREE.PlaneGeometry(S.x1 - S.x0, S.y1 - S.y0);
    this.screenMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const m = new THREE.Mesh(plane, this.screenMat); m.position.set((S.x0 + S.x1) / 2, (S.y0 + S.y1) / 2, STAGE.z0 + 0.045); m.frustumCulled = false; this.group.add(m);
    this.group.visible = false;
  }
  /** Redraw the trace screen when it changed. */
  private paint(trace: number, alarm: boolean, dl?: StageFrame['screen'], list?: StageFrame['list'], who: NonNullable<StageFrame['who']> = [], blink = false) {
    // The trace repaints in 4% steps (about 25 times in the climb, not on every percent).
    const key = list ? `ls|${list.row}|${list.hit}|${list.hit && blink}|${who.map((w) => w.name + w.col)}` : dl ? `dl|${traceStep(dl.pct)}|${dl.note}` : `${traceStep(trace)}|${alarm}`;
    if (!this.screen) {
      const c = this.tex.surface(); c.width = 512; c.height = 160;
      const tex = this.tex.texture(c as never); tex.colorSpace = THREE.SRGBColorSpace;
      this.screen = { c, tex, key: '' }; this.screenMat.map = tex; this.screenMat.needsUpdate = true;
    }
    if (this.screen.key === key) return;
    this.screen.key = key;
    const x = this.screen.c.getContext('2d')!, W = 512, H = 160, hot = alarm || trace > 85;
    if (list) { this.paintList(x, W, H, list, who, blink); this.tex.refresh(this.screen.tex, this.screen.c as never); return; }
    if (dl) { this.paintDownload(x, W, H, dl); this.tex.refresh(this.screen.tex, this.screen.c as never); return; }
    x.fillStyle = alarm ? '#2a0a10' : '#06170f'; x.fillRect(0, 0, W, H);
    x.strokeStyle = alarm ? NEON.danger : NEON.mint; x.lineWidth = 5; x.strokeRect(4, 4, W - 8, H - 8);
    x.font = '700 30px monospace'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = alarm ? NEON.danger : NEON.mint;
    x.fillText(t('CORP TRACE'), 28, 50);
    x.fillStyle = '#123824'; x.fillRect(28, 70, W - 56, 28);
    x.fillStyle = hot ? NEON.danger : NEON.amber; x.fillRect(28, 70, Math.max(1, (W - 56) * trace / 100), 28);
    x.font = '700 40px monospace'; x.textAlign = 'right'; x.fillStyle = hot ? NEON.danger : NEON.amber; x.fillText(`${trace}%`, W - 28, 140);
    this.tex.refresh(this.screen.tex, this.screen.c as never);
  }
  /** The intro's file: rows of people, all erased, and at its end the four of you, due at midnight. */
  private paintList(x: CanvasRenderingContext2D, W: number, H: number, l: NonNullable<StageFrame['list']>, who: NonNullable<StageFrame['who']>, blink: boolean) {
    const c = l.hit ? NEON.danger : NEON.mint, rh = (H - 16) / LIST_ROWS;
    x.fillStyle = l.hit ? '#1c0a12' : '#06170f'; x.fillRect(0, 0, W, H);
    x.strokeStyle = c; x.lineWidth = 5; x.strokeRect(4, 4, W - 8, H - 8);
    x.font = '700 29px monospace'; x.textBaseline = 'middle';
    for (let i = 0; i < LIST_ROWS; i++) {
      const k = l.row + i, y = 8 + rh * (i + 0.5), me = k >= ERASED.length ? who[k - ERASED.length] : undefined;
      if (me && l.hit) { x.fillStyle = blink ? '#5a1420' : '#3a0f1a'; x.fillRect(10, y - rh / 2 + 1, W - 20, rh - 2); }
      x.textAlign = 'left'; x.fillStyle = me ? me.col : NEON.mint; x.fillText(me ? me.name : ERASED[k] ?? '', 28, y);
      x.textAlign = 'right'; x.fillStyle = me ? NEON.danger : '#4f8f74'; x.fillText(me ? '00:00' : t('ERASED'), W - 28, y);
    }
  }
  /** The intro's copy, and a run's loop, on the big screen (decision 162). */
  private paintDownload(x: CanvasRenderingContext2D, W: number, H: number, dl: NonNullable<StageFrame['screen']>) {
    x.fillStyle = '#06170f'; x.fillRect(0, 0, W, H);
    x.strokeStyle = NEON.mint; x.lineWidth = 5; x.strokeRect(4, 4, W - 8, H - 8);
    x.font = '700 28px monospace'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = NEON.mint; x.fillText(`▸ ${dl.title}`, 28, 50);
    x.fillStyle = '#123824'; x.fillRect(28, 66, W - 56, 28);
    x.fillStyle = NEON.mint; x.fillRect(28, 66, Math.max(1, (W - 56) * dl.pct / 100), 28);
    x.font = '700 30px monospace'; x.fillText(dl.note || `${dl.pct}%`, 28, 136);
  }
  /** Move, blink and sink the set for this frame. Returns whether it is showing. */
  update(f: StageFrame | undefined): boolean {
    const g = this.group;
    g.visible = !!f && f.sink < 0.999;
    if (!f || !g.visible) return false;
    if (this.doll !== dollhouse()) { this.dispose(); this.build(); g.visible = true; }
    g.position.set(f.ox, 0, f.oz);
    g.scale.y = Math.max(0.001, 1 - f.sink);
    this.paint(traceStep(f.trace), f.alarm, f.screen, f.list, f.who, (Math.floor(f.now / 320) & 1) === 1);
    const ph = Math.floor(f.now / 160) & 1, m = this.mats;
    m.ledA.color.setScalar(ph ? 0.25 : 1); m.ledB.color.setScalar(ph ? 1 : 0.25);
    m.door.color.setScalar(0.35 + 0.65 * f.door);
    if (this.doors) { this.doors.e.visible = f.side !== 's'; this.doors.s.visible = f.side === 's'; }
    m.beacon.color.setScalar(f.alarm ? 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(f.now / 90)) : 0.08);
    this.sticks.forEach((s, k) => { s.visible = f.sticks[k] !== false; const m = f.stickAt?.[k]; s.position.set(m?.[0] ?? 0, 0, m?.[1] ?? 0); });
    this.shards.forEach((s, k) => { s.visible = (f.shards ?? 0) > k; });
    return true;
  }
  /** Free the set's geometries, materials and the trace screen's texture (the canvas is the host's). */
  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | undefined;
      mat?.dispose();
    });
    this.screen?.tex.dispose();
    this.screen = null;
    this.group.clear();
  }
}
