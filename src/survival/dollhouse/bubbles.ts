// Bubbles: everything that floats over people and places in the dollhouse look (STYLE.md, "Bubbles and labels"). Speech is
// a cream card with a coloured foot and tail that say who speaks, a hunter's radio call is a dark handset with an antenna,
// names are enamel tags, moods and signs are enamel pins, and anything that runs out is a dial.
//
// Two things today's bubbles don't do: they are laid out, so a line never sits on its speaker's own name, on another line
// or off the screen; and they keep the interface's size, not the camera's, so a big window has no giant labels. The
// renderer hands over what floats above a head (`tag`, `pin`, `dial` with a key), and `talk` stacks and draws it.
import { drawGlyph, sayParts } from '../icons';
import { blend } from '../neon';
import { roundRect } from '../paint';
import { radioCrackle, signalBars, type RadioLook } from '../radioLook';
import { inkOn } from '../rivals';
import { PAL } from './look';

type Ctx = CanvasRenderingContext2D;
type P = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };

const FACE = blend(PAL.cream, '#ffffff', 0.5), NIGHT = '#251c3a';
/** The hunters' handset: plum with their red in it. */
export const RADIO_BODY = '#2a1226';
const SANS = 'system-ui, sans-serif', MONO = 'ui-monospace, Menlo, Consolas, monospace';
const dark = (c: string, k = 0.34) => blend(c, PAL.ink, k), light = (c: string, k = 0.4) => blend(c, '#ffffff', k);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), v));

/** Interface size (the player's setting) and camera scale of this frame, set by `begin`. */
let ui = 1, zoom = 1;
/** Sizes here are design pixels: near the interface's, a little smaller when the camera is far out. */
const unit = () => ui * clamp(zoom, 0.85, 1.1);

// ---------- shapes ----------
/** The kit's one body: a dark outline, a foot in the darker colour, the face, and a sun-worn top edge. */
function slab(ctx: Ctx, b: Box, r: number, face: string, foot: string, k: number, lip = 2.4) {
  const o = 1.3 * k, R = Math.min(r, b.h / 2);
  ctx.fillStyle = 'rgba(20,12,34,0.28)'; roundRect(ctx, b.x - o, b.y - o + 2.2 * k, b.w + 2 * o, b.h + 2 * o, R + o); ctx.fill();
  ctx.fillStyle = PAL.ink; roundRect(ctx, b.x - o, b.y - o, b.w + 2 * o, b.h + 2 * o, R + o); ctx.fill();
  ctx.fillStyle = foot; roundRect(ctx, b.x, b.y, b.w, b.h, R); ctx.fill();
  ctx.fillStyle = light(face, 0.55); roundRect(ctx, b.x, b.y, b.w, b.h - lip * k, Math.min(R, (b.h - lip * k) / 2)); ctx.fill();
  ctx.fillStyle = face; roundRect(ctx, b.x, b.y + 1.1 * k, b.w, b.h - (lip + 1.1) * k, Math.min(R, (b.h - (lip + 1.1) * k) / 2)); ctx.fill();
}
function disc(ctx: Ctx, x: number, y: number, r: number, c: string) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }

/** Words on at most three lines of about `max` pixels, as even as they go. Never squeezed. */
export function wrap(measure: (t: string) => number, text: string, max: number): string[] {
  const total = measure(text);
  if (total <= max) return [text];
  const words = text.split(' ');
  const fill = (w: number) => {
    const out: string[] = [];
    for (const word of words) {
      const last = out[out.length - 1];
      if (last !== undefined && measure(`${last} ${word}`) <= w) out[out.length - 1] = `${last} ${word}`; else out.push(word);
    }
    return out;
  };
  const n = Math.min(3, fill(max).length);
  for (let w = total / n; w < max * 2; w += 6) { const ls = fill(w); if (ls.length <= n) return ls; }
  return [text];
}
const texts = new Map<string, { lines: string[]; w: number }>();
/** `wrap`, remembered: the same line is drawn for dozens of frames. */
function laid(ctx: Ctx, text: string, max: number) {
  const k = `${ctx.font}|${Math.round(max)}|${text}`;
  let t = texts.get(k);
  if (!t) {
    const lines = wrap((x) => ctx.measureText(x).width, text, max);
    t = { lines, w: Math.max(...lines.map((l) => ctx.measureText(l).width)) };
    if (texts.size > 200) texts.clear();
    texts.set(k, t);
  }
  return t;
}

// ---------- tags, pins and dials ----------
type Tag = { kind: 'tag'; text: string; bg: string; icon?: string };
type Pin = { kind: 'pin'; icon: string; r: number; bg: string };
type Dial = { kind: 'dial'; icon: string; f: number; col: string; r: number; pulse: number };
type Item = (Tag | Pin | Dial) & { alpha: number };

/** Each mood's rim: green and pink like you, amber is wary or worn, clay is angry. Neutral stays quiet. */
const MOOD_RIM: Record<string, string> = { '🙂': PAL.mint, '😍': PAL.magenta, '😐': PAL.creamShade, '⏳': PAL.amber, '😴': PAL.amber, '🤨': PAL.amber, '😠': PAL.clay };

const tagFont = (k: number) => `800 ${Math.round(10.5 * k)}px ${SANS}`;
function tagSize(ctx: Ctx, t: Tag, k: number) {
  ctx.font = tagFont(k);
  return { w: laid(ctx, t.text, 1e4).w + (t.icon ? 28 : 14) * k, h: 17.5 * k };
}
/** An enamel tag with its bottom centre at (x, y). */
function drawTag(ctx: Ctx, x: number, y: number, t: Tag, k: number): Box {
  const { w, h } = tagSize(ctx, t, k), b = { x: x - w / 2, y: y - h, w, h }, ink = inkOn(t.bg) === '#ffffff' ? '#ffffff' : PAL.ink;
  if (dry) return b;
  slab(ctx, b, 5.5 * k, t.bg, dark(t.bg), k, 2);
  const cy = b.y + (h - 1.2 * k) / 2;
  if (t.icon) drawGlyph(ctx, t.icon, b.x + 11.5 * k, cy, 12 * k, ink, 2.4);
  ctx.font = tagFont(k); ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(t.text, x + (t.icon ? 7 * k : 0), cy + 0.5);
  return b;
}
/** An enamel pin: a round face in a rim, standing on a darker foot. `nub`: a point down to whoever it belongs to. */
function drawPin(ctx: Ctx, x: number, y: number, t: Pin, k: number, nub: boolean): Box {
  const r = t.r, mood = MOOD_RIM[t.icon], rim = mood ?? light(t.bg, 0.62), face = mood ? FACE : t.bg, o = 1.3 * k, box = { x: x - r - o, y: y - r - o, w: 2 * (r + o), h: 2 * (r + o) + 2 * k };
  if (dry) return box;
  if (nub) { ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.moveTo(x - 4.2 * k, y + r * 0.8); ctx.lineTo(x, y + r + 5 * k); ctx.lineTo(x + 4.2 * k, y + r * 0.8); ctx.closePath(); ctx.fill(); }
  disc(ctx, x, y + 2 * k, r + o, PAL.ink); disc(ctx, x, y, r + o, PAL.ink);
  disc(ctx, x, y + 1.4 * k, r, dark(rim)); disc(ctx, x, y, r, rim); disc(ctx, x, y, r - 2.1 * k, face);
  drawGlyph(ctx, t.icon, x, y, (r - 1.6 * k) * 1.62, inkOn(face.startsWith('#') ? face : FACE) === '#ffffff' ? '#ffffff' : PAL.ink, 2.1);
  return box;
}
/** A dial: `f` of the ring is left, or done. Dark face, so the light in the ring does the talking. */
function drawDial(ctx: Ctx, x: number, y: number, t: Dial, k: number): Box {
  const r = t.r * (1 + 0.05 * t.pulse), o = 1.3 * k, m = r - 2.9 * k, box = { x: x - r - o, y: y - r - o, w: 2 * (r + o), h: 2 * (r + o) + 2 * k };
  if (dry) return box;
  disc(ctx, x, y + 2.2 * k, r + o, PAL.ink); disc(ctx, x, y, r + o, PAL.ink);
  disc(ctx, x, y + 1.4 * k, r, PAL.creamShade); disc(ctx, x, y, r, FACE); disc(ctx, x, y, r - 1.5 * k, NIGHT);
  const f = clamp(t.f, 0, 1), a0 = -Math.PI / 2, a1 = a0 + Math.PI * 2 * f;
  ctx.lineCap = 'round'; ctx.lineWidth = 2.8 * k;
  ctx.strokeStyle = PAL.plumMid; ctx.beginPath(); ctx.arc(x, y, m - 0.8 * k, 0, 7); ctx.stroke();
  if (f > 0.01) { ctx.strokeStyle = t.col; ctx.beginPath(); ctx.arc(x, y, m - 0.8 * k, a0, a1); ctx.stroke(); }
  drawGlyph(ctx, t.icon, x, y, (m - 2 * k) * 1.42, FACE, 2.1);
  return box;
}

// ---------- the frame's layout ----------
type Group = { foot: P; clear: number; items: Item[]; top?: number; /** Where the names start, once raised over a neighbour's. */ names?: number };
const groups = new Map<string, Group>();
let owner: string | null = null;
const taken: { box: Box; key: string | null; /** A person, not a label: bubbles avoid them, names don't climb over them. */ body?: boolean }[] = [];
/** How far each speaker's bubble has moved up to clear others, eased so it never jumps. */
const lifts = new Map<string, P & { to: P; at: number; under: boolean }>();

/** Between `begin` and `talk` nothing is drawn, only collected, so tails can go under tags; at other times things draw at once. */
let framing = false;
const loose: (() => void)[] = [];
/** Work out boxes only. */
let dry = false;
/** Draw a thing that has a place of its own: now, or with the rest of the frame. */
function free(ctx: Ctx, key: string | null, f: () => Box) {
  const a = ctx.globalAlpha, draw = () => { ctx.save(); ctx.globalAlpha = a; f(); ctx.restore(); };
  if (!framing) { draw(); return; }
  ctx.save(); dry = true; taken.push({ box: f(), key }); dry = false; ctx.restore();
  loose.push(draw);
}
/** A new frame: nothing floats yet. `size`: the Interface size setting; `scale`: cell width / 64; `layout`: `talk` will follow. */
export function begin(size: number, scale: number, layout = true) { ui = size; zoom = scale; framing = layout; loose.length = 0; groups.clear(); taken.length = 0; lines.length = 0; owner = null; }
/** Until `done`, whatever is drawn belongs over the head of `key`, whose feet are at `foot`. `clear`: how high above the feet the stack starts, in figure units. */
export function over(key: string, foot: P, clear = 29) { owner = key; const g = groups.get(key); if (g) g.clear = Math.max(g.clear, clear); else groups.set(key, { foot: { ...foot }, clear, items: [] }); }
export function done() { owner = null; }

/** Someone a bubble must not cover: you, and every hunter in sight. */
export function keepClear(key: string, foot: P) { taken.push({ box: { x: foot.x - 9 * zoom, y: foot.y - 28 * zoom, w: 18 * zoom, h: 30 * zoom }, key, body: true }); }

const PILL = 'pill';
/** A part of the frame something else covers (the action pill, decision 219): bubbles go round it. */
export function reserve(box: Box) { taken.push({ box, key: PILL }); }

/** Where on a ring (`rx` × `ry` round `c`) a tag can hang without covering you, another tag or the frame's edge; the top is best. Null: nowhere. */
export function onRing(ctx: Ctx, c: P, rx: number, ry: number, text: string, icon: string, view: Box): P | null {
  const k = unit(), { w, h } = tagSize(ctx, { kind: 'tag', text, bg: PAL.ink, icon }, k), pad = 5 * k;
  for (const a of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2.1, -2.1, 3.14]) {
    const p = { x: c.x + Math.sin(a) * rx, y: c.y - Math.cos(a) * ry + h / 2 }, b = { x: p.x - w / 2 - pad, y: p.y - h - pad, w: w + 2 * pad, h: h + 2 * pad };
    if (b.x >= view.x && b.y >= view.y && b.x + b.w <= view.x + view.w && b.y + b.h <= view.y + view.h && !taken.some((t) => area(b, t.box))) return p;
  }
  return null;
}

/** A name tag, bottom centre at (x, y), or stacked over the current owner. */
export function tag(ctx: Ctx, x: number, y: number, text: string, bg: string, icon?: string) {
  const t: Tag = { kind: 'tag', text, bg, icon };
  if (owner) groups.get(owner)!.items.push({ ...t, alpha: ctx.globalAlpha });
  else { const k = unit(); free(ctx, null, () => drawTag(ctx, x, y, t, k)); }
}
/** A pin centred on (x, y), `r` as the camera would size it, or stacked over the current owner. Its lower edge stays put when it is capped. */
export function pin(ctx: Ctx, x: number, y: number, icon: string, r: number, bg: string) {
  const cap = clamp(r, 9 * unit(), 13 * unit()), t: Pin = { kind: 'pin', icon, r: cap, bg };
  if (owner) groups.get(owner)!.items.push({ ...t, alpha: ctx.globalAlpha });
  else { const k = unit(); free(ctx, null, () => drawPin(ctx, x, y + r - cap, t, k, false)); }
}
/** Someone about to call you in: time running out, over their head. */
export function warning(key: string, foot: P, left: number, icon: string, now: number, calm: boolean) {
  over(key, foot);
  groups.get(key)!.items.push({ kind: 'dial', icon, f: left, col: left < 0.35 ? PAL.danger : PAL.amber, r: 16 * unit(), pulse: calm ? 0 : Math.sin(now / 90), alpha: 1 });
  done();
}
/** Stack and draw what floats over each head: pins and dials nearest, tags above. A mood shares the row with the name. */
function stacks(ctx: Ctx, measure: boolean) {
  const k = unit(), gap = 3.5 * k;
  dry = measure;
  for (const [key, g] of [...groups].sort((a, b) => (a[1].foot.y - b[1].foot.y) * (measure ? -1 : 1))) {
    let y = g.foot.y - g.clear * zoom - 2 * k;
    const put = (b: Box) => { if (measure) taken.push({ box: b, key }); y = b.y - gap; };
    const draw = (it: Item, f: () => void) => { ctx.save(); ctx.globalAlpha = it.alpha; f(); ctx.restore(); };
    const tags = g.items.filter((i): i is Tag & Item => i.kind === 'tag'), pins = g.items.filter((i): i is Pin & Item => i.kind === 'pin');
    const mood = tags.length ? pins.find((q) => q.icon in MOOD_RIM) : undefined;
    pins.filter((q) => q !== mood).forEach((it, i) => draw(it, () => { put(drawPin(ctx, g.foot.x, y - it.r - 4 * k, it, k, i === 0)); }));
    if (tags.length) {
      if (measure) {
        const w = Math.max(...tags.map((q) => tagSize(ctx, q, k).w)) + (mood ? mood.r * 2 : 0), h = tags.length * (tagSize(ctx, tags[0], k).h + gap);
        for (let i = 0; i < 3; i++) { const hit = taken.filter((q) => q.key !== key && !q.body && area({ x: g.foot.x - w / 2, y: y - h, w, h }, q.box)); if (hit.length) y = Math.min(...hit.map((q) => q.box.y)) - gap; }
        g.names = Math.max(y, g.foot.y - g.clear * zoom - 70 * k);
      }
      y = g.names ?? y;
    }
    tags.forEach((it, i) => draw(it, () => {
      const m = i === 0 ? mood : undefined, w = tagSize(ctx, it, k).w, x = g.foot.x + (m ? m.r * 0.8 : 0);
      const b = drawTag(ctx, x, y, it, k);
      if (m) { const q = drawPin(ctx, x - w / 2 - m.r * 0.7, b.y + b.h / 2, m, k, false); put({ x: q.x, y: Math.min(q.y, b.y), w: b.x + b.w - q.x, h: Math.max(q.h, b.h) }); } else put(b);
    }));
    for (const it of g.items) if (it.kind === 'dial') draw(it, () => put(drawDial(ctx, g.foot.x, y - it.r - 2 * k, it, k)));
    g.top = y + gap;
  }
  dry = false;
}

const area = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** Where a bubble of `w` × `h` goes for a speaker whose stack ends at `tip`: over it if that is free, else the nearest free
 *  place up (`down`: down) or to a side, always inside the frame and never far. `was`: last frame's shift, kept while it is as good. */
export function place(tip: P, w: number, h: number, tail: number, view: Box, others: Box[], pad: number, was?: P, down = false): Box {
  const x0 = tip.x - w / 2, y0 = tip.y - tail - h, at = (dx: number, dy: number): Box => ({ x: clamp(x0 + dx, view.x + pad, view.x + view.w - pad - w), y: clamp(y0 + dy, view.y + pad, view.y + view.h - pad - h), w, h });
  const cost = (b: Box) => {
    const grown = { x: b.x - pad / 2, y: b.y - pad / 2, w: w + pad, h: h + pad };
    return Math.hypot((b.x - x0) * 0.8, b.y - y0) + others.reduce((t, o) => { const a = area(grown, o); return a ? t + 60 + a : t; }, 0);
  };
  let best = at(0, 0), c = cost(best);
  if (c < 1) return best;
  if (was) { const b = at(was.x, was.y), k = cost(b) - 14; if (k < c) { best = b; c = k; } }
  const reach = Math.max(165, h * 2.6);
  for (let dy = 0; dy <= reach; dy += 5) for (const f of [0, -0.22, 0.22, -0.42, 0.42]) { const b = at(f * w, down ? dy : -dy), k = cost(b); if (k < c - 0.01) { best = b; c = k; } }
  return best;
}

// ---------- speech and radio ----------
/** What a bubble needs beyond its words: who speaks (`foot`: their feet), the frame it stays inside, the clock. */
export type Say = { key: string; foot: P; say: string; alpha: number; view: Box; now: number };
/** A bubble waiting for `talk`: its size (with `head` room on top), and how to draw its tail and its card. */
type Line = { q: Say; w: number; h: number; tail: number; stem: (b: Box, tip: P) => void; card: (b: Box) => void };
const lines: Line[] = [];
/** The end of a frame: stack the tags, place the bubbles and draw it all. The nearest speakers choose first; tails go
 *  under tags, tags under cards. */
export function talk(ctx: Ctx) {
  owner = null; framing = false;
  stacks(ctx, true);
  const pad = 6 * unit(), now = lines[0]?.q.now ?? 0;
  const out = lines.map((l) => ({ l, tip: { x: l.q.foot.x, y: (groups.get(l.q.key)?.top ?? l.q.foot.y - 29 * zoom) - 1 }, b: null as unknown as Box })).sort((a, b) => b.tip.y - a.tip.y);
  for (const o of out) {
    const { q, w, h, tail } = o.l, was = lifts.get(q.key), dt = was ? now - was.at : 1e9, fresh = dt > 400 || dt < 0;
    const others = taken.filter((t) => t.key !== q.key).map((t) => t.box), pill = taken.find((t) => t.key === PILL)?.box;
    let b = place(o.tip, w, h, tail, q.view, others, pad, fresh || was!.under ? undefined : was!.to), low = false;
    // No room between the pill and the top of the frame: the bubble hangs under their feet instead of hiding behind it.
    if (pill && area(b, pill)) { b = place({ x: q.foot.x, y: q.foot.y + 2 * tail + h }, w, h, tail, q.view, others, pad, undefined, true); low = true; }
    const x0 = o.tip.x - w / 2, y0 = o.tip.y - tail - h, to = { x: b.x - x0, y: b.y - y0 }, u = fresh ? 1 : Math.min(1, dt / 130);
    const x = fresh ? to.x : was!.x + (to.x - was!.x) * u, y = fresh ? to.y : was!.y + (to.y - was!.y) * u;
    if (lifts.size > 60) lifts.clear();
    lifts.set(q.key, { x, y, to, at: now, under: low });
    taken.push({ box: b, key: q.key });
    o.b = { x: x0 + x, y: y0 + y, w, h };
    if (low) o.tip = { x: q.foot.x, y: q.foot.y + 2 * unit() };
  }
  const each = (f: (o: (typeof out)[number]) => void) => { for (const o of out) { ctx.save(); ctx.globalAlpha = o.l.q.alpha; f(o); ctx.restore(); } };
  each((o) => o.l.stem(o.b, o.tip));
  for (const f of loose) f();
  stacks(ctx, false);
  each((o) => o.l.card(o.b));
  loose.length = 0;
  lines.length = 0;
}

/** Someone talking. `col`: the foot and tail, their colour; cream for passers-by. */
export function speech(ctx: Ctx, q: Say, col: string = PAL.creamShade) {
  const k = unit(), { icon, text } = sayParts(q.say), fs = Math.round(12.5 * k), lh = 15.5 * k;
  ctx.save(); ctx.globalAlpha = q.alpha; ctx.font = `600 ${fs}px ${SANS}`;
  const ic = icon ? 20 * k : 0, t = laid(ctx, text, Math.min(178 * k, q.view.w - 60 * k)), tail = 8.5 * k;
  const w = Math.max(34 * k, t.w + ic + 21 * k), h = t.lines.length * lh + 11.5 * k;
  ctx.restore();
  // The tail: a fat, slightly bent horn from the foot of the card to the speaker.
  const stem = (b: Box, tip: P) => {
    const rx = clamp(tip.x, b.x + 15 * k, b.x + w - 15 * k), by = b.y + h - 4 * k, half = clamp(6.5 - (tip.y - by - 16 * k) * 0.045, 3.6, 6.5) * k, bend = rx + (tip.x - rx) * 0.35 + 1.5 * k;
    const horn = (o: number) => { ctx.beginPath(); ctx.moveTo(rx - half - o, by); ctx.quadraticCurveTo(bend - 2 * k, (by + tip.y) / 2 + 1.5 * k, tip.x - o * 0.4, tip.y + o); ctx.quadraticCurveTo(bend + 5 * k, (by + tip.y) / 2 + 1.5 * k, rx + half + o, by); ctx.closePath(); ctx.fill(); };
    ctx.fillStyle = PAL.ink; horn(1.8 * k); ctx.fillStyle = col; horn(0);
  };
  const card = (b: Box) => {
    slab(ctx, b, 11 * k, FACE, col, k, 3);
    const cy = b.y + (h - 1.8 * k) / 2;
    if (icon) drawGlyph(ctx, icon, b.x + 18 * k, cy, 17 * k, PAL.ink, 2.1);
    ctx.fillStyle = PAL.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `600 ${fs}px ${SANS}`;
    t.lines.forEach((l, i) => ctx.fillText(l, b.x + w / 2 + ic / 2, cy + (i - (t.lines.length - 1) / 2) * lh + 0.5, w - ic - 12 * k));
  };
  lines.push({ q, w, h, tail, stem, card });
}

/** A hunter on the radio: today's transmission (cut corners, bars, callsign, mono words, jagged stem) built as a handset,
 *  with a grille, a lit edge and an antenna whose lamp blinks while they talk. */
export function radio(ctx: Ctx, q: Say, L: RadioLook, call: string | null, age: number, calm: boolean, seed: number) {
  const k = unit(), loud = L.weight === 800, { text } = sayParts(q.say), cr = radioCrackle(age, calm), fs = Math.round((loud ? 12.5 : 11.5) * k), lh = 15 * k;
  const face = RADIO_BODY, font = L.weight + ` ${fs}px ${MONO}`;
  ctx.save(); ctx.font = font;
  const barsW = L.bars * 4.2 * k - 1.4 * k, padL = 9 * k, padR = 12 * k, gap = 8 * k;
  const t = laid(ctx, text, Math.min((loud ? 205 : 190) * k, q.view.w - 80 * k)), w = Math.max(t.w + padL + barsW + gap + padR, 74 * k), h = t.lines.length * lh + (loud ? 13.5 : 11) * k, head = call ? 11 * k : 0, tail = 10 * k;
  ctx.restore();
  const c = 6 * k, o = 1.4 * k, body = (a: Box): Box => ({ x: a.x + cr.dx * k, y: a.y + head, w, h });
  const cut = (x: number, y: number, ww: number, hh: number, cc: number) => { ctx.beginPath(); ctx.moveTo(x + cc, y); ctx.lineTo(x + ww, y); ctx.lineTo(x + ww, y + hh - cc); ctx.lineTo(x + ww - cc, y + hh); ctx.lineTo(x, y + hh); ctx.lineTo(x, y + cc); ctx.closePath(); };
  // The stem: a jagged signal down to the speaker.
  const stem = (a: Box, tip: P) => {
    const b = body(a), rx = clamp(tip.x, b.x + 14 * k, b.x + w - 14 * k), bt = b.y + h, dy = tip.y - bt;
    ctx.globalAlpha *= cr.alpha; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const [col, lw] of [[PAL.ink, 5], [L.edge, 2.2]] as const) {
      ctx.strokeStyle = col; ctx.lineWidth = lw * k; ctx.beginPath(); ctx.moveTo(rx - 1.5 * k, bt - 2 * k);
      ctx.lineTo(rx + (tip.x - rx) * 0.35 + 3.4 * k, bt + dy * 0.42); ctx.lineTo(rx + (tip.x - rx) * 0.6 - 3 * k, bt + dy * 0.58); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    }
  };
  const card = (a: Box) => {
    const b = body(a);
    ctx.globalAlpha *= cr.alpha;
    // Antenna, behind the body: a stub, a rod and a lamp.
    const ax = b.x + w - 9 * k, lit = calm || Math.floor(q.now / 260) % 2 === 0;
    ctx.fillStyle = PAL.ink; ctx.fillRect(ax - 3.4 * k, b.y - 5 * k, 6.8 * k, 7 * k); ctx.fillRect(ax - 2 * k, b.y - 13 * k, 4 * k, 12 * k);
    ctx.fillStyle = PAL.plumLight; ctx.fillRect(ax - 2.1 * k, b.y - 3.8 * k, 4.2 * k, 5 * k); ctx.fillRect(ax - 0.8 * k, b.y - 12 * k, 1.6 * k, 9 * k);
    disc(ctx, ax, b.y - 13.5 * k, 3.5 * k, PAL.ink); disc(ctx, ax, b.y - 13.5 * k, 2.3 * k, lit ? light(L.edge, 0.3) : dark(L.edge));
    // Shadow, outline, lit edge, foot, face.
    ctx.fillStyle = 'rgba(20,12,34,0.3)'; cut(b.x - o, b.y - o + 2.4 * k, w + 2 * o, h + 2 * o, c); ctx.fill();
    ctx.fillStyle = PAL.ink; cut(b.x - o, b.y - o, w + 2 * o, h + 2 * o, c); ctx.fill();
    ctx.fillStyle = L.edge; cut(b.x, b.y, w, h, c); ctx.fill();
    const e = (loud ? 2 : 1.6) * k; ctx.fillStyle = face; cut(b.x + e, b.y + e, w - 2 * e, h - 2 * e - 1.6 * k, c - e * 0.6); ctx.fill();
    // Signal bars; an unlit one is a dim stub.
    const n = signalBars(L, q.now, seed, calm), cy = b.y + (h - 1.6 * k) / 2;
    for (let i = 0; i < L.bars; i++) { const bh = (4 + (7 * i) / Math.max(1, L.bars - 1)) * k; ctx.fillStyle = i < n ? L.edge : dark(L.edge, 0.65); roundRect(ctx, b.x + padL + i * 4.2 * k, cy + 5.5 * k - bh, 2.8 * k, bh, 0.9 * k); ctx.fill(); }
    // The callsign, a tag clipped over the top edge.
    if (call) {
      ctx.font = `800 ${Math.round(8 * k)}px ${MONO}`;
      const cw = laid(ctx, call, 1e4).w + 10 * k, tb = { x: b.x + 7 * k, y: b.y - 10 * k, w: cw, h: 12.5 * k };
      slab(ctx, tb, 3 * k, L.tag, dark(L.tag), k, 1.5);
      ctx.font = `800 ${Math.round(8 * k)}px ${MONO}`; ctx.fillStyle = PAL.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(call, tb.x + cw / 2, tb.y + 5.8 * k);
    }
    ctx.font = font; ctx.fillStyle = L.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    t.lines.forEach((l, i) => ctx.fillText(l, b.x + padL + barsW + gap, cy + (i - (t.lines.length - 1) / 2) * lh + 0.5, w - padL - barsW - gap - padR / 2));
  };
  lines.push({ q, w, h: h + head, tail, stem, card });
}

// ---------- edge arrows and sleep ----------
export type Mark = { x: number; y: number; ang: number; icon: string; col: string };
/** Slide markers that would cover each other along their edge of the frame. `side`: true on the left and right edges. */
export function spread(ms: (Mark & { side: boolean })[], gap: number, lo: P, hi: P) {
  for (const side of [true, false]) {
    const ax = side ? 'y' as const : 'x' as const, of = side ? 'x' as const : 'y' as const;
    const row = ms.filter((m) => m.side === side).sort((a, b) => a[of] - b[of] || a[ax] - b[ax]);
    for (let i = 1; i < row.length; i++) if (row[i][of] === row[i - 1][of] && row[i][ax] - row[i - 1][ax] < gap) row[i][ax] = row[i - 1][ax] + gap;
    for (let i = row.length - 1; i >= 0; i--) {
      const next = row[i + 1], max = next && next[of] === row[i][of] ? Math.min(hi[ax], next[ax] - gap) : hi[ax];
      row[i][ax] = Math.max(lo[ax], Math.min(row[i][ax], max));
    }
  }
}
/** Something that matters off screen: a drop of colour pointing the way, round a dark face with its icon. */
export function arrow(ctx: Ctx, m: Mark) { const q = 18 * ui; free(ctx, null, () => { if (!dry) drop(ctx, m); return { x: m.x - q, y: m.y - q, w: 2 * q, h: 2 * q }; }); }
function drop(ctx: Ctx, m: Mark) {
  const k = ui, r = 15 * k;
  ctx.save(); ctx.translate(m.x, m.y);
  const blob = (R: number, tipR: number, dy: number, c: string) => {
    const s = 0.72, cx = Math.cos(m.ang), sy = Math.sin(m.ang), at = (a: number, q: number) => [Math.cos(m.ang + a) * q, Math.sin(m.ang + a) * q + dy] as const;
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, dy, R, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(...at(-s, R)); ctx.lineTo(cx * tipR, sy * tipR + dy); ctx.lineTo(...at(s, R)); ctx.closePath(); ctx.fill();
  };
  blob(r + 1.4 * k, 24 * k, 2 * k, PAL.ink); blob(r + 1.4 * k, 24 * k, 0, PAL.ink);
  blob(r, 21.5 * k, 1.2 * k, dark(m.col)); blob(r, 21.5 * k, 0, m.col);
  disc(ctx, 0, 0, r - 2.6 * k, NIGHT);
  drawGlyph(ctx, m.icon, 0, 0, 16 * k, FACE, 2);
  ctx.restore();
}
/** Asleep: three soft z's drifting up, drawn as cut letters. */
export function snooze(ctx: Ctx, x: number, y: number, now: number, calm: boolean) {
  const k = unit(); ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const u = calm ? 0.15 + i * 0.3 : (now / 2400 + i / 3) % 1, s = (2.6 + 2.6 * u) * k, cx = x + (3 + 22 * u + Math.sin(u * 7) * 2) * k, cy = y - 46 * u * k;
    ctx.globalAlpha = calm ? 1 : Math.min(1, u * 6) * Math.min(1, (1 - u) * 3);
    for (const [c, lw] of [[PAL.ink, 4.8], [FACE, 2.3]] as const) { ctx.strokeStyle = c; ctx.lineWidth = lw * k; ctx.beginPath(); ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx + s, cy - s); ctx.lineTo(cx - s, cy + s); ctx.lineTo(cx + s, cy + s); ctx.stroke(); }
  }
  ctx.restore();
}
