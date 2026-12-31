// The crew's hideout as a set in the world renderer (decision 159, #58): a server room with racks, a table,
// the news on a big screen and a door, built from boxes in cell units around the spot just inside the door. The
// renderer shows it (and the crew, as ordinary figures) instead of the district for the first shots, then lets it sink into
// the street so the camera walks out with no cut. Geometry is plain arrays so tests can read it without a GL context.
import * as THREE from 'three';
import { NEON } from './neon';
import { DoorSide, HIDEOUT_TABLE, type News, type RunFrame } from './story';
import { t } from './i18n';
import { dollhouse } from './dollhouse/look';
import { withDetail } from './dollhouse/clay';
import { hideoutParts } from './dollhouse/hideout';

export type RGB = [number, number, number];
export type Part = { pos: number[]; col: number[]; idx: number[] };
/** Everything the renderer needs of the set each frame. */
export type StageFrame = { ox: number; oz: number; alarm: boolean; sink: number; now: number;
  /** The news on the big screen (null: switched off), and the crew whose faces it shows (you are second). */
  news: News | null; who?: { col: string }[];
  /** This many key shards stand on the table. */
  shards?: number;
  /** Which near wall the door is in: the side the hideout's real door faces. */
  side?: DoorSide;
  /** The corp's news drone over the street, showing `news` (story.ts runFrame). */
  drone?: RunFrame['drone'];
  /** What trees and lamps keep clear of for the whole scene (cells); without it, of whoever is there. */
  thin?: { x: number; y: number }[] };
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

export type StageParts = { solid: Part; ledA: Part; ledB: Part; door: Part; doorS: Part; beacon: Part; floorGrid: Part; shards: Part[] };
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
  // The table: top and legs.
  const T = S.table, wood = hex('#33405f');
  box(solid, T.x0, T.h - 0.07, T.z0, T.x1, T.h, T.z1, wood);
  for (const [x, z] of [[T.x0 + 0.06, T.z0 + 0.06], [T.x1 - 0.14, T.z0 + 0.06], [T.x0 + 0.06, T.z1 - 0.14], [T.x1 - 0.14, T.z1 - 0.14]]) box(solid, x, 0, z, x + 0.08, T.h - 0.07, z + 0.08, steel);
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
  return { solid, ledA, ledB, door, doorS, beacon, floorGrid, shards };
}

const geo = (p: Part) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
  g.setIndex(p.idx);
  return g;
};

/** The set as three.js objects; one group, moved to the door and sunk with `sink`. */
/** The news drone's panel (cells). */
export const DRONE = { w: 2.5, h: 0.78 };
export class Stage3D {
  readonly group = new THREE.Group();
  /** The news drone: the same picture as the big screen on a panel under four rotors, facing the camera. */
  readonly drone = new THREE.Group();
  private rotors: THREE.Mesh[] = [];
  /** Which look the set was built in; it is rebuilt when that changes (dollhouse/hideout.ts has the other one). */
  private doll = false;
  private mats!: Record<'ledA' | 'ledB' | 'door' | 'beacon', THREE.MeshBasicMaterial>;
  private doors: { e: THREE.Mesh; s: THREE.Mesh } | null = null;
  private shards: THREE.Mesh[] = [];
  private screen: { c: { width: number; height: number; getContext(k: '2d'): CanvasRenderingContext2D | null }; tex: THREE.Texture; key: string } | null = null;
  private screenMat!: THREE.MeshBasicMaterial;
  private screenOver!: THREE.MeshBasicMaterial;
  /** Dollhouse look: seen close, so cut finer than the street; the renderer lowers it for phones. */
  detail = 1.35;
  constructor(private tex: { surface: () => { width: number; height: number; getContext(k: '2d', o?: unknown): CanvasRenderingContext2D | null }; texture: (s: never) => THREE.Texture; refresh: (tm: THREE.Texture, s: never) => void }) { this.build(); }
  /** Have the set ready before the first run opens in it. */
  warm(): boolean { if (this.doll === dollhouse()) return false; this.dispose(); this.build(); return true; }
  private build() {
    this.doll = dollhouse();
    const P = this.doll ? withDetail(this.detail, hideoutParts) : stageParts(), mk = () => new THREE.MeshBasicMaterial({ vertexColors: true });
    const add = (p: Part, m: THREE.Material) => { const o = new THREE.Mesh(geo(p), m); o.frustumCulled = false; this.group.add(o); return o; };
    add(P.solid, mk()); add(P.floorGrid, mk());
    this.mats = { ledA: mk(), ledB: mk(), door: mk(), beacon: mk() };
    // Shut: nobody goes through it while the set stands.
    this.mats.door.color.setScalar(0.35);
    add(P.ledA, this.mats.ledA); add(P.ledB, this.mats.ledB); this.doors = { e: add(P.door, this.mats.door), s: add(P.doorS, this.mats.door) }; add(P.beacon, this.mats.beacon);
    this.shards = P.shards.map((p) => add(p, mk()));
    // The big screen: a plane on the back wall carrying the news.
    const S = STAGE.screen, plane = new THREE.PlaneGeometry(S.x1 - S.x0, S.y1 - S.y0);
    this.screenMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const m = new THREE.Mesh(plane, this.screenMat); m.position.set((S.x0 + S.x1) / 2, (S.y0 + S.y1) / 2, STAGE.z0 + 0.045); m.frustumCulled = false; this.group.add(m);
    this.buildDrone(new THREE.PlaneGeometry(DRONE.w, DRONE.h));
    this.group.visible = this.drone.visible = false;
  }
  /** Nothing in the street stands in front of it: it is drawn over the roofs, back to front. */
  private buildDrone(panel: THREE.PlaneGeometry) {
    const { w, h } = DRONE, flat = (c: string, o = 1) => new THREE.MeshBasicMaterial({ color: c, depthTest: false, depthWrite: false, transparent: true, opacity: o });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, order: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.renderOrder = order; o.frustumCulled = false; this.drone.add(o); return o; };
    const arm = flat('#2c3138'), rim = flat('#ff3b4a'), blade = flat('#cfe6ff', 0.4);
    this.rotors = [];
    for (const x of [-w * 0.36, w * 0.36]) {
      add(new THREE.BoxGeometry(0.05, 0.2, 0.05), arm, x, h / 2 + 0.12, -0.05, 40);
      this.rotors.push(add(new THREE.CircleGeometry(0.3, 24).rotateX(-Math.PI / 2), blade, x, h / 2 + 0.24, -0.05, 41));
    }
    add(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.08), arm, 0, 0, -0.06, 42);
    add(new THREE.PlaneGeometry(w + 0.05, h + 0.05), rim, 0, 0, -0.01, 43);
    this.screenOver = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, depthTest: false, depthWrite: false, transparent: true });
    add(panel, this.screenOver, 0, 0, 0, 44);
    this.drone.rotation.y = Math.PI / 4;
  }
  /** Redraw the screen when what it shows changed. */
  private paint(n: News | null, who: NonNullable<StageFrame['who']> = [], blink = false) {
    const key = n ? `${n.channel}|${n.head}|${n.faces}|${n.time}|${n.hit && blink}|${who.map((w) => w.col)}` : 'off';
    if (!this.screen) {
      const c = this.tex.surface(); c.width = 512; c.height = 160;
      const tex = this.tex.texture(c as never); tex.colorSpace = THREE.SRGBColorSpace;
      this.screen = { c, tex, key: '' }; for (const m of [this.screenMat, this.screenOver]) { m.map = tex; m.needsUpdate = true; }
    }
    if (this.screen.key === key) return;
    this.screen.key = key;
    const x = this.screen.c.getContext('2d')!, W = 512, H = 160;
    if (n) this.paintNews(x, W, H, n, who, n.hit && blink); else { x.fillStyle = '#080a14'; x.fillRect(0, 0, W, H); }
    this.tex.refresh(this.screen.tex, this.screen.c as never);
  }
  /** The corp's news: the channel and the time on a red band (low in it: the string lights hang over its top edge), faces in their own hoodies, and the headline in two rows (or the faces alone, big). The crew's hack is green and has no band colour of the corp's. */
  private paintNews(x: CanvasRenderingContext2D, W: number, H: number, n: News, who: NonNullable<StageFrame['who']>, blink: boolean) {
    const band = 54, mid = 32, hack = n.channel === 'hack', name = hack ? 'MEGACORP' : n.channel === 'forecast' ? t('CRIME FORECAST') : t('CORP NEWS'), font = (px: number) => { x.font = `700 ${px}px monospace`; };
    x.fillStyle = hack ? '#06170f' : '#141a3a'; x.fillRect(0, 0, W, H);
    x.fillStyle = hack ? '#0f4a30' : '#c8283c'; x.fillRect(0, 0, W, band);
    x.textBaseline = 'middle'; x.fillStyle = '#ffffff'; font(26); x.textAlign = 'left'; x.fillText(name, 16, mid);
    if (n.time) {
      const at = 16 + x.measureText(name).width + 24;
      font(42); const w = x.measureText(n.time).width + 28;
      x.fillStyle = blink ? '#ffd24a' : '#141a3a'; x.fillRect(at, 0, w, band);
      x.fillStyle = blink ? '#141a3a' : '#ffd24a'; x.fillText(n.time, at + 14, mid);
    }
    const faces = n.faces === 'all' ? who : [], big = !n.head[0] && !n.head[1];
    const fw = big ? (W - 28) / Math.max(1, faces.length) : faces.length > 1 ? 47 : 84, r = big || faces.length < 2 ? 36 : 20;
    faces.forEach((f, k) => {
      const cx = 14 + fw * (k + 0.5), cy = band + (H - band) * 0.44;
      x.fillStyle = f.col;
      x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); // the hood
      x.beginPath(); x.arc(cx, H + r * 0.35, r * 1.12, 0, Math.PI * 2); x.fill(); // the shoulders
      x.fillStyle = '#0a0c18'; x.beginPath(); x.arc(cx, cy + r * 0.12, r * 0.66, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#ffffff'; x.fillRect(cx - r * 0.38, cy, r * 0.22, r * 0.22); x.fillRect(cx + r * 0.16, cy, r * 0.22, r * 0.22);
    });
    const x0 = faces.length ? 14 + fw * faces.length + 14 : 20, room = W - 14 - x0;
    x.textAlign = 'left';
    n.head.forEach((row, k) => {
      let px = 44; font(px); while (px > 22 && x.measureText(row).width > room) font(px -= 2);
      x.fillStyle = hack ? NEON.mint : k ? '#ffd24a' : '#ffffff'; x.fillText(row, x0, band + (H - band) * (k ? 0.74 : 0.29));
    });
  }
  /** Move, blink and sink the set for this frame. Returns whether it is showing. */
  update(f: StageFrame | undefined): boolean {
    const g = this.group;
    const show = !!f && f.sink < 0.999, up = f?.drone ?? null;
    g.visible = show; this.drone.visible = !!up;
    if (!f || (!show && !up)) return false;
    if (this.doll !== dollhouse()) { this.dispose(); this.build(); g.visible = show; this.drone.visible = !!up; }
    if (up) {
      this.drone.position.set(f.ox + up.x, up.y + Math.sin(f.now / 600) * 0.03, f.oz + up.z);
      this.rotors.forEach((r, k) => r.scale.setScalar(0.9 + 0.1 * Math.sin(f.now / 25 + k)));
    }
    g.position.set(f.ox, 0, f.oz);
    g.scale.y = Math.max(0.001, 1 - f.sink);
    this.paint(f.news, f.who, (Math.floor(f.now / 320) & 1) === 1);
    if (!show) return false;
    const ph = Math.floor(f.now / 160) & 1, m = this.mats;
    m.ledA.color.setScalar(ph ? 0.25 : 1); m.ledB.color.setScalar(ph ? 1 : 0.25);
    if (this.doors) { this.doors.e.visible = f.side !== 's'; this.doors.s.visible = f.side === 's'; }
    m.beacon.color.setScalar(f.alarm ? 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(f.now / 90)) : 0.08);
    this.shards.forEach((s, k) => { s.visible = (f.shards ?? 0) > k; });
    return true;
  }
  /** Free the set's geometries, materials and the screen's texture (the canvas is the host's). */
  dispose() {
    for (const g of [this.group, this.drone]) g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | undefined;
      mat?.dispose();
    });
    this.screen?.tex.dispose();
    this.screen = null;
    this.group.clear(); this.drone.clear();
  }
}
