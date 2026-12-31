// Objects themselves are interactable, not the tile they stand on (QA, Dec 2026): hover, taps, Act and the glow rim use
// each object's own drawn shape (ladder rails, a bin's body, a booth's glass), at the level you're on.
import { beforeEach, describe, expect, it } from 'vitest';
import { DOUBLE_MS, Game, HIT_PAD, PICK, STEP_GUARD_MS, Store } from '../src/game/game';
import { setAudioPlatform } from '../../src/survival/audio';
import { CITY } from '../../src/survival/city';
import { SCALE, cellOf, dist } from '../../src/survival/world';
import { glide } from '../../src/survival/simCore';
import { CLUES, type Npc, district, doorIn, grid, queue, rgrid, roofs, spotsNear } from '../../src/survival/sim';
import { drawnNpcs, drawnRivals, drawnWalkers, propBoxes, setLayerFactory, staticScene, toScreen } from '../../src/survival/render';
import { PROP_SPOT, type HitObj, cellTile, findObject, groundGap, objectAt, objectsFor, project, silhouette, staticObjects } from '../../src/survival/hit';
import { SIGN } from '../../src/survival/brand';
import { markOf, thingKey } from '../../src/survival/flow';
import { backdoorOf } from '../../src/survival/endfilm';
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

let clk: FakeClock, g: Game, people0: Npc;
beforeEach(() => {
  clk = new FakeClock(); g = new Game(memStore(), clk); g.setLayout(390, 844, 90, 700);
  g.enter(); g.introDone(); g.deploy(); clk.advance(3000, g); g.skipLineup(); g.breakoutSkip(); g.closeControls(); clk.advance(3000, g);
  g.skipTips(); g.tip = null;
  people0 = g.s.npcs.find((n) => n.district === g.s.d && !n.fixer && !n.staff)!;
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

/** Plain strangers, ids from 0. */
const newPeople = (k: number) => {
  const s0 = people0;
  return Array.from({ length: k }, (_, id) => ({ ...s0, id, district: g.s.d, path: [], idleUntil: 1e9, laundry: undefined, staff: undefined, loyal: false, affinity: 0, stock: { food: 0, water: 0, couch: 0 } }));
};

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
    // The first tap puts the mark on it, the second takes the step.
    g.tap(pt.x, pt.y); clk.advance(600, g); g.tap(pt.x, pt.y);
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
    clk.advance(30000, g);
    expect(g.s.runner.z).toBe(1);
  });

  describe('a double left click is a right click on a person or an object, never on the ground (owner, Dec 2026)', () => {
    type Pt = { x: number; y: number };
    const sprints = () => { clk.advance(50, g); return g.s.runner.sprint; };
    /** Two quick left clicks, the way a hand makes them: the city may have moved in between. */
    const twice = (pt: Pt, gap = 150, then: Pt = pt) => { g.hover(pt); g.tap(pt.x, pt.y, 'move'); clk.advance(gap, g); g.hover(then); g.tap(then.x, then.y, 'move'); };
    const ladder = () => { const l = atLadder(); return { l, pt: midLadder(objectsFor(staticObjects(district(g.s), roofs(g.s)), false, -1).find((x) => x.spot === 'ladder' && x.dest === l.id)!) }; };
    /** One stranger `off` tiles from you, and where they are drawn. */
    const stranger = (off: number, over: Partial<Npc> = {}): Pt => {
      atLadder();
      g.s.npcs = [{ ...newPeople(1)[0], pos: { ...g.s.runner.pos, x: g.s.runner.pos.x + off }, ...over }];
      clk.advance(200, g);
      return drawn();
    };
    const drawn = (): Pt => { const n = g.s.npcs[0].pos, q = toScreen(g.view, n.x / SCALE, n.y / SCALE), pt = { x: q.x, y: q.y - 14 * g.view.tw / 64 }; drawNpcAt(pt); return pt; };

    it('climbs the ladder, at a walk', () => {
      const { pt } = ladder();
      twice(pt);
      expect(g.s.runner.queue[0]).toMatchObject({ kind: 'spot', spot: 'ladder' });
      expect(sprints()).toBe(false);
      clk.advance(30000, g);
      expect(g.s.runner.z).toBe(1);
    });

    it('chats with a stranger', () => {
      twice(stranger(9));
      expect(g.s.runner.queue[0]).toMatchObject({ kind: 'npc', npc: 0, verb: 'chat' });
      expect(sprints()).toBe(false);
    });

    it('two slow clicks only walk there', () => {
      const { pt } = ladder();
      twice(pt, DOUBLE_MS + 60);
      expect(g.s.runner.queue[0]?.kind).toBe('walk');
    });

    it('counts for what the first click was on, though the city moved under the mouse', () => {
      const pt = stranger(9);
      g.hover(pt); g.tap(pt.x, pt.y, 'move'); clk.advance(150, g);
      drawNpcAt({ x: pt.x + 60, y: pt.y }); g.hover(pt); g.tap(pt.x, pt.y, 'move');
      expect(g.s.runner.queue[0]).toMatchObject({ kind: 'npc', npc: 0, verb: 'chat' });
    });

    it('on the ground it runs there, also with something usable close by', () => {
      atLadder();
      const spot = bareGround(3).find((q) => (g.hover(q.pt), g.shown()?.near))!;
      expect(spot).toBeTruthy();
      twice(spot.pt);
      expect(g.s.runner.queue[0]?.kind).toBe('walk');
      expect(sprints()).toBe(true);
    });

    it('with the overclocked heart one click elsewhere or steering ends the sprint; without it nothing changes (decision 364)', () => {
      const ground = (last: Pt | null) => { const me = g.s.runner.pos; return bareGround(4).filter((q) => !last || Math.hypot(q.pt.x - last.x, q.pt.y - last.y) > 45).sort((p, q) => dist(q.p, me) - dist(p.p, me))[0].pt; };
      for (const heart of [false, true]) for (const how of ['move', 'tap'] as const) {
        /** Off at a sprint with a double click, which starts one with the heart too. */
        const off = () => {
          atLadder(); clk.advance(900, g);
          if (heart) g.s.rpg!.skills.overclock = 1; else delete g.s.rpg!.skills.overclock;
          const a = ground(null); g.tap(a.x, a.y, how); clk.advance(120, g); g.tap(a.x + 3, a.y, how); expect(sprints()).toBe(true);
          return a;
        };
        for (const wait of [60, DOUBLE_MS - 20, DOUBLE_MS + 20]) {
          const a = off(); clk.advance(wait - 50, g);
          const b = ground(a); g.tap(b.x, b.y, how);
          expect(sprints(), `heart ${heart}, ${how}, ${wait} ms later`).toBe(!heart && wait < DOUBLE_MS);
        }
        // Three quick ones on the same spot still run there.
        const a = off(); g.tap(a.x, a.y, how); expect(sprints()).toBe(true);
        off(); g.steer(1, 0, false);
        expect(sprints(), `heart ${heart}, steering`).toBe(!heart); expect(g.s.runner.drive).toBeTruthy();
        g.steer(0, 0, false); clk.advance(900, g);
        // Another double click sprints again.
        off();
      }
    });

    it('a third click, or the second one held a little long, does not walk you off again', () => {
      const { pt } = ladder();
      twice(pt); clk.advance(150, g); g.tap(pt.x, pt.y, 'move');
      expect(g.s.runner.queue[0]).toMatchObject({ kind: 'spot', spot: 'ladder' });
      g.holdWalk({ x: pt.x + 200, y: pt.y }); clk.advance(100, g); g.holdWalk(null);
      expect(g.s.runner.queue[0]).toMatchObject({ kind: 'spot', spot: 'ladder' });
    });

    it('in a running chat it takes the next step, and one click leaves the chat running', () => {
      const pt = stranger(2, { loyal: true, stock: { food: 2, water: 2, couch: 0 } });
      g.s.runner.needs.hunger = 30;
      right(pt);
      for (let i = 0; i < 400 && !g.s.talk?.on; i++) clk.advance(50, g);
      expect(g.s.talk).toMatchObject({ npc: 0, on: true });
      g.mark(); clk.advance(STEP_GUARD_MS + 100, g);
      const q = drawn();
      g.hover(q); g.tap(q.x, q.y, 'move');
      expect(g.s.talk?.on).toBe(true);
      clk.advance(150, g); g.tap(q.x, q.y, 'move');
      expect(g.s.runner.queue[0] ?? g.s.runner.current?.action).toMatchObject({ kind: 'npc', npc: 0, verb: 'share' });
    });

    it('a finger tapping twice still does it too', () => {
      const pt = stranger(9);
      g.tap(pt.x, pt.y); clk.advance(150, g); g.tap(pt.x, pt.y);
      expect(g.s.runner.queue[0]).toMatchObject({ kind: 'npc', npc: 0, verb: 'chat' });
    });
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
    pt = midLadder(o); g.tap(pt.x, pt.y); clk.advance(30000, g);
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
    // The mark goes from search to hide: past the guard on a step that just changed.
    clk.advance(200, g); g.hover(pt); clk.advance(STEP_GUARD_MS + 100, g);
    right(pt); clk.advance(4000, g);
    expect(g.s.runner.hiding).toBeTruthy();
    g.s.runner.needs.hunger = 100;
    right(pt); clk.advance(500, g);
    expect(g.s.runner.hiding).toBeTruthy();
  });

  describe('peeking out of a dumpster, the way back under the lid', () => {
    type Pt = { x: number; y: number };
    /** In the dumpster, peeking over the edge a tap below it faces; `pt` is on its body. */
    function peeking(hunger = 100): Pt {
      const { pt } = atBin();
      g.s.runner.needs.hunger = 100;
      // Not hungry any more: the mark turns from Search to Hide, and a fresh mark takes no tap yet.
      g.mark(); clk.advance(STEP_GUARD_MS + 100, g);
      right(pt); clk.advance(4000, g);
      expect(g.s.runner.hiding).toBe(true);
      g.s.runner.needs.hunger = hunger;
      g.hover(null);
      const { bin } = g.s.runner, c = cellOf(bin!), q = toScreen(g.view, c.x + 0.5, c.y + 0.5);
      g.tap(q.x, q.y + 2.5 * g.view.tw);
      // The pill on screen reads the mark every frame; here nothing draws it.
      g.mark(); clk.advance(STEP_GUARD_MS + 100, g);
      expect(g.s.runner.peek).not.toBeNull();
      return pt;
    }
    const under = () => { expect(g.s.runner.hiding).toBe(true); expect(g.s.runner.peek).toBeNull(); };

    it.each(['tap', 'move', 'interact'] as const)('a %s on the dumpster ducks, hungry or not, and a double one does not start a search', (how) => {
      for (const hunger of [100, 30]) {
        const pt = peeking(hunger);
        if (how !== 'tap') g.hover(pt);
        g.tap(pt.x, pt.y, how); under();
        clk.advance(150, g); g.tap(pt.x, pt.y, how); clk.advance(100, g); under();
        expect(g.s.runner.queue).toEqual([]); expect(g.s.runner.current).toBeNull();
        g.stop();
      }
    });

    it('a slow click on the dumpster does not lift the lid again', () => {
      const pt = peeking();
      g.tap(pt.x, pt.y, 'move');
      for (const dx of [0, 10, -10]) { g.holdWalk({ x: pt.x + dx, y: pt.y }); clk.advance(300, g); under(); }
      g.holdWalk(null); under();
    });

    it('a click on your head over the rim ducks too', () => {
      peeking();
      const head = (g as unknown as { bodyOnScreen(): Pt }).bodyOnScreen();
      g.tap(head.x, head.y - 20 * g.view.tw / 64, 'move'); under();
    });

    it('the mark says Duck, and Act does it; with the lid down Act searches as before', () => {
      peeking(30);
      expect(g.mark()?.step).toMatchObject({ id: 'duck', word: 'Duck' });
      g.act(); under();
      clk.advance(STEP_GUARD_MS + 100, g);
      expect(g.mark()?.step.id).toBe('dig');
      g.act();
      expect(g.s.runner.queue[0] ?? g.s.runner.current?.action).toMatchObject({ verb: 'search' });
    });

    it('the pill keeps out of the view: over the dumpster when you look down the screen, under it when you look up', () => {
      const pt = peeking();
      expect(g.markAt(g.mark()!)!.y).toBeLessThan(pt.y);
      g.steer(0, -1, false); g.steer(0, 0); clk.advance(200, g);
      expect(g.s.runner.peek).toBe(3);
      expect(g.markAt(g.mark()!)).toMatchObject({ below: true });
      expect(g.markAt(g.mark()!)!.y).toBeGreaterThan(pt.y);
    });

    it.each(['act', 'stop'] as const)('%s with the stick still pushed keeps you down until you let go and push again', (press) => {
      peeking();
      const push = (ms: number) => { for (let i = 0; i < ms / 50; i++) { g.steer(0.5, 0, false); clk.advance(50, g); } };
      push(600); expect(g.s.runner.peek).not.toBeNull();
      g[press](); under();
      push(1000); under();
      g.steer(0, 0); push(200);
      expect(g.s.runner.peek).not.toBeNull();
    });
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

  /** How far (tiles) a thing's ground is from a point on the ground, given in tiles. */
  const tilesOff = (o: HitObj, p: { x: number; y: number }) => groundGap(o, { x: p.x / SCALE, y: p.y / SCALE }) * SCALE;
  const streetObjs = () => objectsFor(staticObjects(district(g.s), roofs(g.s)), false, -1);
  /** Walkable street tiles within `r` cells of you with nothing drawn on them, and where they are on screen. */
  const bareGround = (r: number) => {
    const me = g.s.runner.pos, out: { p: { x: number; y: number }; pt: { x: number; y: number } }[] = [];
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
      const p = { x: Math.floor(me.x / SCALE + dx) * SCALE + SCALE / 2, y: Math.floor(me.y / SCALE + dy) * SCALE + SCALE / 2 };
      if (Math.abs(dx) + Math.abs(dy) < 2 || !grid(g.s).walkable(p) || spotsNear(g.s, p).length) continue;
      const pt = toScreen(g.view, p.x / SCALE, p.y / SCALE);
      if (!objectAt(g.view, streetObjs(), pt, HIT_PAD.tap * g.view.tw / 64)) out.push({ p, pt });
    }
    return out;
  };

  it('over bare ground the mouse chooses the usable thing nearest to where it lands, not the one nearest to you (owner, Dec 2026)', () => {
    atLadder();
    g.s.runner.needs = { hunger: 30, thirst: 30, energy: 30 };
    const spots = bareGround(4);
    expect(spots.length).toBeGreaterThan(5);
    const chosen = new Set<string>();
    for (const { p, pt } of spots) {
      expect(g.hover(pt).pointer).toBe(false);
      const m = g.shown();
      if (!m?.near || m.on?.kind !== 'spot') continue;
      const on = m.on, o = findObject(streetObjs(), on.ref ?? on);
      if (!o) continue;
      chosen.add(thingKey(on));
      // Nothing else you could use is nearer to the cursor.
      for (const q of streetObjs()) if (tilesOff(q, p) < tilesOff(o, p) - 0.01 && tilesOff(q, p) <= PICK.around) expect(markOf(g.s, { kind: 'spot', spot: q.spot, p: q.p, ref: { spot: q.spot, p: q.p, dest: q.dest } })).toBeNull();
    }
    expect(chosen.size).toBeGreaterThan(1);
    // A right click there does what the mark says; a left click walks.
    const at = spots.find(({ pt }) => { g.hover(pt); return g.shown()?.near && g.shown()!.on?.kind === 'spot'; })!, want = g.shown()!;
    clk.advance(STEP_GUARD_MS + 100, g);
    right(at.pt);
    expect(g.s.runner.queue[0]).toMatchObject({ kind: 'spot', spot: (want.on as { spot: string }).spot });
    g.stop();
    g.tap(at.pt.x, at.pt.y, 'move');
    expect(g.s.runner.queue[0]?.kind).toBe('walk');
  });

  /** On a lawn, thirsty, with a fountain in reach but the grass nearer. */
  const atLawn = () => {
    atLadder(); g.s.npcs = []; g.s.clues = []; drawnNpcs.length = 0;
    for (let d = 0; d < CITY.length; d++) {
      g.s.d = d;
      for (const f of grid(g.s).cells('F')) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (grid(g.s).rows[f.y + dy]?.[f.x + dx] !== 'P') continue;
        Object.assign(g.s.runner, { pos: grid(g.s).nearestWalkable(cellTile(f.x + dx, f.y + dy)), path: [], queue: [], current: null, z: 0, needs: { hunger: 100, thirst: 30, energy: 30 } });
        g.s.flow = null; g.s.hunters = [];
        clk.advance(1500, g);
        return { fountain: f, lawn: { x: f.x + dx, y: f.y + dy } };
      }
    }
    throw new Error('no fountain beside a lawn');
  };

  it('the mouse on a lawn: a thing within reach of the cursor, else the grass under it', () => {
    const { fountain, lawn } = atLawn(), at = (k: number) => toScreen(g.view, lawn.x + 0.5 + (fountain.x - lawn.x) * k, lawn.y + 0.5 + (fountain.y - lawn.y) * k);
    g.hover(at(0.45)); expect(g.shown()).toMatchObject({ on: { spot: 'fountain' } });
    g.hover(at(-0.4)); expect(g.shown()).toMatchObject({ hover: true, on: { spot: 'park' } });
  });

  /** Up a ladder that has a cable by its top, taken with Act (`mouse`: it rests on the ladder meanwhile). */
  const upBesideCable = (mouse: boolean) => {
    atLadder(); g.s.npcs = []; g.s.clues = []; drawnNpcs.length = 0;
    for (let d = 0; d < CITY.length; d++) {
      const R = roofsOf(CITY[d]), l = R.ladders.find((q) => R.cables.some((c) => c.island === q.island && dist(c.from, q.top) > 2 && dist(c.from, q.top) < 14));
      if (!l) continue;
      g.s.d = d; g.s.hunters = []; g.s.flow = null;
      Object.assign(g.s.runner, { pos: { ...l.foot }, path: [], queue: [], current: null, z: 0 });
      clk.advance(1500, g);
      const x = { kind: 'spot' as const, spot: 'ladder', p: l.foot, ref: { spot: 'ladder', p: l.foot, dest: l.id } };
      if (mouse) g.hover(toScreen(g.view, l.foot.x / SCALE, l.foot.y / SCALE));
      expect((g as unknown as { take(x: unknown): boolean }).take(x)).toBe(true);
      for (let i = 0; i < 400 && !g.s.runner.z; i++) { g.s.hunters = []; clk.advance(50, g); }
      expect(g.s.runner.z).toBe(1);
      clk.advance(300, g);
      return l;
    }
    throw new Error('no ladder with a cable by it');
  };

  it('up on the roof you face away from the ladder you climbed: no button back down until you turn round', () => {
    const l = upBesideCable(false), u = g as unknown as Inner;
    expect(g.mark()?.step.id).not.toBe('down');
    u.face = { x: -u.face!.x, y: -u.face!.y }; clk.advance(150, g);
    expect(g.mark()).toMatchObject({ on: { spot: 'ladder', ref: { dest: l.id } }, step: { id: 'down' } });
  });

  type Inner = { face: { x: number; y: number } | null };
  /** Walks the hero with the stick, `u` in tiles, as a thumb would push it on screen. */
  const push = (u: { x: number; y: number }, ms: number) => {
    const o = toScreen(g.view, 0, 0), q = toScreen(g.view, u.x, u.y), m = Math.hypot(q.x - o.x, q.y - o.y);
    for (let t = 0; t < ms; t += 50) { g.s.hunters = []; g.steer((q.x - o.x) / m, (q.y - o.y) / m, false); clk.advance(50, g); }
    g.steer(0, 0); clk.advance(150, g);
  };

  it('walk up to a thing and it has the button; turn your back and it has not', () => {
    atLadder(); g.s.npcs = []; g.s.clues = []; drawnNpcs.length = 0; g.hover(null);
    const u = g as unknown as Inner;
    let seen = 0, turned = 0;
    for (let d = 0; d < CITY.length && seen < 12; d++) {
      g.s.d = d; g.s.flow = null; g.s.hunters = []; if (g.s.traffic) g.s.traffic.cars = [];
      for (const o of streetObjs().filter((q) => ['fountain', 'bench', 'bin', 'phone'].includes(q.spot)).slice(0, 8)) {
        // Five tiles off its edge, on each side with room, pushed at it; then turned away from it.
        const xs = o.parts[0].map((q) => q.x * SCALE), ys = o.parts[0].map((q) => q.y * SCALE), mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
        for (const dir of [{ x: 1, y: 0 }, { x: 0, y: 1 }]) {
          const pos = { x: Math.round(dir.x ? Math.min(...xs) - 5 : mid.x), y: Math.round(dir.y ? Math.min(...ys) - 5 : mid.y) }, gr = grid(g.s);
          if (![0, 1, 2, 3].every((k) => gr.walkable({ x: pos.x + dir.x * k, y: pos.y + dir.y * k }))) continue;
          Object.assign(g.s.runner, { pos, path: [], queue: [], current: null, idle: null, z: 0, needs: { hunger: 30, thirst: 30, energy: 30 } });
          clk.advance(200, g); u.face = dir;
          // Five tiles away it is out of reach.
          expect(g.actTargets().some((x) => x.kind === 'spot' && x.spot === o.spot && x.ref?.p === o.p)).toBe(false);
          push(dir, 900);
          const me = g.s.runner.pos, gap = groundGap(o, { x: (me.x + 0.5) / SCALE, y: (me.y + 0.5) / SCALE }) * SCALE;
          if (gap > PICK.ahead + PICK.front || !(dir.x ? me.x + 0.5 <= Math.min(...xs) : me.y + 0.5 <= Math.min(...ys)) || !markOf(g.s, { kind: 'spot', spot: o.spot, p: o.p, ref: { spot: o.spot, p: o.p } })) continue;
          expect(g.mark()?.on, `${CITY[d].key} ${o.spot}`).toMatchObject({ spot: o.spot });
          seen++;
          u.face = { x: -dir.x, y: -dir.y };
          expect(g.actTargets().some((x) => x.kind === 'spot' && x.spot === o.spot && x.ref?.p === o.p)).toBe(false); turned++;
        }
      }
    }
    expect(seen).toBeGreaterThan(5); expect(turned).toBeGreaterThan(0);
  });

  it('of the people before you the one nearest your face has the button, friend or not; F goes to the next', () => {
    atLadder();
    const me = g.s.runner.pos, [a, b, c] = newPeople(3), u = g as unknown as Inner;
    const put = () => { a.pos = { x: me.x + 1, y: me.y }; b.pos = { x: me.x, y: me.y + 1 }; c.pos = { x: me.x - 1, y: me.y }; b.loyal = true; };
    put(); g.s.npcs = [a, b, c]; clk.advance(100, g); put();
    const ids = () => g.actTargets().filter((x) => x.kind === 'npc').map((x) => (x as { id: number }).id);
    u.face = { x: 1, y: 0 }; expect(ids()).toEqual([0, 1]);
    u.face = { x: 0, y: 1 }; expect(ids()[0]).toBe(1);
    u.face = { x: -1, y: 0 }; expect(ids()[0]).toBe(2); expect(ids()).not.toContain(0);
    u.face = { x: 1, y: 0 }; clk.advance(100, g); expect(g.mark()?.on).toMatchObject({ kind: 'npc', id: 0 });
    g.next(); expect(g.mark()?.on).toMatchObject({ kind: 'npc', id: 1 });
  });

  describe('without a mouse, what you look at from further off (owner, Dec 2026)', () => {
    /** On a street tile with 24 clear tiles to the east, facing east, with `at` (tiles east, tiles south) for each person. */
    const facing = (...at: [number, number][]) => {
      atLadder(); g.s.walkers = []; g.s.rivals = []; if (g.s.traffic) g.s.traffic.cars = []; drawnNpcs.length = drawnWalkers.length = drawnRivals.length = 0;
      const gr = grid(g.s), u = g as unknown as Inner;
      const me = gr.FLOOR.find((p) => gr.cellAt(p) === '.' && Array.from({ length: 25 }, (_, i) => i).every((i) => [-6, 0, 6].every((j) => Math.abs(j) > i || gr.walkable({ x: p.x + i, y: p.y + j }))))!;
      const ns = newPeople(at.length); g.s.npcs = ns; g.hover(null);
      const put = () => { Object.assign(g.s.runner, { pos: { ...me }, path: [], queue: [], current: null }); ns.forEach((n, i) => { n.pos = { x: me.x + at[i][0], y: me.y + at[i][1] }; n.path = []; n.work = n.cafe = n.park = { ...n.pos }; /* where they want to be: they don't walk off */ }); u.face = { x: 1, y: 0 }; };
      put(); clk.advance(200, g); put(); clk.advance(120, g);
      const ids = () => g.lookTargets().filter((x) => x.kind === 'npc').map((x) => (x as { id: number }).id);
      return { me, u, ns, ids };
    };

    it('has the button up to 20 tiles away, not further, and not behind you', () => {
      const { me, u, ns, ids } = facing([PICK.look - 1, 0]);
      expect(ids()).toEqual([0]);
      ns[0].pos = { x: me.x + PICK.look + 1, y: me.y }; expect(ids()).toEqual([]);
      ns[0].pos = { x: me.x + 6, y: me.y }; expect(ids()).toEqual([0]);
      u.face = { x: -1, y: 0 }; expect(ids()).toEqual([]);
    });

    it('of what lies roughly that way the closest has it; what is closer but off to the side has not', () => {
      const { ids } = facing([12, 2], [7, -3], [2, 5]);
      expect(ids()).toEqual([1, 0]);
      expect(g.mark()).toMatchObject({ far: true, on: { kind: 'npc', id: 1 } });
      g.next(); expect(g.mark()).toMatchObject({ far: true, on: { kind: 'npc', id: 0 } });
    });

    it('what stands right before you still comes first', () => {
      facing([1, 0], [5, 0]);
      expect(g.mark()?.on).toMatchObject({ kind: 'npc', id: 0 }); expect(g.mark()?.far).toBeUndefined();
    });

    it('Act walks up to it and does it; a tap on yourself does not', () => {
      const { me } = facing([9, 0]), at = g.meOnScreen();
      g.tap(at.x, at.y - 10 * g.view.tw / 64); expect(g.s.runner.queue.some((a) => a.kind === 'npc')).toBe(false);
      g.s.runner.queue = []; g.s.runner.path = []; g.s.runner.pos = { ...me }; (g as unknown as Inner).face = { x: 1, y: 0 }; clk.advance(STEP_GUARD_MS + 200, g);
      expect(g.mark()?.far).toBe(true);
      g.act(); expect(g.s.runner.queue[0]).toMatchObject({ kind: 'npc', npc: 0 }); expect(g.mark()?.going).toBe(true);
    });

    it('a press never takes a thing that was not shown yet', () => {
      const { ns, me } = facing([9, 0]);
      ns.push({ ...ns[0], id: 1, pos: { x: me.x + 5, y: me.y } }); g.act();
      expect(g.s.runner.queue).toEqual([]); expect(g.mark()?.on).toMatchObject({ kind: 'npc', id: 1 });
    });

    it('with the mouse on the city, where you look chooses nothing', () => {
      const { ids } = facing([9, 0]); expect(ids()).toEqual([0]);
      g.hover({ x: 5, y: 200 }); expect(ids()).toEqual([]);
    });

    it('a tapped walk straight back turns you round, so you look where you walk', () => {
      const { me, u, ns } = facing([14, 0]); u.face = { x: -1, y: 0 }; clk.advance(120, g);
      expect(g.mark()).toBeNull();
      queue(g.s, { kind: 'walk', to: { x: me.x + 4, y: me.y } }); g.setSpeed(1); clk.advance(2500, g);
      expect(g.s.runner.pos.x).toBeGreaterThan(me.x + 2); expect(u.face!.x).toBeGreaterThan(0.9);
      ns[0].pos = { x: me.x + 14, y: me.y }; clk.advance(120, g);
      expect(g.mark()).toMatchObject({ far: true, on: { kind: 'npc', id: 0 } });
    });

    it('never through a wall, in every district', () => {
      const u = g as unknown as Inner; let seen = 0;
      for (let d = 0; d < CITY.length; d++) {
        Object.assign(g.s, { d, npcs: [], hunters: [], clues: [], flow: null, walkers: [] }); g.hover(null);
        const gr = grid(g.s), open = gr.FLOOR.filter((p) => gr.cellAt(p) === '.');
        for (let i = 0; i < open.length; i += Math.ceil(open.length / 60)) for (const f of [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }]) {
          Object.assign(g.s.runner, { pos: { ...open[i] }, path: [], queue: [], current: null, z: 0 }); u.face = f;
          for (const x of g.lookTargets()) if (x.kind === 'spot') { seen++; expect(gr.lineOfSight(open[i], x.p)).toBe(true); expect(x.d).toBeLessThanOrEqual(PICK.look); }
        }
      }
      expect(seen).toBeGreaterThan(50);
    });
  });

  it('everything you can use can be reached by standing by it and facing it, in every district', () => {
    const u = g as unknown as Inner, dirs = Array.from({ length: 8 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 4), y: Math.sin((i * Math.PI) / 4) })), miss: string[] = [], kinds = new Set<string>();
    for (let d = 0; d < CITY.length; d++) {
      Object.assign(g.s, { d, npcs: [], hunters: [], clues: [], flow: null, t: Math.floor(g.s.t / 1440) * 1440 + 13 * 60 }); g.s.runner.needs = { hunger: 30, thirst: 30, energy: 30 };
      const reach = (o: HitObj, z: 0 | 1) => {
        const x = { kind: 'spot' as const, spot: o.spot, p: o.p, ref: { spot: o.spot, p: o.p, dest: o.dest, piece: o.piece } }, xs = o.parts[0].map((q) => q.x * SCALE), ys = o.parts[0].map((q) => q.y * SCALE);
        let can = false;
        for (let py = Math.floor(Math.min(...ys)) - 3; py <= Math.max(...ys) + 3; py++) for (let px = Math.floor(Math.min(...xs)) - 3; px <= Math.max(...xs) + 3; px++) {
          Object.assign(g.s.runner, { z, pos: { x: px, y: py }, path: [], queue: [], current: null });
          if (!rgrid(g.s).inBounds(g.s.runner.pos) || !rgrid(g.s).walkable(g.s.runner.pos) || (z && !g.objectsHere().includes(o)) || !markOf(g.s, x)) continue;
          can = true;
          for (const f of dirs) { u.face = f; const t = g.actTargets()[0]; if (t && thingKey(t) === thingKey(x)) { kinds.add(o.piece ?? o.spot); return; } }
        }
        if (can) miss.push(`${CITY[d].key} ${o.piece ?? o.spot} ${o.p.x},${o.p.y}`);
      };
      const n: Record<string, number> = {};
      for (const o of staticObjects(CITY[d], roofs(g.s))) if ((n[o.spot + o.level] = (n[o.spot + o.level] ?? 0) + 1) <= 3) reach(o, o.level === 'roof' ? 1 : 0);
      grid(g.s).rows.forEach((r, y) => [...r].forEach((q, x) => {
        if (!/[ilyzc]/.test(q)) return;
        Object.assign(g.s.runner, { z: 0, pos: grid(g.s).nearestWalkable(cellTile(x, y)) });
        for (const o of g.objectsHere()) if (o.piece) reach(o, 0);
      }));
    }
    expect(miss).toEqual([]); expect(kinds.size).toBeGreaterThan(18);
  });

  it('of two people the mouse has the one nearest to it, friend or not', () => {
    atLadder();
    const me = g.s.runner.pos, n0 = newPeople(2);
    n0[0].pos = { x: me.x - 6, y: me.y }; n0[1].pos = { x: me.x - 6, y: me.y + 3 }; n0[1].loyal = true;
    g.s.npcs = n0; clk.advance(200, g);
    const feet = (i: number) => toScreen(g.view, (n0[i].pos.x + 0.5) / SCALE, (n0[i].pos.y + 0.5) / SCALE);
    drawnNpcs.length = 0; for (const i of [0, 1]) drawnNpcs.push({ id: i, ...feet(i) });
    const k = g.view.tw / 64;
    for (const i of [0, 1]) { const f = feet(i); g.hover({ x: f.x, y: f.y - 14 * k }); expect(g.shown()).toMatchObject({ hover: true, on: { kind: 'npc', id: i } }); }
    // On the ground beside the stranger, on nobody: 2 tiles from them, over 4 from the friend.
    g.hover(toScreen(g.view, (n0[0].pos.x + 2.3) / SCALE, (n0[0].pos.y - 0.7) / SCALE));
    expect(g.shown()?.near).toBe(true);
    expect(g.shown()?.on).toMatchObject({ kind: 'npc', id: 0 });
  });

  it('one of the crew has the button like anybody else, under the mouse and by it; a right click shouts', () => {
    atLadder(); g.s.npcs = []; drawnNpcs.length = 0;
    const me = g.s.runner.pos, k = g.view.tw / 64, x = g.s.rivals![0], pos = { x: me.x + 5, y: me.y };
    const put = () => { x.d = g.s.d; x.body = { ...(x.body ?? {}), pos: { ...pos }, path: [], caughtAt: undefined } as never; const f = toScreen(g.view, (pos.x + 0.5) / SCALE, (pos.y + 0.5) / SCALE); drawnRivals.length = 0; drawnRivals.push({ id: 0, ...f }); return f; };
    const f = put();
    g.hover({ x: f.x, y: f.y - 14 * k }); expect(g.shown()).toMatchObject({ hover: true, on: { kind: 'rival', id: 0 }, step: { id: 'shout' } });
    g.hover(toScreen(g.view, (pos.x + 1.5) / SCALE, (pos.y + 0.5) / SCALE)); expect(g.shown()?.on).toMatchObject({ kind: 'rival', id: 0 });
    g.hover({ x: f.x, y: f.y - 14 * k });
    right({ x: f.x, y: f.y - 14 * k });
    expect((g as unknown as { hears(id: number): boolean }).hears(0)).toBe(false); expect(g.s.runner.queue).toEqual([]);
    // They heard you: off the button for a while.
    put(); g.hover({ x: f.x, y: f.y - 14 * k }); expect(g.shown()?.on).not.toMatchObject({ kind: 'rival' });
    drawnRivals.length = 0;
  });

  it('a room from outside: the piece nearest to the mouse, whatever you need; its locked door while it is shut', () => {
    let rooms = 0, doors = 0;
    for (let d = 0; d < CITY.length; d++) {
      Object.assign(g.s, { d, npcs: [], hunters: [], clues: [], flow: null }); drawnNpcs.length = drawnWalkers.length = drawnRivals.length = 0; if (g.s.traffic) g.s.traffic.cars = [];
      const gr = grid(g.s), all = gr.rows.flatMap((r, y) => [...r].flatMap((q, x) => (/[ilyzc]/.test(q) ? [{ x, y }] : [])));
      for (const { x, y } of all.slice(0, 2)) for (const h of [18, 3]) {
        const far = gr.FLOOR.find((p) => { const q = dist(p, cellTile(x, y)); return q > 18 && q < 34 && p.x > 24 && p.y > 24 && p.x < gr.W - 24 && p.y < gr.H - 24; });
        if (!far) continue;
        g.s.t = Math.floor(g.s.t / 1440) * 1440 + h * 60;
        Object.assign(g.s.runner, { pos: { ...far }, path: [], queue: [], current: null, z: 0, needs: { hunger: 30, thirst: 5, energy: 30 } });
        clk.advance(200, g); g.s.t = Math.floor(g.s.t / 1440) * 1440 + h * 60; g.s.walkers = [];
        const kinds = new Set<string>();
        for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
          g.hover(toScreen(g.view, x + (i + 0.5) / 6, y + (j + 0.5) / 6));
          const on = g.shown()?.on; if (on?.kind === 'spot' && cellOf(on.ref?.p ?? on.p).x === x && cellOf(on.ref?.p ?? on.p).y === y) kinds.add(on.ref?.piece ?? g.shown()!.step.id);
        }
        if (kinds.has('picklock')) { doors++; expect([...kinds]).toEqual(['picklock']); } else if (kinds.size > 1) rooms++;
      }
    }
    expect(rooms).toBeGreaterThan(1); expect(doors).toBeGreaterThan(1);
  });

  it('a passer-by takes a tap and the mouse on their own body, answers, and nobody walks up to them', () => {
    atLadder(); g.s.npcs = []; drawnNpcs.length = 0;
    const me = g.s.runner.pos, k = g.view.tw / 64, pos = grid(g.s).nearestWalkable({ x: me.x + 9, y: me.y + 3 });
    g.s.walkers = [{ kind: 'npc', id: 7, pos, path: [], progress: 0, exit: { ...pos }, to: 1, speed: 1, look: 'worker', app: { skin: 0, hair: 0, len: 1, beard: false }, waited: 0 }];
    const f = toScreen(g.view, (pos.x + 0.5) / SCALE, (pos.y + 0.5) / SCALE), pt = { x: f.x, y: f.y - 14 * k };
    drawnWalkers.length = 0; drawnWalkers.push({ id: 7, x: f.x, y: f.y });
    g.hover(pt); expect(g.shown()).toMatchObject({ hover: true, on: { kind: 'walker', id: 7 }, step: { id: 'hail' } });
    g.hover(null);
    const said = g.s.toasts.length;
    g.tap(pt.x, pt.y);
    expect(g.s.toasts[said]).toMatchObject({ who: { kind: 'walker', id: 7 } });
    expect(g.s.runner.queue).toEqual([]);
    // Right before you they have the button like anybody else.
    g.s.walkers[0].askedAt = undefined; g.s.walkers[0].pos = { x: me.x + 1, y: me.y };
    (g as unknown as Inner).face = { x: 1, y: 0 };
    expect(g.actTargets()[0]).toMatchObject({ kind: 'walker', id: 7 });
    drawnWalkers.length = 0; g.s.walkers = [];
  });

  it('a running chat keeps its mark while the mouse is on bare ground', () => {
    atLadder();
    const me = g.s.runner.pos, [n] = newPeople(1);
    n.pos = { x: me.x + 2, y: me.y }; g.s.npcs = [n];
    g.s.talk = { npc: 0, on: true, last: g.s.t, max: 3, patience: 3 }; g.s.flow = { key: 'npc:0', done: ['chat'], danger: false, at: { ...n.pos } };
    (g as unknown as { flowThing: unknown }).flowThing = { kind: 'npc', id: 0 };
    clk.advance(150, g); drawnNpcs.length = 0;
    for (const { pt } of bareGround(3)) { g.hover(pt); expect(g.shown()?.on).toMatchObject({ kind: 'npc', id: 0 }); }
  });

  it('indoors the mouse has the piece it is on, else the nearest one in the room', () => {
    let rooms = 0;
    for (let d = 0; d < CITY.length && rooms < 6; d++) {
      g.s.d = d; g.s.hunters = []; g.s.npcs = []; g.s.clues = []; g.s.runner.needs = { hunger: 30, thirst: 30, energy: 30 }; g.s.t = Math.floor(g.s.t / 1440) * 1440 + 13 * 60;
      const rows = grid(g.s).rows, y = rows.findIndex((r) => /[ilyzc]/.test(r));
      if (y < 0) continue;
      const x = rows[y].search(/[ilyzc]/), c = cellTile(x, y);
      Object.assign(g.s.runner, { pos: grid(g.s).nearestWalkable(c), path: [], queue: [], current: null, z: 0 }); g.s.flow = null;
      clk.advance(1500, g); drawnNpcs.length = 0;
      const objs = g.objectsHere().filter((o) => o.piece), can = objs.filter((o) => markOf(g.s, { kind: 'spot', spot: o.spot, p: o.p, ref: { spot: o.spot, p: o.p, piece: o.piece } }));
      if (can.length < 2) continue;
      rooms++;
      for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
        const q = { x: x + (i + 0.5) / 9, y: y + (j + 0.5) / 9 }, pt = toScreen(g.view, q.x, q.y);
        g.hover(pt);
        const m = g.shown();
        if (!m?.near) continue;
        const on = can.find((o) => o.piece === (m.on as { ref?: { piece?: string } }).ref?.piece)!;
        expect(on).toBeTruthy();
        expect(groundGap(on, q)).toBeCloseTo(Math.min(...can.map((o) => groundGap(o, q))), 5);
      }
    }
    expect(rooms).toBeGreaterThan(1);
  });

  describe('an action taken on the run is run to (owner, Dec 2026)', () => {
    type Pt = { x: number; y: number };
    const twice = (at: () => Pt) => { for (const wait of [120, 0]) { const pt = at(); g.hover(pt); g.tap(pt.x, pt.y, 'move'); clk.advance(wait, g); } };
    const ladder = () => { Object.assign(g.s.runner, { current: null, queue: [], path: [] }); const l = atLadder(); const o = objectsFor(staticObjects(district(g.s), roofs(g.s)), false, -1).find((x) => x.spot === 'ladder' && x.dest === l.id)!; return () => midLadder(o); };
    const shift = (on: boolean) => { (g as unknown as { sprintKey: boolean }).sprintKey = on; };
    const onIt = () => expect(g.s.runner.queue[0]).toMatchObject({ kind: 'spot', spot: 'ladder' });
    /** Off on a walk away from the ladder, at a run or not. */
    const off = (run: 'shift' | 'thumb' | 'clicks' | null) => {
      const pt = ladder(), gr = grid(g.s), me = { ...g.s.runner.pos };
      if (run === 'shift') shift(true);
      if (run === 'thumb') g.thumbSprint(true);
      if (run === 'clicks') (g as unknown as { sprintTap: boolean }).sprintTap = true;
      queue(g.s, { kind: 'walk', to: gr.FLOOR.filter((p) => dist(p, me) > 14 && dist(p, me) < 18 && gr.path(me, p).length).sort((p, q) => q.y - p.y)[0] });
      clk.advance(400, g);
      expect(!!g.s.runner.sprint).toBe(!!run);
      return pt;
    };
    /** Frame by frame until he is there: at a sprint all the way, at a walk all the way, or some of each. */
    const pace = () => {
      const r = g.s.runner, seen: boolean[] = [];
      for (let i = 0; i < 2000 && r.queue.length && !r.current; i++) { clk.advance(1000 / 60, g); if (r.path.length) seen.push(!!r.sprint); }
      expect(seen.length).toBeGreaterThan(10);
      return seen.every((x) => x) ? 'sprint' : seen.some((x) => x) ? 'both' : 'walk';
    };

    it('a right click with Shift, let go right after', () => { const pt = off('shift'); right(pt()); shift(false); onIt(); expect(pace()).toBe('sprint'); });
    it('Shift held while standing, let go right after the right click', () => {
      const pt = ladder(); g.s.runner.pos = { ...grid(g.s).path(g.s.runner.pos, { ...g.s.runner.pos, y: g.s.runner.pos.y + 12 }).at(-1) ?? grid(g.s).FLOOR.filter((p) => dist(p, g.s.runner.pos) > 10 && dist(p, g.s.runner.pos) < 14)[0] };
      clk.advance(900, g); shift(true); clk.advance(900, g); right(pt()); shift(false); onIt(); expect(pace()).toBe('sprint');
    });
    it('a right click on a run started with a double click', () => { const pt = off('clicks'); right(pt()); onIt(); expect(pace()).toBe('sprint'); });
    it('a double click on a thing', () => { const pt = off('clicks'); twice(pt); onIt(); expect(pace()).toBe('sprint'); });
    it('the thumb that sprints has to lift before it can tap the action', () => {
      const pt = off('thumb'); g.thumbSprint(false); clk.advance(250, g); right(pt()); onIt(); expect(pace()).toBe('sprint');
    });
    it('a finger on a thing', () => { const pt = off('clicks'); const q = pt(); g.tap(q.x, q.y); expect(pace()).toBe('sprint'); });
    it('thinking it over in a pause changes nothing', () => {
      const pt = off('shift'); g.speed = 0; shift(false); clk.advance(5000, g); right(pt()); onIt(); expect(pace()).toBe('sprint');
    });
    it('also on a slow device, with one frame since he set off', () => {
      const pt = off('shift');
      queue(g.s, { ...g.s.runner.queue[0] }); clk.advance(700, g, 1);
      right(pt()); shift(false); onIt();
      expect(pace()).toBe('sprint');
    });
    it('is over once he is there, and with the next click', () => {
      const pt = off('shift'); right(pt()); shift(false);
      for (let i = 0; i < 400 && !g.s.runner.current && g.s.runner.queue.length; i++) clk.advance(50, g);
      clk.advance(50, g); expect(!!g.s.runner.sprint).toBe(false);
      const p2 = off('shift'); right(p2()); shift(false); clk.advance(DOUBLE_MS + 600, g);
      const to = bareGround(3)[0]; g.tap(to.pt.x, to.pt.y, 'move'); clk.advance(50, g);
      expect(!!g.s.runner.sprint).toBe(false);
    });
    it('from a walk, or long after the sprint, he walks', () => {
      let pt = off(null); right(pt()); onIt(); expect(pace()).toBe('walk');
      pt = off('shift'); shift(false); clk.advance(900, g); right(pt()); onIt(); expect(pace()).toBe('walk');
    });
  });

  describe('holding the left button', () => {
    const to = () => { const a = g.s.runner.queue[0]; return a?.kind === 'walk' ? a.to : null; };
    /** Bare floor far enough to walk to, on several sides of the hero, in screen points. */
    const floors = () => {
      const me = toScreen(g.view, g.s.runner.pos.x / SCALE, g.s.runner.pos.y / SCALE), gr = grid(g.s), out: { pt: { x: number; y: number }; p: { x: number; y: number } }[] = [];
      for (let a = 0; a < 16; a++) {
        const pt = { x: me.x + Math.cos(a * Math.PI / 8) * 130, y: me.y + Math.sin(a * Math.PI / 8) * 130 }, p = g.tileAt(pt.x, pt.y);
        g.hover(pt);
        if (gr.inBounds(p) && gr.walkable(p) && gr.path(g.s.runner.pos, p).length && !g.shown()?.hover) out.push({ pt, p });
      }
      g.hover(null);
      return out;
    };

    it('picks the spot under the cursor again and again, not a direction', () => {
      atLadder();
      const fs = floors();
      expect(fs.length).toBeGreaterThan(2);
      for (const f of [fs[0], fs[Math.floor(fs.length / 2)], fs[fs.length - 1]]) {
        const p = g.tileAt(f.pt.x, f.pt.y);
        g.holdWalk(f.pt);
        if (grid(g.s).walkable(p)) expect(to()).toEqual(p);
        expect(g.s.runner.drive ?? null).toBeNull();
        clk.advance(50, g);
      }
      // The cursor stands still, the city moves under it: the spot moves on too.
      const at = to(), from = { ...g.s.runner.pos };
      for (let i = 0; i < 30; i++) { g.holdWalk(fs[fs.length - 1].pt); clk.advance(50, g); }
      expect(to()).not.toEqual(at);
      expect(dist(g.s.runner.pos, from)).toBeGreaterThan(1);
    });

    it('let go, he still walks to the last spot and stands there', () => {
      atLadder();
      const f = floors()[0];
      for (let i = 0; i < 6; i++) { g.holdWalk(f.pt); clk.advance(50, g); }
      const last = to()!;
      g.holdWalk(null);
      expect(to()).toEqual(last);
      for (let i = 0; i < 400 && g.s.runner.queue.length; i++) clk.advance(50, g);
      expect(g.s.runner.pos).toEqual(last);
      clk.advance(1000, g);
      expect(g.s.runner.pos).toEqual(last);
    });

    it('a new spot every 50 ms costs no speed and never makes him jump', () => {
      atLadder();
      const f = floors()[0], r = g.s.runner, start = JSON.stringify(r), cam = { ...g.view.cam };
      const go = (each: (i: number) => void) => {
        Object.assign(r, JSON.parse(start)); g.view.cam = { ...cam };
        let way = 0, jump = 0, was = glide(r);
        for (let i = 0; i < 60; i++) { each(i); clk.advance(1000 / 60, g); const at = glide(r); jump = Math.max(jump, dist(at, was)); way += dist(at, was); was = { ...at }; }
        g.holdWalk(null);
        return { way, jump };
      };
      const far = f.p;
      const once = go((i) => { if (!i) g.approach(far); });
      const held = go((i) => { if (i % 3 === 0) g.holdWalk({ x: f.pt.x + (i % 2 ? 40 : -40), y: f.pt.y }); });
      expect(once.way).toBeGreaterThan(1);
      expect(held.way).toBeGreaterThan(once.way * 0.9);
      expect(held.jump).toBeLessThan(once.jump * 1.6);
    });

    it('a slow click is still a click, and the cursor on yourself makes you stand', () => {
      atLadder();
      const f = floors()[0];
      g.tap(f.pt.x, f.pt.y, 'move'); const goal = to();
      g.holdWalk(f.pt); g.holdWalk(null);
      expect(to()).toEqual(goal);
      for (let i = 0; i < 5; i++) { g.holdWalk(f.pt); clk.advance(50, g); }
      const me = () => { const p = glide(g.s.runner), q = toScreen(g.view, (p.x + 0.5) / SCALE, (p.y + 0.5) / SCALE); return { x: q.x, y: q.y - 14 * g.view.tw / 64 }; };
      for (let i = 0; i < 20; i++) { g.holdWalk(me()); clk.advance(50, g); }
      expect(g.s.runner.queue.length + g.s.runner.path.length).toBe(0);
    });

    it('Act during the hold runs to its end', () => {
      const { bin } = atBin(), f = floors()[0];
      for (let i = 0; i < 2; i++) { g.holdWalk(f.pt); clk.advance(50, g); }
      queue(g.s, { kind: 'spot', at: bin.p, spot: 'bin', verb: 'search' });
      for (let i = 0; i < 3; i++) { g.holdWalk({ x: f.pt.x + 30 * i, y: f.pt.y }); clk.advance(50, g); }
      const a = g.s.runner.current?.action ?? g.s.runner.queue[0];
      expect(a).toMatchObject({ kind: 'spot', verb: 'search' });
    });

    it('flies the drone to the spot, and does not walk you off when it is back', () => {
      atLadder();
      const f = floors()[0], at = { ...g.s.runner.pos };
      g.s.scout = { at: { ...at }, v: { x: 0, y: 0 }, push: null, to: null }; (g.s.buffs ??= {}).scout = g.s.t + 60;
      for (let i = 0; i < 6; i++) { g.holdWalk(f.pt); clk.advance(50, g); }
      expect(g.s.scout?.to).toBeTruthy();
      g.s.buffs!.scout = g.s.t; clk.advance(200, g);
      expect(g.s.scout ?? null).toBeNull();
      for (let i = 0; i < 6; i++) { g.holdWalk(f.pt); clk.advance(50, g); }
      expect(g.s.runner.pos).toEqual(at);
      g.holdWalk(null); g.holdWalk(f.pt);
      expect(to()).toBeTruthy();
    });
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

  it('on the ground the pill stands over the middle of the glowing cell, wherever you or the mouse are in it', () => {
    const nm = grid(g.s); g.s.hunters = []; g.s.npcs = []; g.s.clues = []; g.s.runner.needs.energy = 20;
    const lawn = nm.FLOOR.find((p) => nm.rows[Math.floor(p.y / SCALE)][Math.floor(p.x / SCALE)] === 'P')!, c = cellOf(lawn);
    const tiles = nm.FLOOR.filter((p) => cellOf(p).x === c.x && cellOf(p).y === c.y), x = { kind: 'spot' as const, p: lawn, spot: 'park' };
    const mid = () => toScreen(g.view, c.x + 0.5, c.y + 0.5);
    for (const at of [tiles[0], tiles[tiles.length - 1]]) for (const near of [true, false]) for (const hover of [true, false]) {
      g.s.runner.pos = { ...at }; clk.advance(300, g); g.hover(hover ? toScreen(g.view, c.x + 0.2, c.y + 0.7) : null);
      const p = g.markAt({ step: {} as never, left: 0, progress: null, on: { ...x, p: at }, near, hover })!;
      expect(p.x).toBeCloseTo(mid().x, 3); expect(mid().y - p.y).toBeCloseTo((40 * g.view.tw) / 64, 3);
    }
  });

  it('on a lawn the button is on the piece of it before you', () => {
    const nm = grid(g.s), u = g as unknown as Inner; g.s.hunters = []; g.s.npcs = []; g.s.clues = []; g.s.runner.needs.energy = 20;
    const y = nm.rows.findIndex((r) => r.includes('PP')), x = nm.rows[y].indexOf('PP'), edge = (x + 1) * SCALE, py = y * SCALE + SCALE / 2;
    const at = (px: number) => { g.s.runner.pos = { x: px, y: py }; u.face = { x: 1, y: 0 }; const t = g.actTargets().find((q) => q.kind === 'spot' && q.spot === 'park'); return t?.kind === 'spot' ? cellOf(t.p).x : null; };
    expect(at(edge - 2)).toBe(x); expect(at(edge)).toBe(x + 1);
  });
});

describe('the backdoor is an object too (owner, Dec 2026)', () => {
  type Glows = { glowsNow(now: number): { kind: string; col: string; shape?: { x: number; y: number }[][] }[] };
  /** A few tiles from the door, which you have seen; `clues` shards on you, `left` minutes until it opens. */
  const atDoor = (clues: number, left: number) => {
    const s = g.s;
    s.d = s.exit.d; s.npcs = s.people[s.d] = []; s.hunters = []; s.clues = []; s.walkers = []; s.wanted = 0; s.ping.next = 1e9;
    s.exit.known = s.exit.found = true; s.runner.clues = clues; s.t = s.t + doorIn(s) - left;
    s.runner.needs = { thirst: 100, hunger: 100, energy: 100 };
    const D = backdoorOf(s), away = { x: s.exit.at.x + D.nx * 5, y: s.exit.at.y + D.ny * 5 };
    Object.assign(s.runner, { pos: grid(s).nearestWalkable(away), path: [], queue: [], current: null, z: 0 });
    clk.advance(1500, g); g.setSpeed(0); clk.advance(200, g);
    // The middle of the leaf, half its height up the wall.
    return project(g.view, { x: D.x, y: D.y, z: 1.2 });
  };

  it('shut, the mouse on the leaf shows what is missing, with a rim round the door and not its tile', () => {
    const pt = atDoor(CLUES - 1, 20 * 60);
    expect(g.hover(pt).pointer).toBe(true);
    const m = g.shown()!;
    expect(m).toMatchObject({ hover: true, on: { spot: 'exit' }, step: { id: 'shut', word: 'Closed', action: null } });
    expect(m.step.notes!.map((n) => n.text)).toEqual([expect.stringMatching(/^Opens in (19|20)h$/), 'Find 1 more shard']);
    const sh = (g as unknown as Glows).glowsNow(clk.t).find((x) => x.shape)!.shape!.flat(), k = g.view.tw;
    const tall = Math.max(...sh.map((q) => q.y)) - Math.min(...sh.map((q) => q.y)), wide = Math.max(...sh.map((q) => q.x)) - Math.min(...sh.map((q) => q.x));
    expect(tall).toBeGreaterThan(0.55 * k); expect(wide).toBeLessThan(0.6 * k);
    // The pill stands on top of the door.
    expect(g.markAt(m)!.y).toBeCloseTo(Math.min(...sh.map((q) => q.y)), 3);
    // Taking it goes nowhere.
    g.tap(pt.x, pt.y, 'interact'); expect(g.s.runner.queue).toEqual([]); expect(g.s.result).toBeNull();
  });

  it('open, its one step is the way out, and near it the teal glow is the door’s own shape', () => {
    const pt = atDoor(CLUES, -5);
    g.hover(null);
    const green = (g as unknown as Glows).glowsNow(clk.t).find((x) => x.col === SIGN.mint);
    if (g.shown()?.on?.kind !== 'spot') expect(green?.shape?.flat().length).toBeGreaterThan(4);
    g.hover(pt);
    expect(g.shown()).toMatchObject({ hover: true, on: { spot: 'exit' }, step: { id: 'leave', word: 'Get out' } });
    g.tap(pt.x, pt.y, 'interact'); g.setSpeed(1); clk.advance(6000, g);
    expect(g.s.result?.kind).toBe('win');
  });

  it('is nothing to point at before you have seen it, or from another district', () => {
    const pt = atDoor(CLUES - 1, 20 * 60), has = () => g.objectsHere().some((o) => o.spot === 'exit');
    expect(has()).toBe(true);
    g.s.exit.found = false; expect(has()).toBe(false);
    g.hover(pt); expect(g.shown()?.on).not.toMatchObject({ spot: 'exit' });
    g.s.exit.found = true; g.s.d = (g.s.exit.d + 1) % CITY.length; expect(has()).toBe(false);
  });
});
