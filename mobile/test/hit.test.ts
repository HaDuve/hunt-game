// Objects themselves are interactable, not the tile they stand on (QA, Dec 2026): hover, taps, Act and the glow rim use
// each object's own drawn shape (ladder rails, a bin's body, a booth's glass), at the level you're on.
import { beforeEach, describe, expect, it } from 'vitest';
import { Game, HIT_PAD, STEP_GUARD_MS, Store } from '../src/game/game';
import { setAudioPlatform } from '../../src/survival/audio';
import { CITY } from '../../src/survival/city';
import { SCALE, cellOf } from '../../src/survival/world';
import { district, grid, roofs, spotsNear } from '../../src/survival/sim';
import { drawnNpcs, propBoxes, setLayerFactory, staticScene, toScreen } from '../../src/survival/render';
import { PROP_SPOT, type HitObj, objectAt, objectsFor, project, silhouette, staticObjects } from '../../src/survival/hit';
import { roofsOf } from '../../src/survival/roofs';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });

class FakeClock {
  t = 1000;
  private q: { at: number; f: () => void }[] = [];
  now = () => this.t;
  private seeds = 0;
  seed = () => 424242 + 7919 * this.seeds++;
  setTimeout = (f: () => void, ms: number) => { this.q.push({ at: this.t + ms, f }); this.q.sort((a, b) => a.at - b.at); };
  advance(ms: number, g?: Game, fps = 60) {
    const end = this.t + ms;
    while (this.t < end) {
      this.t = Math.min(end, this.t + 1000 / fps);
      while (this.q.length && this.q[0].at <= this.t) this.q.shift()!.f();
      g?.frame(this.t);
    }
  }
}
const memStore = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };

let clk: FakeClock, g: Game;
beforeEach(() => {
  clk = new FakeClock(); g = new Game(memStore(), clk); g.setLayout(390, 844, 90, 700);
  g.enter(); g.introDone(); g.deploy(); clk.advance(3000, g); g.skipLineup(); g.breakoutSkip(); g.closeControls(); clk.advance(3000, g);
  g.skipTips(); g.tip = null;
});

/** Into the first district that has a ladder, standing a few cells from its foot (no hunters in the way of the test). */
function atLadder() {
  const d = CITY.findIndex((c) => roofsOf(c).ladders.length > 0);
  g.s.d = d; g.s.hunters = []; g.s.npcs = []; g.s.clues = [];
  const l = roofs(g.s).ladders[0];
  g.s.runner.pos = grid(g.s).nearestWalkable({ x: l.foot.x, y: l.foot.y + 2 }); g.s.runner.path = []; g.s.runner.z = 0; g.s.runner.queue = [];
  clk.advance(1500, g);
  return l;
}
/** The screen point halfway up a ladder's rails. */
const midLadder = (o: HitObj) => {
  const pts = o.parts[0], lo = Math.min(...pts.map((q) => q.z)), hi = Math.max(...pts.map((q) => q.z));
  const cx = pts.reduce((a, q) => a + q.x, 0) / pts.length, cy = pts.reduce((a, q) => a + q.y, 0) / pts.length;
  return project(g.view, { x: cx, y: cy, z: (lo + hi) / 2 });
};

/** Where the one person on the street is drawn (nothing paints in these tests). */
const drawNpcAt = (q: { x: number; y: number }) => { drawnNpcs.length = 0; drawnNpcs.push({ id: 0, x: q.x, y: q.y + 14 * g.view.tw / 64 } as (typeof drawnNpcs)[number]); };

describe('objects, not their tiles', () => {
  it('every usable street prop is hit on its own drawn shape, the same boxes the 3D scene builds it from', () => {
    const blank = new Proxy({}, { get: (_t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => undefined), set: () => true });
    setLayerFactory(() => ({ width: 0, height: 0, getContext: () => blank }) as never);
    for (const d of CITY.slice(0, 4)) {
      const scene = staticScene(d), key = (b: { x0: number; y0: number; b: number; h: number }) => `${b.x0.toFixed(3)},${b.y0.toFixed(3)},${b.b.toFixed(3)},${b.h.toFixed(3)}`;
      const all = new Set(scene.boxes.map(key));
      const objs = staticObjects(d, roofsOf(d)).filter((o) => o.level === 'street' && o.spot !== 'ladder');
      expect(objs.length).toBeGreaterThan(0);
      for (const o of objs) {
        const c = cellOf(o.p), boxes = propBoxes(d, c.x, c.y);
        expect(PROP_SPOT[d.grid.rows[c.y][c.x]]).toBe(o.spot);
        // What you point at is what the 3D renderer draws (balls and signs aside, which are added as their bounds).
        expect(boxes.filter((b) => b.top !== '' && all.has(key(b))).length).toBeGreaterThan(0);
      }
    }
  });

  it('a ladder is tapped on its rails, halfway up the wall, and only the ladder gets the mark', () => {
    const l = atLadder();
    const o = objectsFor(staticObjects(district(g.s), roofs(g.s)), false, -1).find((x) => x.spot === 'ladder' && x.dest === l.id)!;
    const pt = midLadder(o);
    // Before: that point is a tile far behind the ladder (the wall it leans on), never within reach of its foot.
    const tile = g.tileAt(pt.x, pt.y);
    expect(Math.hypot(tile.x - l.foot.x, tile.y - l.foot.y)).toBeGreaterThan(6);
    g.tap(pt.x, pt.y);
    expect(g.mark()).toMatchObject({ on: { kind: 'spot', spot: 'ladder' }, step: { id: 'climb', word: 'Climb' }, left: 0 });
  });

  it('hovering the rails puts the mark on the ladder and glows round the ladder itself, not the cell at its foot', () => {
    const l = atLadder();
    const o = objectsFor(staticObjects(district(g.s), roofs(g.s)), false, -1).find((x) => x.spot === 'ladder' && x.dest === l.id)!;
    const pt = midLadder(o);
    expect(g.hover(pt).pointer).toBe(true);
    expect(g.shown()).toMatchObject({ hover: true, on: { spot: 'ladder' }, step: { word: 'Climb' } });
    // The glow's outline spans the ladder's height on screen (a cell outline is a flat diamond, half a cell tall).
    const glows = (g as unknown as { glowsNow(now: number): { kind: string; shape?: { x: number; y: number }[][] }[] }).glowsNow(clk.t);
    const sh = glows.find((x) => x.kind === 'spot' && x.shape)?.shape;
    expect(sh).toBeTruthy();
    const ys = sh!.flat().map((q) => q.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(roofs(g.s).h[l.cell.y * roofs(g.s).CW + l.cell.x] * g.view.tw * 0.2 * 0.9);
  });

  it('a tap on the bare ground beside an object does not open it (it walks there)', () => {
    atLadder();
    const objs = objectsFor(staticObjects(district(g.s), roofs(g.s)), false, -1);
    const bin = objs.find((o) => o.spot === 'bin' || o.spot === 'bench' || o.spot === 'phone')!;
    expect(bin).toBeTruthy();
    // A corner of its cell, away from the prop (a prop never fills its cell's far corner), and clear of anything else drawn.
    const c = cellOf(bin.p);
    const corner = [toScreen(g.view, c.x + 0.05, c.y + 0.05), toScreen(g.view, c.x + 0.95, c.y + 0.05), toScreen(g.view, c.x + 0.05, c.y + 0.95)]
      .find((q) => !objectAt(g.view, objs, q, HIT_PAD.tap * g.view.tw / 64));
    expect(corner).toBeTruthy();
    // Before, any point on that cell opened the object's menu.
    expect(spotsNear(g.s, g.tileAt(corner!.x, corner!.y)).some((x) => x.spot === bin.spot)).toBe(true);
    g.tap(corner!.x, corner!.y);
    expect(g.s.runner.queue.every((a) => a.kind === 'walk')).toBe(true);
    const near = g.mark()?.on; if (near?.kind === 'spot') expect(near.p).not.toEqual(bin.p);
    // On the object itself, it is picked: you walk up to it and its mark comes with you.
    const top = silhouette(g.view, bin)[0], mid = { x: top.reduce((a, q) => a + q.x, 0) / top.length, y: top.reduce((a, q) => a + q.y, 0) / top.length };
    if (objectAt(g.view, objs, mid, 0) === bin) { g.tap(mid.x, mid.y); expect(g.mark()?.on).toMatchObject({ kind: 'spot', spot: bin.spot }); }
  });

  it('Act picks each object on its own and glows its shape; roof gear is only there on its roof', () => {
    const l = atLadder();
    g.s.runner.pos = { ...l.foot }; clk.advance(200, g);
    const t = g.actTargets().find((x) => x.kind === 'spot' && x.spot === 'ladder');
    expect(t && t.kind === 'spot' && t.ref?.dest).toBe(l.id);
    // From the street no roof gear can be pointed at; on the roof, no street prop can, and the ladder top climbs down.
    const R = roofs(g.s), all = staticObjects(district(g.s), R);
    expect(objectsFor(all, false, -1).every((o) => o.level === 'street')).toBe(true);
    g.s.runner.z = 1; g.s.runner.pos = { ...l.top }; clk.advance(300, g);
    const up = g.objectsHere();
    expect(up.length).toBeGreaterThan(0);
    expect(up.every((o) => o.level === 'roof' && o.island === l.island)).toBe(true);
    const top = up.find((o) => o.spot === 'ladder' && o.dest === l.id)!;
    const pt = midLadder(top);
    g.tap(pt.x, pt.y);
    expect(g.s.runner.queue[0] ?? g.s.runner.current?.action).toMatchObject({ verb: 'descend' });
  });

  it('the front-most object wins where two outlines overlap', () => {
    const v = { w: 390, h: 844, tw: 64, cam: { x: 0, y: 0 }, cy: 400, top: 0, bottom: 0 };
    const box = (x: number, y: number, h: number) => { const out = []; for (const z of [0, h]) for (const a of [x, x + 0.5]) for (const b of [y, y + 0.5]) out.push({ x: a, y: b, z }); return out; };
    const back: HitObj = { spot: 'phone', p: { x: 4, y: 4 }, level: 'street', island: -1, parts: [box(0, 0, 3)], depth: 1 };
    const front: HitObj = { spot: 'bin', p: { x: 12, y: 12 }, level: 'street', island: -1, parts: [box(1, 1, 1)], depth: 3 };
    const p = project(v, { x: 1.2, y: 1.2, z: 0.5 });
    expect(objectAt(v, [back, front], p, 0)).toBe(front);
    expect(objectAt(v, [front, back], p, 0)).toBe(front);
    expect(objectAt(v, [back, front], project(v, { x: 0.25, y: 0.25, z: 2.5 }), 0)).toBe(back);
    expect(objectAt(v, [back, front], { x: -500, y: -500 }, 8)).toBeNull();
    void SCALE;
  });
});

describe('mouse controls (QA round 7): left click moves, right click does what the mark says (decision 212)', () => {
  /** A right click as a hand makes it: the mouse is there first, so the mark is up before the click. */
  const right = (pt: { x: number; y: number }) => { g.hover(pt); g.tap(pt.x, pt.y, 'interact'); };
  it('a right click on the ladder climbs it; a left click only walks up to it', () => {
    const l = atLadder();
    const o = objectsFor(staticObjects(district(g.s), roofs(g.s)), false, -1).find((x) => x.spot === 'ladder' && x.dest === l.id)!;
    const pt = midLadder(o);
    g.tap(pt.x, pt.y, 'move');
    expect(g.s.runner.queue[0]?.kind).toBe('walk');
    right(pt);
    expect(g.s.runner.queue[0]).toMatchObject({ kind: 'spot', spot: 'ladder' });
    clk.advance(15000, g);
    expect(g.s.runner.z).toBe(1);
  });

  it('a finger tap on a ladder a way off walks up to it; the next tap climbs', () => {
    const l = atLadder();
    g.s.runner.pos = grid(g.s).nearestWalkable({ x: l.foot.x, y: l.foot.y + 7 }); clk.advance(1500, g);
    const o = objectsFor(staticObjects(district(g.s), roofs(g.s)), false, -1).find((x) => x.spot === 'ladder' && x.dest === l.id)!;
    let pt = midLadder(o);
    if (g.mark()?.on?.kind === 'spot' && (g.mark()!.on as { spot: string }).spot === 'ladder') return;
    g.tap(pt.x, pt.y);
    expect(g.s.runner.queue[0]?.kind).toBe('walk');
    clk.advance(6000, g);
    expect(g.mark()).toMatchObject({ on: { spot: 'ladder' }, step: { id: 'climb' } });
    pt = midLadder(o); g.tap(pt.x, pt.y); clk.advance(6000, g);
    expect(g.s.runner.z).toBe(1);
  });

  /** Next to the first bin, and the screen point on its body. */
  function atBin() {
    atLadder();
    const objs = objectsFor(staticObjects(district(g.s), roofs(g.s)), false, -1).filter((o) => o.spot === 'bin');
    for (const bin of objs) {
      g.s.runner.pos = grid(g.s).nearestWalkable(bin.p); clk.advance(1500, g);
      const top = silhouette(g.view, bin)[0], pt = { x: top.reduce((a, q) => a + q.x, 0) / top.length, y: top.reduce((a, q) => a + q.y, 0) / top.length };
      if (g.objectUnder(pt, 0)?.p === bin.p) return { bin, pt };
    }
    throw new Error('no bin in the open');
  }

  it('a right click on a bin takes its next step: search while you are hungry, else hide', () => {
    const { pt } = atBin();
    g.s.runner.needs.hunger = 40;
    g.hover(pt);
    expect(g.shown()?.step.id).toBe('search');
    clk.advance(STEP_GUARD_MS + 100, g);
    right(pt);
    expect(g.s.runner.queue[0]).toMatchObject({ kind: 'spot', verb: 'search' });
    // Full: nothing to search for, so hiding is all that's left, and the mark says so.
    g.s.flow = null; g.s.runner.queue = []; g.s.runner.current = null; g.s.runner.needs.hunger = 100;
    clk.advance(200, g); g.hover(pt);
    expect(g.shown()?.step.id).toBe('hide');
    g.mark();
    clk.advance(STEP_GUARD_MS + 100, g);
    right(pt);
    expect(g.s.runner.queue[0]).toMatchObject({ kind: 'spot', verb: 'hide' });
  });

  it('a right click never climbs out of a dumpster for you', () => {
    const { pt } = atBin();
    g.s.runner.needs.hunger = 100;
    right(pt); clk.advance(4000, g);
    expect(g.s.runner.hiding).toBeTruthy();
    g.s.runner.needs.hunger = 100;
    right(pt); clk.advance(500, g);
    expect(g.s.runner.hiding).toBeTruthy();
  });

  it('a right click on a stranger chats; again takes the next step, whoever offers one', () => {
    const s0 = g.s.npcs.find((n) => n.district === g.s.d && !n.fixer)!;
    atLadder();
    g.s.npcs = [{ ...s0, id: 0, district: g.s.d, pos: { ...g.s.runner.pos, x: g.s.runner.pos.x + 9 }, path: [], laundry: undefined, staff: undefined, loyal: true, stock: { food: 2, water: 2, couch: 0 } }];
    g.s.runner.needs.hunger = 30;
    clk.advance(200, g);
    const draw = () => { const c = { x: g.s.npcs[0].pos.x / SCALE, y: g.s.npcs[0].pos.y / SCALE }, q = toScreen(g.view, c.x, c.y); return { x: q.x, y: q.y - 14 * g.view.tw / 64 }; };
    drawNpcAt(draw());
    const click = () => { const q = draw(); drawNpcAt(q); right(q); };
    click();
    expect(g.s.runner.queue[0]).toMatchObject({ kind: 'npc', npc: 0, verb: 'chat' });
    for (let i = 0; i < 200 && !g.s.runner.current; i++) clk.advance(20, g);
    const cur = g.s.runner.current;
    expect(cur?.action).toMatchObject({ kind: 'npc', verb: 'chat' });
    for (let i = 0; i < 400 && !g.s.talk; i++) clk.advance(50, g);
    expect(g.s.talk?.npc).toBe(0);
    // The mark on screen turns to the next step, which takes a moment to arm (the screen reads it every frame).
    g.mark();
    clk.advance(STEP_GUARD_MS + 100, g);
    click();
    expect(g.s.runner.queue[0] ?? g.s.runner.current?.action).toMatchObject({ kind: 'npc', npc: 0, verb: 'share' });
  });

  it('a right click on bare ground takes the step of the mark that shows; with no mark it does nothing; a left click walks', () => {
    const l = atLadder();
    const o = objectsFor(staticObjects(district(g.s), roofs(g.s)), false, -1).find((x) => x.spot === 'ladder' && x.dest === l.id)!;
    const objs = objectsFor(staticObjects(district(g.s), roofs(g.s)), false, -1);
    const me = g.s.runner.pos;
    // A walkable street tile a few cells off with nothing drawn on it.
    let pt: { x: number; y: number } | null = null;
    for (let dx = -4; dx <= 4 && !pt; dx++) for (let dy = -4; dy <= 4 && !pt; dy++) {
      const p = { x: Math.floor(me.x / SCALE + dx) * SCALE + SCALE / 2, y: Math.floor(me.y / SCALE + dy) * SCALE + SCALE / 2 };
      if (Math.abs(dx) + Math.abs(dy) < 2 || !grid(g.s).walkable(p) || spotsNear(g.s, p).length) continue;
      const c = cellOf(p), q = toScreen(g.view, c.x + 0.5, c.y + 0.5);
      if (!objectAt(g.view, objs, q, HIT_PAD.tap * g.view.tw / 64)) pt = q;
    }
    expect(pt).toBeTruthy();
    const marks = g.mark.bind(g);
    g.mark = () => null;
    right(pt!);
    expect(g.s.runner.queue.length).toBe(0);
    g.mark = marks;
    g.hover(pt!);
    expect(g.shown()).toMatchObject({ on: { spot: 'ladder' }, step: { id: 'climb' } });
    expect(g.shown()?.hover).toBeUndefined();
    right(pt!);
    expect(g.s.runner.queue[0]).toMatchObject({ kind: 'spot', spot: 'ladder' });
    g.stop();
    g.tap(midLadder(o).x, midLadder(o).y);
    g.tap(pt!.x, pt!.y, 'move');
    expect(g.s.runner.queue[0]?.kind).toBe('walk');
  });

  it('holding the left button walks toward the cursor and stops when it is let go', () => {
    atLadder();
    const from = { ...g.s.runner.pos }, me = toScreen(g.view, from.x / SCALE, from.y / SCALE);
    for (let i = 0; i < 30; i++) { g.holdSteer({ x: me.x + 200, y: me.y }); clk.advance(50, g); }
    expect(Math.hypot(g.s.runner.pos.x - from.x, g.s.runner.pos.y - from.y)).toBeGreaterThan(1);
    g.holdSteer(null);
    expect(g.s.runner.queue.length).toBe(0);
    // It settles into its step, then stands.
    clk.advance(800, g);
    const at = { ...g.s.runner.pos };
    clk.advance(1000, g);
    expect(Math.hypot(g.s.runner.pos.x - at.x, g.s.runner.pos.y - at.y)).toBeLessThan(0.1);
  });

  it('pointing at something far away puts the mark on it, and a right click there does just that', () => {
    const { bin, pt } = atBin();
    g.s.runner.needs.hunger = 100;
    const nm = grid(g.s), far = nm.FLOOR.find((p) => { const d = Math.hypot(p.x - bin.p.x, p.y - bin.p.y); return d > 22 && d < 27 && nm.path(p, nm.nearestWalkable(bin.p)).length > 0; })!;
    g.s.runner.pos = { ...far }; clk.advance(1500, g);
    const top = silhouette(g.view, bin)[0], at = { x: top.reduce((a, q) => a + q.x, 0) / top.length, y: top.reduce((a, q) => a + q.y, 0) / top.length };
    expect(at).not.toEqual(pt);
    const own = g.mark();
    expect(own?.on?.kind === 'spot' && own.on.p.x === bin.p.x && own.on.p.y === bin.p.y).toBe(false);
    g.hover(at);
    expect(g.shown()).toMatchObject({ hover: true, on: { spot: 'bin', p: bin.p }, step: { id: 'hide' } });
    // It sits on the bin, not on you, and what Act would do is unchanged.
    expect(Math.abs(g.markAt(g.shown()!)!.x - at.x)).toBeLessThan(g.view.tw / 2);
    expect(g.mark()?.on).toEqual(own?.on);
    right(at);
    expect(g.s.runner.queue[0]).toMatchObject({ kind: 'spot', verb: 'hide' });
    // The mouse leaves, or a controller takes over: the mark goes back to what is near.
    g.hover(null);
    expect(g.shown()?.hover).toBeUndefined();
    g.hover(at); g.noteInput({ kind: 'pad', fresh: true });
    expect(g.shown()?.hover).toBeUndefined();
  });
});
