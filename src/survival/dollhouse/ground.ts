// The street seen from above, painted once per district into the ground texture (render.ts scene3D): dark asphalt with worn
// paint, warm pavers on squares and pavements, tiles where you sit. Kerbstones are geometry (town.ts).
import { blend } from '../neon';
import { hash } from '../props';
import type { Town } from './town';
import { PAL } from './look';

type Ctx = CanvasRenderingContext2D;
export type GroundPlan = {
  rows: readonly string[]; CW: number; CH: number;
  /** A carriageway cell and which way it runs (1 north-south, 2 east-west, 0 a crossing). */
  road: (x: number, y: number) => boolean; axis: (x: number, y: number) => 0 | 1 | 2;
  shop: (x: number, y: number) => boolean;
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

export function paintGround(g: Ctx, R: number, p: GroundPlan) {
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
        pave(q[0], q[1], q[0] + q[2], q[1] + q[3], PAL.paver, PAL.kerb, 0.16, 0.16);
        const e = s === 0 ? [x, y + WALK + 0.02, 1, 0.045] : s === 1 ? [x + 1 - WALK - 0.065, y, 0.045, 1] : s === 2 ? [x, y + 1 - WALK - 0.065, 1, 0.045] : [x + WALK + 0.02, y, 0.045, 1];
        g.fillStyle = 'rgba(24,17,40,0.38)'; g.fillRect(e[0], e[1], e[2], e[3]);
      });
      g.restore();
    } else if (PAVED.has(tm)) {
      const near = N4.some(([dx, dy]) => p.shop(x + dx, y + dy));
      pave(x, y, x + 1, y + 1, near ? PAL.paverWarm : PAL.paver, blend(near ? '#d9c2ae' : PAL.kerb, PAL.paver, 0.25));
      // A darker border course along every street, so each block is framed like a rug.
      N4.forEach(([dx, dy]) => { if (!p.road(x + dx, y + dy)) return; const e = [dx > 0 ? x + 0.86 : x, dy > 0 ? y + 0.86 : y, dx ? 0.14 : 1, dy ? 0.14 : 1]; pave(e[0], e[1], e[0] + e[2], e[1] + e[3], blend(PAL.joint, PAL.paver, 0.2), blend(PAL.joint, PAL.plumLight, 0.35), 0.14, 0.14); });
      if (h(x, y, 40) < 0.35) blob(x + h(x, y, 41), y + h(x, y, 42), 0.2 + h(x, y, 43) * 0.2, '60,40,80', 0.2);
      if (h(x, y, 44) < 0.16) for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? '#7da25a' : '#5d8a4e'; g.fillRect(x + Math.round(hash(x + i, y, 1401) * 4) / 4 - 0.008, y + hash(x, y + i, 1402), 0.016, 0.05); }
      // A slotted drain along every seventh row, and now and then a tag somebody rolled onto the stones.
      if (y % 7 === 3 && !near) { g.fillStyle = blend(PAL.paver, PAL.plum, 0.55); g.fillRect(x, y + 0.47, 1, 0.06); g.fillStyle = PAL.ink; for (let i = 0; i < 12; i++) g.fillRect(x + i / 12 + 0.02, y + 0.482, 0.045, 0.036); }
      else if (h(x, y, 45) < 0.07) {
        g.save(); g.translate(x + 0.5, y + 0.5); g.rotate(-Math.PI / 4); g.strokeStyle = h(x, y, 46) < 0.5 ? 'rgba(38,150,160,0.55)' : 'rgba(196,64,150,0.5)'; g.lineWidth = 0.035; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 0.3, 0.5, 5.8); g.stroke();
        g.beginPath(); g.moveTo(-0.14, 0.1); g.lineTo(-0.04, 0); g.lineTo(-0.14, -0.1); g.moveTo(0.02, 0.1); g.lineTo(0.15, 0.1); g.stroke(); g.restore();
      }
    } else if (tm === 'C') {
      // What the tables stand on: tiles, a timber deck or a big woven rug, one per terrace corner, inside a paver border.
      pave(x, y, x + 1, y + 1, PAL.paver, PAL.kerb);
      const mat = Math.floor(hash(x, y, 1510) * 3);
      if (mat === 1) for (let i = 0; i < 7; i++) { g.fillStyle = blend(PAL.wood, i % 2 ? PAL.woodLight : PAL.woodDark, 0.15 + 0.25 * hash(x + i, y, 1511)); g.fillRect(x + 0.06, y + 0.06 + i * 0.127, 0.88, 0.119); g.fillStyle = 'rgba(255,240,220,0.18)'; g.fillRect(x + 0.06, y + 0.06 + i * 0.127, 0.88, 0.012); }
      else if (mat === 2) {
        // A woven runner in quiet stripes with a fringe.
        for (let i = 0; i < 9; i++) { g.fillStyle = blend([PAL.clay, PAL.creamShade, PAL.wood, PAL.creamShade, PAL.teal, PAL.creamShade, PAL.wood, PAL.creamShade, PAL.clay][i], PAL.paver, 0.4); g.fillRect(x + 0.1, y + 0.1 + i * 0.089, 0.8, 0.089); }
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
  g.restore();
}
