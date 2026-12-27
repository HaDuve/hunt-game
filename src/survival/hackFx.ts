// What every hack looks like while it runs (owner QA, Dec 2026: "every hack should cause some kind of visual effect on the
// player character or the world during its duration, everything visibly distinct; an advanced player should be able to
// tell which hacks are active just by looking"). One look per hack, each with its own colour and its own kind of mark:
// rings, orbits, trails and particles on you, or marks on the hunters, locals, bins, ladders and lamps it acts on.
// One-shot hacks flash for HACK_FLASH (3 s at 1×). Drawn on the 2D canvas, so the 2D and 3D views both show them.
//
// The rules never read any of this: sim.ts only notes when each hack ran and until when it shows (`s.hackFx`).
import type { Joker } from './jokers';
import { ALL_JOKERS, JOKER_FX } from './jokers';
import { type Pos, SCALE } from './world';
import { CITY } from './city';
import { storiesAt } from './heights';
import { type SimState, buffOn, grid, roofs, districtLight, blackout, HACK_FLASH, MIN_PER_SEC } from './sim';
import { t } from './i18n';

/** Where a hack's look sits and what it is: one line each, so the set can be checked for clashes (hackFx.test.ts). */
export type HackLook = { on: 'you' | 'world' | 'hunters' | 'locals'; mark: string; color: string };
export const HACK_LOOK: Record<Joker, HackLook> = {
  reveal: { on: 'you', mark: 'red radar rings sweep out from you', color: '#ff3b4e' },
  decoy: { on: 'world', mark: 'a flickering magenta hologram of you where the decoy is', color: '#ff2bd6' },
  blackout: { on: 'world', mark: 'the city dims and dead lamps spit sparks', color: '#ffb347' },
  smoke: { on: 'world', mark: 'a grey shock ring, then the cloud', color: '#c9ced6' },
  scan: { on: 'you', mark: 'a cyan sonar wedge turns round you, with a dashed line to the shard', color: '#2ee6ff' },
  regen: { on: 'you', mark: 'a steel-blue wire cage closes over you', color: '#8fb3d9' },
  safehouse: { on: 'world', mark: 'a gold pillar of light over the safe flat', color: '#ffd646' },
  adrenaline: { on: 'you', mark: 'red speed streaks behind you, a red glow and ring pumping to a heartbeat', color: '#ff4040' },
  flashbang: { on: 'hunters', mark: 'a white flash and shock ring; blinded hunters see stars', color: '#ffffff' },
  caltrops: { on: 'hunters', mark: 'amber spikes ring your feet and drop behind you; chasers drag a hazard ring', color: '#ffb000' },
  scanner: { on: 'you', mark: 'green radio arcs pulse off your head', color: '#3dffa8' },
  rations: { on: 'you', mark: 'a crate drops on a parachute', color: '#c8a46a' },
  pills: { on: 'you', mark: 'an electric-blue spark circles your waist', color: '#66ccff' },
  binmap: { on: 'world', mark: 'green arrows bob over bins, a dotted line to the nearest', color: '#7dff5a' },
  stash: { on: 'you', mark: 'a fountain of gold sparkles', color: '#ffcf3d' },
  silver: { on: 'you', mark: 'pink whisper curls drift off you', color: '#ff7ad9' },
  gift: { on: 'locals', mark: 'hearts pop over every local near you', color: '#ff4f8b' },
  badge: { on: 'you', mark: 'a yellow PRESS card on your chest', color: '#ffe14d' },
  coffee: { on: 'you', mark: 'steam rises off you', color: '#f2e6d8' },
  jacket: { on: 'you', mark: 'a rainbow band sweeps up and down your clothes', color: '#9a7bff' },
  mask: { on: 'you', mark: 'red and cyan glitch blocks flicker round your face', color: '#ff315c' },
  coldtrail: { on: 'you', mark: 'a ring of frost spreads and snow falls', color: '#bfefff' },
  scout: { on: 'world', mark: 'your drone in the air, a mint ring on the ground under it', color: '#2fe0b8' },
  ticket: { on: 'you', mark: 'a blue ticket flutters by your shoulder, a clip taken out of it', color: '#4f8dff' },
  gloves: { on: 'world', mark: 'ladders glow orange; chalk dust falls off your hands', color: '#ff8a2a' },
  dronejam: { on: 'you', mark: 'a violet crackle of static over your head', color: '#b06cff' },
  springs: { on: 'you', mark: 'lime footprints glow where you step; chevrons bounce under your feet', color: '#b6ff3d' },
  datatape: { on: 'you', mark: 'green code rains into you', color: '#00ff66' },
  focus: { on: 'you', mark: 'a gold halo over your head', color: '#ffd24a' },
  coin: { on: 'you', mark: 'a green coin flips over your shoulder', color: '#4cff9a' },
  gatecrash: { on: 'you', mark: 'a small roadblock with blinking police-blue lamps', color: '#3f7dff' },
  scapegoat: { on: 'you', mark: 'a painted target comes off you and flies away', color: '#ff6f3c' },
  implant: { on: 'you', mark: 'a cyan chip spins down into your chest', color: '#56f0ff' },
};

/** How high your scout drone flies (storeys): over every roof but the tallest. */
export const SCOUT_H = 5;
/** Where the scout drone is, in cells. */
export const scoutCell = (d: { at: Pos }) => ({ x: (d.at.x + 0.5) / SCALE, y: (d.at.y + 0.5) / SCALE });

/** A hack whose look is on now: `k` 0..1 (fades in and out), `age` game minutes since it ran, `left` game minutes to go. */
export type HackOn = { j: Joker; k: number; age: number; left: number };
/** Game minutes a look takes to fade in and out (1 s and 1.5 s at 1×). */
export const HACK_FADE = { in: MIN_PER_SEC, out: 1.5 * MIN_PER_SEC };

/** The hacks whose look is on now. A decoy shows until a ping takes it, the safehouse until you arrive; timed hacks until
 *  their buff ends (a second run extends it), so this follows the rules, not only `s.hackFx`. */
export function hacksOn(s: SimState): HackOn[] {
  const out: HackOn[] = [];
  for (const j of ALL_JOKERS) {
    const f = s.hackFx?.[j];
    if (!f || s.t < f.at) continue;
    let until = f.until;
    if (j === 'decoy') until = s.ping.decoy ? s.t + 999 : Math.min(until, s.t);
    if (j === 'safehouse') until = s.escort && s.escort.npc === null && s.escort.lift === undefined ? s.t + 999 : Math.min(until, f.at + 24);
    const b = s.buffs?.[j];
    if (b !== undefined && buffOn(s, j)) until = Math.max(until, b);
    if (j === 'blackout' && blackout(s)) until = Math.max(until, s.blackoutUntil);
    if (s.t >= until) continue;
    const age = s.t - f.at, left = until - s.t;
    out.push({ j, age, left, k: Math.min(1, age / HACK_FADE.in + 0.25, left / HACK_FADE.out) });
  }
  return out;
}

/** The screen the looks are drawn on (render.ts fills it each frame). Cells are world cells; `h` is storeys up. */
export type HackView = {
  ctx: CanvasRenderingContext2D; now: number; calm: boolean; w: number; h: number; tw: number;
  /** Cell point (and storeys up) to screen. */
  at: (x: number, y: number, h?: number) => { x: number; y: number };
  /** You: cell point, storeys up, and whether you are out of sight (in a bin, asleep indoors). */
  me: { x: number; y: number; h: number; hidden: boolean };
  /** People drawn this frame (screen points at their feet). */
  hunters: { id: number; x: number; y: number }[];
  npcs: { id: number; x: number; y: number }[];
  /** Is this tile point in your sight? */
  seen: (p: Pos) => boolean;
  /** Draw a see-through copy of you at a screen point (the decoy's hologram). */
  ghost: (p: { x: number; y: number }, alpha: number) => void;
};

// Where you have walked lately (cells, with the time), for streaks, footprints and dropped spikes.
type Step = { x: number; y: number; h: number; t: number; side: 1 | -1 };
export const trail: Step[] = [];
export const TRAIL = { gap: 0.32, keep: 4000 };
let lastNow = 0;
export function track(me: { x: number; y: number; h: number }, now: number) {
  if (now < lastNow - 1000) trail.length = 0; // a new page clock (tests, a new game)
  lastNow = now;
  const l = trail[trail.length - 1];
  if (!l || Math.hypot(me.x - l.x, me.y - l.y) >= TRAIL.gap) {
    if (l && Math.hypot(me.x - l.x, me.y - l.y) > 4) trail.length = 0; // a jump (travel, a new district)
    trail.push({ x: me.x, y: me.y, h: me.h, t: now, side: l ? (-l.side as 1 | -1) : 1 });
  }
  while (trail.length && now - trail[0].t > TRAIL.keep) trail.shift();
}

const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
};
/** A steady pseudo-random number for particle `i` of effect `seed`. */
export const rnd = (i: number, seed: number) => { const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x); };

/** Draw every running hack's look. Called once a frame after the world and before the labels. */
export function drawHacks(v: HackView, s: SimState) {
  const on = hacksOn(s);
  if (!s.travel) track(v.me, v.now);
  if (!on.length || s.travel) return;
  const { ctx } = v;
  const sc = v.tw / 64, now = v.calm ? v.now * 0.35 : v.now;
  const p = v.at(v.me.x, v.me.y, v.me.h);
  // Out of sight in a bin or a bed, what's on you shows faintly: you still know it runs.
  const meK = v.me.hidden ? 0.35 : 1;
  const head = { x: p.x, y: p.y - 28 * sc };
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const h of on) {
    const L = HACK_LOOK[h.j], c = L.color, k = h.k * (L.on === 'you' ? meK : 1);
    const burst = Math.min(1, h.age / HACK_FLASH); // 0..1 over the first 3 s at 1×
    ctx.save();
    switch (h.j) {
      case 'reveal': { // Red radar rings sweep out from you, one every 1.6 s.
        for (let i = 0; i < 3; i++) {
          const u = ((now / 1600) + i / 3) % 1, R = (1 + u * 9) * v.tw * 0.5;
          ctx.strokeStyle = rgba(c, k * 0.7 * (1 - u)); ctx.lineWidth = 2.5 * sc;
          ctx.beginPath(); ctx.ellipse(p.x, p.y, R, R / 2, 0, 0, 7); ctx.stroke();
        }
        break;
      }
      case 'scan': { // Cyan sonar wedge round you, and a dashed line to the traced shard in this district.
        const R = v.tw * 1.3, a0 = (now / 700) % (Math.PI * 2);
        ctx.save(); ctx.translate(p.x, p.y); ctx.scale(1, 0.5);
        for (let i = 0; i < 8; i++) {
          ctx.fillStyle = rgba(c, k * 0.28 * (1 - i / 8));
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0 - (i + 1) * 0.1, a0 - i * 0.1); ctx.closePath(); ctx.fill();
        }
        ctx.strokeStyle = rgba(c, k * 0.8); ctx.lineWidth = 1.5 * sc;
        ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke();
        ctx.restore();
        const cl = s.clues.find((q) => q.d === s.d && q.known && q.r <= 4);
        if (cl) {
          const q = v.at((cl.hint.x + 0.5) / SCALE, (cl.hint.y + 0.5) / SCALE);
          ctx.setLineDash([4 * sc, 6 * sc]); ctx.lineDashOffset = -now / 40;
          ctx.strokeStyle = rgba(c, k * 0.85); ctx.lineWidth = 2 * sc;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
        }
        break;
      }
      case 'regen': { // A steel-blue wire cage over you: off the grid.
        const R = 13 * sc, H = 40 * sc, spin = now / 2400;
        ctx.strokeStyle = rgba(c, k * 0.75); ctx.lineWidth = 1.3 * sc;
        for (let i = 0; i < 6; i++) { // meridians
          const a = spin + (i / 6) * Math.PI, x = Math.cos(a) * R;
          ctx.beginPath(); ctx.ellipse(p.x, p.y - H / 2, Math.abs(x) + 0.01, H / 2, 0, 0, 7); ctx.stroke();
        }
        for (let i = 1; i <= 3; i++) { // rings
          const y = p.y - (H * i) / 4, rr = R * Math.sin((Math.PI * i) / 4);
          ctx.beginPath(); ctx.ellipse(p.x, y, rr, rr * 0.4, 0, 0, 7); ctx.stroke();
        }
        break;
      }
      case 'adrenaline': { // Red speed streaks along your trail, and a double heartbeat ring under you.
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1], b = trail[i], age = (v.now - b.t) / 900;
          if (age > 1) continue;
          const pa = v.at(a.x, a.y, a.h), pb = v.at(b.x, b.y, b.h);
          for (const dy of [10, 18, 26]) {
            ctx.strokeStyle = rgba(c, k * 0.55 * (1 - age)); ctx.lineWidth = 2.2 * sc;
            ctx.beginPath(); ctx.moveTo(pa.x, pa.y - dy * sc); ctx.lineTo(pb.x, pb.y - dy * sc); ctx.stroke();
          }
        }
        ctx.globalCompositeOperation = 'source-over';
        const u = (now % 900) / 900, beat = Math.max(Math.exp(-((u - 0.05) ** 2) / 0.002), 0.8 * Math.exp(-((u - 0.25) ** 2) / 0.002));
        // A red glow pumps round your body with the beat.
        const gl = ctx.createRadialGradient(p.x, p.y - 14 * sc, 0, p.x, p.y - 14 * sc, (16 + 4 * beat) * sc);
        gl.addColorStop(0, rgba(c, k * (0.18 + 0.3 * beat))); gl.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = gl; ctx.beginPath(); ctx.ellipse(p.x, p.y - 14 * sc, (16 + 4 * beat) * sc, (22 + 4 * beat) * sc, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = rgba(c, k * (0.55 + 0.45 * beat)); ctx.lineWidth = (2.5 + 2 * beat) * sc;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, (13 + 4 * beat) * sc, (6.5 + 2 * beat) * sc, 0, 0, 7); ctx.stroke();
        break;
      }
      case 'caltrops': { // Amber spikes drop where you ran; every chaser drags a hazard ring.
        for (const st of trail) {
          if (v.now - st.t > TRAIL.keep) continue;
          const q = v.at(st.x, st.y, st.h), a = k * (1 - (v.now - st.t) / TRAIL.keep);
          spike(ctx, q.x + st.side * 4 * sc, q.y, 3.5 * sc, rgba(c, a));
        }
        // Standing still, a few spikes lie ready round your feet.
        for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.4; spike(ctx, p.x + Math.cos(a) * 15 * sc, p.y + Math.sin(a) * 7.5 * sc, 3.2 * sc, rgba(c, k * 0.9)); }
        for (const hu of v.hunters) {
          const H = s.hunters[hu.id];
          if (!H || H.mode !== 'chase') continue;
          hazardRing(ctx, hu.x, hu.y, 12 * sc, now, k);
        }
        break;
      }
      case 'scanner': { // Green radio arcs pulse off your head, both ways.
        ctx.strokeStyle = c;
        for (let i = 0; i < 3; i++) {
          const u = ((now / 1100) + i / 3) % 1, R = (5 + u * 14) * sc;
          ctx.globalAlpha = k * (1 - u); ctx.lineWidth = 2 * sc;
          for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(head.x, head.y, R, side < 0 ? Math.PI - 0.6 : -0.6, side < 0 ? Math.PI + 0.6 : 0.6); ctx.stroke(); }
        }
        break;
      }
      case 'pills': { // An electric-blue spark circles your waist, with a tail.
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 10; i++) {
          const a = now / 260 - i * 0.16, x = p.x + Math.cos(a) * 12 * sc, y = p.y - 12 * sc + Math.sin(a) * 4 * sc;
          ctx.fillStyle = rgba(c, k * (1 - i / 10)); ctx.beginPath(); ctx.arc(x, y, (2.6 - i * 0.2) * sc, 0, 7); ctx.fill();
        }
        break;
      }
      case 'focus': { // A gold halo over your head, a glint running round it.
        const y = head.y - 7 * sc;
        ctx.strokeStyle = rgba(c, k * 0.95); ctx.lineWidth = 2.6 * sc;
        ctx.shadowColor = c; ctx.shadowBlur = 8 * sc;
        ctx.beginPath(); ctx.ellipse(head.x, y, 8 * sc, 2.8 * sc, 0, 0, 7); ctx.stroke();
        const a = now / 400;
        ctx.fillStyle = rgba('#ffffff', k); ctx.beginPath(); ctx.arc(head.x + Math.cos(a) * 8 * sc, y + Math.sin(a) * 2.8 * sc, 1.8 * sc, 0, 7); ctx.fill();
        break;
      }
      case 'coin': { // A green coin flips over your shoulder, with clover glints.
        const x = p.x + 13 * sc, y = p.y - 34 * sc + Math.sin(now / 300) * 2 * sc, flip = Math.cos(now / 160);
        ctx.fillStyle = rgba(c, k); ctx.strokeStyle = rgba('#0b3d22', k); ctx.lineWidth = 1.2 * sc;
        ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.6, Math.abs(flip) * 4.5 * sc), 4.5 * sc, 0, 0, 7); ctx.fill(); ctx.stroke();
        for (let i = 0; i < 3; i++) {
          const u = ((now / 900) + i / 3) % 1;
          clover(ctx, x + (rnd(i, 3) - 0.5) * 14 * sc, y + 6 * sc - u * 12 * sc, 1.8 * sc, rgba(c, k * (1 - u)));
        }
        break;
      }
      case 'silver': { // Pink whisper curls drift off you.
        ctx.strokeStyle = c; ctx.lineWidth = 1.6 * sc;
        for (let i = 0; i < 3; i++) {
          const u = ((now / 1500) + i / 3) % 1, x0 = head.x + 5 * sc + u * 14 * sc, y0 = head.y + 2 * sc - u * 10 * sc;
          ctx.globalAlpha = k * Math.sin(u * Math.PI);
          ctx.beginPath();
          for (let tm = 0; tm <= 1.001; tm += 0.1) { const x = x0 + tm * 9 * sc, y = y0 + Math.sin(tm * Math.PI * 2 + u * 6) * 2.2 * sc; if (tm) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
          ctx.stroke();
        }
        break;
      }
      case 'badge': { // A yellow PRESS card on a lanyard on your chest.
        const x = p.x, y = p.y - 17 * sc, w = 12 * sc, hh = 7 * sc;
        ctx.globalAlpha = k;
        ctx.strokeStyle = '#d33'; ctx.lineWidth = 1 * sc;
        ctx.beginPath(); ctx.moveTo(x - 3 * sc, y - 7 * sc); ctx.lineTo(x, y - hh / 2); ctx.lineTo(x + 3 * sc, y - 7 * sc); ctx.stroke();
        ctx.fillStyle = c; ctx.strokeStyle = '#1a1400'; ctx.lineWidth = 1 * sc;
        ctx.fillRect(x - w / 2, y - hh / 2, w, hh); ctx.strokeRect(x - w / 2, y - hh / 2, w, hh);
        ctx.fillStyle = '#1a1400'; ctx.font = `900 ${Math.max(5, 4.6 * sc)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(t('PRESS'), x, y + 0.3 * sc);
        break;
      }
      case 'ticket': { // A blue ticket flutters by your shoulder, a clip taken out of it.
        ctx.save();
        ctx.globalAlpha = k; ctx.translate(p.x - 13 * sc, p.y - 32 * sc + Math.sin(now / 340) * 2 * sc); ctx.rotate(0.22 * Math.sin(now / 420) - 0.2);
        ctx.fillStyle = c; ctx.strokeStyle = '#0b1a3d'; ctx.lineWidth = 1 * sc;
        ctx.beginPath(); ctx.moveTo(-6 * sc, -3.5 * sc); ctx.lineTo(6 * sc, -3.5 * sc); ctx.lineTo(6 * sc, 3.5 * sc); ctx.lineTo(-6 * sc, 3.5 * sc); ctx.arc(-6 * sc, 0, 1.5 * sc, Math.PI / 2, -Math.PI / 2, true); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff4dc'; ctx.fillRect(-1 * sc, -2 * sc, 5 * sc, 1.2 * sc); ctx.fillRect(-1 * sc, 0.6 * sc, 3.4 * sc, 1.2 * sc);
        ctx.restore();
        break;
      }
      case 'coffee': { // Steam rises off you.
        ctx.strokeStyle = c; ctx.lineWidth = 2 * sc;
        for (let i = 0; i < 3; i++) {
          const u = ((now / 1800) + i / 3) % 1, x0 = head.x + (i - 1) * 5 * sc, y0 = head.y - 6 * sc - u * 16 * sc;
          ctx.globalAlpha = k * 0.75 * Math.sin(u * Math.PI);
          ctx.beginPath();
          for (let tm = 0; tm <= 1.001; tm += 0.125) { const x = x0 + Math.sin(tm * Math.PI * 2 + u * 5 + i) * 2.5 * sc, y = y0 - tm * 9 * sc; if (tm) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
          ctx.stroke();
        }
        break;
      }
      case 'jacket': { // A rainbow band sweeps up and down your clothes.
        const u = 0.5 + 0.5 * Math.sin(now / 500), y = p.y - 4 * sc - u * 22 * sc;
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createLinearGradient(p.x - 9 * sc, 0, p.x + 9 * sc, 0);
        const h0 = (now / 12) % 360;
        for (let i = 0; i <= 4; i++) g.addColorStop(i / 4, `hsla(${(h0 + i * 70) % 360},100%,60%,${(0.75 * k).toFixed(3)})`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(p.x, y, 8 * sc, 3.2 * sc, 0, 0, 7); ctx.fill();
        ctx.fillStyle = `hsla(${(h0 + 180) % 360},100%,70%,${(0.25 * k).toFixed(3)})`;
        ctx.fillRect(p.x - 7 * sc, p.y - 27 * sc, 14 * sc, 25 * sc);
        break;
      }
      case 'mask': { // Red and cyan glitch blocks flicker round your face.
        const f = Math.floor(now / 90);
        for (let i = 0; i < 7; i++) {
          if (rnd(i, f) < 0.35) continue;
          const x = head.x + (rnd(i, f + 1) - 0.5) * 16 * sc, y = head.y + (rnd(i, f + 2) - 0.5) * 12 * sc;
          ctx.fillStyle = rgba(i % 2 ? '#2ee6ff' : c, k * 0.8);
          ctx.fillRect(x, y, (3 + rnd(i, f + 3) * 7) * sc, (1 + rnd(i, f + 4) * 2) * sc);
        }
        break;
      }
      case 'dronejam': { // A violet crackle of static over your head.
        const y = head.y - 12 * sc, f = Math.floor(now / 70);
        ctx.strokeStyle = rgba(c, k * 0.95); ctx.lineWidth = 1.6 * sc; ctx.shadowColor = c; ctx.shadowBlur = 6 * sc;
        ctx.beginPath();
        for (let i = 0; i <= 16; i++) {
          const a = (i / 16) * Math.PI * 2, r = (9 + (rnd(i, f) - 0.5) * 5) * sc;
          const x = head.x + Math.cos(a) * r, yy = y + Math.sin(a) * r * 0.35;
          if (i) ctx.lineTo(x, yy); else ctx.moveTo(x, yy);
        }
        ctx.stroke();
        break;
      }
      case 'scout': { // Your drone: a quadcopter over a mint ring on the ground.
        if (!s.scout) break;
        const c0 = scoutCell(s.scout), g = v.at(c0.x, c0.y), a = v.at(c0.x, c0.y, SCOUT_H), y = a.y + Math.sin(now / 300) * 2 * sc;
        ctx.strokeStyle = rgba(c, k * 0.9); ctx.lineWidth = 2.5 * sc;
        ctx.beginPath(); ctx.ellipse(g.x, g.y, 16 * sc, 8 * sc, 0, 0, 7); ctx.stroke();
        ctx.strokeStyle = rgba(c, k * 0.3); ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.lineTo(a.x, y); ctx.stroke();
        ctx.strokeStyle = '#3a3448'; ctx.lineWidth = 2.5 * sc;
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          ctx.beginPath(); ctx.moveTo(a.x, y); ctx.lineTo(a.x + dx * 11 * sc, y + dy * 5.5 * sc); ctx.stroke();
          ctx.fillStyle = rgba('#dff8f2', 0.6); ctx.beginPath(); ctx.ellipse(a.x + dx * 11 * sc, y + dy * 5.5 * sc - 1.5 * sc, 7 * sc, 2.4 * sc, 0, 0, 7); ctx.fill();
        }
        ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(a.x, y, 7 * sc, 4.5 * sc, 0, 0, 7); ctx.fill();
        break;
      }
      case 'springs': { // Lime footprints glow where you step; lime chevrons bounce under your feet.
        const bo = Math.abs(Math.sin(now / 220)) * 4 * sc;
        ctx.strokeStyle = rgba(c, k * 0.9); ctx.lineWidth = 2 * sc;
        for (const side of [-1, 1]) { const x = p.x + side * 4 * sc, y = p.y - 2 * sc - bo; ctx.beginPath(); ctx.moveTo(x - 3 * sc, y + 2 * sc); ctx.lineTo(x, y - 1 * sc); ctx.lineTo(x + 3 * sc, y + 2 * sc); ctx.stroke(); }
        for (const st of trail) {
          const age = (v.now - st.t) / TRAIL.keep;
          if (age > 1) continue;
          const q = v.at(st.x, st.y, st.h);
          ctx.fillStyle = rgba(c, k * 0.85 * (1 - age));
          ctx.beginPath(); ctx.ellipse(q.x + st.side * 3.5 * sc, q.y + st.side * 1.2 * sc, 3 * sc, 1.6 * sc, -0.45, 0, 7); ctx.fill();
        }
        break;
      }
      case 'gloves': { // Ladders in sight glow orange; chalk dust falls off your hands.
        const R = roofs(s);
        ctx.strokeStyle = rgba(c, k * (0.55 + 0.25 * Math.sin(now / 300))); ctx.lineWidth = 3 * sc; ctx.shadowColor = c; ctx.shadowBlur = 10 * sc;
        for (const l of R.ladders) {
          const f = { x: (l.foot.x + 0.5) / SCALE, y: (l.foot.y + 0.5) / SCALE };
          const a = v.at(f.x, f.y);
          if (a.x < -50 || a.x > v.w + 50 || a.y < -50 || a.y > v.h + 200) continue;
          const top = v.at(f.x, f.y, storiesAt(CITY[s.d], l.cell.x, l.cell.y));
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        }
        ctx.shadowBlur = 0;
        for (let i = 0; i < 6; i++) {
          const u = ((now / 1200) + i / 6) % 1, side = i % 2 ? 1 : -1;
          ctx.fillStyle = rgba(c, k * 0.8 * (1 - u));
          ctx.beginPath(); ctx.arc(p.x + side * (8 + rnd(i, 7) * 3) * sc, p.y - 16 * sc + u * 14 * sc, 1.4 * sc, 0, 7); ctx.fill();
        }
        break;
      }
      case 'binmap': { // Green arrows bob over bins in sight, and a dotted line to the nearest one.
        const g = grid(s);
        let best: { x: number; y: number; d: number } | null = null;
        const bob = Math.sin(now / 250) * 2.5 * sc;
        for (let y = 0; y < g.CH; y++) for (let x = 0; x < g.CW; x++) {
          if (g.rows[y][x] !== 'b') continue;
          const q = v.at(x + 0.5, y + 0.5);
          if (q.x < -20 || q.x > v.w + 20 || q.y < -40 || q.y > v.h + 20) continue;
          const d = Math.hypot(x + 0.5 - v.me.x, y + 0.5 - v.me.y);
          if (!best || d < best.d) best = { x: q.x, y: q.y, d };
          arrow(ctx, q.x, q.y - 22 * sc + bob, 5 * sc, rgba(c, k));
        }
        if (best && best.d > 0.8) {
          ctx.fillStyle = rgba(c, k * 0.8);
          const n = Math.max(2, Math.floor(Math.hypot(best.x - p.x, best.y - p.y) / (10 * sc))), o = (now / 600) % 1;
          for (let i = 0; i < n; i++) { const u = (i + o) / n; ctx.beginPath(); ctx.arc(p.x + (best.x - p.x) * u, p.y + (best.y - p.y) * u, 1.6 * sc, 0, 7); ctx.fill(); }
        }
        break;
      }
      case 'gift': { // Hearts pop over every local near you.
        for (const n of v.npcs) {
          const u = ((now / 1300) + rnd(n.id, 5)) % 1;
          heart(ctx, n.x + (rnd(n.id, 6) - 0.5) * 6 * sc, n.y - 34 * sc - u * 10 * sc, (3 + 1.5 * Math.sin(u * Math.PI)) * sc, rgba(c, k * Math.sin(u * Math.PI)));
        }
        break;
      }
      case 'flashbang': { // A white flash and shock ring when it goes off; hunters it blinded see stars.
        if (burst < 1) {
          ctx.fillStyle = rgba('#ffffff', 0.7 * Math.max(0, 1 - burst * 4));
          ctx.fillRect(0, 0, v.w, v.h);
          const R = (2 + burst * 14) * v.tw * 0.5;
          ctx.strokeStyle = rgba('#ffffff', 1 - burst); ctx.lineWidth = 4 * sc;
          ctx.beginPath(); ctx.ellipse(p.x, p.y, R, R / 2, 0, 0, 7); ctx.stroke();
        }
        for (const hu of v.hunters) {
          const H = s.hunters[hu.id];
          if (!H || Math.hypot(H.pos.x - s.runner.pos.x, H.pos.y - s.runner.pos.y) > JOKER_FX.flashbang.range * 1.5) continue;
          for (let i = 0; i < 3; i++) {
            const a = now / 300 + (i * Math.PI * 2) / 3;
            star(ctx, hu.x + Math.cos(a) * 8 * sc, hu.y - 34 * sc + Math.sin(a) * 2.5 * sc, 2.6 * sc, rgba('#ffe14d', k));
          }
        }
        break;
      }
      case 'blackout': { // The city dims, and dead lamps in sight spit sparks.
        ctx.fillStyle = rgba('#04060f', 0.28 * k); ctx.fillRect(0, 0, v.w, v.h);
        const f = Math.floor(now / 110);
        for (const l of districtLight(s.d, s.t).sources) {
          if (l.kind !== 'lamp') continue;
          const q = v.at((l.x + 0.5) / SCALE, (l.y + 0.5) / SCALE, 0);
          if (q.x < -20 || q.x > v.w + 20 || q.y < -60 || q.y > v.h + 20) continue;
          const seed = Math.round(l.x * 7 + l.y * 13);
          if (rnd(seed, f) < 0.6) continue;
          const tip = { x: q.x, y: q.y - v.tw * 0.9 };
          ctx.strokeStyle = rgba(c, k); ctx.lineWidth = 1.4 * sc;
          for (let i = 0; i < 4; i++) {
            const a = rnd(seed + i, f) * Math.PI * 2, r = (3 + rnd(seed - i, f) * 6) * sc;
            ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(tip.x + Math.cos(a) * r, tip.y + Math.sin(a) * r + r * 0.5); ctx.stroke();
          }
        }
        break;
      }
      case 'smoke': { // A grey shock ring as the drone drops it (the cloud draws itself).
        if (burst >= 1) break;
        const R = (1 + burst * 6) * v.tw * 0.5;
        ctx.strokeStyle = rgba(c, k * (1 - burst)); ctx.lineWidth = 5 * sc;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, R, R / 2, 0, 0, 7); ctx.stroke();
        break;
      }
      case 'decoy': { // A flickering magenta hologram of you where the decoy is.
        const dc = s.ping.decoy;
        if (!dc || dc.d !== s.d) break;
        const q = v.at((dc.at.x + 0.5) / SCALE, (dc.at.y + 0.5) / SCALE), fl = 0.55 + 0.3 * Math.sin(now / 60) * (rnd(1, Math.floor(now / 200)) > 0.7 ? 1 : 0.2);
        v.ghost(q, k * fl);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = rgba(c, k * 0.22);
        for (let y = 0; y < 30; y += 3) ctx.fillRect(q.x - 9 * sc, q.y - (y + ((now / 30) % 3)) * sc, 18 * sc, 1 * sc);
        ctx.strokeStyle = rgba(c, k * 0.9); ctx.lineWidth = 1.5 * sc;
        ctx.beginPath(); ctx.ellipse(q.x, q.y, 11 * sc, 5.5 * sc, 0, 0, 7); ctx.stroke();
        break;
      }
      case 'safehouse': { // A gold pillar of light over the safe flat.
        const e = s.escort && s.escort.npc === null ? s.escort.at : null;
        if (!e) break;
        const q = v.at((e.x + 0.5) / SCALE, (e.y + 0.5) / SCALE), H = v.tw * 3;
        const g = ctx.createLinearGradient(0, q.y, 0, q.y - H);
        g.addColorStop(0, rgba(c, 0.55 * k)); g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g; ctx.globalCompositeOperation = 'lighter';
        const w = (7 + 1.5 * Math.sin(now / 400)) * sc;
        ctx.fillRect(q.x - w, q.y - H, w * 2, H);
        ctx.strokeStyle = rgba(c, k * 0.9); ctx.lineWidth = 2 * sc;
        ctx.beginPath(); ctx.ellipse(q.x, q.y, w * 1.6, w * 0.8, 0, 0, 7); ctx.stroke();
        break;
      }
      case 'rations': { // A crate drops on a parachute, then crumbs.
        const u = Math.min(1, burst / 0.6), y = p.y - 8 * sc - (1 - u) * 60 * sc;
        ctx.globalAlpha = k;
        if (u < 1) {
          ctx.fillStyle = '#e9e2d0'; ctx.beginPath(); ctx.arc(p.x, y - 16 * sc, 9 * sc, Math.PI, 0); ctx.fill();
          ctx.strokeStyle = '#e9e2d0'; ctx.lineWidth = 0.8 * sc;
          ctx.beginPath(); ctx.moveTo(p.x - 9 * sc, y - 16 * sc); ctx.lineTo(p.x, y - 4 * sc); ctx.lineTo(p.x + 9 * sc, y - 16 * sc); ctx.stroke();
        }
        ctx.fillStyle = c; ctx.strokeStyle = '#3d2a10'; ctx.lineWidth = 1 * sc;
        ctx.fillRect(p.x - 5 * sc, y - 4 * sc, 10 * sc, 8 * sc); ctx.strokeRect(p.x - 5 * sc, y - 4 * sc, 10 * sc, 8 * sc);
        if (u >= 1) for (let i = 0; i < 6; i++) {
          const w = (burst - 0.6) / 0.4, a = rnd(i, 9) * Math.PI;
          ctx.fillStyle = rgba(c, k * (1 - w)); ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * 12 * sc * w, p.y - 8 * sc - Math.sin(a) * 10 * sc * w, 1.5 * sc, 0, 7); ctx.fill();
        }
        break;
      }
      case 'stash': { // A fountain of gold sparkles.
        for (let i = 0; i < 14; i++) {
          const u = ((now / 1000) + rnd(i, 2)) % 1, a = -Math.PI / 2 + (rnd(i, 4) - 0.5) * 1.6;
          const r = u * 26 * sc, x = p.x + Math.cos(a) * r, y = p.y - 10 * sc + Math.sin(a) * r + u * u * 22 * sc;
          star(ctx, x, y, (1.2 + rnd(i, 8) * 1.4) * sc, rgba(c, k * (1 - u)));
        }
        break;
      }
      case 'coldtrail': { // A ring of frost spreads from you and snow falls.
        const R = (1 + burst * 5) * v.tw * 0.5;
        ctx.strokeStyle = rgba(c, k * (1 - burst * 0.6)); ctx.lineWidth = 2 * sc;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2, x = p.x + Math.cos(a) * R, y = p.y + Math.sin(a) * R * 0.5;
          flake(ctx, x, y, 3 * sc);
        }
        for (let i = 0; i < 10; i++) {
          const u = ((now / 2000) + rnd(i, 1)) % 1;
          ctx.fillStyle = rgba('#ffffff', k * (1 - u)); ctx.beginPath(); ctx.arc(p.x + (rnd(i, 2) - 0.5) * 34 * sc, p.y - 46 * sc + u * 46 * sc, 1.4 * sc, 0, 7); ctx.fill();
        }
        break;
      }
      case 'datatape': { // Green code rains into you.
        ctx.font = `700 ${Math.max(6, 6 * sc)}px ui-monospace, monospace`; ctx.textAlign = 'center';
        for (let col = 0; col < 5; col++) {
          const x = p.x + (col - 2) * 5 * sc;
          for (let i = 0; i < 5; i++) {
            const u = ((now / 900) + rnd(col, i) + i * 0.2) % 1, y = p.y - 52 * sc + u * 44 * sc;
            ctx.fillStyle = rgba(c, k * (i === 0 ? 1 : 0.6) * (1 - u * 0.5));
            ctx.fillText(rnd(col * 7 + i, Math.floor(now / 150)) > 0.5 ? '1' : '0', x, y);
          }
        }
        break;
      }
      case 'gatecrash': { // A small striped roadblock over your shoulder, its two lamps blinking police blue in turn.
        const x = p.x + 14 * sc, y = p.y - 30 * sc, w = 9 * sc;
        ctx.globalAlpha = k; ctx.fillStyle = '#f4e3c8'; ctx.fillRect(x - w, y, w * 2, 4 * sc);
        ctx.fillStyle = '#ff9f45'; for (let i = 0; i < 3; i++) ctx.fillRect(x - w + (1.5 + i * 6) * sc, y, 3 * sc, 4 * sc);
        ctx.fillStyle = '#8b95a5'; for (const d of [-1, 1]) ctx.fillRect(x + d * 7 * sc - 0.7 * sc, y + 4 * sc, 1.4 * sc, 5 * sc);
        for (const d of [-1, 1]) { ctx.fillStyle = rgba(c, (now / 700 + (d > 0 ? 0.5 : 0)) % 1 < 0.5 ? 1 : 0.25); ctx.shadowColor = c; ctx.shadowBlur = 8 * sc; ctx.beginPath(); ctx.arc(x + d * 7 * sc, y - 2 * sc, 2.2 * sc, 0, 7); ctx.fill(); }
        break;
      }
      case 'scapegoat': { // The target on you comes off and flies away to somebody else.
        const u = Math.max(0, (burst - 0.4) / 0.6), x = p.x + 12 * sc + u * u * 90 * sc, y = p.y - 26 * sc - Math.sin(u * 2.4) * 26 * sc;
        for (const [r, col] of [[8, '#f4e3c8'], [6, c], [4, '#f4e3c8'], [2, c]] as const) { ctx.fillStyle = rgba(col, k); ctx.beginPath(); ctx.arc(x, y, r * sc * (1 - 0.6 * u), 0, 7); ctx.fill(); }
        break;
      }
      case 'implant': { // A cyan chip spins down into your chest.
        const u = Math.min(1, burst / 0.8), y = p.y - 60 * sc + u * 42 * sc, a = now / 120;
        ctx.save(); ctx.translate(p.x, y); ctx.rotate(a); ctx.globalAlpha = k * (1 - Math.max(0, burst - 0.8) * 5);
        ctx.fillStyle = c; ctx.strokeStyle = '#ff2bd6'; ctx.lineWidth = 1.5 * sc;
        ctx.beginPath(); ctx.moveTo(0, -6 * sc); ctx.lineTo(5 * sc, 0); ctx.lineTo(0, 6 * sc); ctx.lineTo(-5 * sc, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
        if (u >= 1) { ctx.strokeStyle = rgba(c, k * (1 - burst)); ctx.lineWidth = 2 * sc; ctx.beginPath(); ctx.arc(p.x, p.y - 18 * sc, (4 + (burst - 0.8) * 60) * sc, 0, 7); ctx.stroke(); }
        break;
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

function spike(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  ctx.fillStyle = col; ctx.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, rr = i % 2 ? r * 0.35 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.6); }
  ctx.closePath(); ctx.fill();
}
function hazardRing(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, now: number, k: number) {
  ctx.lineWidth = r * 0.3;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + now / 600;
    ctx.strokeStyle = i % 2 ? `rgba(20,20,20,${0.9 * k})` : `rgba(255,176,0,${0.95 * k})`;
    ctx.beginPath(); ctx.ellipse(x, y, r, r / 2, 0, a, a + Math.PI / 6); ctx.stroke();
  }
}
function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  ctx.fillStyle = col; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}
function heart(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  ctx.fillStyle = col; ctx.beginPath();
  ctx.moveTo(x, y + r);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.4, x, y - r * 0.45);
  ctx.bezierCurveTo(x + r * 0.6, y - r * 1.4, x + r * 1.6, y - r * 0.2, x, y + r);
  ctx.fill();
}
function clover(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  ctx.fillStyle = col;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.beginPath(); ctx.arc(x + dx * r * 0.8, y + dy * r * 0.8, r * 0.75, 0, 7); ctx.fill(); }
}
function flake(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI; ctx.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.stroke();
}
function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  ctx.fillStyle = col; ctx.strokeStyle = 'rgba(5,20,5,0.8)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y - r); ctx.lineTo(x, y + r * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke();
}
