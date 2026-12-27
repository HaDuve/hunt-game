// Every hack's look in the dollhouse style: the same mark, colour and place as HACK_LOOK (hackFx.ts) says, made of clay toys,
// chunky particles and paint on the ground instead of thin lines. The owner's rule holds: whoever knows them can tell which hacks
// run just by looking, so no two share both a colour and a shape, and the ones that sit on you each have their own spot:
//   over the head  focus      at a shoulder, then further out  one floating toy each (HOLD)      at your feet  springs, caltrops, coldtrail
//   round you      regen, jacket
import { HACK_LOOK, SCOUT_H, TRAIL, hacksOn, rnd, scoutCell, trail } from '../hackFx';
import { CITY } from '../city';
import { storiesAt } from '../heights';
import { type SimState, districtLight, grid, roofs } from '../sim';
import { JOKER_FX } from '../jokers';
import { type Pos, SCALE } from '../world';
import type { Toy } from './toys';
import { type FxList, STOREY } from './marks';
import { PAL } from './look';

export type HackStage = {
  now: number; calm: boolean;
  /** You: cells, storeys up, and whether you are out of sight. */
  me: { x: number; y: number; h: number; hidden: boolean };
  hunters: readonly { id: number; x: number; y: number }[]; npcs: readonly { id: number; x: number; y: number }[];
  /** Is this point (cells) on screen, give or take a cell? */
  near: (x: number, y: number) => boolean;
};
/** Screen right and toward the camera, in cells. */
const RX = 0.70711, RY = -0.70711, FX = 0.70711, FY = 0.70711;
const TAU = Math.PI * 2;
const RAINBOW = ['#ff5a6e', '#ff8ad8', '#ffe14d', '#5fe08a', '#4ad0ff', '#a77bff'];

/** Places for the toys round you, in the order they fill: cells to the screen's right, height over your feet. Shoulders, further
 *  out, and your feet last, because a toy there covers half of the one on that shoulder. */
export const HOLD: readonly [number, number][] = [[0.4, 0.46], [-0.4, 0.46], [0.78, 0.3], [-0.78, 0.3], [0.78, 0.66], [-0.78, 0.66], [0.46, 0.2], [-0.46, 0.2]];
/** Cells a held toy is pulled toward the camera. */
const NEAR = 2.6;
/** Which shoulder each toy likes; with several hacks on, whoever comes second takes the first free place. */
const LIKES: Partial<Record<Toy, 0 | 1>> = { lens: 1, shard: 0, heart: 0, radio: 1, pill: 1, coin: 1, bubble: 0, card: 1, ticket: 0, cup: 0, shirt: 1, mask: 1, nodrone: 0, glove: 0, bin: 0, gift: 1, can: 0, bulb: 0, house: 1, sack: 0, tape: 0, barrier: 0 };

/** Fill the list with every running hack. Returns how dark the city should go (0..1, the blackout) and the white-out (flashbang). */
export function hackToys(L: FxList, v: HackStage, s: SimState): { dim: number; white: number } {
  const out = { dim: 0, white: 0 }, on = hacksOn(s);
  if (!on.length) return out;
  const now = v.calm ? v.now * 0.35 : v.now, { x, y } = v.me, g0 = v.me.h * STOREY, meK = v.me.hidden ? 0.4 : 1;
  /** Beside you: `r` cells to the screen's right, `f` toward the camera. */
  const side = (r: number, f = 0): [number, number] => [x + RX * r + FX * f, y + RY * r + FY * f];
  // What floats beside you: one toy per hack, in the first free place round your shoulders, so two at once never overlap.
  const taken: boolean[] = [];
  const hold = (t: Toy, c: string, k: number, size = 1.25, yaw = 0, hop = 0): [number, number, number] => {
    let n: number = LIKES[t] ?? 0; if (taken[n]) { const free = HOLD.findIndex((_, i) => !taken[i]); if (free >= 0) n = free; }
    taken[n] = true;
    const [r, hh] = HOLD[n], [sx, sy] = side(r, 0.06);
    // Pulled straight toward the camera: the same place on screen, in front of the parasols and railings beside you.
    const px = sx + 0.612 * NEAR, py = sy + 0.612 * NEAR, z = g0 + hh + hop + 0.5 * NEAR + 0.014 * Math.sin(now / 420 + n * 2);
    // It grows in and shrinks away; only your being out of sight makes it faint.
    L.toy(t, px, py, z, c, meK, yaw || 0.12 * Math.sin(now / 700 + n), size * 1.45 * Math.min(1, k / meK), 0.07 * Math.sin(now / 520 + n)); return [px, py, z];
  };
  const loop = (ms: number, off = 0) => (now / ms + off) % 1;
  for (const h of on) {
    const look = HACK_LOOK[h.j], c = look.color, k = h.k * (look.on === 'you' ? meK : 1), burst = Math.min(1, h.age / 24);
    switch (h.j) {
      case 'reveal': // A red magnifier, and fat cream radar rings rolling out from you (red rings are the ping's alone).
        hold('lens', c, k, 1.4);
        for (let i = 0; i < 3; i++) { const u = loop(2100, i / 3); L.floor('shock', x, y, g0, 0.35 + u * 4.2, PAL.cream, k * (1 - u) ** 1.1, 5, 0.05); }
        break;
      case 'scan': { // A cyan sonar dish on the ground, and stepping stones to the traced shard.
        hold('shard', c, k, 1.75, now / 900); L.floor('wedge', x, y, g0, 1.5, c, k, 1.5, 0, now / 620);
        const cl = s.clues.find((q) => q.d === s.d && q.known && q.r <= 4);
        if (cl) route(L, x, y, (cl.hint.x + 0.5) / SCALE, (cl.hint.y + 0.5) / SCALE, g0, c, k, now, 'arrow');
        break;
      }
      case 'regen': L.toy('cage', x, y, g0, c, k, now / 2600, 1); break;
      case 'adrenaline': { // Red wind behind you, and a ring that beats like a heart.
        const u = loop(900), beat = Math.max(Math.exp(-((u - 0.05) ** 2) / 0.003), 0.8 * Math.exp(-((u - 0.26) ** 2) / 0.003));
        L.floor('ring', x, y, g0, 0.3 + 0.07 * beat, c, k, 2.4 + 2.4 * beat, 0.35 + 0.3 * beat);
        hold('heart', c, k, 1.05 + 0.4 * beat);
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1], b = trail[i], age = (v.now - b.t) / 900;
          if (age > 1) continue;
          const dx = b.x - a.x, dy = b.y - a.y, sx = (dx - dy) * 0.70711, sy = (dx + dy) * 0.35355, rot = Math.atan2(sy, sx);
          for (const hh of [0.14, 0.27, 0.4]) L.bit('streak', (a.x + b.x) / 2, (a.y + b.y) / 2, a.h * STOREY + hh, 0.03, c, k * (1 - age), rot, 7, 0.7);
        }
        break;
      }
      case 'caltrops': // Spikes ring your feet, more lie where you ran; every chaser drags a hazard ring.
        for (const st of trail) L.toy('spike', st.x + st.side * 0.07 * RX, st.y + st.side * 0.07 * RY, st.h * STOREY + 0.012, c, k * (1 - (v.now - st.t) / TRAIL.keep), st.t, 1.15);
        for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.02; L.toy('spike', x + Math.cos(a) * 0.38, y + Math.sin(a) * 0.38, g0 + 0.012, c, k, i * 2.1, 1.5); }
        for (const hu of v.hunters) if (s.hunters[hu.id]?.mode === 'chase') L.floor('hazard', hu.x, hu.y, 0, 0.36, c, k, 0, now / 1400);
        break;
      case 'scanner': { // A pocket scanner, radio waves coming off its aerial.
        const [px, py, z] = hold('radio', c, k, 1.5); for (let i = 0; i < 3; i++) { const u = loop(1300, i / 3), [ox, oy] = [px + RX * (0.08 + u * 0.12), py + RY * (0.08 + u * 0.12)]; L.bit('arc', ox, oy, z + 0.23 + u * 0.08, 0.05 + u * 0.06, c, k * Math.sin(Math.min(1, u * 1.15) * Math.PI), -0.7, 1, 0.6); }
        break;
      }
      case 'pills': { // A fat capsule, sparks running round it.
        const [px, py, z] = hold('pill', c, k, 1.6); for (let i = 0; i < 4; i++) { const a = now / 260 + i * 1.571; L.bit('spark', px + RX * Math.cos(a) * 0.21, py + RY * Math.cos(a) * 0.21, z + Math.sin(a) * 0.21, 0.07, '#c9f2ff', k, a, 1, 1); }
        break;
      }
      case 'focus': L.toy('halo', x, y, g0 + 0.655 + 0.01 * Math.sin(now / 380), c, k, now / 900, 1.5, 0.12); break;
      case 'coin': { // A gold coin with a clover on it flips beside you.
        const hop = Math.abs(Math.sin(loop(1500) * Math.PI)); hold('coin', c, k, 1.75, 0.785 + 0.9 * Math.sin(now / 340), 0.1 * hop); break;
      }
      case 'silver': { // Sweet talk: a pink bubble, curls drifting off it.
        const [px, py, z] = hold('bubble', c, k, 1.15); for (let i = 0; i < 2; i++) { const u = loop(1700, i / 2); L.bit('curl', px + RX * (0.17 + u * 0.18), py + RY * (0.17 + u * 0.18), z + 0.15 + u * 0.1, 0.07, c, k * Math.sin(u * Math.PI), 1.2, 1.1, 0.4); }
        break;
      }
      case 'badge': hold('card', c, k, 1.35); break;
      case 'ticket': hold('ticket', c, k, 1.45, 0.3 * Math.sin(now / 460)); break; // It flutters like paper.
      case 'coffee': { // A cup to go, steaming.
        const [px, py, z] = hold('cup', c, k, 1.35); for (let i = 0; i < 3; i++) { const u = loop(1900, i / 3); L.bit('curl', px + (rnd(i, 2) - 0.5) * 0.06, py, z + 0.2 + u * 0.24, 0.06 + 0.03 * u, c, k * 0.85 * Math.sin(u * Math.PI), 0.3 * Math.sin(now / 400 + i * 2), 0.8, 0.15); }
        break;
      }
      case 'jacket': { // A jacket that can't settle on a colour, and one band of it sweeping over you.
        const u = 0.5 + 0.5 * Math.sin(now / 520), col = RAINBOW[Math.floor(now / 260) % 6]; hold('shirt', col, k, 1.3); L.toy('hoop', x, y, g0 + 0.08 + u * 0.3, col, k, 0, 0.88);
        break;
      }
      case 'mask': { // A cream mask that glitches: red and cyan blocks jump off its edges.
        const f = Math.floor(now / 110), [px, py, z] = hold('mask', c, k, 1.35); for (let i = 0; i < 5; i++) { if (rnd(i, f) < 0.3) continue; const q = (i % 2 ? 1 : -1) * (0.2 + rnd(i, f + 1) * 0.05); L.bit('block', px + RX * q, py + RY * q, z + (rnd(i, f + 2) - 0.5) * 0.24, 0.016, i % 2 ? '#2ee6ff' : c, k, 0, 2 + rnd(i, f + 3) * 2, 0.55); }
        break;
      }
      case 'dronejam': { // A drone struck out by a violet ring, static spitting round it.
        const [px, py, z] = hold('nodrone', c, k, 1.35), f = Math.floor(now / 90); for (let i = 0; i < 4; i++) { const a = rnd(i, f) * Math.PI * 2, q = 0.27 * Math.cos(a); L.bit('spark', px + RX * q, py + RY * q, z + 0.27 * Math.sin(a), 0.06, c, k, rnd(i, f + 2) * 3, 1, 0.9); }
        break;
      }
      case 'scout': { // Your drone, a mint ring on the ground under it and a dotted line of light down to it.
        if (!s.scout) break;
        const q = scoutCell(s.scout), up = SCOUT_H * STOREY + 0.05 * Math.sin(now / 330);
        L.toy('drone', q.x, q.y, up, c, 1, now / 1800, 1.7, 0.08 * Math.sin(now / 410));
        L.floor('pool', q.x, q.y, 0, 0.8, c, k * 0.8); L.floor('ring', q.x, q.y, 0, 0.5, c, k, 3.4, 0.15);
        for (let i = 1; i < 6; i++) L.bit('glow', q.x, q.y, (up * i) / 6, 0.1, c, k * 0.6);
        break;
      }
      case 'springs': { // Lime springs pump beside your shoes, and every step leaves a glowing print.
        for (const d of [-1, 1]) { const [px, py] = side(d * 0.085, 0.07); L.toy('coil', px, py, g0 + 0.004, c, k, d * now / 500, 1.0 + 0.4 * Math.abs(Math.sin(now / 230 + d))); }
        prints(L, v.now, c, k); break;
      }
      case 'gloves': { // A padded glove, and every ladder in sight lights up rung by rung.
        hold('glove', c, k, 1.3);
        for (const l of roofs(s).ladders) {
          const fx = (l.foot.x + 0.5) / SCALE, fy = (l.foot.y + 0.5) / SCALE; if (!v.near(fx, fy)) continue;
          // On the wall itself, a finger's width out.
          const wx = l.face === 'S' ? l.foot.x / SCALE : l.cell.x + 1.05, wy = l.face === 'S' ? l.cell.y + 1.05 : l.foot.y / SCALE, H = storiesAt(CITY[s.d], l.cell.x, l.cell.y) * STOREY, n = Math.max(2, Math.round(H / 0.2)), sweep = loop(1500);
          for (let i = 0; i <= n; i++) { const u = i / n, hot = Math.max(0, 1 - Math.abs(u - sweep * 1.3) * 5); L.bit('block', wx, wy, 0.05 + u * H, 0.022 + 0.01 * hot, c, k * (0.75 + 0.25 * hot), l.face === 'S' ? 0.46 : -0.46, 3.6, 0.35 + 0.65 * hot); }
          L.floor('ring', fx, fy, 0, 0.26, c, k, 2.2, 0.3);
        }
        break;
      }
      case 'binmap': { // A green pin bobs over every bin in sight, steps lead to the nearest.
        hold('bin', c, k, 1.2); const g = grid(s); let best: { x: number; y: number; d: number } | null = null;
        for (let j = 0; j < g.CH; j++) for (let i = 0; i < g.CW; i++) {
          if (g.rows[j][i] !== 'b' || !v.near(i, j)) continue;
          const d = Math.hypot(i + 0.5 - x, j + 0.5 - y); if (!best || d < best.d) best = { x: i + 0.5, y: j + 0.5, d };
          L.toy('pin', i + 0.5, j + 0.5, 0.42 + 0.04 * Math.sin(now / 260 + i), c, k, 0, 1.05); L.floor('corners', i + 0.5, j + 0.5, 0, 0.5, c, k, 2.6);
        }
        if (best && best.d > 0.8) route(L, x, y, best.x, best.y, g0, c, k, now, 'dot');
        break;
      }
      case 'gift': // A wrapped box, and pink hearts over every local near you.
        hold('gift', c, k, 1.2);
        for (const n of v.npcs) for (let i = 0; i < 2; i++) { const u = loop(1500, rnd(n.id, 5) + i / 2), o = (rnd(n.id + i, 6) - 0.5) * 0.24; L.bit('heart', n.x + RX * o, n.y + RY * o, 0.6 + u * 0.24, 0.075 + 0.04 * Math.sin(u * Math.PI), c, k * Math.min(1, 2.4 * Math.sin(u * Math.PI)), 0.25 * Math.sin(now / 260 + n.id), 1, 0.35); }
        break;
      case 'flashbang': // A white burst out of the canister; hunters it blinded see stars.
        hold('can', '#ffe14d', k, 1.3);
        out.white = Math.max(0, 0.72 - burst * 5.5);
        if (burst < 1) { L.bit('glow', x, y, g0 + 0.34, 1.5 * (1 - burst), '#fff6df', 1 - burst); L.floor('shock', x, y, g0, 0.4 + burst * 5, PAL.cream, k * (1 - burst), 5, 0.2); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, r = 0.46 + burst * 1.6; L.bit('spark', x + RX * Math.cos(a) * r + 0.612, y + RY * Math.cos(a) * r + 0.612, g0 + 0.84 + Math.sin(a) * r, (i % 2 ? 0.1 : 0.15) * (1 - burst), '#fff6df', k, a, 1, 1); } }
        for (const hu of v.hunters) {
          const H = s.hunters[hu.id]; if (!H || Math.hypot(H.pos.x - s.runner.pos.x, H.pos.y - s.runner.pos.y) > JOKER_FX.flashbang.range * 1.5) continue;
          for (let i = 0; i < 4; i++) { const a = now / 320 + (i * TAU) / 4; L.bit('spark', hu.x + Math.cos(a) * 0.2, hu.y + Math.sin(a) * 0.2, 0.7, 0.065, '#ffe14d', k, now / 400 + i, 1, 0.8); }
        }
        break;
      case 'blackout': { // The city dims; dead lamps drop sparks.
        hold('bulb', c, k, 1.7); out.dim = 0.3 * k; const f = Math.floor(now / 160);
        for (const l of districtLight(s.d, s.t).sources) {
          const lx = (l.x + 0.5) / SCALE, ly = (l.y + 0.5) / SCALE; if (l.kind !== 'lamp' || !v.near(lx, ly)) continue;
          const seed = Math.round(l.x * 7 + l.y * 13), u = loop(900, rnd(seed, 3)), hot = rnd(seed, f) > 0.45 ? 1 : 0;
          if (hot) { L.bit('glow', lx, ly, 0.88, 0.34, c, k * 0.8); L.bit('spark', lx, ly, 0.88, 0.1, c, k, rnd(seed, f) * 3, 1, 1); }
          for (let i = 0; i < 4; i++) { const a = rnd(seed + i, 5) * TAU, r = u * 0.24; L.bit('crumb', lx + Math.cos(a) * r, ly + Math.sin(a) * r, 0.88 + 0.1 * u - 0.9 * u * u, 0.017, c, k * (1 - u), i, 1, 1); }
        }
        break;
      }
      case 'smoke': // A grey ring rolls out along the ground as it lands (the cloud draws itself, fx3d.ts).
        if (burst >= 1) break;
        L.floor('shock', x, y, g0, 0.5 + 1.7 * Math.sqrt(burst), c, k * (1 - burst), 4, 0.4);
        break;
      case 'decoy': { // Your magenta double (drawn as a hologram by the actors), on a projector's target.
        const dc = s.ping.decoy; if (!dc || dc.d !== s.d) break;
        const qx = (dc.at.x + 0.5) / SCALE, qy = (dc.at.y + 0.5) / SCALE; L.floor('corners', qx, qy, 0, 0.38, c, k, 2.6, 0, now / 1800); L.floor('pool', qx, qy, 0, 0.7, c, k);
        for (let i = 0; i < 5; i++) { const u = loop(1500, i / 5), a = rnd(i, 8) * TAU; L.bit('block', qx + Math.cos(a) * 0.2, qy + Math.sin(a) * 0.2, u * 0.7, 0.02, c, k * (1 - u), 0, 1, 0.9); }
        break;
      }
      case 'safehouse': { // A gold shaft of light on the safe flat, and a pin on its doorstep.
        hold('house', c, k, 1.25); const e: Pos | null = s.escort && s.escort.npc === null ? s.escort.at : null; if (!e) break;
        const qx = (e.x + 0.5) / SCALE, qy = (e.y + 0.5) / SCALE; L.bit('glow', qx, qy, 1.1, 1.7, c, k * 0.8, 0, 0.2); L.floor('ring', qx, qy, 0, 0.4, c, k, 3, 0.4); L.floor('pool', qx, qy, 0, 0.9, c, k); L.toy('pin', qx, qy, 0.12 + 0.05 * Math.sin(now / 300), c, k, 0, 1.35);
        for (let i = 0; i < 6; i++) { const u = loop(2200, i / 6), a = i * 2.4 + u * 3; L.bit('spark', qx + Math.cos(a) * 0.28, qy + Math.sin(a) * 0.28, u * 1.5, 0.045, c, k * Math.sin(u * Math.PI), a, 1, 0.8); }
        break;
      }
      case 'rations': { // A crate comes down on a parachute, then bursts into crumbs.
        const u = Math.min(1, burst / 0.6), [px, py] = side(0.26, 0.16), hh = g0 + 0.01 + (1 - u) * 1.1, sway = 0.14 * Math.sin(now / 330) * (1 - u);
        L.toy('crate', px, py, hh, PAL.clay, k, 0.3, 1.15, sway); if (u < 1) L.toy('chute', px, py, hh, c, k, now / 2400, 1.15, sway);
        else for (let i = 0; i < 8; i++) { const w = (burst - 0.6) / 0.4, a = rnd(i, 9) * TAU; L.bit('crumb', px + Math.cos(a) * 0.32 * w, py + Math.sin(a) * 0.32 * w, g0 + 0.14 + 0.5 * w - 0.6 * w * w, 0.026, c, k * (1 - w), i, 1); }
        break;
      }
      case 'stash': { // A sack beside you spills a fountain of gold.
        const [px, py, z] = hold('sack', c, k, 1.35); for (let i = 0; i < 12; i++) { const u = loop(1150, rnd(i, 2)), q = (rnd(i, 4) - 0.35) * 0.5 * u; L.bit(i % 3 ? 'spark' : 'crumb', px + RX * q, py + RY * q, z + 0.2 + 1.1 * u - 1.4 * u * u, i % 3 ? 0.06 : 0.035, c, k * Math.min(1, 3 * (1 - u)), i + now / 300, 1, 0.75); }
        L.floor('ring', x, y, g0, 0.36, c, k, 2.6, 0.3); break;
      }
      case 'coldtrail': // Frost blooms under you and snow comes down.
        L.floor('frost', x, y, g0, 0.3 + 0.42 * Math.sqrt(burst), c, k, 2.6, 0, 0.2);
        for (let i = 0; i < 9; i++) { const u = loop(2300, rnd(i, 1)), [px, py] = side((i % 2 ? 1 : -1) * (0.2 + 0.28 * rnd(i, 2)) + 0.04 * Math.sin(now / 400 + i), (rnd(i, 6) - 0.5) * 0.5); L.bit('flake', px, py, g0 + 0.85 * (1 - u), 0.065 + 0.02 * rnd(i, 5), i % 2 ? c : '#ffffff', k * Math.min(1, 4 * u, 4 * (1 - u)), u * 2 + i, 1, 0.4); }
        break;
      case 'datatape': { // A cassette, green ones and zeroes raining out of it.
        const [px, py, z] = hold('tape', c, k, 1.3); for (let i = 0; i < 9; i++) { const u = loop(1000 + 160 * rnd(i, 3), rnd(i, 7)), q = ((i % 4) - 1.5) * 0.07; L.bit((i * 7 + Math.floor(now / 300)) % 3 ? 'one' : 'zero', px + RX * q, py + RY * q, z - 0.13 - u * 0.3, 0.05, c, k * Math.min(1, 5 * u, 3 * (1 - u)), 0, 0.8, 0.8); }
        break;
      }
      case 'gatecrash': { // A small roadblock of your own, its two lamps blinking police blue in turn.
        const [px, py, z] = hold('barrier', c, k, 1.15, 0, -0.07);
        for (const d of [-1, 1]) L.bit('glow', px + RX * d * 0.12, py + RY * d * 0.12, z + 0.19, 0.17, c, k * (loop(700, d > 0 ? 0.5 : 0) < 0.5 ? 1 : 0.12), 0, 1, 1);
        break;
      }
      case 'scapegoat': { // The target on you comes off and flies away to somebody else.
        const u = Math.max(0, (burst - 0.4) / 0.6), [px, py] = side(0.4 + 2.6 * u * u, 0.3);
        L.toy('target', px, py, g0 + 0.5 + 0.5 * Math.sin(u * 2.4), c, meK * Math.min(1, k / meK), u * 9, 1.9 * (1 - 0.6 * u), 0.1);
        for (let i = 1; i < 5; i++) { const w = u - i * 0.07; if (w <= 0) break; const [qx, qy] = side(0.4 + 2.6 * w * w, 0.3); L.bit('crumb', qx, qy, g0 + 0.5 + 0.5 * Math.sin(w * 2.4), 0.03, c, k * (1 - i / 5), i, 1, 0.8); }
        break;
      }
      case 'implant': { // A cyan chip spins down into your chest.
        const u = Math.min(1, burst / 0.75), [px, py] = side(0.03 + 0.42 * (1 - u), 0.26), hh = g0 + 0.27 + (1 - u) * 0.35; L.toy('chip', px, py, hh, c, k * (burst < 0.85 ? 1 : (1 - burst) / 0.15), now / 220 * (1 - u) + 0.78, 2.2 - 0.6 * u, 0.9 * u);
        L.bit('glow', px, py, hh, 0.26, c, k * 0.6); if (u >= 1) L.floor('shock', x, y, g0, 0.2 + (burst - 0.75) * 3, c, k * (1 - burst) * 4, 2.4, 0.3);
        break;
      }
    }
  }
  return out;
}
/** Marks marching from you to a place: `dot` stepping stones or `arrow` chevrons. */
export function route(L: FxList, x0: number, y0: number, x1: number, y1: number, h: number, c: string, k: number, now: number, kind: 'dot' | 'arrow') {
  const d = Math.hypot(x1 - x0, y1 - y0), gap = 0.42, n = Math.min(24, Math.floor((d - 0.5) / gap)), a = Math.atan2(y1 - y0, x1 - x0), o = (now / 700) % 1;
  for (let i = 0; i < n; i++) { const t = 0.45 + (i + o) * gap, e = Math.min(1, (t - 0.45) * 4, (d - t) * 4); L.floor(kind, x0 + Math.cos(a) * t, y0 + Math.sin(a) * t, h, kind === 'dot' ? 0.085 : 0.15, c, k * e, 0, 0, a); }
}
/** Shoe prints glowing where you walked. */
function prints(L: FxList, now: number, c: string, k: number) {
  for (let i = 1; i < trail.length; i++) { const p = trail[i], q = trail[i - 1], a = Math.atan2(p.y - q.y, p.x - q.x), o = 0.06 * p.side; L.floor('foot', p.x - Math.sin(a) * o, p.y + Math.cos(a) * o, p.h * STOREY, 0.1, c, k * (1 - (now - p.t) / TRAIL.keep), 0, 0, a); }
}
