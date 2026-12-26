// Using a phone booth happens inside it (owner, Dec 2026): you open the door, step in, make the call or hack the line from in
// there, and come out again. Render-only: the sim has you at the door the whole time (`boothDoor` in sim.ts), so who sees
// you, how long it takes and walking away work as they always did; a call that is over in the sim is finished on screen.
import { inChase, type SimState } from './sim';
import type { PieceId } from './places';
import { BOOTH } from './props';
import { ease } from './pose';
import { type Pos, SCALE, cellOf, dist } from './world';

/** Real ms: getting in or out, bolting, how long a call lasts on screen at least, and a beat before you leave the line; then how long you face
 *  the phone, and when the receiver comes off its hook and how long it takes to your ear. */
export const BOOTH_ANIM = { go: 720, dash: 320, call: 1500, beat: 350, lift: 300, grab: 280, raise: 340 };
/** Where you stand before the door and inside, in cell units. */
const OUT = { x: 0.5, y: 0.9 }, IN = { x: 0.475, y: 0.535 };
export type BoothView = {
  /** The booth's cell, and what you are doing in there. */
  x: number; y: number; verb: 'tip' | 'jack';
  /** Where you are drawn (tiles), how far through the door you are, and how far it is open (0..1). */
  pos: Pos; inside: number; door: number;
  /** On the line: ms since you stood inside (-1: not yet, or leaving). */
  busy: number;
  /** How deep a hack is: the step under way, or the last one done (1..3). */
  step: number;
};
type Now = { x: number; y: number; d: number; verb: 'tip' | 'jack'; k: number; in: number; until: number; step: number };
let B: Now | null = null;
export const resetBooth = () => { B = null; };

/** Between the steps of a hack you stay plugged in, until you take the next one or walk away. */
function plugged(s: SimState, b: Now) {
  const f = s.flow, last = f?.done[f.done.length - 1];
  return b.verb === 'jack' && f?.key === `phone:${b.x},${b.y}` && (last === 'jack' || last === 'stay') && !inChase(s);
}

/** A hack in progress, in a booth or (`piece`) at a computer or a lectern indoors: how deep you are (as `BoothView.step`), also between
 *  its steps while you stay plugged in. Null: none, or you walked off. */
export function jackedIn(s: SimState): { piece?: PieceId; step: number } | null {
  const r = s.runner, a = r.current?.action;
  if (a?.kind === 'spot' && a.verb === 'jack') return { piece: a.piece, step: a.dest ?? 1 };
  const f = s.flow, last = f?.done[f.done.length - 1], piece = f?.key.split('/')[1] as PieceId | undefined;
  if (!f || (last !== 'jack' && last !== 'stay') || r.path.length || r.drive || r.idle || r.hiding || inChase(s) || s.result || s.travel) return null;
  return { piece, step: last === 'jack' ? 1 : 2 };
}
/** The same, only indoors. */
export function deskJack(s: SimState): { piece: PieceId; step: number } | null {
  const j = jackedIn(s);
  return j?.piece ? { piece: j.piece, step: j.step } : null;
}

/** Advance by `dt` real ms. `at`: where the sim has you (tiles). Null: you are not using a booth. */
export function boothStep(s: SimState, at: Pos, now: number, dt: number): BoothView | null {
  const r = s.runner, a = r.current?.action, on = a?.kind === 'spot' && a.spot === 'phone' && (a.verb === 'tip' || a.verb === 'jack') ? a : null;
  if (on) {
    const c = cellOf(on.at), verb = on.verb as 'tip' | 'jack';
    if (!B || B.x !== c.x || B.y !== c.y || B.d !== s.d) B = { ...c, d: s.d, verb, k: 0, in: -1, until: 0, step: 1 };
    B.step = on.dest ?? 1;
    // A second go before you were out: straight back to the phone.
    if (B.verb !== verb) { B.verb = verb; B.in = -1; }
  }
  if (!B) return null;
  const cx = B.x, cy = B.y, tile = (u: { x: number; y: number }): Pos => ({ x: (cx + u.x) * SCALE - 0.5, y: (cy + u.y) * SCALE - 0.5 });
  if (s.travel || B.d !== s.d || dist(at, tile(OUT)) > SCALE * 1.5) { B = null; return null; }
  const away = !on && (r.path.length > 0 || !!r.drive || r.hiding || !!r.idle || !!r.sleep || inChase(s) || !!s.result);
  if (on) B.until = Math.max(now + BOOTH_ANIM.beat, B.in >= 0 && B.verb === 'tip' ? B.in + BOOTH_ANIM.call : 0);
  // The call was over before you had even picked up (fast forward): it still gets its time.
  else if (B.in < 0 && B.k > 0 && B.until > 0) B.until = now + BOOTH_ANIM.beat;
  const stay = !!on || (!away && (now < B.until || plugged(s, B)));
  if (!stay) B.until = 0;
  B.k = stay ? Math.min(1, B.k + dt / BOOTH_ANIM.go) : Math.max(0, B.k - dt / (away ? BOOTH_ANIM.dash : BOOTH_ANIM.go));
  if (!stay) B.in = -1;
  else if (B.k >= 0.8 && B.in < 0) { B.in = now; if (B.verb === 'tip') B.until = Math.max(B.until, now + BOOTH_ANIM.call); }
  if (B.k <= 0 && !stay) { B = null; return null; }
  // The door leads: open before you go through, shut behind you.
  const k = B.k, door = ease(0, k / 0.3) * (1 - ease(0, (k - 0.82) / 0.18)), go = Math.min(1, Math.max(0, (k - 0.12) / 0.6));
  // From where you stand to the door, round the corner if you are not in front of it, then in.
  const out = tile(OUT), v = (at.y + 0.5) / SCALE - cy, u = (at.x + 0.5) / SCALE - cx, way = [at, ...(v < BOOTH.b + 0.06 ? [tile({ x: u < 0.5 ? 0.18 : 0.82, y: 0.84 })] : []), out, tile(IN)];
  let len = 0; for (let i = 1; i < way.length; i++) len += dist(way[i - 1], way[i]);
  let left = len * go, pos = way[way.length - 1];
  for (let i = 1; i < way.length; i++) { const l = dist(way[i - 1], way[i]); if (left <= l) { const q = l ? left / l : 1; pos = { x: way[i - 1].x + (way[i].x - way[i - 1].x) * q, y: way[i - 1].y + (way[i].y - way[i - 1].y) * q }; break; } left -= l; }
  const z = (pos.y + 0.5) / SCALE - cy, inside = ease(0, (BOOTH.b + 0.1 - z) / 0.14) * (go > 0.2 ? 1 : 0);
  return { x: cx, y: cy, verb: B.verb, pos, inside, door, busy: B.in < 0 ? -1 : now - B.in, step: B.step };
}
