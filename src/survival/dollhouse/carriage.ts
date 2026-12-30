// The metro carriage (metro audit, problem 5): three carriages cut open like the city's rooms, in front of a tunnel wall that runs
// past the windows, with a lit station where the train stops. carriage.ts says who is where; this builds the set once, moves it and
// frames you and the inspector together, so the picture closes in as they do. It has a canvas of its own (mobile/src/ui/Carriage).
import * as THREE from 'three';
import { LEG, type Ride, TRAIN } from '../carriage';
import type { Anim, Look } from '../figure';
import { NEON, blend } from '../neon';
import { DROP, type PoseState, SIT_DROP, WL, drive, poseState } from '../pose';
import { strideAt } from '../gait';
import { SCALE } from '../world';
import { Actors, type Person } from './actors';
import { Clay, type Paint, type V3, withDetail } from './clay';
import { gather } from './folk';
import { PAL } from './look';

const { len: LEN, pitch: PITCH, wide: WIDE, cars: CARS, door: DOOR, bench: SEAT, rows: ROWS } = TRAIN;
/** Heights (cells): the wall under the windows, the windows, the roof line, the rail the straps hang from, the wall cut away in front. */
const SILL = 0.3, PANE = 0.58, WALL = 0.8, RAIL = 0.72, CUT = 0.13;
/** The tunnel: how far behind the windows its wall stands, its floor, and how often its lamps come. */
const ROCK = -0.15, BED = -0.34, LAMPS = 2.4;
/** A station is a lit wall this long, its middle in front of what the picture shows. */
const STOP = { half: 4.4, mid: -1.1 } as const;
/** The station hunters just missed you at (follow.ts) has a deep platform, so you see them over the train's roof: where its wall stands,
 *  and where they come running from and stop. */
const HALL = { wall: -2.3, from: -1.75, edge: -0.8 } as const;
const glow = (c: string, o: Partial<Paint> = {}): Paint => ({ c, glow: c, r: 0.008, hi: 0, foot: 1, ...o });
const white = '#ffffff';

/** One carriage, from x 0 to LEN: benches, windows, doors' frames, rails, poles, the painted outside under the cut. */
function car(k: Clay, n: number) {
  const shell = PAL.tealDark, cloth = PAL.teal, floor = blend(PAL.plumLight, PAL.paver, 0.45), [d0, d1] = DOOR;
  // Floor: rubber with a lighter aisle and a yellow edge at the doors.
  k.box(0, -0.05, 0, LEN, 0, WIDE, { c: floor, r: 0.01, foot: 0.7 });
  for (let i = 0; i < 9; i++) k.box(0.05 + i * 0.215, 0, ROWS[0] + 0.2, 0.235 + i * 0.215, 0.004, ROWS[1] - 0.2, { c: blend(floor, PAL.cream, i % 2 ? 0.16 : 0.24), r: 0.002 });
  k.box(d0, 0, 0.0, d1, 0.006, 0.05, { c: PAL.amber, r: 0.002 });
  // The back wall, in pieces round the panes: sill, posts, header with a strip of light and the posters over the windows.
  const wall = (x0: number, x1: number) => {
    k.box(x0, 0, -0.05, x1, SILL, 0, { c: shell, r: 0.012, hi: 0.2 }); k.box(x0, SILL - 0.025, -0.055, x1, SILL + 0.008, 0.018, { c: PAL.cream, r: 0.01, hi: 0.3 });
    const w = (x1 - x0) / 2; for (let i = 0; i <= 2; i++) { const x = x0 + i * w; k.box(Math.max(x0, x - 0.022), SILL, -0.05, Math.min(x1, x + 0.022), PANE, 0, { c: PAL.cream, r: 0.01 }); }
  };
  wall(0, d0); wall(d1, LEN);
  k.box(0, PANE, -0.05, LEN, WALL, 0, { c: PAL.creamShade, top: PAL.cream, r: 0.015, hi: 0.35 });
  for (const [i, c] of [PAL.plumLight, PAL.woodLight, PAL.tealDark, PAL.plumLight].entries()) { const x = [0.08, 0.45, 1.24, 1.61][i], C = blend(c, PAL.plum, 0.35); k.box(x, PANE + 0.045, 0, x + 0.31, PANE + 0.15, 0.008, { c: C, r: 0.004 }); k.box(x + 0.03, PANE + 0.075, 0.008, x + 0.12, PANE + 0.12, 0.012, { c: PAL.cream, r: 0.004 }); k.box(x + 0.15, PANE + 0.1, 0.008, x + 0.27, PANE + 0.115, 0.011, { c: PAL.cream, r: 0.002 }); }
  k.box(0.04, WALL - 0.03, 0.0, LEN - 0.04, WALL - 0.008, 0.035, glow('#ffe2ae', { power: 0.9 }));
  // Over the doors: the line and its stops, the one you are coming to lit.
  k.box(d0 - 0.01, PANE + 0.05, 0, d1 + 0.01, PANE + 0.15, 0.012, { c: PAL.plum, r: 0.006 }); k.box(d0 + 0.03, PANE + 0.097, 0.012, d1 - 0.03, PANE + 0.105, 0.016, { c: PAL.cream, r: 0.002 });
  for (let i = 0; i < 5; i++) k.ball(d0 + 0.045 + i * 0.0675, PANE + 0.101, 0.016, 0.013, 0.013, 0.008, i === 2 ? glow(PAL.amber) : { c: PAL.cream }, 9, 5);
  for (const x of [d0 - 0.03, d1]) k.box(x, 0, -0.05, x + 0.03, PANE, 0.012, { c: PAL.steel, r: 0.01, gloss: 0.4 });
  // Benches: three buckets either side of the doors, under the windows and along the cut side.
  for (const [row, dir] of [[0, 1], [1, -1]] as const) for (const [x0, x1] of [[0.05, 0.71], [1.29, 1.95]]) {
    const z = ROWS[row], back = z - dir * 0.105, w = (x1 - x0) / 3, lo = Math.min(back, back + dir * 0.225), hi = Math.max(back, back + dir * 0.225);
    k.box(x0 + 0.02, 0, z - 0.05, x1 - 0.02, SEAT - 0.045, z + 0.05, { c: PAL.plum, r: 0.012 });
    for (let i = 0; i < 3; i++) { const a = x0 + i * w; k.box(a + 0.006, SEAT - 0.045, lo, a + w - 0.006, SEAT, hi, { c: cloth, r: 0.02, hi: 0.3 }); k.box(a + 0.05, SEAT, lo + 0.07, a + w - 0.05, SEAT + 0.003, hi - 0.03, { c: blend(cloth, PAL.amber, 0.35), r: 0.002 }); const t = row ? 0.2 : 0.285; k.box(a + 0.006, SEAT - 0.02, Math.min(back, back - dir * 0.026), a + w - 0.006, t, Math.max(back, back - dir * 0.026) + 0.004, { c: cloth, r: 0.012, hi: 0.3 }); }
    for (const x of [x0 - 0.012, x1 + 0.012]) k.bend([[x, 0.02, z + dir * 0.1], [x, SEAT + 0.13, z + dir * 0.1], [x, SEAT + 0.16, z + dir * 0.02], [x, SEAT + 0.13, z - dir * 0.08]], 0.011, { c: PAL.amber, gloss: 0.5 }, 9, 7);
  }
  // Poles at the doors and the two rails with their straps, held off the back wall.
  for (const x of [d0 + 0.03, d1 - 0.03]) k.can(x, 0, TRAIN.aisle - 0.13, 0.012, RAIL, { c: PAL.amber, gloss: 0.6, foot: 0.9 }, 9);
  k.tube([[0.04, RAIL, TRAIN.aisle - 0.13], [LEN - 0.04, RAIL, TRAIN.aisle - 0.13]], 0.011, { c: PAL.amber, gloss: 0.6 }, 7);
  for (const x of [0.12, LEN - 0.12]) k.bend([[x, RAIL + 0.03, 0], [x, RAIL + 0.03, 0.2], [x, RAIL, TRAIN.aisle - 0.13]], 0.01, { c: PAL.steel }, 6, 6);
  for (const x of [0.22, 0.38, 0.54, 0.7, 1.3, 1.46, 1.62, 1.78]) strap(k, x + 0.03 * (n % 2), RAIL, TRAIN.aisle - 0.13);
  // The cut side: a low wall with a cream rim, and the painted outside below it down to the wheels.
  k.box(0, -0.22, WIDE, LEN, CUT, WIDE + 0.05, { c: PAL.teal, top: PAL.cream, r: 0.014, hi: 0.55, foot: 0.62 });
  k.box(0.0, -0.045, WIDE + 0.046, LEN, 0.012, WIDE + 0.058, { c: PAL.amber, r: 0.004, hi: 0.1 }); k.box(0.0, 0.028, WIDE + 0.046, LEN, 0.042, WIDE + 0.056, { c: PAL.cream, r: 0.003 });
  for (const x of [d0, d1]) k.box(x - 0.006, -0.2, WIDE + 0.045, x + 0.006, CUT - 0.02, WIDE + 0.056, { c: PAL.tealDark, r: 0.002 });
  for (const x of [0.42, 1.58]) { k.box(x - 0.26, BED + 0.05, WIDE - 0.14, x + 0.26, -0.18, WIDE + 0.02, { c: PAL.ink, r: 0.03 }); for (const w of [-0.15, 0.15]) k.at([x + w, BED + 0.11, WIDE - 0.02], () => { k.lathe(0, 0, [[0.1, 0], [0.105, 0.03], [0.075, 0.045], [0, 0.045]], { c: PAL.plumLight, gloss: 0.5 }, 16); k.lathe(0, 0, [[0.03, 0.04], [0.02, 0.06], [0, 0.06]], { c: PAL.steelLight }, 9); }, [Math.PI / 2, 0, 0]); }
  // Where a carriage ends: a jamb at the back, a step at the front, open between so you see who comes.
  for (const x of [0, LEN]) { const s = x ? -1 : 1; k.box(Math.min(x, x + s * 0.03), 0, -0.05, Math.max(x, x + s * 0.03), WALL, 0.1, { c: PAL.creamShade, top: PAL.cream, r: 0.012, hi: 0.4 }); k.box(Math.min(x, x + s * 0.03), 0, WIDE - 0.12, Math.max(x, x + s * 0.03), CUT, WIDE + 0.05, { c: PAL.creamShade, top: PAL.cream, r: 0.012, hi: 0.4 }); }
}
/** A strap: it swings about the rail (`sway` grows towards the hand). */
function strap(k: Clay, x: number, y: number, z: number) {
  const o = (c: string, sway: number): Paint => ({ c, sway, r: 0.004, hi: 0.15 });
  k.box(x - 0.008, y - 0.05, z - 0.014, x + 0.008, y + 0.012, z + 0.014, o(PAL.plum, 0.2)); k.box(x - 0.005, y - 0.09, z - 0.008, x + 0.005, y - 0.045, z + 0.008, o(PAL.plum, 0.6));
  k.tube([[x, y - 0.085, z], [x, y - 0.145, z - 0.034], [x, y - 0.145, z + 0.034], [x, y - 0.085, z]], 0.0075, o(PAL.cream, 1), 6);
}
/** The rubber between two carriages. */
function bellows(k: Clay, x: number) {
  const g = PITCH - LEN; k.box(x, -0.06, 0.1, x + g, -0.004, WIDE - 0.1, { c: PAL.plum, r: 0.006 });
  for (let i = 0; i < 3; i++) { const a = x + 0.012 + i * (g - 0.02) / 3; k.box(a, 0, -0.02, a + 0.018, WALL - 0.06, 0.1, { c: i % 2 ? PAL.plumMid : PAL.ink, r: 0.006 }); k.box(a, -0.14, WIDE - 0.1, a + 0.018, CUT - 0.03, WIDE + 0.02, { c: i % 2 ? PAL.plumMid : PAL.ink, r: 0.006 }); }
}
function train(): Clay {
  const k = new Clay();
  for (let n = 0; n < CARS; n++) { k.at([-n * PITCH, 0, 0], () => car(k, n)); bellows(k, LEN - (n + 1) * PITCH); }
  return k;
}
/** The two leaves of every door, which slide apart: left ones and right ones are a mesh each. */
function leaves(side: -1 | 1): Clay {
  const k = new Clay(), mid = (DOOR[0] + DOOR[1]) / 2, w = (DOOR[1] - DOOR[0]) / 2;
  for (let n = 0; n < CARS; n++) k.at([mid - n * PITCH + (side * w) / 2, 0, -0.03], () => {
    const h = w / 2 - 0.002, C: Paint = { c: PAL.tealLight, r: 0.008, hi: 0.25 };
    k.box(-h, 0, -0.012, h, SILL - 0.06, 0.012, C); for (const x of [-h, h - 0.03]) k.box(x, SILL - 0.06, -0.012, x + 0.03, PANE, 0.012, C); k.box(-h, PANE - 0.04, -0.012, h, PANE, 0.012, C);
    k.box(side > 0 ? -h : h - 0.012, 0.02, 0.01, side > 0 ? -h + 0.012 : h, PANE - 0.02, 0.018, { c: PAL.ink, r: 0.003 });
  });
  return k;
}
/** The tunnel's wall: dark ribs, cables and a lamp every LAMPS cells. It repeats, so it can run past for ever, as the track does. */
function rocks(): Clay {
  const k = new Clay(), X0 = -9.6, X1 = 7.2, rock = blend(PAL.plum, PAL.ink, 0.45);
  for (let x = X0; x < X1; x += LAMPS / 2) { k.box(x, BED, ROCK - 0.1, x + LAMPS / 2 - 0.01, 2.2, ROCK, { c: rock, r: 0.02, hi: 0.1, foot: 0.7 }); k.box(x - 0.05, BED, ROCK - 0.02, x + 0.05, 2.2, ROCK + 0.035, { c: blend(PAL.plumMid, PAL.ink, 0.35), r: 0.015, hi: 0.2 }); }
  for (const [y, c] of [[0.5, PAL.clayDark], [0.24, PAL.tealDark], [1.02, PAL.plumLight], [1.08, PAL.clayDark]] as const) k.tube([[X0, y, ROCK + 0.03], [X1, y, ROCK + 0.03]], 0.012, { c: blend(c, PAL.ink, 0.3) }, 5);
  for (let x = X0 + LAMPS * 0.25; x < X1; x += LAMPS) for (const y of [0.37, 1.24]) { k.box(x - 0.11, y - 0.035, ROCK, x + 0.11, y + 0.035, ROCK + 0.03, { c: PAL.ink, r: 0.01 }); k.box(x - 0.09, y - 0.018, ROCK + 0.025, x + 0.09, y + 0.018, ROCK + 0.045, glow(PAL.bulb, { power: 1.6 })); }
  return k;
}
function track(): Clay {
  const k = new Clay(), X0 = -9.6, X1 = 7.2;
  // The bed the train runs on, and the near rail with its sleepers.
  k.box(X0, BED - 0.1, ROCK, X1, BED, 3.4, { c: blend(PAL.asphaltDark, PAL.ink, 0.4), r: 0.01 });
  for (let x = X0; x < X1; x += 0.3) k.box(x, BED, WIDE - 0.3, x + 0.12, BED + 0.02, WIDE + 0.24, { c: blend(PAL.woodDark, PAL.ink, 0.35), r: 0.006 });
  k.box(X0, BED + 0.018, WIDE - 0.04, X1, BED + 0.05, WIDE + 0.0, { c: PAL.steel, r: 0.006, gloss: 0.6, hi: 0.4 });
  // The other line, empty, with its own row of small lamps on the kerb between the two.
  for (let x = X0; x < X1; x += 0.3) k.box(x, BED, 1.72, x + 0.12, BED + 0.02, 2.86, { c: blend(PAL.woodDark, PAL.ink, 0.35), r: 0.006 });
  for (const z of [1.94, 2.6]) k.box(X0, BED + 0.018, z, X1, BED + 0.05, z + 0.04, { c: PAL.steel, r: 0.006, gloss: 0.6, hi: 0.4 });
  k.box(X0, BED, 1.36, X1, BED + 0.07, 1.52, { c: blend(PAL.plumMid, PAL.ink, 0.25), r: 0.012, hi: 0.25 });
  for (let x = X0 + LAMPS * 0.5; x < X1; x += LAMPS) { k.box(x - 0.05, BED + 0.07, 1.4, x + 0.05, BED + 0.13, 1.48, { c: PAL.ink, r: 0.01 }); k.box(x - 0.035, BED + 0.085, 1.475, x + 0.035, BED + 0.115, 1.486, glow(PAL.amber, { power: 1.1 })); }
  return k;
}
/** A station's wall: cream tiles, a band in the colour of its district (the `slot` paint), M discs above the train (none behind the windows, where they'd sit on people's heads) and a lit ceiling edge. `z`: where it stands. */
function station(z = ROCK + 0.05): Clay {
  const k = new Clay(), X0 = -STOP.half, X1 = STOP.half, tone: Partial<Paint> = { slot: 1 };
  k.box(X0, BED, z - 0.07, X1, 1.5, z - 0.012, { c: PAL.creamShade, r: 0.01, foot: 0.8 });
  for (let r = 0; r < 14; r++) for (let x = X0 + (r % 2) * 0.09, i = 0; x < X1 - 0.17; x += 0.18, i++) { const y = -0.02 + r * 0.1; if (r === 4 || r === 5) continue; k.box(x + 0.004, y + 0.004, z - 0.014, x + 0.176, y + 0.096, z, { c: blend(PAL.cream, PAL.creamShade, ((i * 7 + r * 3) % 5) * 0.12), r: 0.006, hi: 0.3, gloss: 0.3 }); }
  k.box(X0, 0.385, z - 0.014, X1, 0.575, z + 0.004, glow(white, { ...tone, power: 0.35, r: 0.006 }));
  k.box(X0, 1.0, z, X1, 1.03, z + 0.03, glow('#fff0cf', { power: 1.3 })); k.box(X0, -0.05, z - 0.05, X1, -0.005, -0.055, { c: PAL.paverWarm, r: 0.006 });
  if (z < ROCK) {
    // Down the platform: slabs, the yellow line, and the wall it ends at.
    for (let i = 0, x = X0; x < X1 - 0.1; x += 0.44, i++) for (let j = 0; j < 4; j++) k.box(x + 0.01, -0.005, z + 0.06 + j * 0.44, x + 0.43, 0, z + 0.48 + j * 0.44, { c: blend(PAL.paverWarm, PAL.cream, ((i * 5 + j * 3) % 4) * 0.08), r: 0.004 });
    k.box(X0, -0.005, -0.36, X1, 0.001, -0.3, { c: PAL.amber, r: 0.002 });
    k.box(X0 - 0.06, -0.05, z, X0, 1.5, -0.1, { c: PAL.creamShade, r: 0.01, foot: 0.8 });
  }
  for (let x = X0 + 0.7; x < X1; x += 1.6) k.at([x, 1.22, z + 0.004], () => {
    k.lathe(0, 0, [[0.115, 0], [0.12, 0.012], [0.105, 0.02], [0, 0.02]], { c: PAL.plum, hi: 0.2 }, 22); k.lathe(0, 0, [[0.095, 0.018], [0.095, 0.024], [0, 0.024]], glow(PAL.cream, { power: 0.5 }), 22);
    k.at([0, 0.03, 0], () => k.tube([[-0.045, 0, 0.045], [-0.045, 0, -0.045], [0, 0, 0.018], [0.045, 0, -0.045], [0.045, 0, 0.045]], 0.012, { c: PAL.plum }, 5));
  }, [Math.PI / 2, 0, 0]);
  return k;
}

/** Light in the carriage: warm lamps along the ceiling, the tunnel's lamps sweeping in through the panes, the station's glow, and the
 *  red of the inspector's reader on whatever is near it. Shared by the set and the people (actors.ts `cityLight`). */
const LIGHT = `uniform float uNight; uniform float uStop; uniform float uSweep; uniform float uFast; uniform vec4 uRed; uniform vec4 uTorch; uniform vec3 uAim;
  vec3 cityLight(vec3 p, vec3 n) {
    float x = mod(p.x, ${(PITCH / 2).toFixed(3)}) - ${(PITCH / 4).toFixed(3)}; vec3 L = vec3(-x, 0.98 - p.y, 0.4 - p.z); float d = length(L), a = 1.0 - smoothstep(0.15, 1.7, d);
    vec3 c = vec3(1.0, 0.76, 0.46) * a * (0.3 + 0.7 * max(dot(n, L / d), 0.0)) * 0.62;
    float in_ = exp(-max(p.z, 0.0) * 2.2), q = mod(p.x - uSweep + ${(LAMPS / 2).toFixed(2)}, ${LAMPS.toFixed(2)}) - ${(LAMPS / 2).toFixed(2)};
    c += vec3(1.0, 0.72, 0.4) * exp(-q * q * 9.0) * in_ * 0.32 * uFast * (0.5 + 0.5 * n.y) + vec3(0.62, 0.66, 0.72) * uStop * in_ * 0.3 * (0.6 + 0.4 * n.y);
    // A hunter's flashlight: the lamps seem dimmer beside it, and whatever is in its cone stands out white.
    vec3 q3 = p - uTorch.xyz; float far = length(q3), cone = smoothstep(0.86, 0.95, dot(q3 / max(far, 0.001), uAim));
    c = c * (1.0 - 0.6 * min(uTorch.w, 1.0)) + vec3(0.95, 0.98, 1.0) * uTorch.w * cone * (1.0 - smoothstep(0.3, 3.4, far)) * (0.45 + 0.75 * max(dot(n, -q3 / max(far, 0.001)), 0.0));
    vec3 r = uRed.xyz - p; float e = length(r);
    return c + vec3(1.0, 0.1, 0.16) * uRed.w * pow(1.0 - smoothstep(0.05, 0.85, e), 1.5) * (0.35 + 0.65 * max(dot(n, r / e), 0.0));
  }`;
const SET_V = `attribute vec3 aGlow; attribute vec2 aMat; attribute float aSlot; uniform vec3 uTone; uniform float uTime; uniform float uSwing; varying vec3 vC; varying vec3 vG; varying vec3 vN; varying vec3 vP; varying float vS;
  void main() {
    vec3 t = aSlot > 0.5 ? uTone : vec3(1.0); vC = color * t; vG = aGlow * t; vN = normal; vS = aMat.x;
    vec4 p = modelMatrix * vec4(position, 1.0);
    // Straps all lean the same way, each a little late.
    if (aMat.y > 0.0) { float s = (sin(uTime * 2.1 + position.x * 1.7) * 0.02 + sin(uTime * 5.3 + position.x * 3.1) * 0.006) * uSwing * aMat.y; p.x += s; p.y += abs(s) * 0.2; }
    vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p;
  }`;
const SET_F = `${LIGHT} uniform float uOut; uniform vec2 uGap; varying vec3 vC; varying vec3 vG; varying vec3 vN; varying vec3 vP; varying float vS;
  void main() {
    if (vP.x > uGap.x && vP.x < uGap.y) discard;
    vec3 n = normalize(vN), E = vec3(0.61237, 0.5, 0.61237), L = normalize(vec3(0.15, 0.85, 0.5));
    vec3 amb = mix(vec3(0.24, 0.19, 0.33), vec3(0.42, 0.37, 0.44), n.y * 0.5 + 0.5) * (1.0 - 0.42 * uOut) * (1.0 - 0.4 * min(uTorch.w, 1.0));
    vec3 c = vC * (amb + vec3(0.34, 0.3, 0.27) * max(dot(n, L), 0.0) * (1.0 - 0.6 * uOut) + vec3(0.42, 0.37, 0.3) * uOut * uStop * max(0.0, 1.0 - max(vP.z, 0.0) * 0.55) + cityLight(vP, n) * (1.0 - 0.55 * uOut));
    c += vec3(0.9, 0.78, 0.62) * pow(max(dot(reflect(-L, n), E), 0.0), 14.0) * vS * 0.35 + vG;
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

type Fellow = { a: Anim; pose: PoseState; x: number; z: number };
/** The ring you have on the street, flat on the carriage floor: in a full train it is how you find yourself. */
function youRing() {
  const k = new Clay();
  k.lathe(0, 0, [[0.185, 0], [0.185, 0.008], [0.155, 0.008], [0.155, 0]], { c: '#ffffff', glow: '#ffffff', power: 0.5, slot: 1 }, 32);
  return k;
}
/** The flashlight's light in the air: a cone along +x from its tip, brightest there. */
const BEAM = { long: 1.25, wide: 0.27 } as const;
function lightCone(): THREE.Mesh {
  const g = new THREE.ConeGeometry(BEAM.wide, BEAM.long, 20, 1, true);
  g.rotateZ(Math.PI / 2); g.translate(BEAM.long / 2, 0, 0);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float vX; void main() { vX = position.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying float vX; void main() { gl_FragColor = vec4(vec3(1.0, 0.97, 0.84) * 0.42 * pow(1.0 - vX / ${BEAM.long.toFixed(2)}, 1.3), 1.0); }`,
  });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 5; o.visible = false;
  return o;
}
const TURN = Math.PI / 2;
export class CarriageScene {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  private U: Record<string, THREE.IUniform> = {
    uNight: { value: 0.35 }, uTime: { value: 0 }, uGrid: { value: new THREE.Vector2(1, 1) }, uMask: { value: null as THREE.Texture | null }, uSight: { value: null as THREE.Texture | null }, uEye: { value: new THREE.Vector4() }, uRoom: { value: new THREE.Vector4() }, uRoomK: { value: 0 },
    uSky: { value: new THREE.Color(0.5, 0.45, 0.54) }, uGnd: { value: new THREE.Color(0.24, 0.19, 0.3) }, uBounce: { value: new THREE.Color(0.1, 0.08, 0.08) }, uSun: { value: new THREE.Color(0.62, 0.55, 0.46) }, uSunDir: { value: new THREE.Vector3(0.12, 0.8, 0.58).normalize() },
    uStop: { value: 0 }, uSweep: { value: 0 }, uFast: { value: 0 }, uRed: { value: new THREE.Vector4() }, uTorch: { value: new THREE.Vector4() }, uAim: { value: new THREE.Vector3(1, 0, 0) }, uSwing: { value: 0 },
  };
  private actors: Actors;
  private mats: THREE.ShaderMaterial[] = []; private blank: THREE.DataTexture;
  private tone = { value: new THREE.Color() };
  private walls!: THREE.Mesh; private bed!: THREE.Mesh; private stop!: THREE.Mesh; private hall: THREE.Mesh | null = null;
  /** The tunnel's wall is open from here to here, where the deep platform is. */
  private gap = new THREE.Vector2(1, 0); private doors!: [THREE.Mesh, THREE.Mesh]; private ring!: THREE.Mesh; private beam!: THREE.Mesh;
  private folk = new Map<string, Fellow>();
  /** The stretch of train in the picture, eased. */
  private view: { x0: number; x1: number } | null = null; private last = 0;
  constructor(detail = 1) {
    this.blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat); this.blank.needsUpdate = true; this.U.uMask.value = this.U.uSight.value = this.blank;
    this.scene.background = new THREE.Color(PAL.ink);
    withDetail(detail, () => {
      const inside = this.mat(0), outside = this.mat(1);
      this.mesh(train(), inside); this.bed = this.mesh(track(), outside); this.walls = this.mesh(rocks(), this.mat(1, undefined, this.gap)); this.stop = this.mesh(station(), outside); this.doors = [this.mesh(leaves(-1), inside), this.mesh(leaves(1), inside)];
      this.ring = this.mesh(youRing(), this.mat(0, new THREE.Color(PAL.mint)));
    });
    this.beam = lightCone(); this.scene.add(this.beam);
    this.actors = new Actors(this.U, LIGHT, detail); this.scene.add(this.actors.group);
    void gather();
  }
  private mat(out: number, tone?: THREE.Color, gap = new THREE.Vector2(1, 0)) {
    const m = new THREE.ShaderMaterial({ uniforms: { ...this.U, uOut: { value: out }, uGap: { value: gap }, uTone: tone ? { value: tone } : this.tone }, vertexColors: true, vertexShader: SET_V, fragmentShader: SET_F });
    this.mats.push(m); return m;
  }
  private mesh(k: Clay, m: THREE.Material) {
    const g = new THREE.BufferGeometry(), set = (n: string, a: number[], w: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, w));
    set('position', k.pos, 3); set('normal', k.nor, 3); set('color', k.col, 3); set('aGlow', k.glow, 3); set('aMat', k.mat, 2); set('aSlot', k.slot, 1); g.setIndex(k.idx);
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; this.scene.add(o); return o;
  }
  private fellow(key: string): Fellow { let f = this.folk.get(key); if (!f) { f = { a: { x: 0, y: 0, phase: 0, face: 1, moving: 0 }, pose: poseState(), x: NaN, z: NaN }; this.folk.set(key, f); } return f; }
  /** Somebody at (x, z), sitting in `act` or on their feet. */
  private person(key: string, x: number, z: number, look: Look, seed: number, now: number, ms: number, o: Person['o'], to: { act?: string; yaw: number; run?: boolean; going?: boolean }): Person {
    const f = this.fellow(key), a = f.a, step = Number.isNaN(f.x) ? 0 : Math.hypot(x - f.x, z - f.z) * SCALE;
    // Legs go by the ground covered, as on the street.
    const v = ms > 0 ? (step * 1000) / ms : 0; a.moving = to.going && step > 0 ? Math.min(1, a.moving + 0.15) : a.moving * 0.8; a.run = to.run && step > 0 ? 1 : (a.run ?? 0) * 0.85; a.v = v; a.stride = strideAt(Math.max(v, 3), a.run);
    a.phase += (step / a.stride) * Math.PI * 2; a.x = x; a.y = z; f.x = x; f.z = z;
    const P = drive(f.pose, to.act ?? null, -1, now, false), k = P ? Math.min(1, P[DROP] / SIT_DROP) * P[WL] : 0;
    return { x, y: z, look, a, seed, o: { ...o, pose: P, yaw: to.yaw, perch: k > 0.001 ? { h: SEAT, k, lie: 0 } : undefined } };
  }
  /** Set everything for this moment. `now`: a clock that stands still in a pause; `tones`: the colours of the stations behind and ahead. */
  update(r: Ride, me: { look: Look; hood?: string }, tones: readonly [string, string], now: number, w: number, h: number, calm: boolean) {
    const ms = Math.min(100, Math.max(0, now - this.last)), U = this.U; this.last = now;
    // Outside: the wall runs by, and the nearer station with it.
    const past = r.cells < LEG.cells / 2, at = STOP.mid + (past ? -r.cells : LEG.cells - r.cells), roll = r.cells % LAMPS;
    const close = Math.abs(at - STOP.mid) < STOP.half + 5, deep = close && r.missed.length > 0;
    this.walls.position.x = this.bed.position.x = -roll; this.stop.position.x = at; this.stop.visible = close && !deep;
    // Built the first time somebody misses your train.
    if (deep) (this.hall ??= this.mesh(station(HALL.wall), this.mat(1))).position.x = at;
    if (this.hall) this.hall.visible = deep;
    if (deep) this.gap.set(at - STOP.half, at + STOP.half); else this.gap.set(1, 0); this.tone.value.set(tones[past ? 0 : 1]);
    U.uStop.value = 1 - THREE.MathUtils.smoothstep(Math.abs(at - STOP.mid), 1.5, STOP.half + 1.5); U.uFast.value = calm ? 0 : r.speed * (1 - (U.uStop.value as number)); U.uSweep.value = LAMPS * 0.25 - roll;
    U.uTime.value = now / 1000; U.uSwing.value = calm ? 0 : 0.35 + r.speed;
    const slide = ((DOOR[1] - DOOR[0]) / 2) * 0.86 * r.doors; this.doors[0].position.x = -slide; this.doors[1].position.x = slide;
    // People. Yaw 0 looks along the train to the right, a quarter turn looks at us.
    const people: Person[] = r.riders.filter((q) => q.alpha > 0.02).map((q) => this.person(q.key, q.x, ROWS[q.side], q.look, q.seed, now + q.seed * 9000, ms, { app: q.app, alpha: q.alpha }, { act: q.act, yaw: q.side ? -TURN : TURN }));
    const i = r.inspector, near = i.stage / 5, y = r.you, facing = i.x < y.x ? 0 : Math.PI;
    people.push(this.person('you', y.x, y.z, me.look, 0.31, now, ms, { me: true, big: true, hood: me.hood, pick: { c: NEON.mint, k: 0.35 } }, { act: y.sit ? 'act:sit' : undefined, yaw: y.sit ? TURN : -TURN * 0.98, going: !y.sit }));
    // Left behind on the platform: down they come, the doors shut before they are there, and they run along until the train is gone.
    r.missed.forEach((m, n) => {
      const k = THREE.MathUtils.clamp(r.u / 0.105 - n * 0.22, 0, 1), along = Math.min(1.2, r.cells * 0.7), going = k < 1 || (r.cells > 0 && along < 1.2);
      const x = at - STOP.mid + m.x + 0.75 * k + along, z = HALL.from + (HALL.edge + n * 0.13 - HALL.from) * k;
      people.push(this.person(`missed${m.seed}`, x, z, 'hunter', m.seed * 0.37 % 1, now, ms, { app: m.app, big: true, pick: { c: NEON.danger, k: 0.7 } }, { yaw: k < 1 ? 0.9 : going ? 0.15 : TURN, going, run: true }));
    });
    people.push(this.person('inspector', i.x, i.z, i.hunter ? 'hunter' : 'worker', 0.42, now, ms, { app: i.app, big: true, pick: { c: NEON.danger, k: i.caught ? 1 : 0.8 + 0.2 * near } }, { yaw: i.caught && !i.going ? facing - 0.9 : facing + (i.going ? 0 : 0.5), going: i.going, run: i.run }));
    const seen = new Set(people.map((p) => p.a)); for (const [k, f] of this.folk) if (!seen.has(f.a)) this.folk.delete(k);
    this.actors.update(people, [], now, calm);
    (U.uRed.value as THREE.Vector4).set(i.x + 0.12, 0.3, i.z + 0.12, i.hunter ? 0 : (i.caught ? 2.4 : 1.7) * (calm ? 1 : 0.86 + 0.14 * Math.sin(now / 260)));
    this.torch(i, y, now, calm);
    this.ring.position.set(y.x, 0.006, y.z + (y.sit ? 0.2 : 0)); this.ring.scale.setScalar(calm ? 1 : 1 + 0.045 * Math.sin(now / 350));
    this.frame(i.x, w / Math.max(1, h), ms, r.speed, now, calm);
  }
  /** The hunter's flashlight: it goes from seat to seat, and stays on your face once they have you. */
  private torch(i: Ride['inspector'], you: Ride['you'], now: number, calm: boolean) {
    const at = this.U.uTorch.value as THREE.Vector4, aim = this.U.uAim.value as THREE.Vector3;
    this.beam.visible = i.hunter; at.set(i.x, 0.31, i.z + 0.03, i.hunter ? 2.1 : 0);
    if (!i.hunter) return;
    const to = you.x >= i.x ? 1 : -1, swing = calm || i.caught ? 0 : Math.sin(now / 620) * 0.55, a = i.caught ? Math.atan2(you.z - i.z, you.x - i.x) : (to > 0 ? 0 : Math.PI) + swing;
    at.x += Math.cos(a) * 0.09; at.z += Math.sin(a) * 0.09;
    aim.set(Math.cos(a), i.caught ? 0 : -0.13, Math.sin(a)).normalize();
    this.beam.position.set(at.x, at.y, at.z); this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), aim);
    this.beam.scale.setScalar(i.caught ? Math.max(0.2, Math.hypot(you.x - i.x, you.z - i.z) / BEAM.long) : 1);
  }
  /** The game's own angle on the world. The picture holds you and the inspector, and closes in as they come. */
  private frame(from: number, aspect: number, ms: number, speed: number, now: number, calm: boolean) {
    const want = { x0: Math.min(from - 0.45, -0.25), x1: LEN + 0.12 }, k = 1 - Math.exp(-ms / 420);
    if (!this.view) this.view = want; else { this.view.x0 += (want.x0 - this.view.x0) * k; this.view.x1 += (want.x1 - this.view.x1) * k; }
    const { x0, x1 } = this.view, X = 0.70711, Y = 0.35355, up = 0.86603;
    // On screen: x - z to the right, x + z down, height up.
    const L = (x0 - WIDE) * X, R = x1 * X, top = -(x0 * Y) + (WALL + 0.04) * up, bot = -(x1 + WIDE) * Y - 0.2 * up, pad = 0.05;
    const W = Math.max(R - L + pad * 2, (top - bot + pad * 2) * aspect), H = W / aspect, cx = (L + R) / 2, cy = (top + bot) / 2, shake = calm ? 0 : speed * 0.004;
    const c = this.cam; c.left = -W / 2; c.right = W / 2; c.top = H / 2; c.bottom = -H / 2; c.updateProjectionMatrix();
    const right = new THREE.Vector3(X, 0, -X), above = new THREE.Vector3(-0.35355, up, -0.35355), eye = new THREE.Vector3(0.61237, 0.5, 0.61237);
    const o = right.multiplyScalar(cx + Math.sin(now / 97) * shake * 0.6).add(above.multiplyScalar(cy + Math.sin(now / 61) * shake)); c.position.copy(o).addScaledVector(eye, 20); c.lookAt(o);
  }
  draw(r: THREE.WebGLRenderer) { r.render(this.scene, this.cam); }
  dispose() { this.actors.dispose(); for (const m of this.mats) m.dispose(); this.blank.dispose(); this.scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
}
