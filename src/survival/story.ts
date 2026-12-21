// Intro slideshow and the end-of-run debrief (decision 66).
import { CITY } from './city';
import * as sfx from './audio';
import { CLUES, CatchScene, exitAt, LogEntry, SURVIVE_DAYS, SimState, clock, dayOf, hour } from './sim';
import { t, localize } from './i18n';

export const esc = (tm: string) => tm.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const HACKER = '#d42bb8';

// ---------- intro: five illustrated panels with typed captions ----------
export type Slide = { tag: string; text: string; art: string };
const shade = (hex: string, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
/** A person drawn like the in-game figure (render.ts), so the intro's hacker is the one you play: hood up, visor, dark legs. */
const person = (x: number, y: number, s = 1, col = HACKER, back = false) => {
  const hacker = col === HACKER, hood = shade(HACKER, 0.8);
  const head = back && hacker ? `<circle cx="0" cy="-21.8" r="3.9" fill="${hood}"/>`
    : `<circle cx="0" cy="-21.5" r="3.3" fill="#e9b48f"/>` + (hacker
      ? `<path d="M-3.71 -20.6 A3.9 3.9 0 1 1 3.71 -20.6 Z" fill="${hood}"/><rect x="-0.5" y="-22.6" width="3.6" height="1.4" rx=".6" fill="#111"/>`
      : `<path d="M-3.78 -22.07 A3.4 3.4 0 1 1 2.98 -22.07 Z" fill="#3a2a20"/>`);
  return `
  <g transform="translate(${x} ${y + 40}) scale(${s * 2.35})">
    <ellipse cx="0" cy="0" rx="5.6" ry="1.6" fill="#000" opacity=".35"/>
    <path d="M-1.2 -9 L-1.2 -1 M1.2 -9 L1.2 -1" stroke="#394050" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M-2.6 -16 L-3 -10 M2.6 -16 L3 -10" stroke="${shade(col, 0.75)}" stroke-width="1.8" stroke-linecap="round"/>
    <rect x="-3.2" y="-18" width="6.4" height="9.5" rx="2.4" fill="${col}"/>
    ${back ? '' : `<path d="M2.6 -16 L3 -10" stroke="${shade(col, 0.9)}" stroke-width="1.8" stroke-linecap="round"/>`}
    ${head}
  </g>`;
};
export const SLIDES: Slide[] = localize([
  {
    tag: '23:47 · The hideout',
    text: "23:47. Behind a shop that closed hours ago, your crew is inside the corp's servers.",
    art: `
      <rect width="360" height="220" fill="#0a0f1c"/>
      <g opacity=".5">${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${12 + i * 58}" y="14" width="44" height="64" fill="#13203a"/><rect x="${12 + i * 58}" y="14" width="44" height="64" fill="url(#skyglow)"/>`).join('')}</g>
      <rect x="0" y="150" width="360" height="70" fill="#0d1424"/>
      <rect x="70" y="128" width="220" height="10" rx="2" fill="#24314f"/>
      <g class="glow">
        <rect x="110" y="70" width="70" height="52" rx="3" fill="#06170f" stroke="#1f6" stroke-width="1.5"/>
        <rect x="186" y="70" width="70" height="52" rx="3" fill="#06170f" stroke="#1f6" stroke-width="1.5"/>
        <g class="code" fill="#3ddc84">${Array.from({ length: 14 }, (_, i) => `<rect x="${116 + (i % 2) * 76}" y="${76 + Math.floor(i / 2) * 6}" width="${18 + ((i * 37) % 40)}" height="2.5" rx="1"/>`).join('')}</g>
      </g>
      <ellipse cx="183" cy="100" rx="120" ry="60" fill="#3ddc84" opacity=".08"/>
      ${person(183, 112, 1.25, HACKER, true)}
      <defs><linearGradient id="skyglow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b4a8a" stop-opacity=".6"/><stop offset="1" stop-color="#0a0f1c" stop-opacity="0"/></linearGradient></defs>`,
  },
  {
    tag: 'Download complete',
    text: 'Proof of everything the corp has buried, copied onto four sticks. One real, three fakes.',
    art: `
      <rect width="360" height="220" fill="#06170f"/>
      <g fill="#3ddc84" opacity=".18">${Array.from({ length: 22 }, (_, i) => `<text x="${(i * 53) % 360}" y="${12 + ((i * 29) % 210)}" font-family="monospace" font-size="10">${['0x7f', 'SELECT *', t('ssh root'), '█▓▒░', 'decrypt', '/vault/'][i % 6]}</text>`).join('')}</g>
      <rect x="60" y="62" width="240" height="96" rx="10" fill="#0b2418" stroke="#3ddc84" stroke-width="1.5"/>
      <text x="80" y="92" fill="#bfffd9" font-family="monospace" font-size="13">▸ vault/evidence.tar</text>
      <rect x="80" y="108" width="200" height="12" rx="6" fill="#123824"/>
      <rect class="bar" x="80" y="108" width="200" height="12" rx="6" fill="#3ddc84"/>
      <text class="done" x="80" y="144" fill="#3ddc84" font-family="monospace" font-size="12">100% · 4.2 GB · COPIED</text>
      <g transform="translate(276 150) rotate(-18)"><rect width="34" height="14" rx="3" fill="${HACKER}"/><rect x="34" y="3" width="10" height="8" fill="#ccc"/></g>`,
  },
  {
    tag: 'CAM 07 · Lobby',
    text: 'Then the corp traces the leak. Camera 7 catches four hoods running. By morning, your faces are on every screen.',
    art: `
      <rect width="360" height="220" fill="#1c2420"/>
      <g filter="url(#grain)" opacity=".9">
        <path d="M0 220 L120 120 L240 120 L360 220 Z" fill="#2a332e"/>
        <rect x="120" y="40" width="120" height="80" fill="#222b27"/>
        <rect x="160" y="62" width="40" height="58" fill="#33403a"/>
        ${person(178, 128, 1.1, '#6c7a72')}
      </g>
      <rect class="lock" x="150" y="96" width="56" height="84" fill="none" stroke="#ff4d4d" stroke-width="2"/>
      <text class="lock" x="150" y="92" fill="#ff4d4d" font-family="monospace" font-size="10">MATCH 97%</text>
      <g fill="#cfe" font-family="monospace" font-size="11"><text x="14" y="22">CAM 07</text><text x="250" y="210">03-12 23:58:14</text></g>
      <circle class="rec" cx="330" cy="18" r="6" fill="#ff3b3b"/><text x="292" y="22" fill="#ff8080" font-family="monospace" font-size="11">REC</text>
      <g opacity=".12">${Array.from({ length: 55 }, (_, i) => `<rect y="${i * 4}" width="360" height="1.5" fill="#000"/>`).join('')}</g>
      <defs><filter id="grain"><feTurbulence baseFrequency=".9" numOctaves="1" result="n"/><feColorMatrix type="saturate" values="0"/><feBlend in="SourceGraphic" mode="multiply"/></filter></defs>`,
  },
  {
    tag: 'Day 1 · 08:00',
    text: "Nobody knows whose stick is real. So the corp's hunters come for all four of you.",
    art: `
      <rect width="360" height="220" fill="#0f1626"/>
      <g stroke="#2d3d63" stroke-width="5" stroke-linecap="round"><path d="M115 110 L209 40 L281 121 L151 185 Z M115 110 L281 121"/></g>
      ${CITY.map((c) => `<g transform="translate(${c.map.x * 360} ${c.map.y * 220})"><circle r="26" fill="#1c2742" stroke="#3a4f80" stroke-width="2"/><text y="7" text-anchor="middle" font-size="20">${c.icon}</text><text y="42" text-anchor="middle" fill="#a9b3cc" font-size="10" font-family="system-ui">${c.name}</text></g>`).join('')}
      ${[[100, 90], [135, 125], [200, 30], [225, 52], [270, 105], [300, 132], [140, 175], [168, 196]].map(([x, y], i) => `<g class="hunt" style="animation-delay:${i * 0.18}s" transform="translate(${x} ${y})"><circle r="9" fill="#ff4d4d" opacity=".25"/><circle r="4" fill="#ff4d4d"/></g>`).join('')}`,
  },
  {
    tag: 'The plan',
    text: `Recover ${CLUES} key shards. Survive ${SURVIVE_DAYS} days. The backdoor opens at ${exitAt()}.`,
    art: `
      <rect width="360" height="220" fill="#101a2c"/>
      ${[0, 1, 2].map((i) => `<g class="pop" style="animation-delay:${0.2 + i * 0.35}s" transform="translate(${70 + i * 60} 90)"><rect x="-24" y="-24" width="48" height="48" rx="12" fill="#0f2430" stroke="#2ee6ff" stroke-width="2"/><text y="9" text-anchor="middle" font-size="24">💾</text></g>`).join('')}
      <g class="pop" style="animation-delay:1.3s" transform="translate(268 90)"><rect x="-30" y="-24" width="60" height="48" rx="12" fill="#1f2c4a" stroke="#3ddc84" stroke-width="2"/><text y="9" text-anchor="middle" font-size="24">🚪</text></g>
      <text x="230" y="96" fill="#a9b3cc" font-size="22" text-anchor="middle">→</text>
      <g class="pop" style="animation-delay:1.7s"><rect x="90" y="150" width="180" height="34" rx="17" fill="#2a1630" stroke="${HACKER}"/><text x="180" y="172" text-anchor="middle" fill="#fff" font-size="13" font-family="system-ui" font-weight="700">🗓️ Survive ${SURVIVE_DAYS} days</text></g>`,
  },
]);

// ---------- the crew (decision 154) ----------
/** Every run starts in the crew's hideout, a server room behind a shop front: four hackers, four identical sticks, one of
 *  them real. Nobody says whose, so nobody caught can give it away, and the corp has to hunt all four. They split at the
 *  door when the street cams come back on. Lines are picked per run with `crewLines`. */
export const CREW_LINES = localize({
  /** In the server room: the plan, in two lines. */
  sticks: ['Four sticks. One is real.', 'Same sticks. Only one matters.', 'One real stick. Three fakes.', 'Four copies. Three are blank.', 'Pick one. Any one.', 'Mixed them up. Even I lost track.', 'Shuffled. Nobody watched.', 'They all look the same. Good.'],
  whose: ["Don't tell me whose.", 'Nobody knows whose. Nobody talks.', 'If they catch you, you know nothing.', 'Get caught? Act surprised.', "They can't squeeze what we don't know.", 'Make them chase all four.', 'Whoever has the real one: get it out.', 'Nobody plays hero. Just run.'],
  /** Your old crew back for New Game+ (decision 151). */
  again: ['Like last time.', 'Back together. Briefly.', 'One more story to break.', 'Same four. Bigger leak.', 'Missed this. Not really.', 'Told you they would rebuild it.'],
  /** On the street, before the countdown: why three, two, one. */
  cams: ['Cams loop back in three…', 'Street cams back in three…', 'Loop ends in three…', 'Blind spot closes in three…', "Drones up in three. Ready?", 'Feed comes back in three…', 'On my count. Three…'],
});
/** This run's lines, from its seed (no dice of the game's): [sticks, whose, cams]. */
export function crewLines(seed: number, ng: boolean): [string, string, string] {
  const at = (xs: string[], k: number) => xs[Math.abs(Math.imul(seed + k, 0x9e3779b1) >>> 7) % xs.length];
  return [at(ng ? CREW_LINES.again : CREW_LINES.sticks, 1), at(CREW_LINES.whose, 2), at(CREW_LINES.cams, 3)];
}

// ---------- one moving camera (intro rework) ----------
/** A camera key: [ms, x, z, zoom]. */
export type CamKey = [number, number, number, number];
/** The camera along its keys as one move with no stops: a cubic Hermite through every key, its speed there set by the keys
 *  either side (zoom in log space), at rest only at the first and the last key. No cuts, no stop-and-go at the beats. Pure. */
export function camAlong(keys: CamKey[], ms: number): { x: number; z: number; zoom: number } {
  const n = keys.length, tm = Math.min(keys[n - 1][0], Math.max(keys[0][0], ms));
  let i = 0;
  while (i < n - 2 && tm >= keys[i + 1][0]) i++;
  const P = (k: number) => [keys[k][1], keys[k][2], Math.log(keys[k][3])];
  const tan = (k: number) => k <= 0 || k >= n - 1 ? [0, 0, 0] : P(k + 1).map((v, j) => (v - P(k - 1)[j]) / (keys[k + 1][0] - keys[k - 1][0]));
  const h = keys[i + 1][0] - keys[i][0] || 1, s = (tm - keys[i][0]) / h, s2 = s * s, s3 = s2 * s;
  const a = P(i), b = P(i + 1), ma = tan(i), mb = tan(i + 1);
  const v = a.map((_, j) => (2 * s3 - 3 * s2 + 1) * a[j] + (s3 - 2 * s2 + s) * h * ma[j] + (-2 * s3 + 3 * s2) * b[j] + (s3 - s2) * h * mb[j]);
  return { x: v[0], z: v[1], zoom: Math.exp(v[2]) };
}

// ---------- the hideout as one take (decision 159, intro rework) ----------
/** The server room plays as one camera move in the world renderer (stage3d.ts), then the camera walks out into the street
 *  with no cut. Everything here is pure data of the clock `ms` since the hideout began; tests step through it.
 *  Local units are map cells with the origin at the spot just inside the door (`hideout.inside`). */
export const HIDEOUT_MS = 3600;
/** The beats of the take (named for what it is on; the camera never cuts between them). */
export type HideoutShot = { id: 'wide' | 'table' | 'screen' | 'grab' | 'door'; from: number; to: number };
export const HIDEOUT_SHOTS: HideoutShot[] = [
  { id: 'wide', from: 0, to: 900 }, { id: 'table', from: 900, to: 1800 }, { id: 'screen', from: 1800, to: 2450 },
  { id: 'grab', from: 2450, to: 2800 }, { id: 'door', from: 2800, to: HIDEOUT_MS },
];
/** The camera's keys: in over the table, up to the trace on the screen as it climbs, back as the alarm goes, and out of the
 *  door onto the street's opening camera (zoom 1.5, on the door). */
export const HIDEOUT_CAM: CamKey[] = [
  [0, -3, -3, 1.15], [900, -3.3, -3.7, 1.6], [1800, -3.4, -4.4, 1.95], [2450, -3.35, -4.25, 2], [2800, -2.9, -3.5, 1.85], [HIDEOUT_MS, 0, 0, 1.5],
];
/** Where the four stand, left to right, behind the table (you are second), and the table's sticks. */
export const HIDEOUT_SEATS: [number, number][] = [[-4.75, -4.5], [-3.85, -4.5], [-2.95, -4.5], [-2.05, -4.5]];
/** The server-room table (the one with the USB sticks), local cells: its drawn top and its height. stage3d draws it from this. */
export const HIDEOUT_TABLE = { x0: -5.3, x1: -1.5, z0: -3.95, z1: -3.25, h: 0.36 };
/** How far a figure keeps from the table's edge (its body half-width, about what a street prop's footprint keeps). */
export const TABLE_CLEAR = 0.28;
/** The table as a collision box: its footprint grown by a body's half-width, so a figure's centre never comes nearer. */
export const tableBox = (m = TABLE_CLEAR) => ({ x0: HIDEOUT_TABLE.x0 - m, x1: HIDEOUT_TABLE.x1 + m, z0: HIDEOUT_TABLE.z0 - m, z1: HIDEOUT_TABLE.z1 + m });
type Box2 = { x0: number; x1: number; z0: number; z1: number };
/** Does the segment a→b pass through the inside of box b (touching an edge or corner doesn't count)? */
export function crossesBox(a: [number, number], b: [number, number], q: Box2): boolean {
  const e = 1e-6, dx = b[0] - a[0], dz = b[1] - a[1];
  let t0 = 0, t1 = 1;
  // Liang-Barsky against the box shrunk by e, so a walk along an edge or round a corner is clear.
  for (const [p, d0] of [[-dx, a[0] - q.x0 - e], [dx, q.x1 - e - a[0]], [-dz, a[1] - q.z0 - e], [dz, q.z1 - e - a[1]]]) {
    if (Math.abs(p) < 1e-12) { if (d0 < 0) return false; continue; }
    const r = d0 / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t1 - t0 > 1e-9;
}
const dist2 = (a: [number, number], b: [number, number]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** The shortest walk from a to b that keeps out of the table's collision box: straight when it can, else round its corners. */
export function routeAroundTable(a: [number, number], b: [number, number], q: Box2 = tableBox()): [number, number][] {
  if (!crossesBox(a, b, q)) return [a, b];
  const nodes: [number, number][] = [a, b, [q.x0, q.z0], [q.x1, q.z0], [q.x1, q.z1], [q.x0, q.z1]];
  const n = nodes.length, d = nodes.map(() => Infinity), prev = nodes.map(() => -1), done = nodes.map(() => false);
  d[0] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && d[i] < Infinity && (u < 0 || d[i] < d[u])) u = i;
    if (u < 0 || u === 1) break;
    done[u] = true;
    for (let v = 0; v < n; v++) if (!done[v] && !crossesBox(nodes[u], nodes[v], q)) {
      const w = d[u] + dist2(nodes[u], nodes[v]);
      if (w < d[v]) { d[v] = w; prev[v] = u; }
    }
  }
  if (prev[1] < 0) return [a, b];
  const out: [number, number][] = [];
  for (let i = 1; i >= 0; i = prev[i]) out.unshift(nodes[i]);
  return out;
}
/** How close two of the crew may stand, centre to centre, in cells: about a body's width plus a hand, so nobody clips. */
export const CREW_GAP = 0.5;
/** Keeps the crew apart (a few rounds of pushing every pair that is too close apart, half each way) and, when given, out
 *  of a collision box. Pure and smooth in its inputs, so figures ease apart instead of jumping. Returns new points. */
export function separate<T extends { x: number; z: number }>(pts: T[], gap = CREW_GAP, box: Box2 | null = null): T[] {
  const out = pts.map((p) => ({ ...p }));
  const outOfBox = (p: { x: number; z: number }) => {
    if (!box || p.x <= box.x0 || p.x >= box.x1 || p.z <= box.z0 || p.z >= box.z1) return;
    const d = [p.x - box.x0, box.x1 - p.x, p.z - box.z0, box.z1 - p.z], m = Math.min(...d);
    if (m === d[0]) p.x = box.x0; else if (m === d[1]) p.x = box.x1; else if (m === d[2]) p.z = box.z0; else p.z = box.z1;
  };
  for (let round = 0; round < 24; round++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j];
      let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d >= gap - 1e-9) continue;
      // Standing on the same spot: split them along x by seat order, so it is the same every frame.
      if (d < 1e-6) { dx = 1; dz = 0.37; d = Math.hypot(dx, dz); }
      const push = (gap - d) / 2 + 1e-4, ux = dx / d, uz = dz / d;
      a.x -= ux * push; a.z -= uz * push; b.x += ux * push; b.z += uz * push; moved = true;
    }
    out.forEach(outOfBox);
    if (!moved) break;
  }
  return out;
}
/** Where a figure is `w` (0..1) of the way along a route, and which way it faces (1 right, -1 left) on that leg. */
export function alongRoute(r: [number, number][], w: number): { x: number; z: number; dx: number } {
  const L = r.slice(1).reduce((s, p, i) => s + dist2(r[i], p), 0);
  let left = Math.max(0, Math.min(1, w)) * L;
  for (let i = 1; i < r.length; i++) {
    const l = dist2(r[i - 1], r[i]);
    if (left <= l || i === r.length - 1) { const e = l > 0 ? Math.min(1, left / l) : 1; return { x: r[i - 1][0] + (r[i][0] - r[i - 1][0]) * e, z: r[i - 1][1] + (r[i][1] - r[i - 1][1]) * e, dx: r[i][0] - r[i - 1][0] }; }
    left -= l;
  }
  return { x: r[0][0], z: r[0][1], dx: 0 };
}
/** Which near wall of the set the door is in: 'e' the near right (+x), 's' the near left (+z). The set's back walls are -x
 *  and -z, so a hideout whose real door faces either of those still gets the near right (sim.ts prefers 'e' and 's'). */
export type DoorSide = 'e' | 's';
/** The side for a door facing (door cell minus the cell inside it). */
export const doorSide = (f: [number, number] | null | undefined): DoorSide => (f && f[0] === 0 && f[1] > 0 ? 's' : 'e');
/** Where seat k lines up at the door before stepping out: just inside it, one behind the other along the way out. */
export const doorSpot = (side: DoorSide, k: number): [number, number] => { const d = 0.1 - k * CREW_GAP * 1.1; return side === 's' ? [0, d] : [d, 0]; };
/** Where they end up when the shot is over: just inside the door (the game swaps in the real street spots). */
export const HIDEOUT_EXITS: [number, number][] = [[0.5, -0.5], [0, 0], [0.5, 0.5], [-0.5, 0.5]];
export type HideoutFrame = {
  ms: number; shot: number; id: HideoutShot['id']; u: number;
  cam: { x: number; z: number; zoom: number };
  /** The corp trace on the big screen, 38 to 100%. */
  trace: number; alarm: boolean;
  /** Sticks still on the table (the four of you grab one each). */
  sticks: boolean[];
  /** 0..1 the crew heading for the door. */
  leave: number;
  seats: { x: number; z: number; face: 1 | -1; moving: boolean }[];
  /** Who speaks (seat index) and how loud the bubble is, or null. Lines are `crewLines`'s first two. */
  say: { line: 0 | 1; seat: number; op: number } | null;
  /** 0 the room stands, 1 it has sunk into the street under the camera. */
  sink: number;
  /** The last frame: the street takes over. */
  done: boolean;
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeIO = (x: number) => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x));
/** The hideout at `ms`. `exits`: the four spots they leave to (seat order), relative to the origin. */
export function hideoutFrame(ms: number, exits: [number, number][] = HIDEOUT_EXITS, side: DoorSide = 'e'): HideoutFrame {
  const tm = Math.min(HIDEOUT_MS, Math.max(0, ms));
  const shot = Math.max(0, HIDEOUT_SHOTS.findIndex((x) => tm < x.to));
  const sh = HIDEOUT_SHOTS[tm >= HIDEOUT_MS ? HIDEOUT_SHOTS.length - 1 : shot], u = clamp01((tm - sh.from) / (sh.to - sh.from));
  const cam = camAlong(HIDEOUT_CAM, tm);
  const leave = easeIO(clamp01((tm - 2700) / 900));
  const seats = HIDEOUT_SEATS.map(([x, z], k) => {
    // Round the table to the door, then out of it to their spot.
    const w = clamp01(leave * 1.4 - k * 0.12), to = exits[k] ?? HIDEOUT_EXITS[k], p = alongRoute([...routeAroundTable([x, z], doorSpot(side, k)), to], w);
    return { x: p.x, z: p.z, face: (w > 0 ? (p.dx < 0 ? -1 : 1) : k < 2 ? 1 : -1) as 1 | -1, moving: w > 0 && w < 1 };
  });
  const apart = separate(seats, CREW_GAP, tableBox());
  const say = tm >= 300 && tm < 1500 ? { line: 0 as const, seat: 0, op: clamp01((tm - 300) / 200) * (1 - clamp01((tm - 1350) / 150)) }
    : tm >= 1450 && tm < 2900 ? { line: 1 as const, seat: 2, op: clamp01((tm - 1450) / 200) * (1 - clamp01((tm - 2700) / 200)) } : null;
  return {
    ms: tm, shot: tm >= HIDEOUT_MS ? HIDEOUT_SHOTS.length - 1 : shot, id: sh.id, u, cam,
    trace: Math.min(100, Math.round(38 + 62 * easeIO(clamp01(tm / 2300)))), alarm: tm > 2350,
    sticks: [0, 1, 2, 3].map((k) => !(tm > 2450 + k * 120)), leave, seats: apart, say,
    sink: sh.id === 'door' ? easeIO(clamp01((u - 0.4) / 0.55)) : 0, done: tm >= HIDEOUT_MS,
  };
}

// ---------- the intro as one take (decision 162, reworked) ----------
/** The story from the setup to the hunt, told in six beats by one camera that never cuts: the crew in the server room
 *  behind the shop, the download onto four sticks, the corp's trace and the alarm, out of the door (the room sinks into
 *  the night street), camera 7 catching the four of you, then up over the district while the night runs to morning and the
 *  hunters come out, and the plan. Each place is seen once, in order. Pure data of the ms since the intro began; tests
 *  step through it. Local units are map cells around the spot just inside the hideout's door. */
export type IntroBeat = { id: 'room' | 'download' | 'trace' | 'cam7' | 'hunt' | 'plan'; ms: number; caption: string };
export const INTRO_SHOTS: IntroBeat[] = localize([
  { id: 'room', ms: 4400, caption: "23:47. Behind a shop that closed hours ago, your crew is inside the corp's servers." },
  { id: 'download', ms: 4600, caption: 'Proof of everything the corp has buried, copied onto four sticks. One real, three fakes.' },
  { id: 'trace', ms: 4800, caption: 'Then the corp traces the leak. Grab a stick. Get out.' },
  { id: 'cam7', ms: 4400, caption: 'Camera 7 catches four hoods on the street. By morning, your faces are on every screen.' },
  { id: 'hunt', ms: 5000, caption: "Nobody knows whose stick is real. So the corp's hunters come for all four of you." },
  { id: 'plan', ms: 5800, caption: `Find ${CLUES} key shards. Survive ${SURVIVE_DAYS} days. The backdoor opens at ${exitAt()}.` },
]);
/** When beat k begins, from the start of the intro. */
export const introStart = (k: number) => INTRO_SHOTS.slice(0, Math.max(0, k)).reduce((a, b) => a + b.ms, 0);
export const INTRO_MS = introStart(INTRO_SHOTS.length);
/** The four hoods of the comic when no run is set up: you (magenta), then Ice, Acid and Gold. */
export const INTRO_CREW = [HACKER, '#2bb3d4', '#7fcf2b', '#d4a12b'];
/** Where the street beats play: the four street spots (seat order) and where the hunters are, both relative to the origin. */
export type IntroPlace = { exits: [number, number][]; hunt: [number, number]; side?: DoorSide };
const INTRO_PLACE: IntroPlace = { exits: [[1.5, -1], [2, 0], [1.5, 1], [1, 0.5]], hunt: [4, 2], side: 'e' };
export type IntroFrame = Pick<HideoutFrame, 'cam' | 'trace' | 'alarm' | 'sticks' | 'leave' | 'seats' | 'sink'> & {
  id: IntroBeat['id']; shot: number; ms: number; u: number;
  /** The big screen's text when it is not the trace: the download. */
  screen: { title: string; pct: number; note: string } | null;
  /** Shards on the table (none in this cut: the plan is told over the city) and how open the door is. */
  shards: number; door: number;
  /** Camera 7: the lock box scale (1.6 → 1) and opacity, 0 outside that beat. */
  lock: { k: number; op: number };
  /** The crew's opacity (always 1 now: they stay in the shot, the hunted) and the hunters fading in, 0..1. */
  crew: number; hunters: number;
  /** The light: night 0..1 and the clock it is set to (the night runs to morning as the camera climbs out). */
  night: number; hour: number;
  /** 0..1 the plan card (shards, the backdoor, the days) coming up over the city. */
  plan: number;
};
const ixy = (a: [number, number], b: [number, number], e: number): [number, number] => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
/** The camera's keys for a place: in on the four of you, up to the download, back as the alarm goes, out of the door with
 *  them, in on camera 7's lock, then up and out over the district. */
export function introCam(p: IntroPlace = INTRO_PLACE): CamKey[] {
  const c = p.exits.reduce((a, e) => [a[0] + e[0] / p.exits.length, a[1] + e[1] / p.exits.length], [0, 0]);
  const S = (k: number) => introStart(k), wide = ixy([c[0], c[1]], p.hunt, 0.6), far = ixy([c[0], c[1]], p.hunt, 0.8);
  return [
    [0, -3, -3.4, 0.95], [S(1), -3.6, -4.6, 1.45], [S(1) + 2600, -4, -6, 2], [S(2), -3.7, -4.9, 1.8],
    [S(2) + 1900, -3.4, -4.4, 1.7], [S(2) + 3700, -0.6, -0.8, 1.8], [S(3) + 300, c[0] * 0.3, c[1] * 0.3, 2.15],
    [S(4), c[0] + 0.15, c[1] + 0.1, 2.55], [S(4) + 3600, wide[0], wide[1], 1.05], [INTRO_MS, far[0], far[1], 0.95],
  ];
}
/** Intro beat `shot` at `ms` since it began (clamped to its hold). `place`: where the street beats play. */
export function introFrame(shot: number, ms: number, reducedMotion = false, place: IntroPlace = INTRO_PLACE): IntroFrame {
  const k = Math.max(0, Math.min(INTRO_SHOTS.length - 1, shot)), sh = INTRO_SHOTS[k], tm = Math.min(sh.ms, Math.max(0, ms));
  const u = clamp01(tm / sh.ms), T = introStart(k) + tm;
  // Reduced motion: the camera holds still for the beat (on its middle); everything else plays.
  const cam = camAlong(introCam(place), reducedMotion ? introStart(k) + sh.ms * 0.5 : T);
  const seat = (i: number) => ({ x: HIDEOUT_SEATS[i][0], z: HIDEOUT_SEATS[i][1], face: (i < 2 ? 1 : -1) as 1 | -1, moving: false });
  let seats = HIDEOUT_SEATS.map((_, i) => seat(i)), sink = 0, trace = 38, alarm = false, screen: IntroFrame['screen'] = null, door = 0;
  let lock = { k: 1.6, op: 0 }, crew = 1, hunters = 0, night = 0.4, hour = STAGE_HOUR_, plan = 0;
  const sticks = [false, false, false, false];
  if (sh.id === 'room') {
    // The four of you at the screen; the vault starts copying.
    screen = { title: 'vault/evidence.tar', pct: Math.round(55 * easeIO(clamp01(tm / sh.ms))), note: '' };
  } else if (sh.id === 'download') {
    // The download completes, then four sticks (the same ones) come up on the table.
    const pct = Math.round(55 + 45 * easeIO(clamp01(tm / 2000)));
    screen = { title: 'vault/evidence.tar', pct, note: pct >= 100 ? t('4.2 GB · COPIED') : '' };
    sticks.forEach((_, i) => { sticks[i] = tm > 2600 + i * 220; });
  } else if (sh.id === 'trace') {
    // The corp's trace climbs to 100%, the alarm goes, each grabs a stick and the four of you make for the door; the room
    // sinks into the night street under the camera.
    trace = Math.min(100, Math.round(40 + 60 * easeIO(clamp01(tm / 1700)))); alarm = tm >= 1700 && tm < 4000;
    sticks.forEach((_, i) => { sticks[i] = !(tm > 1950 + i * 140); });
    door = clamp01((tm - 1900) / 500);
    const lv = easeIO(clamp01((tm - 2300) / 1500));
    seats = HIDEOUT_SEATS.map(([x, z], i) => {
      const w = clamp01(lv * 1.4 - i * 0.12), to = doorSpot(place.side ?? 'e', i), p = alongRoute(routeAroundTable([x, z], to), w);
      return { x: p.x, z: p.z, face: (w > 0 ? (p.dx < 0 ? -1 : 1) : i < 2 ? 1 : -1) as 1 | -1, moving: w > 0 && w < 1 };
    });
    sink = easeIO(clamp01((tm - 3500) / 1200)); night = 0.4 + 0.5 * sink;
  } else {
    sink = 1; door = 1;
    // Out on the street: from the door to their spots, one after the other.
    const T3 = T - introStart(3);
    seats = HIDEOUT_SEATS.map((_, i) => {
      const w = easeIO(clamp01((T3 - i * 350) / 2600)), from = doorSpot(place.side ?? 'e', i), to = place.exits[i] ?? from;
      return { x: from[0] + (to[0] - from[0]) * w, z: from[1] + (to[1] - from[1]) * w, face: 1 as const, moving: w > 0 && w < 1 };
    });
    night = 0.9;
    if (sh.id === 'cam7') {
      const lk = clamp01((tm - 1400) / 500);
      lock = { k: 1.6 - 0.6 * lk, op: clamp01(lk / 0.6) * (1 - clamp01((tm - sh.ms + 300) / 300)) };
    } else {
      // Up and out over the district: the night runs to morning and the hunters come out for the four of you.
      const T4 = T - introStart(4), e = easeIO(clamp01(T4 / 4200));
      hunters = clamp01((T4 - 1200) / 1400);
      night = 0.9 * (1 - e); hour = (STAGE_HOUR_ + (32.2 - STAGE_HOUR_) * e) % 24;
      if (sh.id === 'plan') plan = clamp01(tm / 500);
    }
  }
  // Nobody stands inside anybody, or (while the room stands) inside the table.
  seats = separate(seats, CREW_GAP, sink < 1 ? tableBox() : null);
  return { id: sh.id, shot: k, ms: tm, u, cam, trace, alarm, sticks, leave: door, seats, sink, screen, shards: 0, door, lock, crew, hunters, night, hour, plan };
}
/** The stage's late-night hour (render.ts STAGE_HOUR, kept here so the story needs no renderer). */
const STAGE_HOUR_ = 23.8;

// ---------- outro: the case file ----------
const ICON: Record<LogEntry['kind'], string> = {
  spotted: '🚨', escaped: '😮‍💨', ping: '📡', called: '📞', questioned: '💬', tracked: '🛡️', clue: '💾', joker: '💽', move: '📍', couch: '🛋️', empty: '⚠️', end: '🏁', rumour: '📶', rival: '🕶️',
};
const time = (tm: number) => `${String(hour(tm)).padStart(2, '0')}:${String(Math.floor(tm % 60)).padStart(2, '0')}`;
const where = (e: LogEntry) => CITY[e.d]?.name ?? '';
const steps = (n: number) => t('{0} step{1}', n, n === 1 ? '' : 's');

export type Factor = { key: string; icon: string; title: string; text: string; tip: string; avoidable: boolean };
/** Every way this catch can be read, most telling first (decision 76). */
export function factors(s: SimState, end: LogEntry | undefined): Factor[] {
  const last = [...s.log].reverse().find((e) => e.kind === 'spotted');
  const sc: CatchScene = end?.scene ?? { hunters: 0, sides: 0, doing: last?.doing, chaseMin: 0, asleep: false, hiding: false, indoors: false, empty: [], wanted: s.wanted, look: s.runner.look, lead: last?.lead, why: last?.why ?? [] };
  const out: Factor[] = [];
  const doing = sc.doing ?? '';
  const odd = doing && ![t('walking'), t('standing around'), t('walking to a couch'), t('asleep indoors')].includes(doing);
  if (sc.drone) out.push({ key: 'zapped', icon: '🛸', title: t('Zapped on the roof'), text: t('You stayed up too long. A drone found you and a hunter climbed up.'), tip: t('Roofs are a route, not a home. Get down before the drones come.'), avoidable: true });
  else if (sc.roof) out.push({ key: 'roof', icon: '🪜', title: t('Cornered on a roof'), text: t('A hunter climbed up after you and you ran out of roof.'), tip: t('Up top, keep a ladder, a gap or a cable between you and them.'), avoidable: true });
  if (end?.text === t('Pulled out of the dumpster')) out.push({ key: 'dumpster', icon: '🗑️', title: t('Trapped in a dumpster'), text: t('A hunter watched you climb in, then simply opened the lid.'), tip: t('Break line of sight first. In view, a dumpster is a cage.'), avoidable: true });
  if (sc.look === 'hacker' || [t('still in your hacker look'), t('walked right up to them in your hacker look')].includes(end?.why?.[0] ?? '')) out.push({ key: 'hacker', icon: '🕶️', title: t('Recognised on sight'), text: t('You were still in your hacker clothes: every hunter has your photo.'), tip: t('Copy a local\'s look in the first minutes. Disguised, hunters only notice you up close.'), avoidable: true });
  if (sc.hunters >= 2 && sc.sides >= 2) out.push({ key: 'surrounded', icon: '🎯', title: t('Surrounded'), text: t('{0} hunters closed in from {1} sides. Every way out was covered.', sc.hunters, sc.sides), tip: t('When a second hunter shows up, break off: a corner, a door, or 💨 smoke.'), avoidable: false });
  if (doing === t('asleep out in the open') || (sc.asleep && !sc.indoors)) out.push({ key: 'asleep', icon: '💤', title: t('Caught napping'), text: t('They found you asleep out in the open.'), tip: t('Sleep where eyes can\'t reach: a shelter bed, a couch, or a bench behind a garden fence.'), avoidable: true });
  else if (odd) out.push({ key: 'redhanded', icon: '🫢', title: t('Caught red-handed'), text: t('They surprised you {0}.', doing), tip: t('Check for hunters before anything odd. A shop browse makes you normal again.'), avoidable: true });
  if (sc.lead === 'a ping') out.push({ key: 'ping', icon: '📡', title: t('The ping found you'), text: t('A ping sent them straight to your area while you were out in the open.'), tip: t('Ping coming? Get under a roof: the trace blurs.'), avoidable: true });
  if (sc.lead && /local|someone you|shopkeeper/.test(sc.lead)) out.push({ key: 'ratted', icon: '📞', title: t('Ratted out'), text: t('They came because of {0}.', t(sc.lead)), tip: t('Grumpy locals talk. Keep clear of them while wanted.'), avoidable: true });
  if (sc.lead?.startsWith('a trace')) out.push({ key: 'traced', icon: '🛡️', title: t('Followed'), text: t('They tracked you here: {0}.', sc.lead.slice('a trace ('.length, -1)), tip: t('Leave districts when no hunter sees you, and avoid the metro at ★★ or more.'), avoidable: true });
  if (sc.empty.length) out.push({ key: 'slow', icon: '🐢', title: t('Too weak to run'), text: t('Running on empty ({0}) slowed you down.', sc.empty.map((k) => ({ thirst: t('water'), hunger: t('food'), energy: t('sleep') } as Record<string, string>)[k]).join(', ')), tip: t('Top up before a shard hunt. A couch night refills everything.'), avoidable: true });
  if (sc.wanted >= 2) out.push({ key: 'wanted', icon: '★', title: t('Wanted {0}', '★'.repeat(sc.wanted)), text: t('Each star makes hunters see further and run faster.'), tip: t('After a chase, lie low for 2 calm hours and the star drops.'), avoidable: true });
  if (sc.chaseMin >= 15 && !out.some((f) => f.key === 'surrounded')) out.push({ key: 'outrun', icon: '🏃', title: t('Run down'), text: t('They stayed on your heels for {0} min.', sc.chaseMin), tip: t('Open streets lose chases. Break line of sight: corners, doors, fences.'), avoidable: false });
  if (!out.length) out.push({ key: 'luck', icon: '🎲', title: t('Wrong corner'), text: t('A patrol turned the corner right onto you while you were {0}.', doing || t('walking')), tip: t('Move with the crowd. Patrols turn corners when you least expect.'), avoidable: false });
  return out;
}

/** The main reason for a catch (factor key), for the nemesis trait and the mod (perk) it teaches. */
export function mainCause(s: SimState): string {
  const end = [...s.log].reverse().find((e) => e.kind === 'end');
  return factors(s, end)[0].key;
}

/** One line in a list: icon, title, optional small text. */
export type Row = { icon: string; title: string; sub?: string; tip?: string };
/** A debrief section (decision 76), as data so the browser and the React Native port render the same thing. */
export type DebriefSection =
  | { kind: 'scene'; icon: string; title: string; text: string; verdict?: { tone: 'fair' | 'luck'; text: string; mistakes: number; why?: string[] } }
  | { kind: 'facts'; heading?: string; rows: Row[] }
  | { kind: 'tips'; heading?: string; tips: string[] };
export type DebriefDay = { day: number; spotted: number; clues: number; entries: { time: string; icon: string; text: string; where: string }[] };
export type Debrief = {
  kind: 'win' | 'caught' | 'collapsed'; heading: string; hint: string; sections: DebriefSection[];
  stats: { value: string; label: string; icon: string }[]; days: DebriefDay[];
};

/** Days survived and shards found: the debrief's first two numbers and the personal bests. */
export function runTally(s: SimState): { days: number; shards: number } {
  const d = dayOf(s.t) - 1;
  return { days: s.result?.kind === 'win' || d >= SURVIVE_DAYS ? Math.max(SURVIVE_DAYS, d) : d, shards: s.runner.clues };
}

/** The end screen as data: one scene, whether it was fair, and what to try next run. */
export function debriefData(s: SimState): Debrief {
  const res = s.result!, log = s.log, end = [...log].reverse().find((e) => e.kind === 'end');
  const spots = log.filter((e) => e.kind === 'spotted');
  const escapes = log.filter((e) => e.kind === 'escaped');
  const chaseMin = escapes.reduce((a, e) => a + (e.mins ?? 0), 0) + (end?.scene?.chaseMin ?? 0);
  const heading = { win: 'ESCAPED', caught: 'CAUGHT', collapsed: 'COLLAPSED' }[res.kind];
  const sections: DebriefSection[] = [];

  if (res.kind === 'caught') {
    const fs = factors(s, end), main = fs[0], also = fs.slice(1, 3);
    const mistakes = fs.filter((f) => f.avoidable);
    const verdict = mistakes.length
      ? { tone: 'fair' as const, text: t('⚖️ Fair catch · {0} avoidable mistake{1}', mistakes.length, mistakes.length > 1 ? 's' : ''), mistakes: mistakes.length, why: mistakes.map((f) => f.title) }
      : { tone: 'luck' as const, text: t('🎲 Tough luck · you played it clean'), mistakes: 0 };
    sections.push({ kind: 'scene', icon: main.icon, title: main.title, text: main.text, verdict });
    if (also.length) sections.push({ kind: 'facts', heading: t('Also against you'), rows: also.map((f) => ({ icon: f.icon, title: f.title, sub: f.text, tip: f.tip })) });
    const first = [...spots].reverse()[0];
    if (first) sections.push({ kind: 'facts', heading: t('The turning point'), rows: [{ icon: '⏱️', title: `${clock(first.t)} · ${where(first)}`, sub: t('A hunter{0} spotted you {1}{2}.', first.lead ? t(' sent by {0}', leadText(first.lead)) : t(' on patrol'), first.doing ?? '', extra(first)) }] });
    sections.push({ kind: 'tips', heading: t('Next run'), tips: [main, ...also].map((f) => f.tip) });
  } else if (res.kind === 'collapsed') {
    const need = end?.why?.[0] ?? t('a need ran empty');
    sections.push({ kind: 'scene', icon: '🥀', title: t('Ran dry'), text: t('{0}{1}. No hunter needed.', need[0].toUpperCase(), need.slice(1)), verdict: { tone: 'fair', text: t('⚖️ Avoidable'), mistakes: 1 } });
    sections.push({ kind: 'tips', heading: t('Next run'), tips: [t('Drink before you set off, and keep water in reach.'), t('Ask a friendly local for a couch at night: one night refills every need.')] });
  } else {
    const close = [...spots, ...escapes].filter((e) => e.near !== undefined).sort((a, b) => a.near! - b.near!)[0];
    sections.push(spots.length <= 1
      ? { kind: 'scene', icon: '😎', title: t('Clean getaway'), text: !spots.length ? t('Not a single hunter ever got onto you.') : close ? t('Seen once: {0} in {1}, {2} away. Never again.', clock(close.t), where(close), steps(close.near!)) : t('Seen once. Never again.') }
      : { kind: 'scene', icon: '😰', title: t('Close shave'), text: close ? t('{0} in {1}: a hunter got within {2} of you.', clock(close.t), where(close), steps(close.near!)) : t('Spotted {0} times and still out.', spots.length) });
    const best = [...spots].sort((a, b) => (a.near ?? 99) - (b.near ?? 99))[0];
    if (best?.lead) sections.push({ kind: 'facts', heading: t('Their best move'), rows: [{ icon: '🎯', title: t('They found you through {0}', leadText(best.lead)), sub: leadAdvice(best.lead) }] });
  }
  // A habit worth knowing about: the same thing behind most spottings.
  const habits = tally(spots.map((e) => e.doing ?? '').filter((d) => d && ![t('walking'), t('standing around')].includes(d)));
  if (habits[0] && habits[0][1] >= 3) sections.push({ kind: 'facts', heading: t('Your habit'), rows: [{ icon: '🔁', title: t('{0} of your {1} spottings came while {2}', habits[0][1], spots.length, habits[0][0]) }] });

  const days = [...new Set(log.map((e) => dayOf(e.t)))].map((d) => {
    const es = log.filter((e) => dayOf(e.t) === d && e.kind !== 'ping');
    return { day: d, spotted: es.filter((e) => e.kind === 'spotted').length, clues: es.filter((e) => e.kind === 'clue').length, entries: es.map((e) => ({ time: time(e.t), icon: ICON[e.kind], text: e.text, where: where(e) })) };
  });
  const rt = runTally(s);
  const stats = [
    { value: rt.days >= SURVIVE_DAYS ? String(rt.days) : `${rt.days}/${SURVIVE_DAYS}`, label: t('days'), icon: 'calendar' },
    { value: `${rt.shards}/${CLUES}`, label: t('shards'), icon: 'shard' },
    { value: String(spots.length), label: t('spotted'), icon: 'eye' },
    { value: `${(chaseMin / 60).toFixed(1)}h`, label: t('on the run'), icon: 'hourglass' },
  ];
  return { kind: res.kind, heading, hint: `${clock(s.t)} · ${end ? where(end) : ''}`, sections, stats, days };
}

/** The end screen as HTML (browser build). */
export function debrief(s: SimState): string {
  const d = debriefData(s);
  const scene = (icon: string, title: string, text: string, badge?: string) =>
    `<div class="scene"><div class="sicon">${icon}</div><div><b>${esc(title)}</b><p>${esc(text)}</p>${badge ?? ''}</div></div>`;
  const tip = (tm: string) => `<li><b>💡</b><span>${esc(tm)}</span></li>`;
  const sections = d.sections.map((x) => x.kind === 'scene'
    ? scene(x.icon, x.title, x.text, x.verdict ? `<span class="verdict ${x.verdict.tone}">${x.verdict.text}</span>` : undefined)
    : x.kind === 'facts'
      ? `${x.heading ? `<h3>${x.heading}</h3>` : ''}<ul class="facts">${x.rows.map((r) => row(r.icon, r.title, r.sub)).join('')}</ul>`
      : `${x.heading ? `<h3>${x.heading}</h3>` : ''}<ul class="tips">${x.tips.map(tip).join('')}</ul>`);
  const tl = d.days.map((day) => `<details><summary>Day ${day.day} <span>${day.spotted}🚨 · ${day.clues}💾</span></summary><ol class="story">${day.entries.map((e) => `<li><time>${e.time}</time><b>${e.icon}</b><span>${esc(e.text)} <small>${esc(e.where)}</small></span></li>`).join('')}</ol></details>`).join('');
  return `<div class="dossier ${d.kind}">
    <div class="stamp">${d.heading}</div>
    <p class="hint">${d.hint}</p>
    ${sections.join('')}
    <div class="stats">
      ${d.stats.map((x) => `<div><b>${x.value}</b><small>${x.label}</small></div>`).join('\n      ')}
    </div>
    ${s.log.length ? `<details class="casefile"><summary>📁 Full case file</summary><div class="timeline">${tl}</div></details>` : ''}
  </div>`;
}
/** The reasons behind a spotting that the "doing" text doesn't already say. */
const extra = (e: LogEntry) => { const w = (e.why ?? []).filter((x) => x !== t('just unlucky: they got close') && !(e.doing ?? '').includes(x)); return w.length ? `, ${w.join(', ')}` : ''; };
/** A hunter's lead (kept in English, sim.ts) as the player reads it; a trace keeps its reason, already in their language. */
const leadText = (lead: string) => lead.startsWith('a trace (') ? t('a trace ({0})', lead.slice('a trace ('.length, -1)) : t(lead);
const leadAdvice = (lead: string): string =>
  lead === 'a ping' ? t('Get under a roof before a ping.') : /local|someone you|shopkeeper/.test(lead) ? t('Unfriendly people talk to hunters.') : t('Leave districts unseen.');
const tally = (xs: string[]) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const row = (icon: string, title: string, sub?: string) =>
  `<li><b>${icon}</b><div><span>${esc(title)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</div></li>`;
