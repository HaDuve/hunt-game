// What the game tells you about the street, in the dollhouse look: your ring, where you tapped, the way there, the ping, the
// shard cases, the drone, a stun. render.ts calls these in place of its canvas versions; the meaning, place and timing are the same.
import type { Drone } from '../sim';
import { type Sweep, PLACE, SWEEP, WINDOWS } from '../bugHunt';
import { type Bye, TAIL, type Tail } from '../tail';
import type { Threat } from '../simCore';
import { SCALE, type Pos } from '../world';
import { rnd } from '../hackFx';
import { BOOTH } from '../props';
import { NEON } from '../neon';
import { type FxList, STATE, STOREY } from './marks';
import { PAL } from './look';
import { TAPES_AT } from './hq';

type XY = { x: number; y: number };
const cell = (p: Pos): XY => ({ x: (p.x + 0.5) / SCALE, y: (p.y + 0.5) / SCALE });
const RX = 0.70711, RY = -0.70711;
/** The gold of everything on your GPS. */
export const GOLD = '#ffd646';

/** You: a ring under your shoes in the colour of your cover: mint safe, amber watched or out of their sight, red while a hunter
 *  sees you. Nothing floats over your head, so the ring is the one place that says it. */
export function youDisc(L: FxList, at: XY, h: number, state: Threat, now: number, calm: boolean) {
  L.floor('ring', at.x, at.y, h * STOREY, 0.265 + (calm ? 0 : 0.012 * Math.sin(now / 350)), STATE[state], 1, 2.3, 0.42);
}
/** In a dumpster nobody sees you, you neither: the same ring goes round the dumpster, so you still find yourself. */
export function binDisc(L: FxList, at: XY, h: number, state: Threat, now: number, calm: boolean) {
  L.floor('ring', at.x, at.y, h * STOREY, 0.62 + (calm ? 0 : 0.015 * Math.sin(now / 350)), STATE[state], 1, 1.6, 0.2);
}
/** The colour of your breath: your cover's while hunters are after you, cyan on a sprint with nobody about. */
export const breathColour = (state: Threat) => (state === 'safe' || state === 'watched' ? NEON.cyan : STATE[state]);
/** The same ring as your breath while you run: an arc that empties from the top, and the empty ring blinks once you are winded. */
export function breathRing(L: FxList, at: XY, h: number, breath: number, winded: boolean, state: Threat, now: number, calm: boolean) {
  L.floor('gauge', at.x, at.y, h * STOREY, 0.33, breathColour(state), 1, breath, winded ? (calm ? 0.45 : 0.45 + 0.45 * Math.sin(now / 110)) : 0, -Math.PI * 0.75);
}
/** Code climbing: ones and zeroes in columns `at` (cells), from height `lo` to `hi`. */
function code(L: FxList, at: readonly XY[], lo: number, hi: number, rows: number, now: number, calm: boolean, col: string, r = 0.034) {
  at.forEach((p, i) => {
    for (let j = 0; j < rows; j++) {
      const u = ((calm ? 0 : now / (1500 + 420 * rnd(i, 3))) + j / rows + rnd(i, 4)) % 1;
      L.bit(rnd(i * 7 + j, Math.floor(calm ? 0 : now / 400)) > 0.5 ? 'one' : 'zero', p.x, p.y, lo + (hi - lo) * u, r, col, Math.min(1, 6 * u, 5 * (1 - u)), 0, 1, 0.9);
    }
  });
}
/** An alarm lamp's beat: on for a little more than half of each blink. With reduced motion it just stays lit. */
const blinkOn = (now: number, calm: boolean) => (calm || (now / 420) % 1 < 0.58 ? 1 : 0.12);
/** The line you are hacking in a phone booth (booth.ts), at the phone of the booth in cell `b`. The booth itself says how deep you are:
 *  1 the phone's screen flickers, 2 code climbs all the glass and the crown lamp turns cyan, 3 the lamp blinks alarm red. */
export function boothHack(L: FxList, b: XY, floor: number, now: number, calm: boolean, step = 1) {
  if (step > 1) {
    const { a, b: e } = BOOTH, red = step > 2, lamp = red ? NEON.danger : NEON.cyan, on = red ? blinkOn(now, calm) : 1, f = e + 0.04;
    const cols = [0.2, 0.5, 0.8].map((u) => a + (e - a) * u);
    code(L, [...cols.map((u) => ({ x: b.x + u, y: b.y + e + 0.02 })), ...cols.map((u) => ({ x: b.x + e + 0.02, y: b.y + u }))], 0.2, 0.78, 5, now, calm, red ? NEON.danger : NEON.cyan);
    // The crown: both lit faces in the lamp's colour, its glow round the roof and on the pavement.
    for (const u of [0.15, 0.38, 0.62, 0.85].map((q) => a + (e - a) * q)) { L.bit('block', b.x + u, b.y + f, 0.855, 0.03, lamp, on, 0.46, 1.5, 1); L.bit('block', b.x + f, b.y + u, 0.855, 0.03, lamp, on, -0.46, 1.5, 1); }
    L.bit('glow', b.x + 0.62, b.y + 0.62, 0.92, 0.5, lamp, 0.85 * on, 0, 1, 1);
    L.floor('pool', b.x + 0.5, b.y + 0.5, 0, 0.95, lamp, 0.8 * on);
  }

  const sx = b.x + 0.5, sy = b.y + 0.43, q = calm ? 0.5 : 0.5 + 0.5 * Math.sin(now / 90);
  // The phone's little screen flickers and throws bits of code up the glass.
  L.bit('glow', sx, sy, floor + 0.52, 0.17 + 0.03 * q, NEON.cyan, 0.6 + 0.25 * q, 0, 1, 1);
  if (!calm) for (let i = 0; i < 5; i++) { const t = (now / 900 + i / 5) % 1, u = Math.sin(i * 2.4 + Math.floor(now / 900 + i / 5) * 1.7); L.bit('spark', sx + u * 0.11, sy + 0.02, floor + 0.46 + t * 0.26, 0.022, i % 2 ? NEON.magenta : NEON.cyan, Math.sin(t * Math.PI), t * 2, 1, 1); }
}
/** The same three stages at a computer or a lectern indoors: `at` its screen (cells), `h` the screen's height. */
export function deskHack(L: FxList, at: XY, h: number, now: number, calm: boolean, step: number) {
  const q = calm ? 0.5 : 0.5 + 0.5 * Math.sin(now / 90), red = step > 2, col = red ? NEON.danger : NEON.cyan, on = red ? blinkOn(now, calm) : 1;
  const side = (r: number): XY => ({ x: at.x + RX * r, y: at.y + RY * r });
  if (step === 1) {
    L.bit('glow', at.x, at.y, h, 0.24 + 0.04 * q, col, 0.7 + 0.3 * q, 0, 1, 1);
    if (!calm) for (let i = 0; i < 5; i++) { const t = (now / 900 + i / 5) % 1, p = side(Math.sin(i * 2.4) * 0.15); L.bit('spark', p.x, p.y, h + t * 0.3, 0.03, i % 2 ? NEON.magenta : NEON.cyan, Math.sin(t * Math.PI), t * 2, 1, 1); }
    return;
  }
  code(L, [-0.27, -0.16, -0.05, 0.06, 0.17, 0.28].map(side), h - 0.04, h + 0.5, 5, now, calm, col, 0.038);
  L.bit('glow', at.x, at.y, h + 0.12, 0.55, col, 0.8 * on, 0, 1, 1);
  L.floor('pool', at.x, at.y + 0.25, 0, 0.7, col, 0.8 * on);
  if (red) { const p = side(0.36); L.bit('bang', p.x, p.y, h + 0.36, 0.11, col, on, 0, 1, 0.6); }
}
/** The ping took your decoy: its hologram flares once in its own magenta. `u` 0..1 through the flash. */
export function decoyHit(L: FxList, c: XY, u: number) {
  const k = 1 - u;
  L.bit('glow', c.x, c.y, 0.34, 0.45 + 0.6 * u, NEON.magenta, k, 0, 1, 1);
  L.floor('pool', c.x, c.y, 0, 0.9, NEON.magenta, k); L.floor('shock', c.x, c.y, 0, 0.35 + 1.1 * Math.sqrt(u), NEON.magenta, k, 4, 0.2);
}
/** The walk you tapped: cream stepping stones and a ring where it ends. */
export function walkPath(L: FxList, path: readonly Pos[], h: number) {
  for (let i = 3; i < path.length - 2; i += 4) { const c = cell(path[i]); L.floor('dot', c.x, c.y, h * STOREY, 0.045, PAL.cream, 0.95); }
  const e = cell(path[path.length - 1]); L.floor('ring', e.x, e.y, h * STOREY, 0.17, PAL.cream, 1, 2.2, 0.3);
}
/** The GPS route: gold arrows along the streets, rolling toward the goal. `room`: how many may still be drawn. `onward`: it
 *  leads out of the district, so the arrows run to its very end instead of stopping short of a pin. */
export function goldRoute(L: FxList, path: readonly Pos[], near: (x: number, y: number) => boolean, now: number, onward = false, room = 60) {
  const gap = 0.62, off = (now / 900) % 1; let run = -(off * gap), n = 0;
  for (let i = 1; i < path.length && n < room; i++) {
    const a = cell(path[i - 1]), b = cell(path[i]), d = Math.hypot(b.x - a.x, b.y - a.y);
    run += d; if (run < gap || i < 4) { if (i < 4) run = Math.min(run, gap - off * gap); continue; }
    run -= gap; if (!near(b.x, b.y) || (!onward && path.length - i < 8)) continue;
    // Look a few tiles ahead, so an arrow on a corner leans into the turn.
    const q = cell(path[Math.min(path.length - 1, i + 2)]), p = cell(path[Math.max(0, i - 2)]), end = onward ? 1 : Math.min(1, (path.length - i) / 5);
    L.floor('arrow', b.x, b.y, 0, 0.18, GOLD, end, 0, 0, Math.atan2(q.y - p.y, q.x - p.x)); n++;
  }
}
/** The goal itself: a ring, a slow ripple, and a gold pin standing on it. */
export function goalPin(L: FxList, c: XY, now: number, pin: boolean) {
  const u = (now / 1700) % 1; L.floor('ring', c.x, c.y, 0, 0.4, GOLD, 1, 2.8, 0.35); L.floor('shock', c.x, c.y, 0, 0.4 + 0.5 * u, GOLD, 0.7 * (1 - u), 1.1, 0.12);
  if (pin) L.toy('pin', c.x + 0.612, c.y + 0.612, 0.62 + 0.06 * Math.abs(Math.sin(now / 380)), GOLD, 1, 0, 1.4);
}
/** Stay with them: the leash round your host, from gold to red as you near its edge. */
export function leash(L: FxList, c: XY, r: number, k: number, now: number) { L.floor('dashes', c.x, c.y, 0, r, k > 0.5 ? NEON.danger : GOLD, 0.7 + 0.3 * k, Math.max(12, Math.round(r * 14)), now / 9000); }
/** A ping, on you or on another hacker: a fat white ring where it landed, and a ripple running out to it. */
export function pingRing3(L: FxList, c: XY, r: number, fade: number, now: number, calm = false) {
  const u = (now / 2600) % 1;
  L.floor('ring', c.x, c.y, 0, r, PAL.ping, 0.7 + 0.3 * fade, 5, 0.1);
  if (!calm) L.floor('shock', c.x, c.y, 0, r * (0.35 + 0.65 * u), PAL.ping, 0.7 * fade * (1 - u), 2, 0.05);
}
/** A rumoured shard (or, in its own colour, the backdoor): the search area with a radar arm turning in it. */
export function signalArea(L: FxList, c: XY, r: number, now: number, col: string = NEON.cyan) { L.floor('wedge', c.x, c.y, 0, r, col, 0.95, 1.1, 0, now / 1400); }
/** A shard in its case at the kerb. */
export function shardCase(L: FxList, c: XY, k: number, now: number, seed: number) {
  const u = (now / 1600 + seed) % 1, bob = 0.03 * Math.sin(now / 420 + seed * 9);
  L.floor('pool', c.x, c.y, 0, 0.55, NEON.cyan, k); L.floor('ring', c.x, c.y, 0, 0.2 + 0.26 * u, NEON.cyan, k * (1 - u), 1.6, 0.2);
  L.toy('case', c.x, c.y, 0, NEON.cyan, k, 0.35, 1); L.toy('shard', c.x, c.y, 0.42 + bob, NEON.cyan, k, now / 900 + seed * 6, 1.25); L.bit('glow', c.x, c.y, 0.42 + bob, 0.3, NEON.cyan, 0.45 * k);
}
/** The camera tapes in the archive of the hunters' HQ (cell `c`): they light up their shelf and the floor before it from the moment you are in there. */
export function tapesGlow(L: FxList, c: XY, now: number, calm: boolean) {
  const x = c.x + TAPES_AT.x, y = c.y + TAPES_AT.y, u = (now / 1700) % 1, k = calm ? 0.9 : 0.8 + 0.2 * Math.sin(now / 420);
  L.floor('pool', x, y + 0.2, 0, 0.5, GOLD, 0.9 * k); if (!calm) L.floor('ring', x, y + 0.2, 0, 0.14 + 0.3 * u, GOLD, 1 - u, 1.6, 0.2);
  L.bit('glow', x, y, TAPES_AT.h, 0.3, GOLD, 0.9 * k, 0, 1, 1); L.bit('glow', x, y, TAPES_AT.h, 0.15, GOLD, k, 0, 1, 1);
}
/** The corp's drone over the roofs, its lamp cone and the pool it searches with: cream while it looks, red once it has you. */
export function drone3(L: FxList, dr: Drone, base: number, now: number) {
  const c = cell(dr.pos), y = base * STOREY, lock = dr.phase === 'lock', col = lock ? NEON.danger : PAL.bulb, up = y + 7 * STOREY + 0.05 * Math.sin(now / 330), R = (16 / SCALE) * 0.70711 * (lock ? 0.35 : 1), k = lock ? 0.75 + 0.25 * Math.sin(now / 90) : 0.85;
  L.toy('drone', c.x, c.y, up, lock ? NEON.danger : NEON.cyan, 1, now / 2600, 1.25, 0.08 * Math.sin(now / 410));
  if (dr.phase === 'leave') return;
  L.floor('pool', c.x, c.y, y, R * 1.15, col, k); L.floor(lock ? 'corners' : 'ring', c.x, c.y, y, R, col, k, lock ? 4 : 4.2, 0.1, now / 1500);
  // The cone: soft slices of light, wider toward the ground.
  for (let i = 1; i < 7; i++) { const u = i / 7; L.bit('glow', c.x, c.y, up + (y - up) * u, 0.12 + R * 0.75 * u, col, 0.2 * k * (1 - 0.6 * u)); }
}
/** How high it hangs (cells), and where its fans sit round it: one after the other they turn mint. */
const HANG = 2.1 * STOREY, FANS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const, SIZE = 1.3;
/** The machine at `c`: `mine` fans of four are yours (a part of one is a fan about to turn), its eye in `eye`, looking to `face`. It
 *  leans by `lean`. */
function spy3(L: FxList, c: XY, up: number, face: number, eye: string, mine: number, k: number, size: number, lean: number, now: number, calm: boolean, kFan = k) {
  const yaw = Math.PI / 4 - face, cs = Math.cos(yaw), sn = Math.sin(yaw), S = size * SIZE;
  L.toy('spy', c.x, c.y, up, eye, k, yaw, S, lean);
  for (let i = 0; i < 4; i++) {
    const [x, z] = FANS[i], dx = (x * cs + z * sn) * 0.32 * S, dy = (z * cs - x * sn) * 0.32 * S, next = !calm && mine > i && mine < i + 1 && Math.sin(now / 160) > 0.6;
    // The lean of the body carries its fans: right on the screen is x - y.
    L.toy('fan', c.x + dx, c.y + dy, up + 0.05 * S - Math.tan(lean) * (dx - dy) * Math.SQRT1_2, mine >= i + 1 || next ? NEON.mint : NEON.danger, kFan, calm ? 0.4 : now / 24 + i, S, lean);
  }
}
/** Smooth 0..1. */
const ease = (u: number) => { const v = Math.max(0, Math.min(1, u)); return v * v * (3 - 2 * v); };
/** What the drone was up to in the last frames: when a fan turned, and which way it drifts. Only for the eye. */
const flown = { fans: 0, at: -1e9, x: 0, y: 0, lean: 0, t: 0 };
/** The drone after your friend (tail.ts): what it sees red on the ground, stronger the surer it is of you, the ring you have to stay in
 *  (mint while it links) with the hole right under it, the dots running up to it from your phone, and the machine itself. */
export function tail3(L: FxList, e: Tail, t: number, me: XY, rays: Float32Array, on: boolean, now: number, calm: boolean) {
  const mine = e.phase === 'free' || e.phase === 'own', fans = mine ? 4 : e.link * 4, blink = e.blink && (calm || Math.sin(now / 45) > 0);
  // It comes in over the roofs, from up the street behind them.
  const u = e.phase === 'come' ? ease((t - e.since) / TAIL.come) : 1, back = (1 - u) * 5, c = cell(e.drone);
  c.x -= Math.cos(e.face) * back; c.y -= Math.sin(e.face) * back;
  // A fan that turns shakes the whole machine for a moment; else it leans the way it drifts across the screen.
  if (Math.floor(fans) > flown.fans && e.phase !== 'come') flown.at = now;
  flown.fans = Math.floor(fans);
  const dt = Math.max(1, now - flown.t), jolt = Math.max(0, 1 - (now - flown.at) / 700), want = dt > 300 ? 0 : Math.max(-0.22, Math.min(0.22, (((c.x - c.y) - (flown.x - flown.y)) / dt) * 90));
  flown.lean += (want - flown.lean) * Math.min(1, dt / 250); flown.x = c.x; flown.y = c.y; flown.t = now;
  const sway = calm ? 0 : jolt * 0.35 * Math.sin((now - flown.at) / 55), up = HANG + (1 - u) * 1.6 + (calm ? 0 : 0.04 * Math.sin(now / 330) - 0.12 * jolt * Math.abs(Math.sin((now - flown.at) / 150)));
  const eye = mine ? NEON.mint : blink ? PAL.cream : NEON.danger;
  if (!mine) { const h = 0.5 + 0.5 * e.sure; L.watch(c.x, c.y, rays, 1 / SCALE, [TAIL.sight, TAIL.sight, TAIL.sight], [h, h, h], e.face, u * u); }
  if (e.phase === 'go') {
    L.floor(on ? 'ring' : 'dashes', c.x, c.y, 0, TAIL.ring / SCALE, on ? NEON.mint : NEON.cyan, on ? 0.95 : 0.75, on ? 3 : 18, on ? 0.12 : now / 9000);
    L.floor('dashes', c.x, c.y, 0, TAIL.hole / SCALE, on ? NEON.mint : NEON.cyan, 0.5, 9, 0);
    if (on) for (let i = 0; i < 5; i++) { const v = ((calm ? 0 : now / 900) + i / 5) % 1; L.bit('spark', me.x + (c.x - me.x) * v, me.y + (c.y - me.y) * v, 0.45 + (up - 0.45) * v, 0.055, NEON.mint, 1, 0, 1, 1); }
  }
  L.floor('pool', c.x, c.y, 0, 0.3, '#140c22', 0.5 * u);
  // Glass where it hangs in front of you.
  const deep = c.x + c.y - me.x - me.y, hides = deep > 0.5 && deep < 2.3 && Math.abs(c.x - c.y - me.x + me.y) < 1.1;
  spy3(L, c, up, e.face, eye, fans, hides ? 0.45 : 1, 1, (calm ? 0 : flown.lean) + sway, now, calm, hides ? 0.8 : 1);
  const q = { x: c.x + Math.cos(e.face) * 0.3, y: c.y + Math.sin(e.face) * 0.3 };
  L.bit('glow', q.x, q.y, up, 0.34, eye, blink ? 1 : 0.6);
}
/** It leaves: over to the hunter it follows from now on, down into your hand, or off over the roofs. If it just filmed you, its light
 *  goes white once. `to`: that hunter. The door your friend goes in at stands in light. */
export function bye3(L: FxList, b: Bye, t: number, me: XY, to: XY | null, rays: Float32Array | null, now: number, calm: boolean) {
  const since = t - b.t, u = Math.min(1, since / TAIL.bye), v = ease(u), c = cell(b.at);
  if (b.door) { const d = cell(b.door), k = Math.min(1, since / 2) * Math.max(0, 1 - since / (TAIL.bye * 2)); L.floor('pool', d.x, d.y, 0, 0.9, PAL.bulb, k); L.bit('glow', d.x, d.y, 0.4, 0.6, PAL.bulb, 0.7 * k); }
  if (b.film && rays && since < 1.6) L.watch(c.x, c.y, rays, 1 / SCALE, [TAIL.sight, TAIL.sight, TAIL.sight], [1, 1, 1], b.face, 1 - since / 1.6);
  if (b.film && since < 2) L.bit('glow', c.x + Math.cos(b.face) * 0.3, c.y + Math.sin(b.face) * 0.3, HANG, calm ? 0.5 : 1.3, '#ffffff', 1 - since / 2);
  if (u >= 1) return;
  const col = b.mine ? NEON.mint : NEON.danger, fans = b.mine ? 4 : 0;
  if (b.how === 'hand') { spy3(L, { x: c.x + (me.x - c.x) * v, y: c.y + (me.y - c.y) * v }, HANG + (0.5 - HANG) * v, b.face, col, fans, 1 - ease((u - 0.8) / 0.2), 1 - 0.65 * v, 0, now, calm); return; }
  // Far off it goes until it is out of the picture, never through a wall: it climbs first.
  const w = ease(Math.max(0, (since - (b.film ? 1.2 : 0)) / (TAIL.bye - (b.film ? 1.2 : 0)))), way = to ? Math.atan2(to.y - c.y, to.x - c.x) : b.face, far = to ? Math.min(7, Math.hypot(to.x - c.x, to.y - c.y)) : 6;
  const p = { x: c.x + Math.cos(way) * far * w, y: c.y + Math.sin(way) * far * w }, side = Math.cos(way) - Math.sin(way);
  spy3(L, p, HANG + (to && far < 7 ? 0.7 * Math.sin(Math.PI * w) : 1.5 * w), way, col, fans, to && far < 7 ? 1 : 1 - ease((w - 0.75) / 0.25), 1, calm ? 0 : 0.25 * side * Math.sin(Math.PI * w), now, calm);
}
/** Your friend's drone over the hunter it follows for you. */
export function tailing(L: FxList, c: XY, now: number, calm: boolean) {
  const up = HANG + (calm ? 0 : 0.04 * Math.sin(now / 330)), face = Math.PI / 4 + (calm ? 0 : 0.5 * Math.sin(now / 1700)); spy3(L, c, up, face, NEON.mint, 4, 1, 0.85, 0, now, calm); L.bit('glow', c.x, c.y, up, 0.35, NEON.mint, 0.5);
}
/** A road, metro or van the hunters have shut (speedHunt.ts): a striped barrier across it, its lamps blinking red.
 *  `c`: its middle and the way its planks run. `open`: it lets you through, and its lamps are mint. */
export function roadblock(L: FxList, c: { x: number; y: number; ax: number; ay: number }, open: boolean, now: number, calm: boolean) {
  const S = 4.2, on = blinkOn(now, calm), lamp = open ? NEON.mint : NEON.danger;
  L.toy('barrier', c.x, c.y, 0, lamp, 1, Math.atan2(-c.ay, c.ax), S);
  for (const d of [-0.076 * S, 0.076 * S]) L.bit('glow', c.x + c.ax * d, c.y + c.ay * d, 0.111 * S, 0.2, lamp, 0.9 * on, 0, 1, 1);
}
/** Zapped: fat blue bolts crackle round you while you lie stunned. */
export function stun3(L: FxList, at: XY, h: number, now: number) {
  const g = h * STOREY, f = Math.floor(now / 110);
  for (let i = 0; i < 3; i++) { const a = now / 330 + i * 2.094; L.toy('bolt', at.x + Math.cos(a) * 0.3, at.y + Math.sin(a) * 0.3, g + 0.5 + 0.05 * Math.sin(now / 90 + i * 2), '#ffe14d', 1, 0, 1.35, Math.sin(now / 80 + i) * 0.35); }
  for (let i = 0; i < 6; i++) { const r = (rnd(i, f) - 0.5) * 0.7; L.bit('spark', at.x + RX * r, at.y + RY * r, g + rnd(i, f + 4) * 0.5, 0.06, '#c9f2ff', 1, rnd(i, f + 2) * 3, 1, 1); }
}

// ---------- on the canvas: signs over a hunter's head ----------
const INK = '#1a1128';
/** How tall an alarm sign is, outline and all, in its own `s`. */
export const SIGN_TALL = 18;
/** The alarm over a hunter: a fat enamel sign, red "!" in a chase, amber "?" while they look. It pops in once and then breathes. */
export function alertSign(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, kind: 'chase' | 'look', col: string, now: number, calm: boolean) {
  const hop = calm ? 0 : kind === 'chase' ? Math.abs(Math.sin(now / 140)) * 2.4 : Math.sin(now / 420) * 0.7, R = 8.2 * s;
  ctx.save(); ctx.translate(x, y - hop * s); if (!calm) ctx.rotate(kind === 'chase' ? Math.sin(now / 70) * 0.05 : Math.sin(now / 500) * 0.09);
  // A closed triangle whose three corners are rounded alike, or a disc.
  const plate = (r: number, dy = 0) => {
    ctx.beginPath();
    if (kind !== 'chase') ctx.arc(0, dy, r, 0, 7);
    else {
      const y0 = dy + 1.4 * s, v = [0, 1, 2].map((k) => { const q = -Math.PI / 2 + (k * Math.PI * 2) / 3; return [Math.cos(q) * r, Math.sin(q) * r]; });
      for (let k = 0; k < 3; k++) {
        const P = v[(k + 2) % 3], C = v[k], N = v[(k + 1) % 3];
        ctx.lineTo(C[0] * 0.86 + P[0] * 0.3, y0 + C[1] * 0.86 + P[1] * 0.3);
        ctx.quadraticCurveTo(C[0] * 1.16, y0 + C[1] * 1.16, C[0] * 0.86 + N[0] * 0.3, y0 + C[1] * 0.86 + N[1] * 0.3);
      }
    }
    ctx.closePath();
  };
  ctx.lineJoin = 'round'; ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.lineWidth = 3 * s; plate(R, 1.4 * s); ctx.fill(); ctx.stroke();
  ctx.fillStyle = PAL.cream; plate(R); ctx.fill(); ctx.fillStyle = col; plate(R * 0.84); ctx.fill();
  // The mark itself, drawn (never a font): stem and dot, or hook and dot.
  ctx.strokeStyle = kind === 'chase' ? '#fff4e2' : INK; ctx.fillStyle = ctx.strokeStyle; ctx.lineCap = 'round'; ctx.lineWidth = (kind === 'chase' ? 2.1 : 2.5) * s;
  ctx.beginPath(); if (kind === 'chase') { ctx.moveTo(0, -2.4 * s); ctx.lineTo(0, 0.8 * s); } else { ctx.arc(0, -1.9 * s, 2.3 * s, Math.PI, Math.PI * 2.35); ctx.lineTo(0, 1.3 * s); } ctx.stroke();
  ctx.beginPath(); if (kind === 'chase') ctx.arc(0, 3.7 * s, 1.2 * s, 0, 7); else ctx.arc(0, 4.7 * s, 1.45 * s, 0, 7); ctx.fill(); ctx.restore();
}
/** How sure a patrolling hunter is getting (0..100): an eye that opens as it fills, yellow then amber. */
export function eyeMeter(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, susp: number) {
  const k = Math.min(1, susp / 100), W = 9.5 * s, H = (2 + 4.2 * Math.min(1, k * 1.5)) * s, c = susp >= 50 ? PAL.amber : '#ffe98a';
  const lid = (w: number, h: number) => { ctx.beginPath(); ctx.moveTo(-w, 0); ctx.quadraticCurveTo(0, -h * 1.9, w, 0); ctx.quadraticCurveTo(0, h * 1.9, -w, 0); ctx.closePath(); };
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round';
  ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.lineWidth = 4.4 * s; lid(W, H); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#4c3f68'; ctx.strokeStyle = PAL.cream; ctx.lineWidth = 1.3 * s; lid(W, H); ctx.fill(); ctx.stroke();
  // Fills from the left like a gauge, so the number still reads.
  ctx.save(); lid(W, H); ctx.clip(); ctx.fillStyle = c; ctx.fillRect(-W, -H * 2, W * 2 * k, H * 4); ctx.restore();
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, 0, Math.min(2.7 * s, H * 0.85), 0, 7); ctx.fill(); ctx.fillStyle = '#fff4e2'; ctx.beginPath(); ctx.arc(-0.9 * s, -0.8 * s, 0.75 * s, 0, 7); ctx.fill();
  ctx.restore();
}
/** Roof heat: a small round gauge with a clay rim that fills amber, then red. */
export function heatGauge(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, k: number, col: string, glyph: (x: number, y: number, size: number, c: string) => void) {
  const R = 8.6 * s; ctx.save(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y + 1.2 * s, R + 2.6 * s, 0, 7); ctx.fill(); ctx.fillStyle = PAL.cream; ctx.beginPath(); ctx.arc(x, y, R + 1.2 * s, 0, 7); ctx.fill(); ctx.fillStyle = PAL.plum; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill();
  ctx.fillStyle = col; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; glyph(x, y, 11 * s, '#fff4e2'); ctx.restore();
}
/** The thing in reach: a hairline cream rim with an ink edge round its outline, no blur (HANNES, Dec 2026: 80% thinner). */
export function rimOutline(ctx: CanvasRenderingContext2D, shape: XY[][], col: string, k: number, s: number, now: number) {
  ctx.save(); ctx.globalAlpha = k * (0.85 + 0.15 * Math.sin(now / 260)); ctx.lineJoin = 'round';
  ctx.beginPath(); for (const pts of shape) { pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); }
  const w = Math.max(1, 0.46 * s); ctx.strokeStyle = INK; ctx.lineWidth = w * 1.9; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); ctx.restore();
}

/** A laundry bag's trim, by whose it is: warm colours, because the people who live here own them. */
const TRIMS = [PAL.clay, PAL.teal, PAL.amber, PAL.leaf, '#d98aa8'];
const trimOf = (who: number) => TRIMS[(who + 1) % TRIMS.length];
/** The bag waiting on a laundromat's floor. */
export function laundryBag(L: FxList, at: XY, who: number, k: number) {
  L.floor('pool', at.x, at.y, 0, 0.19, '#1a1128', 0.35 * k); L.toy('laundry', at.x, at.y, 0.008, trimOf(who), k, 0.35, 0.62);
}

/** The washing on line `id`, on the wall whose middle is at `at` (cells): shirts in warm colours, like the bags. `east`: which wall. */
export function washingOut(L: FxList, at: XY, id: number, east: boolean, k: number) { L.toy('washing', at.x, at.y, 0, trimOf(id), k, east ? Math.PI / 2 : 0); }

/** The bag your friend gave you: whose colour it has. */
export const YOUR_BAG = 3;
/** Two bags on the ground before a park bench (cell `c`): yours before you, theirs before them, and `u` (0..1) of the way across. */
export function bagsSwap(L: FxList, c: XY, who: number, u: number) {
  const k = u * u * (3 - 2 * u), [you, them] = [0.66, 0.34], out = 0.09 * Math.sin(Math.PI * k);
  L.toy('laundry', c.x + you + (them - you) * k, c.y + 0.74 + out, 0, trimOf(YOUR_BAG), 1, 0, 0.55);
  L.toy('laundry', c.x + them + (you - them) * k, c.y + 0.74 - out, 0, trimOf(who === YOUR_BAG ? who + 1 : who), 1, 0, 0.55);
}
/** A laundry bag at someone's hip, swinging a little with the walk: this one has clothes to swap. `face`: which way they stand, as in `Anim`; `at` in cells. */
export function bagAtHip(L: FxList, at: XY, face: number, who: number, k: number, now: number, calm: boolean) {
  const fx = face > 0 ? 1 : 0, fy = 1 - fx;
  L.toy('laundry', at.x + fx * 0.02 - fy * 0.17, at.y + fy * 0.02 + fx * 0.17, 0.15 + (calm ? 0 : 0.008 * Math.sin(now / 260)), trimOf(who), k, face > 0 ? 0 : -Math.PI / 2, 0.5);
}

/** How warm your phone is, from far off to right at the bug. */
const WARM = ['#7f93b8', '#5fb4d6', NEON.cyan, '#7ff0c8', NEON.mint] as const;
/** Looking for the bug in a friend's home (bugHunt.ts), in the room at cell `o`: the rings your phone sends out, faster and brighter the
 *  closer you are, the light from outside with the glow in the window before it, the robot on its round, and the router if there is one.
 *  `lit`: it is on you. */
export function sweep3(L: FxList, o: XY, e: Sweep, t: number, light: { pts: XY[]; k: number } | null, near: number, lit: boolean, now: number, calm: boolean) {
  const me = { x: o.x + e.me.x, y: o.y + e.me.y }, u = Math.min(1, (t - e.beatAt) / 3.4), col = WARM[e.level];
  if (e.phase === 'hunt') {
    if (u < 1) for (let i = 0; i <= (e.level > 2 ? 1 : 0); i++) { const v = Math.max(0, u - i * 0.22); L.floor('ring', me.x, me.y, 0.03, 0.07 + v * (0.12 + 0.045 * e.level), col, (1 - u) * (0.55 + 0.11 * e.level), 2 + 0.6 * e.level, 0); }
    L.bit('glow', me.x, me.y, 0.2, 0.05 + 0.02 * e.level, col, (1 - u) * 0.9);
    if (e.look) L.floor('gauge', me.x, me.y, 0.03, 0.12, NEON.cyan, 1, Math.min(1, (t - e.look.since) / (e.look.at === 'close' || e.look.at === 'loud' ? SWEEP.act : SWEEP.look)), 0, -Math.PI * 0.75);
  }
  if (near > 0) { const w = WINDOWS[e.win].mid, k = near * (calm ? 0.8 : 0.7 + 0.3 * Math.sin(now / 90)); L.bit('glow', o.x + w.x, o.y + w.y, 0.3, 0.26, PAL.cream, k); L.bit('glow', o.x + w.x, o.y + w.y, 0.3, 0.12, '#ffffff', k); }
  // The curtain, once you drew it, and the news.
  if (e.shut) L.toy('drape', o.x + 0.54, o.y + 0.092, 0.14, PAL.clay, 1, 0, 1);
  if (t < e.tv) { const k = calm ? 0.8 : 0.75 + 0.15 * Math.sin(now / 170) + 0.1 * Math.sin(now / 67); L.toy('screen', o.x + 1.33, o.y + 0.15, 0.145, '#9fd8ff', 1, 0, 1); L.bit('glow', o.x + 1.33, o.y + 0.2, 0.2, 0.3, '#7fc0ff', 0.7 * k); }
  if (light) { const pts = light.pts.map((p) => ({ x: o.x + p.x, y: o.y + p.y })); L.beam(pts, 1.5 * light.k); L.beam(pts, light.k); if (lit) L.floor('ring', me.x, me.y, 0.03, 0.1, NEON.danger, 1, 3, 0); }
  // The first one comes over to your hand and goes out.
  if (e.got1) { const v = (t - e.got1.since) / 4, a = e.got1.at; if (v < 1) { const w = v * v * (3 - 2 * v), x = o.x + a.x + (e.me.x - a.x) * w, y = o.y + a.y + (e.me.y - a.y) * w, h = 0.14 + 0.16 * Math.sin(v * Math.PI) + 0.08 * v; L.bit('spark', x, y, h, 0.03, NEON.danger, 1 - v ** 4); L.bit('glow', x, y, h, 0.12, NEON.danger, 1 - v ** 4); } }
  // The bug itself, once you have it: a red lamp that still blinks.
  const at = e.bug === 'robot' ? e.robot : PLACE[e.bug].at, to = e.phase === 'found' ? me : null;
  if (to) { const k = calm || Math.sin(now / 130) > -0.2 ? 1 : 0.3; L.bit('spark', to.x + 0.05, to.y + 0.05, 0.3, 0.026, NEON.danger, 1); L.bit('glow', to.x + 0.05, to.y + 0.05, 0.3, 0.075, NEON.danger, k); L.bit('spark', o.x + at.x, o.y + at.y, 0.12, 0.02, NEON.danger, 0.5 * k); }
  const [a, b] = [e.robot, e.look?.at === 'robot' ? 0 : now / 500];
  L.toy('robot', o.x + a.x, o.y + a.y, e.look?.at === 'robot' ? 0.05 : 0.02, NEON.mint, 1, calm ? 0 : Math.sin(b) * 0.5, 1);
  if (e.router) L.toy('router', o.x + PLACE.router.at.x, o.y + PLACE.router.at.y, 0.015, calm || Math.sin(now / 110) > 0 ? NEON.mint : NEON.cyan, 1, 0, 1);
}
