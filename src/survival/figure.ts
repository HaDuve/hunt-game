// People for the 2D renderer: walk and run cycles, poses from pose.ts, the figure painter and the per-person
// animation state (where each person is drawn, their phase and facing). Moved out of render.ts (decision 150);
// render.ts draws the world and calls in here for everyone standing in it.
import { Appearance } from './meta';
import { Pos, dist, doorFacing } from './world';
import { type PieceId, boxOf } from './places';
import { turnTo, turnToThing } from './around';
import { clipFor, drive, ease, playing, poseState, type PoseState, trigger, BX, BY, DROP, FF, FX, FXID, FXK, Fx, FY, GLOW, HIPX, HX, HY, LEAN, LIE, LIFT, Prop, PROP, PROPK, SQ, TM, WL, WU } from './pose';
import { bayCurb, bayOf } from './traffic';
import type { BodyAt } from './bodyTrack';
import { stowAt } from './stowaway';
import { SIDED, grid, onRoof, pieceMid, roomIn, DURATION, Npc, SimState, inChase } from './sim';
import { strideAt } from './gait';
import { hash } from './props';
import { type BoothView, deskJack, resetBooth } from './booth';
import type { OnLadder } from './climb';
import { type Perch, type SeatView, benchFace, resetSeats } from './seat';
import { HAIR, ROLE_COLOR, SHARD, SKIN, roundRect, shade } from './paint';
import type { View } from './render';
import { NEON } from './neon';
import { Citizen, CitizenKey, GasMask, HACKERS, HUNTER_KITS, Hacker, HunterKit, citizenOf, hackerMask, hackerOf, hunterKitOf, hunterMask, ownHead } from './cast';

// ---------- the cast on the street (owner moodboards): each hacker and hunter kit by silhouette, colour and glow ----------
type Who = { h?: Hacker; k?: HunterKit; c?: Citizen };
/** Who the figure being drawn is (set at the top of `figure`, read by torso and head). */
let WHO: Who | null = null;
const castCache = new Map<string, Who>();
function castOf(look: Look, hood?: string, app?: Appearance): Who | null {
  if (look !== 'hacker' && look !== 'hunter') { const c = citizenOf(look, app); return c ? (castCache.get(c.key) ?? (castCache.set(c.key, { c }), castCache.get(c.key)!)) : null; }
  const key = look === 'hacker' ? `h${hackerOf(hood)}` : `k${hunterKitOf(app)}`;
  let w = castCache.get(key);
  if (!w) { w = look === 'hacker' ? { h: HACKERS[hackerOf(hood)] } : { k: HUNTER_KITS[hunterKitOf(app)] }; castCache.set(key, w); }
  return w;
}
function glowOn(ctx: CanvasRenderingContext2D, c: string, draw: () => void) {
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = c; ctx.strokeStyle = c; draw(); ctx.globalCompositeOperation = 'source-over';
}
function poly(ctx: CanvasRenderingContext2D, s: number, bob: number, pts: number[]) {
  ctx.beginPath(); ctx.moveTo(pts[0] * s, pts[1] * s - bob);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i] * s, pts[i + 1] * s - bob);
  ctx.closePath(); ctx.fill();
}
function line(ctx: CanvasRenderingContext2D, s: number, bob: number, w: number, x0: number, y0: number, x1: number, y1: number) {
  ctx.lineWidth = w * s; ctx.beginPath(); ctx.moveTo(x0 * s, y0 * s - bob); ctx.lineTo(x1 * s, y1 * s - bob); ctx.stroke();
}
/** What hangs behind the body: packs, tanks, coat tails, capes. */
function castBack(ctx: CanvasRenderingContext2D, s: number, bob: number, w: Who) {
  const h = w.h, k = w.k;
  if (h?.key === 'tinker') {
    ctx.fillStyle = '#7a5a3a'; roundRect(ctx, -6 * s, -19.5 * s - bob, 3.6 * s, 9 * s, 0.8 * s); ctx.fill();
    ctx.strokeStyle = '#59606a'; ctx.lineCap = 'round'; line(ctx, s, bob, 0.5, -5, -19.5, -5.4, -30); line(ctx, s, bob, 0.5, -3.6, -19.5, -6.6, -26);
    ctx.fillStyle = '#c6ccd3'; ctx.beginPath(); ctx.ellipse(-6.9 * s, -26.6 * s - bob, 2 * s, 0.9 * s, -0.5, 0, 7); ctx.fill();
    glowOn(ctx, '#ff4a3a', () => { ctx.beginPath(); ctx.arc(-5.4 * s, -30.2 * s - bob, 0.6 * s, 0, 7); ctx.fill(); });
  } else if (h?.key === 'static') {
    // A pack bristling with antennas.
    ctx.fillStyle = '#2a2c30'; roundRect(ctx, -5.2 * s, -19 * s - bob, 2.8 * s, 7 * s, 0.6 * s); ctx.fill();
    ctx.strokeStyle = '#2a2c30'; ctx.lineCap = 'round'; for (const [x, y] of [[-6.4, -29], [-4.6, -31], [-2.8, -28.5]]) line(ctx, s, bob, 0.4, -4, -19, x, y);
    glowOn(ctx, h.glow2, () => { ctx.beginPath(); ctx.arc(-4.6 * s, -31.2 * s - bob, 0.5 * s, 0, 7); ctx.fill(); });
  } else if (h?.key === 'riot') {
    ctx.fillStyle = '#3a3f46'; roundRect(ctx, -5 * s, -18.5 * s - bob, 2.6 * s, 6.5 * s, 0.6 * s); ctx.fill();
    ctx.strokeStyle = '#2a2d33'; line(ctx, s, bob, 0.4, -4.4, -18.5, -4.8, -27);
  } else if (k?.key === 'flamer') {
    ctx.fillStyle = '#5a5d64'; for (const x of [-6.2, -4.4]) { roundRect(ctx, x * s, -20 * s - bob, 2 * s, 9.5 * s, 1 * s); ctx.fill(); }
    ctx.fillStyle = k.plate; ctx.fillRect(-6.2 * s, -17 * s - bob, 3.8 * s, 0.8 * s);
  } else if (k?.key === 'runner') {
    // The drone keeping pace over your shoulder.
    ctx.fillStyle = '#3a3c42'; roundRect(ctx, -7 * s, -31 * s - bob, 3.4 * s, 1.2 * s, 0.4 * s); ctx.fill();
    ctx.strokeStyle = '#55585f'; line(ctx, s, bob, 0.4, -8.4, -31.4, -2.2, -31.4);
    glowOn(ctx, k.glow, () => { ctx.beginPath(); ctx.arc(-3.8 * s, -30.4 * s - bob, 0.55 * s, 0, 7); ctx.fill(); });
  }
  const c = w.c;
  if (c) switch (c.key) {
    case 'courier': ctx.fillStyle = '#e0662f'; roundRect(ctx, -7 * s, -20.5 * s - bob, 4.6 * s, 7.5 * s, 0.6 * s); ctx.fill(); ctx.fillStyle = '#ffd24a'; ctx.fillRect(-7 * s, -15.6 * s - bob, 4.6 * s, 0.8 * s); break;
    case 'medic': ctx.fillStyle = '#d8dde3'; roundRect(ctx, -5.4 * s, -19 * s - bob, 2.8 * s, 8 * s, 0.6 * s); ctx.fill(); glowOn(ctx, c.glow, () => ctx.fillRect(-5 * s, -17.6 * s - bob, 0.9 * s, 5 * s)); break;
    case 'welder': ctx.fillStyle = '#5a6a3a'; roundRect(ctx, -5.6 * s, -19 * s - bob, 3 * s, 8 * s, 0.6 * s); ctx.fill(); ctx.strokeStyle = '#3a3f46'; line(ctx, s, bob, 0.4, -4.6, -19, -5, -28); break;
    case 'press': ctx.fillStyle = '#3a3f46'; roundRect(ctx, -5 * s, -18.5 * s - bob, 2.4 * s, 6 * s, 0.5 * s); ctx.fill(); ctx.strokeStyle = '#3a3f46'; line(ctx, s, bob, 0.4, -4.2, -18.5, -4.6, -27); break;
    case 'fixer': case 'noble': case 'monk':
      ctx.fillStyle = c.key === 'monk' ? c.top : c.key === 'noble' ? c.top : c.top; poly(ctx, s, bob, [-3.3, -11, 3.1, -11, c.key === 'noble' ? 3.6 : 4.4, c.key === 'noble' ? -5 : -1.5, c.key === 'noble' ? -4.2 : -5.2, c.key === 'noble' ? -5 : -1.5]);
      ctx.fillStyle = c.trim; if (c.key === 'monk') poly(ctx, s, bob, [-1, -11, 1.5, -11, 2.4, -2, -1.6, -2]); else poly(ctx, s, bob, [2.2, -11, 3.1, -11, c.key === 'noble' ? 3.6 : 4.4, c.key === 'noble' ? -5 : -1.5, c.key === 'noble' ? 2.8 : 3.3, c.key === 'noble' ? -5 : -1.5]);
      break;
  }
  if (h?.key === 'oracle' || h?.key === 'relic' || h?.key === 'relay' || k?.key === 'trench') {
    // The long coat: from the waist to the shins, lining showing at the front edge.
    ctx.fillStyle = k ? k.armor : h!.top; poly(ctx, s, bob, [-3.3, -11, 3.1, -11, 4.2, -3, -5, -3]);
    ctx.fillStyle = k ? k.plate : h!.key !== 'oracle' ? h!.trim : '#0f6f80'; poly(ctx, s, bob, [2.2, -11, 3.1, -11, 4.2, -3, 3.1, -3]);
  }
}
/** What sits over the body: ponchos, panels, chevrons, guns, shields, blades, pets. */
function castFront(ctx: CanvasRenderingContext2D, s: number, bob: number, w: Who) {
  const h = w.h, k = w.k;
  ctx.lineCap = 'round';
  if (h) switch (h.key) {
    case 'cipher':
      // Purple tech jacket: a split collar, cyan traces; the holo-cube glowing over the raised hand.
      ctx.fillStyle = shade(h.top, 0.7); poly(ctx, s, bob, [-2.4, -19.2, 2.6, -19.2, 1.6, -17.4, -1.6, -17.4]);
      glowOn(ctx, h.trim, () => { line(ctx, s, bob, 0.35, 1.6, -17.4, 1.6, -11.5); line(ctx, s, bob, 0.35, -1.8, -16.6, -1.8, -12.6); line(ctx, s, bob, 0.3, -1.8, -12.6, 0, -12.6); });
      glowOn(ctx, h.glow, () => { ctx.globalAlpha *= 0.85; ctx.strokeStyle = h.glow; ctx.lineWidth = 0.35 * s; ctx.strokeRect(3.4 * s, -24.2 * s - bob, 2.6 * s, 2.6 * s); ctx.strokeRect(4.4 * s, -22.6 * s - bob, 1.8 * s, 1.8 * s); ctx.globalAlpha /= 0.85; });
      break;
    case 'relic':
      // The open coat's magenta edges and the beige keyboard held at the waist.
      glowOn(ctx, h.trim, () => { line(ctx, s, bob, 0.35, 2.3, -18.4, 3.4, -4); line(ctx, s, bob, 0.35, -2.4, -18, -4.2, -4); });
      ctx.fillStyle = '#8a7e66'; roundRect(ctx, 0.6 * s, -12.6 * s - bob, 6 * s, 1.6 * s, 0.4 * s); ctx.fill();
      glowOn(ctx, h.glow, () => ctx.fillRect(4.6 * s, -12.2 * s - bob, 1.4 * s, 0.5 * s));
      break;
    case 'glitch':
      // Cropped yellow jacket over a black top, bare midriff, a tablet throwing a screen.
      ctx.fillStyle = h.skin; ctx.fillRect(-2.8 * s, -14 * s - bob, 5.6 * s, 2.2 * s);
      ctx.fillStyle = h.top; poly(ctx, s, bob, [-3.3, -19, -0.6, -19, -1.2, -14, -3.3, -14]); poly(ctx, s, bob, [1, -19, 3.3, -19, 3.3, -14, 1.6, -14]);
      glowOn(ctx, h.trim, () => line(ctx, s, bob, 0.4, -3.2, -14, 3.2, -14));
      ctx.fillStyle = '#262a36'; roundRect(ctx, 3 * s, -14.6 * s - bob, 3 * s, 2 * s, 0.3 * s); ctx.fill();
      glowOn(ctx, h.glow, () => { ctx.fillRect(3.3 * s, -14.3 * s - bob, 2.4 * s, 1.4 * s); ctx.globalAlpha *= 0.5; ctx.fillRect(4 * s, -19.5 * s - bob, 3 * s, 2.4 * s); ctx.globalAlpha /= 0.5; });
      break;
    case 'static':
      // Lime jacket with pink glyphs to the hip, a strap; the dish and scanner on the hip, a radio in hand.
      ctx.fillStyle = h.top; poly(ctx, s, bob, [-3.4, -19, 3.4, -19, 3.8, -9, -3.8, -9]);
      ctx.fillStyle = '#1a1b20'; ctx.fillRect(-0.4 * s, -18.4 * s - bob, 1 * s, 9.4 * s);
      ctx.fillStyle = h.trim; for (const [x, y] of [[-2.6, -17], [1.6, -15.6], [-2, -12.4], [2.2, -11]]) ctx.fillRect(x * s, y * s - bob, 0.9 * s, 0.9 * s);
      ctx.fillStyle = '#c6ccd3'; ctx.beginPath(); ctx.ellipse(-5 * s, -10 * s - bob, 1.6 * s, 2 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#8a929c'; ctx.fillRect(-4.4 * s, -10.6 * s - bob, 2.4 * s, 2 * s);
      ctx.fillStyle = '#5a6068'; roundRect(ctx, 3.4 * s, -17.6 * s - bob, 1.6 * s, 2.6 * s, 0.3 * s); ctx.fill();
      glowOn(ctx, h.glow, () => { ctx.fillRect(3.7 * s, -17.2 * s - bob, 1 * s, 0.9 * s); ctx.fillRect(-4.1 * s, -10.2 * s - bob, 1.6 * s, 1 * s); });
      break;
    case 'tinker':
      ctx.fillStyle = h.trim; ctx.fillRect(-3.2 * s, -18 * s - bob, 6.4 * s, 1.8 * s);
      ctx.fillStyle = '#5a3a24'; ctx.fillRect(-3.2 * s, -11.4 * s - bob, 6.4 * s, 0.9 * s);
      ctx.fillStyle = '#9aa0a8'; roundRect(ctx, 1.6 * s, -13 * s - bob, 5 * s, 1.4 * s, 0.4 * s); ctx.fill();
      glowOn(ctx, h.glow, () => ctx.fillRect(2.4 * s, -12.7 * s - bob, 3.2 * s, 0.4 * s));
      break;
    case 'oracle':
      glowOn(ctx, h.trim, () => { line(ctx, s, bob, 0.4, 2.3, -17.6, 2.3, -9); line(ctx, s, bob, 0.35, -2.4, -17, -2.4, -11); });
      ctx.fillStyle = '#aeb6c0'; ctx.fillRect(2.6 * s, -16 * s - bob, 3.2 * s, 0.6 * s);
      ctx.save(); ctx.translate(2.8 * s, -16 * s - bob); ctx.rotate(-1.1); ctx.fillRect(0, -0.3 * s, 3 * s, 0.5 * s); ctx.restore();
      glowOn(ctx, h.glow, () => { ctx.beginPath(); ctx.arc(4.2 * s, -17.6 * s - bob, 0.5 * s, 0, 7); ctx.fill(); });
      break;
    case 'riot':
      ctx.fillStyle = '#141518'; ctx.fillRect(0.4 * s, -17.6 * s - bob, 1.6 * s, 8 * s);
      glowOn(ctx, h.trim, () => { line(ctx, s, bob, 0.45, -2.8, -16.8, -1.6, -17.6); line(ctx, s, bob, 0.45, -2.8, -15.8, -1.6, -16.6); });
      ctx.fillStyle = '#2e3238'; roundRect(ctx, 3.2 * s, -17 * s - bob, 1.6 * s, 2.6 * s, 0.3 * s); ctx.fill();
      glowOn(ctx, h.glow, () => ctx.fillRect(3.5 * s, -16.6 * s, 1 * s, 1.6 * s));
      // The spider drone at heel, off the bob.
      ctx.fillStyle = '#7d848c'; roundRect(ctx, 4.2 * s, -2.6 * s, 2.6 * s, 1.4 * s, 0.6 * s); ctx.fill();
      ctx.strokeStyle = '#4a5058'; for (const x of [4.4, 6.6]) { line(ctx, s, 0, 0.35, x, -1.8, x - 0.8 + (x > 5 ? 1.6 : 0), -0.2); }
      glowOn(ctx, h.glow, () => { ctx.beginPath(); ctx.arc(6.6 * s, -2 * s, 0.45 * s, 0, 7); ctx.fill(); });
      break;
  }
  const c = w.c;
  if (c) switch (c.key) {
    case 'office':
      ctx.fillStyle = c.trim; poly(ctx, s, bob, [0.6, -18, 3.2, -18, 2, -13]); ctx.fillStyle = '#3a4a6a'; ctx.fillRect(1.5 * s, -17.6 * s - bob, 0.7 * s, 4.4 * s);
      ctx.strokeStyle = '#e0662f'; ctx.lineWidth = 0.8 * s; ctx.beginPath(); ctx.arc(0.4 * s, -18.4 * s - bob, 2 * s, 0.1, Math.PI - 0.1); ctx.stroke();
      ctx.fillStyle = '#3a3f48'; roundRect(ctx, -1 * s, -9.6 * s - bob, 4 * s, 3 * s, 0.4 * s); ctx.fill(); glowOn(ctx, c.glow, () => ctx.fillRect(0.2 * s, -8.4 * s - bob, 1.6 * s, 0.35 * s));
      break;
    case 'courier': ctx.fillStyle = c.trim; ctx.fillRect(-3.2 * s, -15.5 * s - bob, 6.4 * s, 1.2 * s); ctx.fillRect(-3.2 * s, -10 * s - bob, 6.4 * s, 1 * s); glowOn(ctx, c.glow, () => ctx.fillRect(3.4 * s, -16 * s - bob, 1.2 * s, 2 * s)); break;
    case 'medic': ctx.fillStyle = c.legs; ctx.fillRect(-3.2 * s, -11.5 * s - bob, 6.4 * s, 3 * s); ctx.fillStyle = '#e0262a'; ctx.fillRect(0.3 * s, -16.8 * s - bob, 1.6 * s, 0.6 * s); ctx.fillRect(0.8 * s, -17.3 * s - bob, 0.6 * s, 1.6 * s); ctx.fillStyle = c.trim; ctx.fillRect(-3.2 * s, -13 * s - bob, 6.4 * s, 0.6 * s); break;
    case 'cook': case 'ripper':
      ctx.fillStyle = c.trim; roundRect(ctx, -1.6 * s, -16.5 * s - bob, 4.6 * s, 13 * s, 0.6 * s); ctx.fill();
      if (c.key === 'ripper') { ctx.fillStyle = '#e8c22a'; ctx.beginPath(); ctx.arc(0.8 * s, -13 * s - bob, 1 * s, 0, 7); ctx.fill(); glowOn(ctx, c.glow, () => line(ctx, s, bob, 0.3, 3.6, -16, 4.4, -19)); }
      else { ctx.fillStyle = '#f4f1ea'; roundRect(ctx, 3.4 * s, -18.4 * s - bob, 2 * s, 2.2 * s, 0.3 * s); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(4.4 * s, -20 * s - bob, 0.9 * s, 0, 7); ctx.fill(); }
      break;
    case 'welder': ctx.fillStyle = '#5a7a9a'; ctx.fillRect(0.2 * s, -16 * s - bob, 1.8 * s, 1.8 * s); ctx.strokeStyle = '#5a3a22'; line(ctx, s, bob, 0.6, -2.6, -17.6, 2.4, -10); glowOn(ctx, c.glow, () => { ctx.beginPath(); ctx.arc(5.6 * s, -11 * s - bob, 0.9 * s, 0, 7); ctx.fill(); }); ctx.strokeStyle = '#5a6470'; line(ctx, s, bob, 0.7, 2.6, -12, 5.2, -11.2); break;
    case 'press':
      ctx.fillStyle = c.trim; ctx.fillRect(-3.2 * s, -17.6 * s - bob, 6.4 * s, 0.8 * s); ctx.fillRect(-3.2 * s, -12 * s - bob, 6.4 * s, 0.8 * s);
      ctx.fillStyle = '#2a2c31'; roundRect(ctx, -3 * s, -24.5 * s - bob, 5.4 * s, 2.6 * s, 0.4 * s); ctx.fill(); glowOn(ctx, c.glow, () => { ctx.beginPath(); ctx.arc(2.8 * s, -23.2 * s - bob, 0.9 * s, 0, 7); ctx.fill(); });
      break;
    case 'fixer': ctx.fillStyle = '#9a9088'; ctx.beginPath(); ctx.ellipse(0, -17.6 * s - bob, 3.8 * s, 1.6 * s, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#d4a83a'; line(ctx, s, 0, 0.45, 4, -10 - bob / s, 4.6, -0.2); glowOn(ctx, c.glow, () => ctx.fillRect(3.4 * s, -15.6 * s - bob, 1.8 * s, 1.4 * s)); break;
    case 'noble': ctx.fillStyle = c.trim; ctx.fillRect(1.6 * s, -17.6 * s - bob, 0.5 * s, 8 * s); ctx.strokeStyle = c.trim; line(ctx, s, 0, 0.45, 4, -10 - bob / s, 4.6, -0.2); ctx.fillStyle = c.trim; ctx.beginPath(); ctx.ellipse(-4.5 * s, -30 * s - bob, 1.2 * s, 0.8 * s, 0, 0, 7); ctx.fill(); glowOn(ctx, c.glow, () => { ctx.beginPath(); ctx.arc(-3.6 * s, -30 * s - bob, 0.4 * s, 0, 7); ctx.fill(); }); break;
    case 'busker': ctx.fillStyle = '#3a3a3a'; ctx.fillRect(-1 * s, -17.6 * s - bob, 2.4 * s, 8 * s); ctx.fillStyle = '#8a5a2a'; ctx.beginPath(); ctx.ellipse(1.6 * s, -12 * s - bob, 2.4 * s, 1.8 * s, -0.4, 0, 7); ctx.fill(); ctx.strokeStyle = '#3a2a1a'; line(ctx, s, bob, 0.6, 2.6, -13, 7, -17.4); break;
    case 'monk': ctx.fillStyle = '#6a3a1a'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc((-2 + i * 0.8) * s, (-17.6 + Math.sin((i / 5) * Math.PI) * 2.2) * s - bob, 0.4 * s, 0, 7); ctx.fill(); } ctx.strokeStyle = '#6a4a2a'; line(ctx, s, 0, 0.5, 4.2, -30 - bob / s, 4.2, 0); glowOn(ctx, c.glow, () => line(ctx, s, 0, 0.7, 4.2, -32 - bob / s, 4.2, -29.4 - bob / s)); break;
    case 'brawler': ctx.fillStyle = c.top; ctx.beginPath(); ctx.ellipse(-2.6 * s, -17.4 * s - bob, 2 * s, 1.4 * s, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(2.6 * s, -17.4 * s - bob, 2 * s, 1.4 * s, 0, 0, 7); ctx.fill(); ctx.fillStyle = c.trim; ctx.fillRect(-3.4 * s, -10.8 * s - bob, 6.8 * s, 1.6 * s); ctx.fillStyle = '#5a6470'; roundRect(ctx, 2.4 * s, -15 * s - bob, 2.6 * s, 2.6 * s, 0.4 * s); ctx.fill(); glowOn(ctx, c.glow, () => ctx.fillRect(4.4 * s, -14.4 * s - bob, 0.5 * s, 1.4 * s)); break;
  }
  if (k) {
    const g = k.glow;
    switch (k.key) {
      case 'rifle': case 'blade':
        ctx.fillStyle = k.plate; for (const x of [-3.6, 2.2]) { ctx.beginPath(); ctx.ellipse((x + 0.7) * s, -17.4 * s - bob, 1.6 * s, 1.1 * s, 0, 0, 7); ctx.fill(); }
        if (k.key === 'rifle') { ctx.strokeStyle = '#0d0e12'; line(ctx, s, bob, 1.1, -2.5, -11, 6.5, -16.5); glowOn(ctx, g, () => line(ctx, s, bob, 0.3, 0, -12.8, 3.5, -15)); }
        else glowOn(ctx, g, () => { line(ctx, s, bob, 0.6, 3.2, -10.5, 9, -3.5); ctx.globalAlpha *= 0.35; line(ctx, s, bob, 1.6, 3.2, -10.5, 9, -3.5); ctx.globalAlpha /= 0.35; });
        if (k.key === 'blade') { ctx.fillStyle = k.accent; ctx.fillRect(-3.2 * s, -11.2 * s - bob, 6.4 * s, 0.9 * s); }
        break;
      case 'heavy':
        ctx.fillStyle = '#26282d'; roundRect(ctx, 2.6 * s, -19.5 * s - bob, 3.4 * s, 15 * s, 0.6 * s); ctx.fill();
        glowOn(ctx, g, () => ctx.fillRect(3.2 * s, -17.6 * s - bob, 2.2 * s, 1.2 * s));
        ctx.fillStyle = k.accent; ctx.fillRect(3.7 * s, -12.5 * s - bob, 1.3 * s, 1.3 * s);
        break;
      case 'runner':
        ctx.fillStyle = k.plate; ctx.fillRect(-3.2 * s, -12.5 * s - bob, 6.4 * s, 4 * s);
        glowOn(ctx, k.accent, () => line(ctx, s, bob, 0.35, 1.6, -17, 1.6, -13));
        break;
      case 'trench':
        ctx.fillStyle = '#2a2c31'; ctx.fillRect(0.6 * s, -17.6 * s - bob, 1.4 * s, 7 * s);
        ctx.strokeStyle = '#16171b'; line(ctx, s, bob, 0.9, 3.4, -10.4, 4.4, -6.8);
        break;
      case 'desk':
        // The lanyard with its badge, and a tablet.
        ctx.strokeStyle = k.accent; line(ctx, s, bob, 0.5, -1.6, -17.6, 0.6, -12.6); line(ctx, s, bob, 0.5, 2.6, -17.6, 0.6, -12.6);
        ctx.fillStyle = '#e9e9ec'; ctx.fillRect(-0.3 * s, -12.8 * s - bob, 1.8 * s, 2.2 * s);
        glowOn(ctx, g, () => { ctx.fillRect(3 * s, -13 * s - bob, 2.4 * s, 3 * s); });
        break;
      case 'handler':
        ctx.strokeStyle = k.plate; line(ctx, s, bob, 0.6, -2.6, -17.6, 2.4, -10); line(ctx, s, bob, 0.6, 2.4, -17.6, -2.6, -10);
        // The robo-dog at heel and its leash.
        ctx.strokeStyle = k.accent; ctx.lineWidth = 0.3 * s; ctx.beginPath(); ctx.moveTo(3 * s, -10 * s - bob); ctx.quadraticCurveTo(6 * s, -6 * s, 7.4 * s, -6.2 * s); ctx.stroke();
        ctx.fillStyle = '#1d1e23'; roundRect(ctx, 4.2 * s, -5.6 * s, 4.4 * s, 2 * s, 0.6 * s); ctx.fill();
        roundRect(ctx, 7.4 * s, -7.4 * s, 2 * s, 1.6 * s, 0.4 * s); ctx.fill(); poly(ctx, s, 0, [7.6, -7.2, 8.1, -8.8, 8.5, -7.2]);
        ctx.fillStyle = k.accent; ctx.fillRect(5 * s, -5.6 * s, 2.4 * s, 0.7 * s);
        ctx.strokeStyle = '#2a2c31'; for (const x of [4.6, 5.6, 7.2, 8.1]) line(ctx, s, 0, 0.55, x, -3.8, x, -0.4);
        glowOn(ctx, g, () => { ctx.beginPath(); ctx.arc(9 * s, -6.8 * s, 0.35 * s, 0, 7); ctx.fill(); });
        break;
      case 'flamer':
        ctx.fillStyle = k.plate; ctx.fillRect(-3.2 * s, -17.6 * s - bob, 6.4 * s, 5 * s);
        ctx.strokeStyle = '#2a2c31'; line(ctx, s, bob, 1.5, -0.5, -12, 6.6, -12.4);
        glowOn(ctx, g, () => { ctx.beginPath(); ctx.arc(7.2 * s, -12.4 * s - bob, 0.8 * s, 0, 7); ctx.fill(); });
        break;
      case 'sniper':
        ctx.fillStyle = '#7e1f28'; poly(ctx, s, bob, [-3.2, -18.4, 3.2, -18.4, 5.4, -10, -5.4, -10]);
        ctx.fillStyle = '#5a161d'; poly(ctx, s, bob, [0, -18, 5.4, -10, 1, -10]);
        ctx.strokeStyle = k.accent; line(ctx, s, bob, 0.4, -5.4, -10, 5.4, -10);
        ctx.strokeStyle = '#202126'; line(ctx, s, bob, 0.8, -1.5, -12.5, 9, -15.6);
        glowOn(ctx, g, () => { ctx.beginPath(); ctx.arc(3.4 * s, -14.8 * s - bob, 0.4 * s, 0, 7); ctx.fill(); });
        break;
    }
  }
}
/** The gas mask on the 2D head (cast.ts GasMask): a faceplate over the lower face, a glowing filter (snout or side canister),
 *  and on a full mask two glowing lenses. `y` is the head centre. */
function mask2d(ctx: CanvasRenderingContext2D, s: number, y: number, m: GasMask) {
  ctx.fillStyle = m.shell; roundRect(ctx, 0.3 * s, y + (m.lenses ? -1.6 : 0.1) * s, 3.7 * s, (m.lenses ? 4.3 : 2.6) * s, 1 * s); ctx.fill();
  const dk = shade(m.shell, 0.62), fx = m.filters === 'twin' ? 2.3 : 3.9, fy = m.filters === 'twin' ? 2.5 : 1.5;
  ctx.fillStyle = dk; ctx.beginPath(); ctx.arc(fx * s, y + fy * s, 0.85 * s, 0, 7); ctx.fill();
  if (m.lenses) for (const x of [1.5, 3.1]) { ctx.beginPath(); ctx.arc(x * s, y - 0.4 * s, 0.75 * s, 0, 7); ctx.fill(); }
  glowOn(ctx, m.glow, () => {
    ctx.beginPath(); ctx.arc(fx * s, y + fy * s, 0.48 * s, 0, 7); ctx.fill();
    if (m.lenses) for (const x of [1.5, 3.1]) { ctx.beginPath(); ctx.arc(x * s, y - 0.4 * s, 0.5 * s, 0, 7); ctx.fill(); }
  });
}
/** Heads: hair, helmets, visors, masks, headphones; eyes and visors glow. */
function castHead(ctx: CanvasRenderingContext2D, s: number, bob: number, w: Who, hair: string, len: number) {
  const y = -21.5 * s - bob, h = w.h, k = w.k;
  const cap = (c: string, r = 3.5) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(-0.3 * s, y - 0.9 * s, r * s, Math.PI * 0.92, Math.PI * 2.08); ctx.fill(); };
  if (h) switch (h.key) {
    case 'cipher':
      ctx.fillStyle = h.hair; poly(ctx, s, bob, [-3.6, -22.4, -4.6, -25.4, -1.4, -25.6, 0.6, -27, 2.6, -25.4, 3.4, -23, 0, -23.4]);
      cap(h.hair);
      ctx.fillStyle = '#14151c'; ctx.fillRect(-0.2 * s, y - 1.3 * s, 4 * s, 1.5 * s);
      glowOn(ctx, h.trim, () => ctx.fillRect(0.2 * s, y - 1 * s, 3.4 * s, 0.9 * s));
      ctx.fillStyle = '#2a2c36'; ctx.beginPath(); ctx.arc(-1 * s, y, 1.2 * s, 0, 7); ctx.fill();
      glowOn(ctx, h.glow2, () => { ctx.beginPath(); ctx.arc(-1 * s, y, 0.45 * s, 0, 7); ctx.fill(); });
      break;
    case 'relic':
      cap(h.hair, 3.4); ctx.fillStyle = h.hair; ctx.fillRect(-3.6 * s, y - 1 * s, 1.6 * s, 3 * s);
      ctx.fillStyle = shade(h.hair, 0.7); ctx.beginPath(); ctx.arc(1 * s, y + 1.6 * s, 2 * s, Math.PI * 0.05, Math.PI * 0.95); ctx.fill();
      ctx.fillStyle = '#2a2a2e'; ctx.fillRect(0 * s, y - 1.2 * s, 3.8 * s, 1.5 * s);
      glowOn(ctx, h.glow, () => { ctx.fillRect(0.4 * s, y - 0.9 * s, 1.4 * s, 0.9 * s); ctx.fillRect(2.1 * s, y - 0.9 * s, 1.4 * s, 0.9 * s); });
      ctx.strokeStyle = '#2ab86a'; ctx.lineCap = 'round'; line(ctx, s, bob, 0.35, -2.4, -24, -4.2, -18);
      break;
    case 'moth': case 'relay':
      cap(h.hair, h.key === 'moth' ? 3.8 : 3.5); ctx.fillStyle = h.hair;
      if (h.key === 'moth') ctx.fillRect(-3.7 * s, y - 1 * s, 2.4 * s, 3.6 * s); else { ctx.beginPath(); ctx.arc(-1.8 * s, y - 3.8 * s, 1.9 * s, 0, 7); ctx.fill(); }
      glowOn(ctx, h.glow, () => { ctx.beginPath(); ctx.arc(2.1 * s, y - (h.key === 'moth' ? 0.4 : 2) * s, 0.7 * s, 0, 7); ctx.fill(); });
      break;
    case 'glitch':
      cap(shade(h.skin, 0.8), 3.4);
      ctx.fillStyle = h.hair; poly(ctx, s, bob, [-3.8, -23.2, -2.2, -27.2, 0.2, -27.6, 2.8, -25.2, 2.4, -23.8, -1, -24.6]);
      ctx.fillStyle = '#1a2a36'; ctx.fillRect(-0.2 * s, y - 1.2 * s, 3.9 * s, 1.3 * s);
      glowOn(ctx, h.glow, () => ctx.fillRect(0.2 * s, y - 0.95 * s, 3.3 * s, 0.8 * s));
      break;
    case 'static':
      ctx.fillStyle = '#2e3036'; ctx.beginPath(); ctx.arc(0, y - 0.2 * s, 3.8 * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#08090c'; roundRect(ctx, -0.2 * s, y - 2.6 * s, 3.8 * s, 4.6 * s, 1.4 * s); ctx.fill();
      glowOn(ctx, h.glow, () => { for (let i = 0; i < 4; i++) ctx.fillRect((0.5 + i * 0.8) * s, y - (2 - (i % 2) * 0.6) * s, 0.35 * s, 2.4 * s); });
      glowOn(ctx, h.glow2, () => { ctx.beginPath(); ctx.arc(-1.4 * s, y, 0.6 * s, 0, 7); ctx.fill(); });
      break;
    case 'tinker':
      ctx.fillStyle = h.hair; ctx.beginPath(); ctx.arc(-0.2 * s, y - 1.2 * s, 3.6 * s, Math.PI, Math.PI * 2); ctx.fill(); ctx.fillRect(-3.8 * s, y - 1.6 * s, 7.2 * s, 1.1 * s);
      ctx.fillStyle = '#191b20'; ctx.fillRect(-3.3 * s, y - 0.4 * s, 6.6 * s, 0.9 * s);
      glowOn(ctx, h.glow, () => { ctx.beginPath(); ctx.arc(2.2 * s, y + 0.05 * s, 0.85 * s, 0, 7); ctx.fill(); });
      break;
    case 'oracle':
      ctx.strokeStyle = h.hair; ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) line(ctx, s, bob, 0.8, -3.2 + i * 0.7, -23, -4.2 + i * 0.5, -17.6 + (i % 2) * 0.8);
      cap(h.hair); ctx.fillStyle = h.hair; ctx.beginPath(); ctx.arc(-1.6 * s, y - 3.6 * s, 1.3 * s, 0, 7); ctx.fill();
      glowOn(ctx, h.glow, () => { ctx.beginPath(); ctx.arc(2.1 * s, y - 0.4 * s, 0.75 * s, 0, 7); ctx.fill(); });
      break;
    case 'riot':
      cap(h.hair, 3.4);
      mask2d(ctx, s, y, hackerMask(h)!);
      ctx.fillStyle = '#3a3f46'; ctx.beginPath(); ctx.arc(-1 * s, y, 1.3 * s, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2a2d33'; ctx.lineWidth = 0.6 * s; ctx.beginPath(); ctx.arc(-0.4 * s, y - 0.4 * s, 3.6 * s, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
      break;
  }
  const c = w.c;
  if (c) {
    const bald = c.key === 'monk' || c.key === 'brawler' || c.key === 'ripper';
    if (c.key === 'medic') { ctx.fillStyle = c.top; ctx.beginPath(); ctx.arc(0, y - 0.2 * s, 3.8 * s, 0, 7); ctx.fill(); ctx.fillStyle = '#2a2c31'; roundRect(ctx, 0.4 * s, y - 1.2 * s, 3.4 * s, 1.8 * s, 0.5 * s); ctx.fill(); glowOn(ctx, c.glow, () => ctx.fillRect(0.8 * s, y - 0.9 * s, 2.8 * s, 1 * s)); return; }
    ctx.fillStyle = bald ? (c.key === 'ripper' ? '#8a8a8a' : 'rgba(0,0,0,0)') : c.key === 'busker' ? '#4a5a3a' : c.key === 'courier' ? c.top : c.key === 'noble' ? '#1a1418' : hair;
    if (!bald || c.key === 'ripper') { if (len === 0 && c.key !== 'busker' && c.key !== 'courier') ctx.globalAlpha *= 0.55; ctx.beginPath(); ctx.arc(-0.4 * s, y - 1.1 * s, 3.5 * s, Math.PI * 0.92, Math.PI * 2.08); ctx.fill(); if (len === 0 && c.key !== 'busker' && c.key !== 'courier') ctx.globalAlpha /= 0.55; }
    if (c.key === 'busker') { ctx.fillStyle = '#7a3ab8'; ctx.fillRect(-3.6 * s, y - 0.8 * s, 1.6 * s, 3.6 * s); }
    if (c.key === 'courier') { ctx.fillStyle = c.trim; ctx.fillRect(-0.4 * s, y - 2.4 * s, 4.8 * s, 0.7 * s); ctx.fillStyle = '#2a2c31'; ctx.fillRect(0.2 * s, y - 1 * s, 3.4 * s, 1.2 * s); }
    if (c.key === 'welder') { ctx.fillStyle = c.trim; roundRect(ctx, -3 * s, y - 5 * s, 6.4 * s, 1.8 * s, 0.4 * s); ctx.fill(); }
    if (c.key === 'fixer' || c.key === 'press') { ctx.fillStyle = '#0d0e12'; ctx.fillRect(0.8 * s, y - 0.8 * s, 2.8 * s, 0.9 * s); }
    if (c.key === 'press' || c.key === 'office') { ctx.fillStyle = c.key === 'office' ? '#e0662f' : '#2a2c31'; ctx.beginPath(); ctx.arc(-1 * s, y + (c.key === 'office' ? 3.2 : 0) * s, 1.1 * s, 0, 7); ctx.fill(); }
    if (c.key === 'brawler') { ctx.fillStyle = shade(hair, 0.9); ctx.beginPath(); ctx.arc(0.8 * s, y + 1.2 * s, 2.2 * s, Math.PI * 0.05, Math.PI * 0.95); ctx.fill(); }
    if (c.key === 'monk') glowOn(ctx, c.glow, () => ctx.fillRect(0.4 * s, y - 0.8 * s, 3 * s, 0.7 * s));
    if (c.key === 'cook' || c.key === 'ripper') glowOn(ctx, c.key === 'cook' ? c.glow : '#4ff0ff', () => { ctx.beginPath(); ctx.arc(2.1 * s, y - 0.4 * s, 0.7 * s, 0, 7); ctx.fill(); });
    if (c.key === 'noble') glowOn(ctx, c.trim, () => ctx.fillRect(-0.5 * s, y + 0.2 * s, 1.6 * s, 0.4 * s));
    return;
  }
  if (k) {
    const g = k.glow;
    if (k.helmet) {
      const shell = k.key === 'runner' ? k.armor : k.key === 'sniper' ? '#6a1a22' : k.key === 'heavy' ? '#2c2e33' : '#1a1b20';
      ctx.fillStyle = shell; ctx.beginPath(); ctx.arc(0, y - 0.2 * s, 3.8 * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#0d0e12'; roundRect(ctx, 0.2 * s, y - 1.3 * s, 3.6 * s, 2 * s, 0.6 * s); ctx.fill();
      glowOn(ctx, g, () => {
        if (k.key === 'rifle' || k.key === 'sniper') for (const x of [1.4, 2.9]) { ctx.beginPath(); ctx.arc(x * s, y - 0.3 * s, 0.55 * s, 0, 7); ctx.fill(); }
        else if (k.key === 'runner' || k.key === 'blade') { line(ctx, s, bob, 0.45, 0.8, -22.6, 2.2, -21.8); line(ctx, s, bob, 0.45, 2.2, -21.8, 3.5, -22.6); }
        else ctx.fillRect(0.6 * s, y - 0.8 * s, 3 * s, 0.8 * s);
      });
      if (k.key === 'blade') { ctx.fillStyle = k.plate; ctx.fillRect(-2.6 * s, y - 4 * s, 4.4 * s, 0.6 * s); }
      mask2d(ctx, s, y, hunterMask(k));
    } else {
      // Trench cyborg and handler: bare heads, a red cyber eye, the handler's mask and gold headphones.
      ctx.fillStyle = hair; if (len === 0) ctx.globalAlpha *= 0.55;
      ctx.beginPath(); ctx.arc(-0.4 * s, y - 1.1 * s, 3.5 * s, Math.PI * 0.92, Math.PI * 2.08); ctx.fill();
      if (len === 0) ctx.globalAlpha /= 0.55;
      if (k.key === 'handler' || k.key === 'desk') { ctx.fillStyle = k.accent; ctx.beginPath(); ctx.arc(-1 * s, y, 1.2 * s, 0, 7); ctx.fill(); }
      mask2d(ctx, s, y, hunterMask(k));
      glowOn(ctx, g, () => { ctx.beginPath(); ctx.arc(2 * s, y - 0.5 * s, 0.6 * s, 0, 7); ctx.fill(); });
    }
  }
}

/** `run` blends the walk into the run cycle (0..1), eased so starting and stopping a sprint never pops. */
export type Anim = { x: number; y: number; phase: number; face: 1 | -1; moving: number; run?: number; /** How fast they are drawn going (tiles a real second, smoothed), and the stride that goes with it (gait.ts, tiles). */ v?: number; stride?: number };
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
  const v = dtMs > 0 ? (d * k * 1000) / dtMs : 0; // tiles a real second, as drawn
  const sdx = (dx - dy); // screen x direction of motion
  if (Math.abs(sdx) > 0.02) a.face = sdx > 0 ? 1 : -1;
  a.moving = a.moving * 0.85 + (d > 0.05 ? 1 : 0) * 0.15;
  a.run = (a.run ?? 0) + ((running && a.moving > 0.3 ? 1 : 0) - (a.run ?? 0)) * Math.min(1, dtMs / 220);
  // Legs go by the ground covered, not by the clock (gait.ts): one turn of the cycle a stride, so nobody's feet slide.
  a.v = a.v === undefined || a.moving <= 0.3 ? v : a.v + (v - a.v) * Math.min(1, dtMs / 150);
  a.stride = strideAt(a.v, a.run);
  if (a.moving > 0.3) a.phase += ((d * k) / a.stride) * Math.PI * 2;
  return a;
}
export const resetAnims = () => { anims.clear(); resetPoses(); };

// ---------- action animation (pose.ts) ----------
/** Your pose, the pose of whoever you're talking to, and the vault's arc over a fence. */
export const RPS = poseState(), NPS = poseState();
let partnerN: Npc | null = null, partnerP: Float32Array | null = null;
/** The pose of whoever you're talking to, if that is `n`. */
/** Where the person you talk to is pointing, while they do. */
export const pointing = (s: SimState): Pos | null => (s.talk?.point && s.talk.point.until > s.t ? s.talk.point.at : null);
export const partnerFor = (n: Npc) => (n === partnerN ? partnerP : null);
const ARC = { on: false, fx: 0, fy: 0, tx: 0, ty: 0, lx: 0, ly: 0 };
let chaseWas = false;
/** City people playing their part (street test): one pose each, kept while it fades out after they walk on. */
const ACTING = new Map<string, PoseState>();
export function actingPose(key: string, act: string | null, a: Anim, now: number, moving = a.moving > 0.3): Float32Array | null {
  let ps = ACTING.get(key);
  if (!ps) { if (!act) return null; ACTING.set(key, (ps = poseState())); }
  const P = drive(ps, act && (act === 'point' ? act : clipFor('act', act)), -1, now, moving);
  if (!P && !act) ACTING.delete(key);
  return P;
}
export const resetPoses = () => { ACTING.clear(); Object.assign(RPS, poseState()); Object.assign(NPS, poseState()); partnerN = null; partnerP = null; ARC.on = false; chaseWas = false; resetBooth(); resetSeats(); };
/** Turn `a` to face from `p` towards `q` (screen x is x - y in tiles). */
export function faceTo(a: Anim, p: Pos, q: Pos) {
  const sdx = (q.x - p.x) - (q.y - p.y);
  if (Math.abs(sdx) > 0.5) a.face = sdx > 0 ? 1 : -1;
}
/** The piece of the room you are in that you turn to. */
export const pieceSpot = (s: SimState, id: PieceId): Pos => { const c = roomIn(s); return c ? pieceMid(grid(s), c, id) : s.runner.pos; };
/** The point you turn to while you use a thing, straight at the side of it you stand at (around.ts); null: nothing you have to look at. */
export function aimAt(s: SimState): Pos | null {
  const r = s.runner, a = r.current?.action, q = a ? (a.kind === 'spot' ? a : null) : r.idle, g = grid(s);
  if (!q || r.hiding || onRoof(s) || s.travel || q.verb === 'act') return null;
  const c = q.piece && q.piece !== 'floor' ? roomIn(s) : null, f = c && doorFacing(g.rows, c.x, c.y);
  if (c && f) return turnTo(c, boxOf(q.piece!, f), r.pos);
  if (q.spot === 'clue' || q.spot === 'bags') return dist(q.at, r.pos) > 0.6 ? q.at : null;
  if (q.spot === 'van') { const c = bayOf(s.d, q.at); return c && bayCurb(s.d, c).pos; }
  return SIDED.has(q.spot) ? turnToThing(g, q.at, r.pos) : null;
}
/** `booth`: you are using a phone booth (booth.ts), which says when your hands are at the phone. `seat`: what you
 *  sit, lie or climb on (seat.ts), once you have walked up to it. */
export function runnerPose(s: SimState, a: Anim, now: number, booth: BoothView | null = null, film?: string | null, seat: SeatView | null = null): Float32Array | null {
  // An ending's film has its own say, whatever you were doing.
  if (film !== undefined) { chaseWas = false; ARC.on = false; return drive(RPS, film, -1, now, a.moving > 0.3); }
  const r = s.runner, cur = r.current;
  let want: string | null = null, u = -1;
  // In a home for the night it is the figure in that room who sleeps (render.ts livingRoom); in the morning you stand at its door.
  if (s.stay) { ARC.on = false; return drive(RPS, null, -1, now, true); }
  // Into the back of a van or out of it (stowaway.ts).
  const van = s.onboard?.mode === 'van' && !s.travel ? s.traffic?.cars.find((v) => v.id === s.onboard!.car) : undefined, stow = van && stowAt(s.onboard!, van, s.t);
  if (stow) { ARC.on = false; return drive(RPS, stow.clip, stow.u, now, false); }
  if (booth && (!cur || (cur.action.kind === 'spot' && cur.action.spot === 'phone'))) want = booth.busy >= 0 ? clipFor(booth.verb, 'phone') : null;
  else if (deskJack(s)) { want = 'jack:phone'; faceTo(a, r.pos, pieceSpot(s, deskJack(s)!.piece)); }
  else if (r.hiding && cur?.action.kind === 'spot' && cur.action.verb === 'sleep') want = 'hidden';
  else if (cur && cur.action.kind !== 'walk') {
    want = clipFor(cur.action.verb, cur.action.kind === 'spot' && cur.action.spot !== 'phone' ? cur.action.spot : undefined);
    u = Math.max(0, Math.min(1, 1 - cur.left / (((s.street || cur.action.verb === 'climb' || cur.action.verb === 'descend') && cur.of) || DURATION[cur.action.verb] || 1)));
    faceTo(a, r.pos, cur.action.kind === 'npc' ? s.npcs[cur.action.npc]?.pos ?? r.pos : cur.action.kind === 'lift' ? s.hunters[cur.action.hunter]?.pos ?? r.pos : cur.action.kind === 'spot' && cur.action.piece ? pieceSpot(s, cur.action.piece) : aimAt(s) ?? cur.action.at);
  } else if (r.sleep && !r.hiding) want = seat?.seat && seat.lie ? 'sleep:bench' : r.sleep.until !== undefined ? 'nap' : 'sleep';
  else if (r.hiding) want = 'hidden';
  else if (s.scout) want = 'sit:scout';
  else if (r.idle) { want = clipFor(r.idle.verb, r.idle.act ?? r.idle.spot); if (r.idle.piece) faceTo(a, r.pos, pieceSpot(s, r.idle.piece)); }
  // Lying down on a bench is lying down on the bench from the first moment, not on the ground before it.
  if (want === 'sleep' && seat?.seat && seat.lie) want = 'sleep:bench';
  if (seat && !seat.ready) want = null;
  a.face = benchFace(s) ?? a.face;
  // Spotted: a start before you bolt.
  const chase = inChase(s);
  if (chase && !chaseWas && !r.sleep && !r.hiding) trigger(RPS, 'flinch', now);
  chaseWas = chase;
  const P = drive(RPS, want, u, now, seat?.still ? false : a.moving > 0.3);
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
  const cur = s.runner.current, to = pointing(s), n = to ? s.npcs[s.talk!.npc] ?? null : cur?.action.kind === 'npc' ? s.npcs[cur.action.npc] ?? null : null;
  if (n) partnerN = n;
  partnerP = drive(NPS, n ? (to ? 'point' : 'listen') : null, -1, now, false);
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
  // Sinking into a bin, or peeking out of one: hidden below its rim (`rim` units above the feet, 8 by default).
  if (P && (P[LIFT] < 0 || opts.rim)) { const rim = opts.rim ?? 8; ctx.beginPath(); ctx.rect(-30 * s, -70 * s, 60 * s, (70 - rim) * s); ctx.clip(); }
  if (P) ctx.translate(0, -P[LIFT] * s);
  const lie = P ? P[LIE] : opts.lying ? 1 : 0;
  if (lie > 0) { ctx.rotate((-Math.PI / 2.4) * lie); ctx.translate(4 * s * lie, -2 * s * lie); }
  ctx.scale(a.face, 1);
  if (P && P[SQ]) ctx.scale(1 + P[SQ] * 0.5, 1 - P[SQ]);
  const mv = a.moving > 0.3 ? 1 : 0, run = (a.run ?? 0) * mv;
  const swing = Math.sin(a.phase) * mv * (1 - run);
  // Walk: a gentle double bob. Run: a bigger bounce with a flight phase between footfalls.
  const bob = mv * (Math.abs(Math.cos(a.phase)) * 0.8 * s * (1 - run) + (0.3 + Math.abs(Math.cos(a.phase)) * 1.7) * s * run);
  WHO = castOf(look, opts.hood, opts.app);
  const body = WHO ? (WHO.h ? WHO.h.top : WHO.k ? WHO.k.armor : WHO.c!.top) : ROLE_COLOR[look as Exclude<Look, 'hunter'>];
  const legs = WHO ? (WHO.h ? WHO.h.legs : WHO.k ? WHO.k.legs : WHO.c!.legs) : look === 'worker' ? '#2a3442' : look === 'cleaner' ? '#3f5e8a' : '#394050';
  const app = opts.app;
  const own = ownHead(look, opts), skin = own ? own.skin : SKIN[app ? app.skin % SKIN.length : Math.floor(seed * SKIN.length)];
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

type FigOpts = { /** Dollhouse look only: drawn this much of their size (bugHunt.ts). */ size?: number; /** Dollhouse look only: on a ladder (climb.ts), whatever the pose says. */ climb?: OnLadder | null; /** Dollhouse look only: climbing in or out of a van (stowaway.ts). */ hold?: { body: BodyAt; x: number; y: number; dir: number } | null; /** Dollhouse look only: what they sit or lie on (seat.ts). */ perch?: Perch; /** In a bed under a blanket (dollhouse/actors.ts). */ abed?: boolean; /** You: the dollhouse look shows your outline through whatever covers you. */ me?: boolean; /** Dollhouse look only: stays solid in front of where you stand. */ solid?: boolean; /** The 3D renderer draws this person's head itself (headPlacement): leave the sprite's own head out. */ noHead?: boolean; lying?: boolean; /** Lying: which way the modelled body points (radians, dollhouse look only). */ yaw?: number; alpha?: number; big?: boolean; app?: Appearance; nemesis?: boolean; hood?: string; /** Channels from pose.ts `drive`. */ pose?: Float32Array | null; /** Units above the feet below which nothing shows (a dumpster's rim). */ rim?: number;
  /** Dollhouse look only (dollhouse/actors.ts): drawn as a projection in this colour, or with a lit contour. */ holo?: { c: string; x?: boolean }; pick?: { c: string; k: number } };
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
    case Prop.Phone: case Prop.Handset:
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
    case Prop.Broom:
      // A long handle through both hands down to the ground, bristles at its foot.
      ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 0.7 * s; ctx.beginPath(); ctx.moveTo(x - 2.4 * s, y - 6 * s); ctx.lineTo(x + 2.2 * s, -2 * s); ctx.stroke();
      ctx.fillStyle = '#e0b04a'; ctx.beginPath(); ctx.moveTo(x + 1.2 * s, -2.6 * s); ctx.lineTo(x + 3 * s, -2.2 * s); ctx.lineTo(x + 4.4 * s, 0); ctx.lineTo(x + 0.4 * s, 0); ctx.closePath(); ctx.fill(); break;
    case Prop.Camera:
      ctx.fillStyle = '#23262e'; roundRect(ctx, x - 1.2 * s, y - 2 * s, 2.8 * s, 2 * s, 0.4 * s); ctx.fill();
      ctx.fillStyle = '#8fd8ff'; ctx.beginPath(); ctx.arc(x + 1.7 * s, y - 1 * s, 0.75 * s, 0, 7); ctx.fill(); break;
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
  if (WHO) castBack(ctx, s, bob, WHO);
  // torso
  ctx.fillStyle = body;
  if (WHO?.k?.key === 'heavy') { roundRect(ctx, -4.2 * s, -18.5 * s - bob, 8.4 * s, 10 * s, 1.6 * s); ctx.fill(); }
  roundRect(ctx, -3.2 * s, -18 * s - bob, 6.4 * s, 9.5 * s, 2.4 * s); ctx.fill();
  if (WHO?.c) { castFront(ctx, s, bob, WHO); return; }
  if (look === 'worker') { ctx.fillStyle = '#c8303a'; ctx.fillRect(-0.5 * s, -17 * s - bob, 1 * s, 5 * s); }
  if (look === 'cleaner') { ctx.fillStyle = '#fff3'; ctx.fillRect(-3.2 * s, -13.5 * s - bob, 6.4 * s, 1.2 * s); }
  if (look === 'hunter') { ctx.fillStyle = NEON.danger; ctx.fillRect(-3.2 * s, -16 * s - bob, 1.6 * s, 2 * s); }
  if (look === 'visitor') { ctx.fillStyle = '#222'; roundRect(ctx, 0.5 * s, -14.5 * s - bob, 3 * s, 2.2 * s, 0.6 * s); ctx.fill(); }
  if (look === 'local') { ctx.fillStyle = '#e9dfc9'; roundRect(ctx, 2.6 * s, -13 * s - bob, 2.6 * s, 3.4 * s, 0.6 * s); ctx.fill(); }
  if (WHO) castFront(ctx, s, bob, WHO);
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
  const own = ownHead(look, opts);
  if (own) castHead(ctx, s, bob, { h: own }, hair, len);
  else if (WHO && (WHO.h || WHO.c || WHO.k!.helmet || WHO.k!.key === 'handler' || WHO.k!.key === 'trench')) castHead(ctx, s, bob, WHO, hair, len);
  else if (look === 'hacker') { /* not reached: every hacker is in the cast */ } else if (look === 'hunter') {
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
/** The gas mask (cast.ts GasMask) as street-head parts: the faceplate, the glowing filter(s), and on a full mask the lenses. */
function maskParts(m: GasMask): HeadPart[] {
  const out = [part('mask', 'sphere', [0.58, m.lenses ? -0.12 : -0.42, 0], m.lenses ? [0.56, 0.82, 0.9] : [0.52, 0.46, 0.84], m.shell)];
  if (m.lenses) out.push(part('visor', 'box', [1.0, 0.1, 0], [0.12, 0.26, 0.98], m.glow, true));
  out.push(part('filter', 'box', [1.06, -0.52, 0], [0.12, 0.2, m.filters === 'snout' ? 0.34 : 0.95], m.glow, true));
  return out;
}
/** The danger red of the nemesis' glowing earpiece: the one danger red of the shared neon palette. */
export const NEMESIS_RED: string = NEON.danger;
/** Most head parts one figure carries (hunter with long hair, beard, shades, earpiece and nemesis earpiece: 7): 7 instances per person keeps 60 people to a few hundred, well inside the 60-120 fps budget. */
export const MAX_HEAD_PARTS = 7;
export type HeadPartKind = 'skull' | 'hair' | 'backHair' | 'beard' | 'shades' | 'earpiece' | 'nemesisEarpiece' | 'hat' | 'helmet' | 'visor' | 'mask' | 'filter' | 'phones' | 'eye';
/** One piece of a head, in head units (skull radius 1, +x forward, +y up). `box` parts are cuboids, the rest ellipsoids. */
export type HeadPart = { kind: HeadPartKind; shape: 'sphere' | 'box'; at: [number, number, number]; size: [number, number, number]; color: string; glow?: boolean; alpha?: number };
const part = (kind: HeadPartKind, shape: HeadPart['shape'], at: HeadPart['at'], size: HeadPart['size'], color: string, glow = false): HeadPart => ({ kind, shape, at, size, color, ...(glow ? { glow } : {}) });

/** The parts of a head from who it belongs to: the same appearance fields the 2D portrait uses (skin, hair colour and length,
 *  beard, and for hunters shades and an earpiece), so a person is recognised alike in the street and in a portrait. Pure. */
export function headParts(app: Appearance | undefined, nemesis: boolean, look: Look = 'hunter', hood?: string): HeadPart[] {
  const skin = SKIN[(app?.skin ?? 0) % SKIN.length], hair = HAIR[(app?.hair ?? 0) % HAIR.length], len = app?.len ?? 1;
  const out: HeadPart[] = [part('skull', 'sphere', [0, 0, 0], [1, 1, 1], skin)];
  if (look === 'hacker' || ownHead(look, { app, hood })) {
    // The hackers (cast.ts): hair or beanie, visor, goggles, eyepiece or mask, in their own skin.
    const h = HACKERS[hackerOf(hood)];
    out[0] = part('skull', 'sphere', [0, 0, 0], [1, 1, 1], h.skin);
    if (h.key === 'cipher') {
      out.push(part('hair', 'sphere', [-0.12, 0.3, 0], [1.04, 0.85, 1.04], h.hair), part('hat', 'sphere', [-0.35, 0.8, 0], [0.82, 0.48, 0.72], h.hair));
      out.push(part('visor', 'box', [0.84, 0.1, 0], [0.3, 0.38, 1.75], h.trim, true), part('phones', 'sphere', [-0.05, 0, 0], [0.42, 0.42, 1.25], '#2a2c36'));
    } else if (h.key === 'moth') {
      out.push(part('hair', 'sphere', [-0.2, 0.2, 0], [1.02, 1.0, 1.1], h.hair), part('phones', 'sphere', [-0.05, 0, 0.6], [0.34, 0.34, 0.6], '#2a2c36'), part('visor', 'box', [0.9, 0.1, -0.4], [0.16, 0.2, 0.3], h.glow, true));
    } else if (h.key === 'relay') {
      out.push(part('hair', 'sphere', [-0.25, 0.4, 0], [0.98, 0.8, 1.02], h.hair), part('hat', 'sphere', [-0.6, 1.0, 0], [0.6, 0.5, 0.6], h.hair), part('beard', 'sphere', [0.35, -0.55, 0], [0.6, 0.42, 0.7], h.hair), part('visor', 'box', [0.7, 0.55, 0], [0.3, 0.3, 1.4], h.glow, true));
    } else if (h.key === 'relic') {
      out.push(part('hair', 'sphere', [-0.2, 0.3, 0], [1.0, 0.82, 1.04], h.hair), part('beard', 'sphere', [0.35, -0.55, 0], [0.6, 0.42, 0.7], shade(h.hair, 0.7)));
      out.push(part('visor', 'box', [0.84, 0.08, 0], [0.28, 0.32, 1.55], h.glow, true), part('phones', 'sphere', [-0.05, 0, 0.6], [0.34, 0.34, 0.6], '#3a3a3e'));
    } else if (h.key === 'glitch') {
      out.push(part('hair', 'sphere', [-0.3, 0.2, 0], [0.82, 0.88, 1.0], shade(h.skin, 0.8)), part('hat', 'box', [-0.1, 0.95, 0], [1.6, 0.6, 0.4], h.hair));
      out.push(part('visor', 'box', [0.84, 0.1, 0], [0.28, 0.3, 1.7], h.glow, true));
    } else if (h.key === 'static') {
      out[0] = part('skull', 'sphere', [0, 0, 0], [1, 1, 1], '#2e3036');
      out.push(part('helmet', 'sphere', [-0.05, 0.08, 0], [1.1, 1.14, 1.06], '#2e3036'), part('mask', 'sphere', [0.45, -0.1, 0], [0.72, 0.92, 0.88], '#08090c'));
      out.push(part('visor', 'box', [1.08, 0.15, 0], [0.1, 0.7, 0.9], h.glow, true), part('phones', 'sphere', [-0.05, 0, 0], [0.4, 0.4, 1.25], '#3a3c42'));
    } else if (h.key === 'tinker') {
      out.push(part('hat', 'sphere', [-0.05, 0.42, 0], [1.1, 0.82, 1.1], h.hair), part('hair', 'sphere', [-0.2, -0.3, 0], [0.7, 0.5, 1.02], '#6a3a1e'));
      out.push(part('visor', 'box', [0.84, 0.08, 0], [0.28, 0.34, 1.55], h.glow, true));
    } else if (h.key === 'oracle') {
      out.push(part('hair', 'sphere', [-0.15, 0.3, 0], [1.0, 0.85, 1.02], h.hair), part('backHair', 'sphere', [-0.6, -0.75, 0], [0.7, 1.5, 1.1], h.hair));
      out.push(part('hat', 'sphere', [-0.5, 1.05, 0], [0.42, 0.4, 0.42], h.hair), part('eye', 'sphere', [0.86, 0.08, 0.36], [0.2, 0.26, 0.26], h.glow, true));
    } else {
      // Riot: the gas mask over the whole face, acid lenses and filters (cast.ts hackerMask).
      const m = hackerMask(h)!;
      out.push(part('hair', 'sphere', [-0.1, 0.3, 0], [1.03, 0.8, 1.0], h.hair), ...maskParts(m), part('phones', 'sphere', [-0.05, 0, 0], [0.44, 0.44, 1.3], '#3a3f46'));
    }
  } else if (look === 'hunter') {
    // The corp kits (cast.ts): helmets with glowing eyes or visors, or a bare head with a red cyber eye.
    const k = HUNTER_KITS[hunterKitOf(app)];
    if (k.helmet) {
      const shell = k.key === 'runner' ? k.armor : k.key === 'sniper' ? '#6a1a22' : k.key === 'heavy' ? '#2c2e33' : '#1a1b20';
      out.push(part('helmet', 'sphere', [-0.03, 0.1, 0], [1.1, 1.14, 1.07], shell));
      out.push(part('visor', 'box', [0.88, 0.08, 0], [0.3, k.key === 'heavy' ? 0.18 : 0.26, k.key === 'rifle' || k.key === 'sniper' ? 0.95 : 1.3], k.glow, true));
      out.push(...maskParts(hunterMask(k)));
      if (k.key === 'blade') out.push(part('hat', 'box', [0.1, 1.05, 0], [1.4, 0.14, 0.16], k.plate));
    } else {
      out.push(part('hair', 'sphere', [-0.12, 0.2, 0], len === 0 ? [1.04, 1.0, 1.04] : [1.12, 1.0, 1.12], len === 0 ? shade(hair, 0.55) : hair));
      if (len >= 2) out.push(part('backHair', 'sphere', [-0.55, len === 3 ? -0.95 : -0.35, 0], [0.62, len === 3 ? 1.9 : 1.25, 0.95], hair));
      // The gas mask covers the jaw, so a beard no longer shows.
      out.push(part('eye', 'sphere', [0.86, 0.1, 0.36], [0.2, 0.22, 0.24], k.glow, true), ...maskParts(hunterMask(k)));
      if (k.key === 'trench') out.push(part('shades', 'box', [0.7, 0.12, 0.62], [0.35, 0.5, 0.3], '#8a929c'));
      else out.push(part('phones', 'sphere', [-0.05, 0, 0], [0.4, 0.4, 1.2], k.accent));
      if (k.key === 'desk') out.push(part('hat', 'box', [-0.05, 1.12, 0], [0.24, 0.16, 1.5], k.plate));
    }
    if (nemesis) out.push(part('nemesisEarpiece', 'sphere', [-0.1, -0.25, 1.1], [0.24, 0.24, 0.16], NEMESIS_RED, true));
    // Long hair behind gives way first (the nemesis' earpiece never does).
    const bh = out.findIndex((p) => p.kind === 'backHair');
    if (out.length > MAX_HEAD_PARTS && bh >= 0) out.splice(bh, 1);
  } else {
    // Hair: a cap over the skull (shaved heads get a faint, skin-near stubble), with a fall behind for longer cuts.
    out.push(part('hair', 'sphere', [-0.12, 0.2, 0], len === 0 ? [1.04, 1.0, 1.04] : [1.12, 1.0, 1.12], len === 0 ? shade(hair, 0.55) : hair));
    if (len >= 2) out.push(part('backHair', 'sphere', [-0.55, len === 3 ? -0.95 : -0.35, 0], [0.62, len === 3 ? 1.9 : 1.25, 0.95], hair));
    if (app?.beard) out.push(part('beard', 'sphere', [0.18, -0.38, 0], [0.82, 0.62, 0.9], shade(hair, 0.9)));
    // The twelve citizens (cast.ts): each one's headgear and glow over the person's own hair.
    const c = citizenOf(look, app);
    if (c) {
      const cap = out.findIndex((p) => p.kind === 'hair');
      if (c.key === 'monk' || c.key === 'brawler') out[cap] = part('hair', 'sphere', [-0.1, 0.2, 0], [1.02, 0.98, 1.02], shade(out[0].color, 0.9));
      if (c.key === 'ripper') out[cap] = part('hair', 'sphere', [-0.12, 0.2, 0], [1.06, 0.95, 1.06], '#8a8a8a');
      if (c.key === 'noble') out[cap] = part('hair', 'sphere', [-0.12, 0.25, 0], [1.06, 0.92, 1.06], '#1a1418');
      const add: Record<CitizenKey, HeadPart[]> = {
        office: [part('phones', 'sphere', [0.1, -1.25, 0], [0.5, 0.3, 0.95], '#e0662f')],
        courier: [part('hat', 'sphere', [-0.05, 0.45, 0], [1.1, 0.75, 1.1], c.top), part('visor', 'box', [0.85, 0.1, 0], [0.26, 0.34, 1.55], c.glow, true)],
        medic: [part('helmet', 'sphere', [-0.03, 0.1, 0], [1.12, 1.14, 1.08], c.top), part('visor', 'box', [0.88, 0.08, 0], [0.3, 0.3, 1.35], c.glow, true)],
        cook: [part('eye', 'sphere', [0.86, 0.08, 0.36], [0.2, 0.24, 0.24], c.glow, true)],
        ripper: [part('eye', 'box', [0.9, 0.12, 0.35], [0.3, 0.2, 0.25], '#4ff0ff', true)],
        welder: [part('hat', 'box', [0.15, 1.0, 0], [1.5, 0.35, 1.9], c.trim)],
        press: [part('visor', 'box', [0.88, 0.1, 0], [0.2, 0.2, 1.2], c.glow, true), part('phones', 'sphere', [-0.05, 0, 0], [0.4, 0.4, 1.2], '#2a2c31')],
        fixer: [part('shades', 'box', [0.86, 0.12, 0], [0.22, 0.26, 1.15], '#0d0e12')],
        noble: [part('eye', 'box', [0.6, -0.1, 0.72], [0.35, 0.07, 0.25], c.trim, true)],
        busker: [part('hat', 'sphere', [-0.05, 0.45, 0], [1.1, 0.8, 1.1], '#4a5a3a')],
        monk: [part('visor', 'box', [0.85, 0.1, 0], [0.25, 0.2, 1.5], c.glow, true)],
        brawler: [part('beard', 'sphere', [0.3, -0.55, 0], [0.7, 0.45, 0.85], shade(hair, 0.9))],
      };
      out.push(...add[c.key]);
      while (out.length > MAX_HEAD_PARTS) out.splice(out.findIndex((p) => p.kind === 'backHair' || p.kind === 'beard'), 1);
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
