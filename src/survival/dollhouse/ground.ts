// The street seen from above, painted once per district into the ground texture (render.ts scene3D): dark asphalt with worn
// paint, warm pavers on squares and pavements, tiles where you sit. Kerbstones are geometry (town.ts).
import { blend } from '../neon';
import { hash } from '../props';
import type { Town } from './town';
import { PAL } from './look';
import type { Steps } from '../work';

type Ctx = CanvasRenderingContext2D;
export type GroundPlan = {
  rows: readonly string[]; CW: number; CH: number;
  /** A carriageway cell and which way it runs (1 north-south, 2 east-west, 0 a crossing). */
  road: (x: number, y: number) => boolean; axis: (x: number, y: number) => 0 | 1 | 2;
  shop: (x: number, y: number) => boolean;
  /** The district's own stone (districts.ts), mixed into every paver. */
  stone?: string;
};
const WALK = 0.16;
const N4 = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const PAVED = new Set(['.', 'b', 'T', 'N', 'K', 'H', 'O', 'W', 'S', 'V', 'f']);

/** Where kerbs go: every edge between a street and anything else, one pavement's width into the street. */
export function kerbs(p: GroundPlan): Pick<Town, 'kerbs' | 'corners'> {
  const out: Town['kerbs'] = [], corners: Town['corners'] = [], edge = 0.5 - WALK + 0.02;
  for (let y = 0; y < p.CH; y++) for (let x = 0; x < p.CW; x++) {
    if (!p.road(x, y)) continue;
    const off = N4.map(([dx, dy]) => !p.road(x + dx, y + dy));
    // Along a side's own x axis: south runs east, north west, east north, west south. Trim where two kerbs meet.
    const ends = [[1, 3], [2, 0], [3, 1], [0, 2]];
    for (const s of [0, 1, 2, 3] as const) if (off[s]) out.push({ x, y, side: s, from: off[ends[s][0]] ? -edge : -0.5, to: off[ends[s][1]] ? edge : 0.5 });
    for (const [a, b, dx, dy] of [[0, 1, 1, -1], [1, 2, 1, 1], [2, 3, -1, 1], [3, 0, -1, -1]]) if (!off[a] && !off[b] && !p.road(x + dx, y + dy)) corners.push({ x: x + 0.5 + dx * (0.5 - WALK / 2), y: y + 0.5 + dy * (0.5 - WALK / 2) });
  }
  return { kerbs: out, corners };
}

/** The paving of the district being painted. */
let STONE: string = PAL.paver;
export function* paintGround(g: Ctx, R: number, p: GroundPlan): Steps {
  STONE = p.stone ? blend(PAL.paver, p.stone, 0.62) : PAL.paver;
  const h = (x: number, y: number, i: number) => hash(x, y, 1000 + i);
  g.save(); g.setTransform(R, 0, 0, R, 0, 0); g.lineCap = 'butt';
  const blob = (px: number, py: number, r: number, rgb: string, a: number) => { const q = g.createRadialGradient(px, py, 0, px, py, r); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(px - r, py - r, r * 2, r * 2); };
  /** Running-bond pavers, each its own shade, with a dark joint and a light top edge. */
  const pave = (x0: number, y0: number, x1: number, y1: number, a: string, b: string, cw = 0.26, ch = 0.13) => {
    g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); g.fillStyle = blend(a, PAL.joint, 0.42); g.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let j = Math.floor(y0 / ch); j * ch < y1; j++) for (let i = Math.floor(x0 / cw) - 1; i * cw < x1; i++) {
      const px = i * cw + (j % 2 ? cw / 2 : 0), py = j * ch, t = hash(i, j, 1100), m = 0.006;
      g.fillStyle = blend(blend(a, b, t), t < 0.3 ? '#7f7389' : t > 0.8 ? '#e8d8dc' : a, 0.13); g.fillRect(px + m, py + m, cw - m * 2, ch - m * 2);
      g.fillStyle = 'rgba(255,240,225,0.1)'; g.fillRect(px + m, py + m, cw - m * 2, 0.009); g.fillStyle = 'rgba(40,24,60,0.07)'; g.fillRect(px + m, py + ch - m - 0.01, cw - m * 2, 0.01);
      if (t > 0.965) { g.fillStyle = 'rgba(60,45,80,0.16)'; g.fillRect(px + m, py + m, cw - m * 2, ch - m * 2); }
    }
    g.restore();
  };
  for (let y = 0; y < p.CH; y++) for (let x = 0; x < p.CW; x++) {
    yield;
    const tm = p.rows[y][x]; if (p.shop(x, y) || tm === '#') continue;
    if (p.road(x, y)) {
      g.fillStyle = PAL.asphalt; g.fillRect(x, y, 1, 1); g.save(); g.beginPath(); g.rect(x, y, 1, 1); g.clip();
      blob(x + h(x, y, 0), y + h(x, y, 1), 0.6, '30,24,46', 0.28); blob(x + h(x, y, 2), y + h(x, y, 3), 0.5, '120,112,146', 0.16);
      // Fine aggregate, tyre-polished tracks, a patch, a crack.
      for (let i = 0; i < 46; i++) { g.fillStyle = i % 3 ? 'rgba(24,18,38,0.22)' : 'rgba(205,195,225,0.13)'; const s = 0.008 + 0.01 * hash(x * 9 + i, y, 1200); g.fillRect(x + hash(x * 7 + i, y, 1201), y + hash(x, y * 7 + i, 1202), s, s); }
      const ax = p.axis(x, y);
      if (ax) for (const t of [0.36, 0.64]) { g.fillStyle = 'rgba(24,18,40,0.11)'; if (ax === 1) g.fillRect(x + t - 0.05, y, 0.1, 1); else g.fillRect(x, y + t - 0.05, 1, 0.1); }
      if (h(x, y, 5) < 0.2) { g.fillStyle = 'rgba(30,24,46,0.42)'; const w = 0.2 + h(x, y, 6) * 0.2, k = 0.16 + h(x, y, 7) * 0.12; g.fillRect(x + 0.3, y + 0.36, w, k); g.strokeStyle = 'rgba(20,14,34,0.6)'; g.lineWidth = 0.012; g.strokeRect(x + 0.3, y + 0.36, w, k); }
      if (h(x, y, 8) < 0.28) { g.strokeStyle = 'rgba(18,13,32,0.55)'; g.lineWidth = 0.011; g.beginPath(); let a = x + 0.2 + h(x, y, 9) * 0.6, b = y + 0.2; g.moveTo(a, b); for (let i = 0; i < 5; i++) { a += (h(x, y, 10 + i) - 0.5) * 0.24; b += 0.06 + h(x, y, 15 + i) * 0.1; g.lineTo(a, b); } g.stroke(); }
      if (h(x, y, 20) < 0.1) { const mx = x + 0.5 + (ax === 1 ? 0.14 : 0), my = y + 0.5 + (ax === 2 ? 0.14 : 0); g.fillStyle = PAL.ink; g.beginPath(); g.arc(mx, my, 0.1, 0, 7); g.fill(); g.fillStyle = PAL.plumLight; g.beginPath(); g.arc(mx, my, 0.088, 0, 7); g.fill(); g.strokeStyle = PAL.plum; g.lineWidth = 0.012; for (const r of [0.062, 0.032]) { g.beginPath(); g.arc(mx, my, r, 0, 7); g.stroke(); } }
      // Paint: centre dashes along a street, zebra bars where it meets a crossing; worn through in places.
      const paint = (a: number, b: number, w: number, d: number, i: number) => { g.fillStyle = `rgba(233,223,224,${0.5 + 0.28 * h(x, y, 30 + i)})`; g.fillRect(a, b, w, d); g.fillStyle = 'rgba(55,52,74,0.5)'; for (let q = 0; q < 5; q++) g.fillRect(a + hash(x * 5 + q, y * 3 + i, 1300) * w, b + hash(x * 3 + i, y * 5 + q, 1301) * d, 0.022, 0.016); };
      if (ax) {
        const near = N4.map(([dx, dy]) => p.road(x + dx, y + dy) && p.axis(x + dx, y + dy) === 0), zeb = ax === 1 ? (near[0] ? 0.05 : near[2] ? 0.73 : -1) : near[3] ? 0.05 : near[1] ? 0.73 : -1;
        if (zeb >= 0) for (let i = 0; i < 5; i++) { const t = 0.2 + i * 0.128; if (ax === 1) paint(x + t, y + zeb, 0.075, 0.22, i); else paint(x + zeb, y + t, 0.22, 0.075, i); }
        else for (const t of [0.12, 0.62]) if (ax === 1) paint(x + 0.485, y + t, 0.03, 0.26, 8); else paint(x + t, y + 0.485, 0.26, 0.03, 9);
      }
      // Pavement strips against everything that isn't street, and a gutter in front of the kerb.
      N4.forEach(([dx, dy], s) => {
        if (p.road(x + dx, y + dy)) return;
        const q = s === 0 ? [x, y, 1, WALK] : s === 1 ? [x + 1 - WALK, y, WALK, 1] : s === 2 ? [x, y + 1 - WALK, 1, WALK] : [x, y, WALK, 1];
        pave(q[0], q[1], q[0] + q[2], q[1] + q[3], STONE, PAL.kerb, 0.16, 0.16);
        const e = s === 0 ? [x, y + WALK + 0.02, 1, 0.045] : s === 1 ? [x + 1 - WALK - 0.065, y, 0.045, 1] : s === 2 ? [x, y + 1 - WALK - 0.065, 1, 0.045] : [x + WALK + 0.02, y, 0.045, 1];
        g.fillStyle = 'rgba(24,17,40,0.38)'; g.fillRect(e[0], e[1], e[2], e[3]);
      });
      g.restore();
    } else if (PAVED.has(tm)) {
      const near = N4.some(([dx, dy]) => p.shop(x + dx, y + dy));
      pave(x, y, x + 1, y + 1, near ? blend(PAL.paverWarm, STONE, 0.3) : STONE, blend(near ? '#d9c2ae' : PAL.kerb, STONE, 0.25));
      // A darker border course along every street, so each block is framed like a rug.
      N4.forEach(([dx, dy]) => { if (!p.road(x + dx, y + dy)) return; const e = [dx > 0 ? x + 0.86 : x, dy > 0 ? y + 0.86 : y, dx ? 0.14 : 1, dy ? 0.14 : 1]; pave(e[0], e[1], e[0] + e[2], e[1] + e[3], blend(PAL.joint, STONE, 0.2), blend(PAL.joint, PAL.plumLight, 0.35), 0.14, 0.14); });
      if (h(x, y, 40) < 0.35) blob(x + h(x, y, 41), y + h(x, y, 42), 0.2 + h(x, y, 43) * 0.2, '60,40,80', 0.2);
      if (h(x, y, 44) < 0.16) for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? '#7da25a' : '#5d8a4e'; g.fillRect(x + Math.round(hash(x + i, y, 1401) * 4) / 4 - 0.008, y + hash(x, y + i, 1402), 0.016, 0.05); }
      // A slotted drain along every seventh row, and now and then a tag somebody rolled onto the stones.
      if (y % 7 === 3 && !near) { g.fillStyle = blend(STONE, PAL.plum, 0.55); g.fillRect(x, y + 0.47, 1, 0.06); g.fillStyle = PAL.ink; for (let i = 0; i < 12; i++) g.fillRect(x + i / 12 + 0.02, y + 0.482, 0.045, 0.036); }
      else if (h(x, y, 45) < 0.07) {
        g.save(); g.translate(x + 0.5, y + 0.5); g.rotate(-Math.PI / 4); g.strokeStyle = h(x, y, 46) < 0.5 ? 'rgba(38,150,160,0.55)' : 'rgba(196,64,150,0.5)'; g.lineWidth = 0.035; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 0.3, 0.5, 5.8); g.stroke();
        g.beginPath(); g.moveTo(-0.14, 0.1); g.lineTo(-0.04, 0); g.lineTo(-0.14, -0.1); g.moveTo(0.02, 0.1); g.lineTo(0.15, 0.1); g.stroke(); g.restore();
      }
    } else if (tm === 'C') {
      // What the tables stand on: tiles, a timber deck or a big woven rug, one per terrace corner, inside a paver border.
      pave(x, y, x + 1, y + 1, STONE, PAL.kerb);
      const mat = Math.floor(hash(x, y, 1510) * 3);
      if (mat === 1) for (let i = 0; i < 7; i++) { g.fillStyle = blend(PAL.wood, i % 2 ? PAL.woodLight : PAL.woodDark, 0.15 + 0.25 * hash(x + i, y, 1511)); g.fillRect(x + 0.06, y + 0.06 + i * 0.127, 0.88, 0.119); g.fillStyle = 'rgba(255,240,220,0.18)'; g.fillRect(x + 0.06, y + 0.06 + i * 0.127, 0.88, 0.012); }
      else if (mat === 2) {
        // A woven runner in quiet stripes with a fringe.
        for (let i = 0; i < 9; i++) { g.fillStyle = blend([PAL.clay, PAL.creamShade, PAL.wood, PAL.creamShade, PAL.teal, PAL.creamShade, PAL.wood, PAL.creamShade, PAL.clay][i], STONE, 0.4); g.fillRect(x + 0.1, y + 0.1 + i * 0.089, 0.8, 0.089); }
        g.fillStyle = PAL.creamShade; for (let i = 0; i < 16; i++) for (const e of [0.055, 0.9]) g.fillRect(x + e, y + 0.115 + i * 0.05, 0.045, 0.016);
      }
      else
      for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const t = hash(x * 6 + i, y * 6 + j, 1500); g.fillStyle = (i + j) % 2 ? blend(PAL.cream, PAL.creamShade, 0.3 + t * 0.5) : blend(PAL.teal, PAL.steel, 0.34 + t * 0.2); g.fillRect(x + 0.08 + i * 0.14 + 0.004, y + 0.08 + j * 0.14 + 0.004, 0.132, 0.132); }
    } else { g.fillStyle = 'rgba(58,40,92,0.2)'; g.fillRect(x, y, 1, 1); }
    // Contact shade against walls: grounds every house.
    N4.forEach(([dx, dy]) => {
      const c = p.rows[y + dy]?.[x + dx]; if (c !== '#' && !p.shop(x + dx, y + dy)) return;
      const a = [x + (dx > 0 ? 1 : 0), y + (dy > 0 ? 1 : 0)], q = g.createLinearGradient(a[0], a[1], a[0] - dx * 0.14, a[1] - dy * 0.14); q.addColorStop(0, 'rgba(26,16,44,0.42)'); q.addColorStop(1, 'rgba(26,16,44,0)'); g.fillStyle = q;
      g.fillRect(dx > 0 ? x + 0.86 : x, dy > 0 ? y + 0.86 : y, dx ? 0.14 : 1, dy ? 0.14 : 1);
    });
  }
  plazas(g, p);
  g.restore();
}
/** Big open squares get something underfoot: a compass in coloured stone, a play court, a circuit in brass, a giant game
 *  board. Paint only, so a square stays as open to walk (and to be seen on) as it was. */
function plazas(g: Ctx, p: GroundPlan) {
  const soft = (c: string, k = 0.28) => blend(c, STONE, k), ring = (r: number, w: number, c: string) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); };
  for (let by = 2; by + 2 < p.CH; by += 4) for (let bx = 2; bx + 2 < p.CW; bx += 4) {
    const open: [number, number][] = []; let built = 0;
    for (let y = by; y < by + 3; y++) for (let x = bx; x < bx + 3; x++) { const t = p.rows[y]?.[x]; if (p.shop(x, y) || t === '#' || t === 'P' || t === 'C') built++; else if (t && 'bTNKSV.W'.includes(t)) open.push([x, y]); }
    if (built || open.length < 6) continue;
    g.save(); g.beginPath(); for (const [x, y] of open) g.rect(x, y, 1, 1); g.clip(); g.translate(bx + 1.5, by + 1.5); g.globalAlpha = 0.95;
    const kind = Math.floor(hash(bx, by, 1600) * 4), a = [PAL.clay, PAL.teal, '#d9a03f', '#8a5a9c'][Math.floor(hash(bx, by, 1601) * 4)], b = a === PAL.teal ? PAL.clay : PAL.teal;
    if (kind === 0) {
      // A compass rose laid in stone.
      ring(1.12, 0.12, soft(PAL.plumLight, 0.35)); ring(1.0, 0.05, soft(PAL.cream, 0.2)); ring(0.62, 0.05, soft(a));
      for (let i = 0; i < 16; i++) { const q = (i / 16) * Math.PI * 2, R = i % 4 === 0 ? 1.0 : i % 2 === 0 ? 0.78 : 0.6; for (const s of [-1, 1]) { g.fillStyle = s > 0 ? soft(i % 4 ? PAL.cream : a, 0.3) : soft(i % 4 ? PAL.plumLight : blend(a, PAL.plum, 0.35), 0.3); g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(q + s * 0.13) * R * 0.42, Math.sin(q + s * 0.13) * R * 0.42); g.lineTo(Math.cos(q) * R, Math.sin(q) * R); g.closePath(); g.fill(); } }
    } else if (kind === 1) {
      // A court: free-throw rings, hopscotch along one side, worn through where people run.
      g.fillStyle = soft(a, 0.55); g.fillRect(-1.3, -1.3, 2.6, 2.6); g.strokeStyle = soft(PAL.cream, 0.12); g.lineWidth = 0.045; g.strokeRect(-1.24, -1.24, 2.48, 2.48); g.beginPath(); g.moveTo(-1.24, 0); g.lineTo(1.24, 0); g.stroke(); ring(0.42, 0.045, soft(PAL.cream, 0.12));
      for (const s of [-1, 1]) { g.fillStyle = soft(b, 0.45); g.fillRect(-0.36, s > 0 ? 0.7 : -1.24, 0.72, 0.54); g.strokeRect(-0.36, s > 0 ? 0.7 : -1.24, 0.72, 0.54); g.beginPath(); g.arc(0, s * 0.7, 0.36, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2 : Math.PI); g.stroke(); }
      for (let i = 0; i < 6; i++) { g.fillStyle = [soft('#d9a03f'), soft(PAL.cream), soft(b)][i % 3]; const w = i % 3 === 1 ? 2 : 1; for (let j = 0; j < w; j++) g.fillRect(-1.18 + i * 0.2, 0.9 + (w === 2 ? j * 0.2 - 0.1 : 0) - 0.02, 0.18, 0.18); }
      for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(164,151,169,0.5)'; g.fillRect(-1.3 + hash(bx + i, by, 1602) * 2.6, -1.3 + hash(bx, by + i, 1603) * 2.6, 0.05, 0.025); }
    } else if (kind === 2) {
      // Traces of a circuit inlaid in brass, running out to every corner.
      g.lineCap = 'round'; g.lineJoin = 'round'; for (let q = 0; q < 4; q++) { g.save(); g.rotate((q * Math.PI) / 2); for (let i = 0; i < 4; i++) { const u = 0.12 + i * 0.13, c = i % 2 ? soft('#d9a03f', 0.3) : soft(PAL.tealLight, 0.35); g.strokeStyle = c; g.lineWidth = 0.032; g.beginPath(); g.moveTo(u - 0.3, 0.42); g.lineTo(u - 0.3, 0.62 + i * 0.05); g.lineTo(u + 0.1, 1.0 + i * 0.02); g.lineTo(u + 0.1 + i * 0.14, 1.28); g.stroke(); g.fillStyle = c; g.beginPath(); g.arc(u + 0.1 + i * 0.14, 1.28, 0.05, 0, 7); g.fill(); } g.restore(); }
      g.fillStyle = soft(PAL.plumLight, 0.25); g.fillRect(-0.44, -0.44, 0.88, 0.88); g.strokeStyle = soft('#d9a03f', 0.25); g.lineWidth = 0.04; g.strokeRect(-0.38, -0.38, 0.76, 0.76);
    } else {
      // A board big enough to play on your feet.
      const s = 0.3; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { g.fillStyle = (i + j) % 2 ? soft(PAL.cream, 0.55 + 0.2 * hash(bx + i, by + j, 1604)) : soft(blend(a, PAL.plum, 0.5), 0.45 + 0.2 * hash(bx + i, by + j, 1605)); g.fillRect(-1.2 + i * s + 0.008, -1.2 + j * s + 0.008, s - 0.016, s - 0.016); } g.strokeStyle = soft(PAL.plumLight, 0.2); g.lineWidth = 0.07; g.strokeRect(-1.25, -1.25, 2.5, 2.5);
    }
    g.restore();
  }
}
