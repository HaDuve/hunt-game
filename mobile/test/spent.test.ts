// A thing you used up says why there is nothing to do, and until when (decision 315).
import { beforeEach, describe, expect, it } from 'vitest';
import { Game, HIT_PAD, Store } from '../src/game/game';
import { PILL_STILL_MS } from '../src/game/pill';
import { setAudioPlatform } from '../../src/survival/audio';
import { type SpotVerb, district, grid, noticesLeft, roofs, spotsNear } from '../../src/survival/sim';
import { type HitObj, objectAt, objectsFor, silhouette, staticObjects } from '../../src/survival/hit';
import { markOf, spentStep, takeStep, type Thing } from '../../src/survival/flow';
import { cellOf } from '../../src/survival/world';
import { drawnGuests, drawnHunters, drawnNpcs, drawnRivals, drawnWalkers } from '../../src/survival/render';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
class FakeClock {
  t = 1000;
  private q: { at: number; f: () => void }[] = [];
  now = () => this.t;
  seed = () => 424242;
  setTimeout = (f: () => void, ms: number) => { this.q.push({ at: this.t + ms, f }); this.q.sort((a, b) => a.at - b.at); };
  advance(ms: number, g?: Game) {
    const end = this.t + ms;
    while (this.t < end) { this.t = Math.min(end, this.t + 1000 / 60); while (this.q.length && this.q[0].at <= this.t) this.q.shift()!.f(); g?.frame(this.t); }
  }
}
const memStore = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };

let clk: FakeClock, g: Game;
beforeEach(() => {
  clk = new FakeClock(); g = new Game(memStore(), clk); g.setLayout(1000, 844, 90, 700);
  g.enter(); g.introDone(); g.deploy(); clk.advance(3000, g); g.skipLineup(); g.breakoutSkip(); g.closeControls(); clk.advance(3000, g);
  g.skipTips(); g.tip = null;
  const s = g.s;
  for (const l of [drawnNpcs, drawnHunters, drawnRivals, drawnWalkers, drawnGuests]) l.length = 0;
  s.hunters = []; s.npcs = []; s.rivals = []; s.runner.needs = { thirst: 100, hunger: 100, energy: 100 };
  s.t = Math.floor(s.t / 1440) * 1440 + 780; s.ping.next = 1e9;
});
const objs = () => objectsFor(staticObjects(district(g.s), roofs(g.s)), false, -1);
const thing = (o: HitObj): Thing => ({ kind: 'spot', p: o.p, spot: o.spot, ref: { spot: o.spot, p: o.p, dest: o.dest, piece: o.piece } });
/** Beside `o` facing it, with nothing under way, and a point on it no other thing covers. */
function standAt(o: HitObj) {
  const r = g.s.runner;
  Object.assign(r, { queue: [], path: [], current: null, idle: null }); g.s.flow = null;
  r.pos = grid(g.s).nearestWalkable(o.p); clk.advance(1500, g); g.tip = null;
  const l = Math.hypot(o.p.x - r.pos.x, o.p.y - r.pos.y) || 1;
  (g as unknown as { face: unknown }).face = { x: (o.p.x - r.pos.x) / l, y: (o.p.y - r.pos.y) / l };
  const pts = silhouette(g.view, o).flat(), xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  for (let y = Math.min(...ys); y <= Math.max(...ys); y += 2) for (let x = Math.min(...xs); x <= Math.max(...xs); x += 2) if (objectAt(g.view, g.objectsHere(), { x, y }, HIT_PAD.hover)?.p === o.p) return { x, y };
  return null;
}
const boardRead = () => {
  const o = objs().find((q) => q.spot === 'board' && standAt(q))!, pt = standAt(o)!, s = g.s, at = spotsNear(s, o.p).find((q) => q.verb === 'read')!.at;
  const c = cellOf(at);
  s.clues = s.clues.map((k) => ({ ...k, d: (s.d + 1) % 5, known: false }));
  s.used[`rumour@read@${s.d}:${c.x},${c.y}`] = 1;
  expect(noticesLeft(s, false, o.p)).toBe(false);
  // The mark is looked up ten times a second: let it see the board is read.
  clk.advance(150, g); g.tip = null;
  return { o, pt };
};

describe('a used-up thing', () => {
  it('a notice board you read says so under the mouse, and offers nothing to press', () => {
    const { pt } = boardRead();
    expect(g.hover(pt).pointer).toBe(false);
    expect(g.shown()).toMatchObject({ hover: true, on: { spot: 'board' }, step: { tells: true, action: null, word: 'Already read' } });
    const before = JSON.stringify(g.s.runner.queue);
    g.tap(pt.x, pt.y, 'interact');
    expect(JSON.stringify(g.s.runner.queue)).toBe(before);
  });
  it('once every lead is known it says there is nothing new', () => {
    const { o } = boardRead();
    g.s.clues.forEach((c) => { c.known = true; }); g.s.exit.known = true; g.s.exit.d = (g.s.d + 1) % 5;
    expect(spentStep(g.s, thing(o))).toMatchObject({ word: 'Nothing new' });
  });
  it('a board you have not read keeps its step and gets no tip', () => {
    const { o } = boardRead(); g.s.used = {};
    expect(spentStep(g.s, thing(o))).toBeNull();
    expect(markOf(g.s, thing(o))?.step.id).toBe('board');
  });
  it('without a mouse it comes up only once you stand still, and never over something you can use', () => {
    const { o } = boardRead(), v = g as unknown as { stillSince: number; frameNow: number; markCache: { at: number } };
    const look = () => { v.markCache.at = -1e9; return g.mark(); };
    expect(g.actTargets()).toEqual([]);
    v.stillSince = v.frameNow; expect(look()?.step.tells).toBeUndefined();
    v.stillSince = v.frameNow - PILL_STILL_MS; expect(look()).toMatchObject({ on: { spot: 'board' }, step: { tells: true } });
    g.act(); expect(g.s.runner.queue).toEqual([]);
    g.s.used = {}; expect(look()).toMatchObject({ on: { p: o.p }, step: { id: 'board' } });
  });
  it('a finger on it puts the tip there', () => {
    const { pt } = boardRead();
    g.tap(pt.x, pt.y);
    expect(g.mark()).toMatchObject({ on: { spot: 'board' }, step: { tells: true } });
  });
  it('a clothes bin counts down to when it works again', () => {
    const o = objs().find((q) => q.spot === 'clothes')!, s = g.s, x = thing(o);
    s.runner.look = 'hacker'; standAt(o);
    takeStep(s, x); clk.advance(6000, g); g.tip = null;
    s.runner.look = 'hacker'; s.runner.queue = []; s.runner.current = null; s.flow = null;
    const w = spotsNear(s, o.p).find((q) => q.verb === 'swap')!.wait!;
    expect(w).toBeGreaterThan(0);
    s.t += w - 118;
    expect(spentStep(s, x)).toMatchObject({ word: 'Already used', notes: [{ text: 'Again in 2h' }] });
    s.t += 119;
    expect(spentStep(s, x)).toBeNull();
    expect(markOf(s, x)?.step.id).toBe('swap');
  });
  it('a fountain says you are not thirsty, a rested booth trick when it is back, and neither in a chase', () => {
    const s = g.s, f = objs().find((q) => q.spot === 'fountain');
    if (f) { expect(spentStep(s, thing(f))).toMatchObject({ word: 'Not thirsty' }); s.runner.needs.thirst = 20; expect(spentStep(s, thing(f))).toBeNull(); }
    const b = objs().find((q) => q.spot === 'phone')!; s.rpg = undefined; s.cooldown.tip = s.t + 60;
    expect(spentStep(s, thing(b))).toMatchObject({ word: 'Not again yet', notes: [{ text: 'Again in 1h' }] });
    s.hunters = [{ ...new Game(memStore(), new FakeClock()).s.hunters[0], district: s.d, mode: 'chase' }];
    expect(spentStep(s, thing(b))).toBeNull();
  });
  it('things with nothing to explain stay quiet, and a tip never comes with a step', () => {
    for (const o of objs()) { const x = thing(o), t = spentStep(g.s, x); if (markOf(g.s, x)) expect(t).toBeNull(); if (t) expect(t.action).toBeNull(); }
    const rests: SpotVerb[] = ['sit', 'hide'];
    for (const o of objs().filter((q) => spotsNear(g.s, q.p).some((v) => v.spot === q.spot && rests.includes(v.verb)))) expect(spentStep(g.s, thing(o))).toBeNull();
  });
});
