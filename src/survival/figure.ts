// People for the 2D renderer: walk and run cycles, poses from pose.ts, the figure painter and the per-person
// animation state (where each person is drawn, their phase and facing). Moved out of render.ts (decision 150);
// render.ts draws the world and calls in here for everyone standing in it.
import { Appearance } from './meta';
import { Pos } from './world';
import { clipFor, drive, ease, playing, poseState, trigger, BX, BY, DROP, FF, FX, FXID, FXK, Fx, FY, GLOW, HIPX, HX, HY, LEAN, LIE, LIFT, Prop, PROP, PROPK, SQ, TM, WL, WU } from './pose';
import { DURATION, Npc, SimState, inChase } from './sim';
import { hash } from './props';
import { HAIR, ROLE_COLOR, SHARD, SKIN, roundRect, shade } from './paint';
import type { View } from './render';
import { NEON } from './neon';

/** `run` blends the walk into the run cycle (0..1), eased so starting and stopping a sprint never pops. */
export type Anim = { x: number; y: number; phase: number; face: 1 | -1; moving: number; run?: number };
export const anims = new Map<string, Anim>();
export function animate(id: string, p: { x: number; y: number }, dtMs: number, running = false): Anim {
  let a = anims.get(id);
  if (!a) { a = { x: p.x, y: p.y, phase: 0, face: 1, moving: 0 }; anims.set(id, a); }
  const dx = p.x - a.x, dy = p.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d > 40) { a.x = p.x; a.y = p.y; return a; } // teleported (district change)
  // Smooth toward the sim position.
  const k = Math.min(1, dtMs / 90);
  a.x += dx * k; a.y += dy * k;
  const sdx = (dx - dy); // screen x direction of motion
  if (Math.abs(sdx) > 0.02) a.face = sdx > 0 ? 1 : -1;
  a.moving = a.moving * 0.85 + (d > 0.05 ? 1 : 0) * 0.15;
  a.run = (a.run ?? 0) + ((running && a.moving > 0.3 ? 1 : 0) - (a.run ?? 0)) * Math.min(1, dtMs / 220);
  // Runners take quicker, longer strides: cadence rises ~65%.
  a.phase += dtMs * 0.012 * (1 + 0.65 * a.run) * (a.moving > 0.3 ? 1 : 0);
  return a;
}
export const resetAnims = () => { anims.clear(); resetPoses(); };

// ---------- action animation (pose.ts) ----------
/** Your pose, the pose of whoever you're talking to, and the vault's arc over a fence. */
export const RPS = poseState(), NPS = poseState();
let partnerN: Npc | null = null, partnerP: Float32Array | null = null;
/** The pose of whoever you're talking to, if that is `n`. */
export const partnerFor = (n: Npc) => (n === partnerN ? partnerP : null);
const ARC = { on: false, fx: 0, fy: 0, tx: 0, ty: 0, lx: 0, ly: 0 };
let chaseWas = false;
export const resetPoses = () => { Object.assign(RPS, poseState()); Object.assign(NPS, poseState()); partnerN = null; partnerP = null; ARC.on = false; chaseWas = false; };
/** Turn `a` to face from `p` towards `q` (screen x is x - y in tiles). */
export function faceTo(a: Anim, p: Pos, q: Pos) {
  const sdx = (q.x - p.x) - (q.y - p.y);
  if (Math.abs(sdx) > 0.5) a.face = sdx > 0 ? 1 : -1;
}
export function runnerPose(s: SimState, a: Anim, now: number): Float32Array | null {
  const r = s.runner, cur = r.current;
  let want: string | null = null, u = -1;
  if (cur && cur.action.kind !== 'walk') {
    want = clipFor(cur.action.verb, cur.action.kind === 'spot' ? cur.action.spot : undefined);
    u = Math.max(0, Math.min(1, 1 - cur.left / (DURATION[cur.action.verb] || 1)));
    faceTo(a, r.pos, cur.action.kind === 'npc' ? s.npcs[cur.action.npc]?.pos ?? r.pos : cur.action.at);
  } else if (r.sleep) want = 'sleep';
  else if (r.hiding) want = 'hidden';
  else if (r.idle) { want = clipFor(r.idle.verb, r.idle.spot); }
  // Spotted: a start before you bolt.
  const chase = inChase(s);
  if (chase && !chaseWas && !r.sleep && !r.hiding) trigger(RPS, 'flinch', now);
  chaseWas = chase;
  const P = drive(RPS, want, u, now, a.moving > 0.3);
  // The vault: the sim lands you over the fence at once; the drawing carries you there along the jump.
  if (playing(RPS) === 'vault') {
    if (!ARC.on) { ARC.on = true; ARC.fx = ARC.lx; ARC.fy = ARC.ly; ARC.tx = r.pos.x; ARC.ty = r.pos.y; faceTo(a, { x: ARC.fx, y: ARC.fy }, r.pos); }
    const k = ease(0, RPS.u);
    a.x = ARC.fx + (ARC.tx - ARC.fx) * k; a.y = ARC.fy + (ARC.ty - ARC.fy) * k;
  } else ARC.on = false;
  ARC.lx = a.x; ARC.ly = a.y;
  return P;
}
export function partnerPose(s: SimState, now: number) {
  const cur = s.runner.current, n = cur?.action.kind === 'npc' && cur.action.verb !== 'copy' ? s.npcs[cur.action.npc] ?? null : null;
  if (n) partnerN = n;
  partnerP = drive(NPS, n ? 'listen' : null, -1, now, false);
  if (!partnerP) partnerN = null;
}

export type Look = 'worker' | 'cleaner' | 'visitor' | 'local' | 'hacker' | 'hunter';
export function figure(ctx: CanvasRenderingContext2D, v: View, p: { x: number; y: number }, look: Look, a: Anim, seed: number, opts: FigOpts = {}) {
  const s = v.tw * 0.0135 * (opts.big ? 1.15 : 1); // unit
  // An action pose (pose.ts) over the walk; none, or fully faded out: the plain cycle below.
  const P = opts.pose && (opts.pose[WU] > 0.01 || opts.pose[WL] > 0.01) ? opts.pose : null;
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 1;
  ctx.translate(p.x, p.y);
  // The shadow stays on the ground and shrinks as you leave it.
  const shK = P ? Math.max(0.45, 1 - Math.max(0, P[LIFT]) / 12) : 1;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 0, 5 * s * shK, 2.2 * s * shK, 0, 0, 7); ctx.fill();
  if (P && P[LIFT] < 0) { ctx.beginPath(); ctx.rect(-30 * s, -60 * s, 60 * s, 52 * s); ctx.clip(); } // sinking into a bin: hidden below its rim
  if (P) ctx.translate(0, -P[LIFT] * s);
  const lie = P ? P[LIE] : opts.lying ? 1 : 0;
  if (lie > 0) { ctx.rotate((-Math.PI / 2.4) * lie); ctx.translate(4 * s * lie, -2 * s * lie); }
  ctx.scale(a.face, 1);
  if (P && P[SQ]) ctx.scale(1 + P[SQ] * 0.5, 1 - P[SQ]);
  const mv = a.moving > 0.3 ? 1 : 0, run = (a.run ?? 0) * mv;
  const swing = Math.sin(a.phase) * mv * (1 - run);
  // Walk: a gentle double bob. Run: a bigger bounce with a flight phase between footfalls.
  const bob = mv * (Math.abs(Math.cos(a.phase)) * 0.8 * s * (1 - run) + (0.3 + Math.abs(Math.cos(a.phase)) * 1.7) * s * run);
  const body = look === 'hunter' ? '#23262d' : look === 'hacker' && opts.hood ? opts.hood : ROLE_COLOR[look];
  const legs = look === 'hunter' ? '#15171c' : look === 'worker' ? '#2a3442' : look === 'cleaner' ? '#3f5e8a' : '#394050';
  const app = opts.app;
  const skin = SKIN[app ? app.skin % SKIN.length : Math.floor(seed * SKIN.length)];
  const hair = HAIR[app ? app.hair % HAIR.length : Math.floor(seed * 7.3 * 6) % 6];
  const len = app?.len ?? 1;
  ctx.lineCap = 'round';
  if (P) { posed(ctx, s, P, a, run, swing, bob, body, legs, skin, look, opts, hair, len, app); ctx.restore(); return; }
  // legs
  if (run > 0.02) runLegs(ctx, s, a.phase, run, bob, legs, swing);
  else {
    ctx.strokeStyle = legs; ctx.lineWidth = 2.2 * s;
    ctx.beginPath(); ctx.moveTo(-1.2 * s, -9 * s - bob); ctx.lineTo(-1.2 * s + swing * 2.2 * s, -1 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(1.2 * s, -9 * s - bob); ctx.lineTo(1.2 * s - swing * 2.2 * s, -1 * s); ctx.stroke();
  }
  // Running: the upper body leans into the run (pivoting at the hips).
  if (run > 0.02) { ctx.translate(0, -9 * s - bob); ctx.rotate(0.2 * run); ctx.translate(0, 9 * s + bob); }
  // arms (back)
  ctx.strokeStyle = shade(body.startsWith('#') ? body : '#555555', 0.75); ctx.lineWidth = 1.8 * s;
  if (run > 0.02) runArm(ctx, s, -2.2, a.phase, run, bob, swing, -1); else { ctx.beginPath(); ctx.moveTo(-2.6 * s, -16 * s - bob); ctx.lineTo(-3 * s - swing * 2 * s, -10 * s - bob); ctx.stroke(); }
  torso(ctx, s, bob, look, body);
  // arm (front)
  ctx.strokeStyle = shade(body.startsWith('#') ? body : '#555555', 0.9); ctx.lineWidth = 1.8 * s;
  if (run > 0.02) runArm(ctx, s, 2.2, a.phase, run, bob, swing, 1); else { ctx.beginPath(); ctx.moveTo(2.6 * s, -16 * s - bob); ctx.lineTo(3 * s + swing * 2 * s, -10 * s - bob); ctx.stroke(); }
  head(ctx, s, bob, look, opts, hair, len, skin, app);
  ctx.restore();
}

type FigOpts = { /** The 3D renderer draws this person's head itself (headPlacement): leave the sprite's own head out. */ noHead?: boolean; lying?: boolean; alpha?: number; big?: boolean; app?: Appearance; nemesis?: boolean; hood?: string; /** Channels from pose.ts `drive`. */ pose?: Float32Array | null };
/** Two-bone IK: from a root towards a target, joint bent forward (`bend` 1, knees) or back (-1, elbows). Writes IKJ. */
const IKJ = { jx: 0, jy: 0, x: 0, y: 0 };
function ik(x0: number, y0: number, tx: number, ty: number, l1: number, l2: number, bend: number) {
  let dx = tx - x0, dy = ty - y0, d = Math.hypot(dx, dy);
  const max = (l1 + l2) * 0.999;
  if (d > max) { dx *= max / d; dy *= max / d; d = max; }
  if (d < 1e-4) d = 1e-4;
  const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const a1 = Math.atan2(dx, dy) + bend * Math.acos(c < -1 ? -1 : c > 1 ? 1 : c);
  IKJ.jx = x0 + Math.sin(a1) * l1; IKJ.jy = y0 + Math.cos(a1) * l1; IKJ.x = x0 + dx; IKJ.y = y0 + dy;
}
function bone(ctx: CanvasRenderingContext2D, x0: number, y0: number) {
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(IKJ.jx, IKJ.jy); ctx.lineTo(IKJ.x, IKJ.y); ctx.stroke();
}
/**
 * The figure in an action pose: the same body as the walk, with legs and arms solved by IK towards the pose's targets,
 * blended with where the walk or run cycle would put them (so entering and leaving a pose never pops).
 */
function posed(ctx: CanvasRenderingContext2D, s: number, P: Float32Array, a: Anim, run: number, swing: number, bob0: number, body: string, legs: string, skin: string, look: Look, opts: FigOpts, hair: string, len: number, app: Appearance | undefined) {
  const wu = P[WU], wl = P[WL], L = 4.15 * s;
  const bob = bob0 * (1 - wl);
  const hx = P[HIPX] * s, hipY = -9 * s - bob + P[DROP] * s * wl;
  // ---- legs: far, then near ----
  ctx.lineWidth = 2.2 * s; ctx.lineJoin = 'round';
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1, x0 = side * (run > 0.02 ? 0.8 : 1.2) * s;
    // Where the cycle puts this foot (relative to its hip)…
    let bx: number, by: number;
    if (run > 0.02) {
      const ph = a.phase + (i ? 0 : Math.PI), th = (i ? -1 : 1) * swing * 0.27 * (1 - run) + Math.sin(ph) * 0.7 * run;
      const kn = run * (0.12 + Math.max(0, Math.cos(ph)) * 1.55 + Math.max(0, -Math.sin(ph)) * 0.35);
      bx = (Math.sin(th) + Math.sin(th - kn)) * L; by = (Math.cos(th) + Math.cos(th - kn)) * L;
    } else { bx = -side * swing * 2.2 * s; by = 8 * s + bob0; }
    // …and where the pose wants it: planted on the ground, `ff` forward.
    const hipX = x0 + hx * wl, px = (side * 0.9 + P[FF] * (i ? 1 : 0.85)) * s - hipX, py = -1 * s - hipY;
    ik(hipX, hipY, hipX + bx + (px - bx) * wl, hipY + by + (py - by) * wl, L, L, 1);
    ctx.strokeStyle = i ? legs : shade(legs, 0.72);
    bone(ctx, hipX, hipY);
    // Shoe: a stub pointing forward from the ankle.
    ctx.lineWidth = 1.9 * s; ctx.strokeStyle = '#1a1c22';
    ctx.beginPath(); ctx.moveTo(IKJ.x, IKJ.y); ctx.lineTo(IKJ.x + 1.5 * s, IKJ.y + 0.2 * s); ctx.stroke();
    ctx.lineWidth = 2.2 * s;
  }
  // ---- upper body: follows the hips, leans about them ----
  ctx.translate(hx * wl, P[DROP] * s * wl);
  const lean = 0.2 * run * (1 - wu) + P[LEAN] * wu;
  if (lean) { ctx.translate(0, -9 * s - bob); ctx.rotate(lean); ctx.translate(0, 9 * s + bob); }
  const shY = -16 * s - bob, shX = (2.6 - 0.4 * (run > 0.02 ? run : 0) * (1 - wu)) * s;
  arm(ctx, s, -1, P[BX], P[BY], 0.75, wu, run, swing, a.phase, shX, shY, body, skin);
  const backX = IKJ.x, backY = IKJ.y;
  torso(ctx, s, bob, look, body);
  arm(ctx, s, 1, P[FX], P[FY], 0.9, wu, run, swing, a.phase, shX, shY, body, skin);
  const handX = IKJ.x, handY = IKJ.y;
  // ---- head (nods and turns) ----
  const hdx = P[HX] * s * wu, hdy = P[HY] * s * wu;
  if (hdx || hdy) ctx.translate(hdx, hdy);
  head(ctx, s, bob, look, opts, hair, len, skin, app);
  if (hdx || hdy) ctx.translate(-hdx, -hdy);
  // ---- what's in your hands, and the cyber accents ----
  if (P[PROPK] > 0.02 && P[PROP] === Prop.Shirt) {
    // The top on its way over your head: cloth stretched between both hands.
    const al = ctx.globalAlpha;
    ctx.globalAlpha = al * Math.min(1, P[PROPK]); ctx.fillStyle = shade(body.startsWith('#') ? body : '#555555', 1.15);
    ctx.beginPath(); ctx.moveTo(backX, backY); ctx.lineTo(handX, handY); ctx.lineTo(handX + 0.6 * s, handY + 6 * s); ctx.lineTo(backX - 0.6 * s, backY + 6 * s); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = al;
  } else if (P[PROPK] > 0.02) prop(ctx, s, P[PROP], P[PROP] === Prop.Bowl ? backX : handX, P[PROP] === Prop.Bowl ? backY : handY, P[PROPK], P[TM]);
  if (P[GLOW] > 0.02) {
    const g = Math.min(1, P[GLOW]), al = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(46,230,255,0.22)'; ctx.globalAlpha = al * g;
    ctx.beginPath(); ctx.arc(handX, handY, 3.4 * s, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(160,250,255,0.5)'; ctx.beginPath(); ctx.arc(handX, handY, 1.5 * s, 0, 7); ctx.fill();
    ctx.globalAlpha = al; ctx.globalCompositeOperation = 'source-over';
  }
  if (P[FXID] && P[FXK] > 0 && P[FXK] < 1) fxPass(ctx, s, P[FXID], P[FXK], P[TM], bob);
}
/** One arm towards the pose's hand target (relative to the shoulder), blended with where the walk or run swings it. */
function arm(ctx: CanvasRenderingContext2D, s: number, side: 1 | -1, tx: number, ty: number, tone: number, wu: number, run: number, swing: number, phase: number, shX: number, shY: number, body: string, skin: string) {
  let bx: number, by: number;
  if (run > 0.02) {
    const ph = phase + (side === 1 ? Math.PI : 0), up = side * swing * 0.6 + Math.sin(ph) * 0.95 * run, el = up + 0.15 + run * 1.35;
    bx = (Math.sin(up) * 3.4 + Math.sin(el) * 3) * s; by = (Math.cos(up) * 3.4 + Math.cos(el) * 3) * s;
  } else { bx = side * (0.4 + swing * 2) * s; by = 6 * s; }
  const x0 = side * shX;
  ik(x0, shY, x0 + bx + (tx * s - bx) * wu, shY + by + (ty * s - by) * wu, 3.4 * s, 3 * s, -1);
  ctx.strokeStyle = shade(body.startsWith('#') ? body : '#555555', tone); ctx.lineWidth = 1.8 * s;
  bone(ctx, x0, shY);
  if (wu > 0.3) { ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(IKJ.x, IKJ.y, 0.85 * s, 0, 7); ctx.fill(); }
}
/** Small things held in the front hand (the bowl sits in the far one). */
function prop(ctx: CanvasRenderingContext2D, s: number, id: number, x: number, y: number, k: number, tm: number) {
  const al = ctx.globalAlpha;
  ctx.globalAlpha = al * Math.min(1, k);
  switch (id) {
    case Prop.Cup: ctx.fillStyle = '#f2efe8'; roundRect(ctx, x - 0.8 * s, y - 2.2 * s, 1.8 * s, 2.2 * s, 0.4 * s); ctx.fill(); ctx.fillStyle = '#5a3a22'; ctx.fillRect(x - 0.6 * s, y - 2.1 * s, 1.4 * s, 0.5 * s); break;
    case Prop.Phone:
      ctx.fillStyle = '#0b0d12'; roundRect(ctx, x - 0.7 * s, y - 2.4 * s, 1.5 * s, 2.6 * s, 0.35 * s); ctx.fill();
      ctx.fillStyle = '#2ee6ff'; ctx.fillRect(x - 0.45 * s, y - 2.1 * s, 1 * s, 1.9 * s); break;
    case Prop.Paper: ctx.fillStyle = '#ece4cf'; ctx.fillRect(x - 0.4 * s, y - 2.6 * s, 4.6 * s, 3.4 * s); ctx.fillStyle = '#9a917c'; for (let i = 0; i < 3; i++) ctx.fillRect(x + 0.2 * s, y - 2 * s + i * 0.9 * s, 3.4 * s, 0.35 * s); break;
    case Prop.Book: ctx.fillStyle = '#7a2638'; ctx.fillRect(x - 0.4 * s, y - 2.4 * s, 3.6 * s, 2.8 * s); ctx.fillStyle = '#f0e6d0'; ctx.fillRect(x - 0.2 * s, y - 2.1 * s, 3.2 * s, 0.6 * s); break;
    case Prop.Food: ctx.fillStyle = '#d58a3a'; ctx.beginPath(); ctx.ellipse(x + 0.5 * s, y - 0.8 * s, 1.5 * s, 1.1 * s, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#e8d9b0'; ctx.fillRect(x - 0.9 * s, y - 0.6 * s, 2.8 * s, 0.6 * s); break;
    case Prop.Bottle: ctx.fillStyle = 'rgba(120,200,255,0.9)'; roundRect(ctx, x - 0.6 * s, y - 3 * s, 1.3 * s, 3.2 * s, 0.4 * s); ctx.fill(); ctx.fillStyle = '#2f6fd6'; ctx.fillRect(x - 0.4 * s, y - 3.5 * s, 0.9 * s, 0.6 * s); break;
    case Prop.Bowl:
      ctx.fillStyle = '#d9dde3'; ctx.beginPath(); ctx.ellipse(x, y - 0.6 * s, 2.2 * s, 1.1 * s, 0, 0, Math.PI); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.5 * s;
      for (let i = 0; i < 2; i++) { const u = ((tm / 1400 + i / 2) % 1); ctx.beginPath(); ctx.moveTo(x - 0.6 * s + i * 1.2 * s, y - 1.2 * s - u * 4 * s); ctx.lineTo(x - 0.2 * s + i * 1.2 * s, y - 2.2 * s - u * 4 * s); ctx.stroke(); }
      break;
    case Prop.Chip:
      ctx.fillStyle = '#0c1a22'; ctx.fillRect(x - 1 * s, y - 2.2 * s, 2 * s, 2 * s);
      ctx.strokeStyle = SHARD; ctx.lineWidth = 0.45 * s; ctx.strokeRect(x - 1 * s, y - 2.2 * s, 2 * s, 2 * s);
      ctx.fillStyle = SHARD; ctx.fillRect(x - 0.4 * s, y - 1.6 * s, 0.8 * s, 0.8 * s); break;
    case Prop.Crumbs: {
      // Crumbs flicked in an arc to the ground, a handful per flick.
      ctx.fillStyle = '#e8d39a';
      for (let i = 0; i < 5; i++) {
        const u = ((tm / 1300) + 0.25 + i * 0.045) % 1;
        if (u > 0.55) continue;
        const q = u / 0.55, fx = x + (1 + i * 0.7 + q * 5) * s, fy = y + (-1.5 * q + 9 * q * q) * s;
        if (fy > -1 * s) continue;
        ctx.fillRect(fx, fy, 0.7 * s, 0.7 * s);
      }
      break;
    }
  }
  ctx.globalAlpha = al;
}
/** Cyber accents: a holo scan line running down the body (copy a look), or glitch bars (a change of clothes). */
function fxPass(ctx: CanvasRenderingContext2D, s: number, id: number, k: number, tm: number, bob: number) {
  const al = ctx.globalAlpha;
  ctx.globalCompositeOperation = 'lighter';
  if (id === Fx.Scan) {
    const y = -26 * s - bob + k * 25 * s;
    ctx.globalAlpha = al * 0.35; ctx.fillStyle = '#ff3fd0'; ctx.fillRect(-5 * s, y - 2.5 * s, 10 * s, 2.5 * s);
    ctx.globalAlpha = al * 0.9; ctx.fillStyle = '#ffb8f0'; ctx.fillRect(-6 * s, y, 12 * s, 0.6 * s);
  } else {
    const tick = Math.floor(tm / 60);
    for (let i = 0; i < 3; i++) {
      const y = (-24 + hash(tick, i, 5) * 22) * s - bob, w = (4 + hash(tick, i, 6) * 6) * s, x = (hash(tick, i, 7) - 0.5) * 6 * s - w / 2;
      ctx.globalAlpha = al * 0.55; ctx.fillStyle = i % 2 ? '#2ee6ff' : '#ff3fd0'; ctx.fillRect(x, y, w, (0.6 + hash(tick, i, 8)) * s);
    }
  }
  ctx.globalAlpha = al; ctx.globalCompositeOperation = 'source-over';
}
function torso(ctx: CanvasRenderingContext2D, s: number, bob: number, look: Look, body: string) {
  // torso
  ctx.fillStyle = body;
  roundRect(ctx, -3.2 * s, -18 * s - bob, 6.4 * s, 9.5 * s, 2.4 * s); ctx.fill();
  if (look === 'worker') { ctx.fillStyle = '#c8303a'; ctx.fillRect(-0.5 * s, -17 * s - bob, 1 * s, 5 * s); }
  if (look === 'cleaner') { ctx.fillStyle = '#fff3'; ctx.fillRect(-3.2 * s, -13.5 * s - bob, 6.4 * s, 1.2 * s); }
  if (look === 'hunter') { ctx.fillStyle = NEON.danger; ctx.fillRect(-3.2 * s, -16 * s - bob, 1.6 * s, 2 * s); }
  if (look === 'visitor') { ctx.fillStyle = '#222'; roundRect(ctx, 0.5 * s, -14.5 * s - bob, 3 * s, 2.2 * s, 0.6 * s); ctx.fill(); }
  if (look === 'local') { ctx.fillStyle = '#e9dfc9'; roundRect(ctx, 2.6 * s, -13 * s - bob, 2.6 * s, 3.4 * s, 0.6 * s); ctx.fill(); }
}
function head(ctx: CanvasRenderingContext2D, s: number, bob: number, look: Look, opts: FigOpts, hair: string, len: number, skin: string, app: Appearance | undefined) {
  // long hair falls behind the head and over the shoulders
  if (look !== 'hacker' && len >= 2 && !opts.noHead) {
    ctx.fillStyle = hair;
    roundRect(ctx, -3.9 * s, -23 * s - bob, 4.6 * s, (len === 3 ? 10.5 : 6.5) * s, 1.8 * s); ctx.fill();
  }
  if (opts.nemesis) { ctx.fillStyle = NEON.danger; ctx.fillRect(-0.6 * s, -17.6 * s - bob, 1.2 * s, 6 * s); }
  if (opts.noHead) return;
  // head
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -21.5 * s - bob, 3.3 * s, 0, 7); ctx.fill();
  if (app?.beard && look !== 'hacker') { ctx.fillStyle = shade(hair, 0.9); ctx.beginPath(); ctx.arc(0.6 * s, -20.6 * s - bob, 2.6 * s, Math.PI * 0.05, Math.PI * 0.95); ctx.fill(); }
  // hair / hats
  if (look === 'hacker') {
    ctx.fillStyle = shade(look === 'hacker' && opts.hood ? opts.hood : '#d42bb8', 0.8);
    ctx.beginPath(); ctx.arc(0, -21.8 * s - bob, 3.9 * s, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    ctx.fillStyle = '#111'; roundRect(ctx, -0.5 * s, -22.6 * s - bob, 3.6 * s, 1.4 * s, 0.6 * s); ctx.fill();
  } else if (look === 'hunter') {
    // Bare-headed so you can tell them apart: hair, shades and an earpiece (decision 80).
    ctx.fillStyle = hair;
    if (len === 0) { ctx.globalAlpha *= 0.55; ctx.beginPath(); ctx.arc(-0.3 * s, -22.2 * s - bob, 3.35 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill(); ctx.globalAlpha /= 0.55; }
    else { ctx.beginPath(); ctx.arc(-0.4 * s, -22.6 * s - bob, 3.5 * s, Math.PI * 0.92, Math.PI * 2.08); ctx.fill(); }
    ctx.fillStyle = '#0b0c0f'; roundRect(ctx, -0.2 * s, -22.3 * s - bob, 3.6 * s, 1.3 * s, 0.5 * s); ctx.fill();
    ctx.strokeStyle = '#e8eef5'; ctx.lineWidth = 0.6 * s; ctx.beginPath(); ctx.moveTo(-1.6 * s, -21 * s - bob); ctx.quadraticCurveTo(-2.4 * s, -18.6 * s - bob, -1.2 * s, -17.8 * s - bob); ctx.stroke();
  } else if (look === 'cleaner') {
    ctx.fillStyle = '#e0a21a'; ctx.beginPath(); ctx.arc(0, -22.6 * s - bob, 3.4 * s, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(0, -23 * s - bob, 4.6 * s, 1 * s);
  } else if (look === 'visitor') {
    ctx.fillStyle = '#f3e3b5'; ctx.beginPath(); ctx.ellipse(0, -23.6 * s - bob, 5 * s, 1.3 * s, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -24.2 * s - bob, 2.4 * s, Math.PI, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = hair;
    if (len === 0) ctx.globalAlpha *= 0.55;
    ctx.beginPath(); ctx.arc(-0.4 * s, -22.6 * s - bob, 3.4 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    if (len === 0) ctx.globalAlpha /= 0.55;
  }
}
// ---------- run cycle ----------
/**
 * The run (playtest feedback): two-bone legs and arms posed from one phase, blended with the walk by `run`.
 * Legs: the thigh swings ±40°, the knee folds up to ~95° on the recovery swing (heel kick) and almost
 * straightens at the footfall. Arms pump opposite the legs, elbows bent ~85°. Dust kicks up behind each
 * footfall. Angles are radians from straight down, positive = forward (the figure is already mirrored to face).
 */
function limb(ctx: CanvasRenderingContext2D, x: number, y: number, a1: number, l1: number, a2: number, l2: number) {
  const kx = x + Math.sin(a1) * l1, ky = y + Math.cos(a1) * l1;
  const fx = kx + Math.sin(a2) * l2, fy = ky + Math.cos(a2) * l2;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
  LB.x = fx; LB.y = fy; LB.a = a2;
  return LB;
}
/** limb's result, reused so a stride allocates nothing. */
const LB = { x: 0, y: 0, a: 0 };
function runLegs(ctx: CanvasRenderingContext2D, s: number, phase: number, run: number, bob: number, color: string, walkSwing: number) {
  const hipY = -9 * s - bob, L = 4.15 * s;
  // Dust: a soft puff left behind each footfall, drifting back and fading over a third of a stride.
  for (const off of [0, Math.PI]) {
    const u = (((phase + off - Math.PI / 2) / (Math.PI * 2)) % 1 + 1) % 1;
    if (u < 0.34 && run > 0.4) {
      const k = u / 0.34;
      ctx.fillStyle = `rgba(214,204,186,${(0.38 * (1 - k) * run).toFixed(3)})`;
      ctx.beginPath(); ctx.ellipse((-1.5 - k * 6) * s, -0.6 * s - k * 1.2 * s, (1 + k * 2.6) * s, (0.6 + k * 1.3) * s, 0, 0, 7); ctx.fill();
    }
  }
  ctx.strokeStyle = color; ctx.lineWidth = 2.2 * s; ctx.lineJoin = 'round';
  // The far leg first (darker), then the near one.
  for (const [i, off] of [[0, Math.PI], [1, 0]] as const) {
    const ph = phase + off;
    const walkThigh = (i ? -1 : 1) * walkSwing * 0.27;
    const thigh = walkThigh * (1 - run) + Math.sin(ph) * 0.7 * run;
    // Knee folds while the leg swings forward (cos > 0), straightens for the footfall.
    const knee = run * (0.12 + Math.max(0, Math.cos(ph)) * 1.55 + Math.max(0, -Math.sin(ph)) * 0.35);
    ctx.strokeStyle = i ? color : shade(color, 0.72);
    const f = limb(ctx, (i ? 1 : -1) * 0.8 * s, hipY, thigh, L, thigh - knee, L);
    // Shoe: a short stub pointing forward from the ankle.
    ctx.lineWidth = 1.9 * s; ctx.strokeStyle = '#1a1c22';
    ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x + Math.cos(f.a) * 1.5 * s, f.y - Math.sin(f.a) * 1.5 * s + 0.2 * s); ctx.stroke();
    ctx.lineWidth = 2.2 * s;
  }
}
function runArm(ctx: CanvasRenderingContext2D, s: number, x: number, phase: number, run: number, bob: number, walkSwing: number, side: 1 | -1) {
  // Each arm swings with the opposite leg: near arm (side 1) against the near leg.
  const ph = phase + (side === 1 ? Math.PI : 0);
  const upper = side * walkSwing * 0.6 + Math.sin(ph) * 0.95 * run;
  const elbow = 0.15 + run * 1.35;
  limb(ctx, x * s, -16 * s - bob, upper, 3.4 * s, upper + elbow, 3 * s);
}

// ---------- 3D heads (ticket #53) ----------
/** The danger red of the nemesis' glowing earpiece: the one danger red of the shared neon palette. */
export const NEMESIS_RED: string = NEON.danger;
/** Most head parts one figure carries (hunter with long hair, beard, shades, earpiece and nemesis earpiece: 7): 7 instances per person keeps 60 people to a few hundred, well inside the 60-120 fps budget. */
export const MAX_HEAD_PARTS = 7;
export type HeadPartKind = 'skull' | 'hair' | 'backHair' | 'beard' | 'shades' | 'earpiece' | 'nemesisEarpiece' | 'hat';
/** One piece of a head, in head units (skull radius 1, +x forward, +y up). `box` parts are cuboids, the rest ellipsoids. */
export type HeadPart = { kind: HeadPartKind; shape: 'sphere' | 'box'; at: [number, number, number]; size: [number, number, number]; color: string; glow?: boolean; alpha?: number };
const part = (kind: HeadPartKind, shape: HeadPart['shape'], at: HeadPart['at'], size: HeadPart['size'], color: string, glow = false): HeadPart => ({ kind, shape, at, size, color, ...(glow ? { glow } : {}) });

/** The parts of a head from who it belongs to: the same appearance fields the 2D portrait uses (skin, hair colour and length,
 *  beard, and for hunters shades and an earpiece), so a person is recognised alike in the street and in a portrait. Pure. */
export function headParts(app: Appearance | undefined, nemesis: boolean, look: Look = 'hunter', hood?: string): HeadPart[] {
  const skin = SKIN[(app?.skin ?? 0) % SKIN.length], hair = HAIR[(app?.hair ?? 0) % HAIR.length], len = app?.len ?? 1;
  const out: HeadPart[] = [part('skull', 'sphere', [0, 0, 0], [1, 1, 1], skin)];
  if (look === 'hacker') {
    // The hood sits back on the head, so the face (the skull's front, +x) shows.
    out.push(part('hat', 'sphere', [-0.35, 0.1, 0], [1.1, 1.15, 1.2], shade(hood ?? '#d42bb8', 0.8)));
  } else if (look === 'cleaner') {
    out.push(part('hat', 'sphere', [0, 0.35, 0], [1.1, 0.8, 1.1], '#e0a21a'));
  } else if (look === 'visitor') {
    out.push(part('hat', 'box', [0, 0.6, 0], [1.6, 0.14, 1.6], '#f3e3b5'));
  } else {
    // Hair: a cap over the skull (shaved heads get a faint, skin-near stubble), with a fall behind for longer cuts.
    out.push(part('hair', 'sphere', [-0.12, 0.2, 0], len === 0 ? [1.04, 1.0, 1.04] : [1.12, 1.0, 1.12], len === 0 ? shade(hair, 0.55) : hair));
    if (len >= 2) out.push(part('backHair', 'sphere', [-0.55, len === 3 ? -0.95 : -0.35, 0], [0.62, len === 3 ? 1.9 : 1.25, 0.95], hair));
    if (app?.beard) out.push(part('beard', 'sphere', [0.18, -0.38, 0], [0.82, 0.62, 0.9], shade(hair, 0.9)));
    if (look === 'hunter') {
      out.push(part('shades', 'box', [0.82, 0.12, 0], [0.34, 0.22, 1.05], '#0b0c0f'));
      out.push(part('earpiece', 'sphere', [-0.1, -0.25, 0.98], [0.16, 0.16, 0.12], '#e8eef5'));
      if (nemesis) out.push(part('nemesisEarpiece', 'sphere', [-0.1, -0.25, 1.02], [0.24, 0.24, 0.16], NEMESIS_RED, true));
    }
  }
  return out;
}

// ---------- where the 3D head sits on the posed body ----------
/** Below this alpha (fading in or out, ghosted) the sprite keeps its own 2D head: the 3D head would not fade with it. */
export const HEAD3D_MIN_ALPHA = 0.98;
/** Where a person's 3D head goes, from the same maths `figure` uses for the body (pose, lying, big, walk bob, lean).
 *  Units are model units (the sprite's `s`, 1 = tw * 0.0135) in the world's screen frame: `dx` right, `dy` up from the head's resting
 *  spot (feet + 21.5), `scale` the head size factor, `tilt` clockwise screen radians, `show` false when the sprite keeps its head. Pure. */
export type HeadPlace = { dx: number; dy: number; scale: number; tilt: number; alpha: number; show: boolean };
export function headPlacement(a: Anim, opts: { lying?: boolean; big?: boolean; alpha?: number; pose?: Float32Array | null } = {}): HeadPlace {
  const k = opts.big ? 1.15 : 1, alpha = opts.alpha ?? 1;
  const P = opts.pose && (opts.pose[WU] > 0.01 || opts.pose[WL] > 0.01) ? opts.pose : null;
  const mv = a.moving > 0.3 ? 1 : 0, run = (a.run ?? 0) * mv;
  const bob0 = mv * (Math.abs(Math.cos(a.phase)) * 0.8 * (1 - run) + (0.3 + Math.abs(Math.cos(a.phase)) * 1.7) * run);
  // Everything below is in `s` units, screen y down, relative to the feet.
  let x = 0, y = -21.5 - bob0, ang = 0;
  const rot = (px: number, py: number, th: number) => { const c = Math.cos(th), s = Math.sin(th), dx = x - px, dy = y - py; x = px + dx * c - dy * s; y = py + dx * s + dy * c; ang += th; };
  if (P) {
    const wu = P[WU], wl = P[WL], bob = bob0 * (1 - wl);
    y = -21.5 - bob;
    x += P[HX] * wu; y += P[HY] * wu;
    const lean = 0.2 * run * (1 - wu) + P[LEAN] * wu;
    if (lean) rot(0, -9 - bob, lean);
    x += P[HIPX] * wl; y += P[DROP] * wl;
  } else if (run > 0.02) rot(0, -9 - bob0, 0.2 * run);
  if (P && P[SQ]) { x *= 1 + P[SQ] * 0.5; y *= 1 - P[SQ]; }
  x *= a.face; ang *= a.face;
  const lie = P ? P[LIE] : opts.lying ? 1 : 0;
  if (lie > 0) { x += 4 * lie; y -= 2 * lie; rot(0, 0, (-Math.PI / 2.4) * lie); }
  if (P) y -= P[LIFT];
  return { dx: x * k, dy: -y * k - 21.5, scale: k, tilt: ang, alpha, show: alpha >= HEAD3D_MIN_ALPHA && !(P && P[LIFT] < 0) };
}
