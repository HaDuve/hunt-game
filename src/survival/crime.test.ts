// Crimes (decision 221): whoever sees one alerts the hunters, the mark says so first, and a swapped look can be told on.
import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { markOf } from './flow';
import { NOBODY, bagSpots } from './laundry';
import { BAG, CALL, bagReady, crimeWitness, newSim, outfitKnown, queue, swapLook, tick, type SimState } from './sim';
import { dist } from './world';

const run = (s: SimState, min: number) => { for (let i = 0; i < min * 4; i++) { s.runner.needs = { thirst: 90, hunger: 90, energy: 90 }; tick(s, 0.25); } };
/** You by the bag in a laundromat; one local in there with you or nobody at all; one hunter across the district. */
function scene(watched: boolean) {
  const s = newSim(2), q = bagSpots(s)[0], g = CITY[s.d].grid;
  s.ping.next = 1e9; s.clues = [];
  s.laundry![s.d][q.site] = NOBODY;
  s.runner.pos = { ...q.stand };
  const w = s.npcs.find((n) => !n.fixer && !n.staff && !n.loyal && !n.contact && n.role === 'local')!;
  for (const n of s.npcs) { n.laundry = undefined; n.pos = { ...CITY[s.d].streets.reduce((a, p) => (dist(p, q.stand) > dist(a, q.stand) ? p : a)) }; n.path = []; n.idleUntil = 1e9; }
  if (watched) w.pos = g.nearestWalkable({ x: q.stand.x + 1, y: q.stand.y });
  const h = s.hunters[0];
  Object.assign(h, { district: s.d, mode: 'patrol', pos: { ...CITY[s.d].streets.reduce((a, p) => (dist(p, q.stand) > dist(a, q.stand) ? p : a)) }, path: [], blindUntil: 1e9 });
  s.hunters = [h];
  const thing = { kind: 'spot' as const, spot: 'bags', p: q.bag, ref: { spot: 'bags', p: q.bag } };
  const steal = () => { queue(s, { kind: 'spot', at: q.bag, spot: 'bags', verb: 'take' }); for (let i = 0; i < 80 && s.runner.look === 'hacker'; i++) run(s, 0.25); };
  return { s, w, h, thing, steal };
}

describe('crimes bring the hunters (decision 221)', () => {
  it('somebody watching: the mark names them, a hunter comes, and in their sight they describe you', () => {
    const { s, w, h, thing, steal } = scene(true);
    expect(crimeWitness(s)).toBe(w);
    expect(markOf(s, thing)!.step).toMatchObject({ word: 'Steal laundry', seen: 'crime', loss: 'The local calls hunters' });
    steal();
    expect(h.mode).toBe('investigate');
    expect(s.callWarn?.npc).toBe(w.id);
    expect(outfitKnown(s)).toBe(false);
    w.idleUntil = 1e9; run(s, CALL.warn + 1);
    expect(outfitKnown(s)).toBe(true);
  });
  it('nobody watching: the mark says that, and nobody comes', () => {
    const { s, h, thing, steal } = scene(false);
    // Red is only for what it costs you, so a safe crime has none.
    expect(markOf(s, thing)!.step).toMatchObject({ loss: '', notes: [{ icon: 'hide', text: 'Nobody sees you' }] });
    steal();
    expect(s.runner.look).not.toBe('hacker');
    expect(h.mode).toBe('patrol');
    expect(s.callWarn ?? null).toBeNull();
  });
  it('a friend looks away', () => {
    const { s, w } = scene(true);
    w.loyal = true;
    expect(crimeWitness(s)).toBeNull();
  });
});

describe('odd acts and crimes cost hearts (decision 222)', () => {
  /** How many of `n` watchers like you less after it, starting at `affinity` hearts. */
  const lost = (n: number, act: 'steal' | 'odd', set: Partial<SimState['npcs'][number]>) => {
    let c = 0;
    for (let i = 1; i <= n; i++) {
      const { s, w, steal } = scene(true), was = set.loyal ? 3 : set.affinity!;
      Object.assign(w, { affinity: was }, set); s.rng = i * 7919;
      if (act === 'steal') steal();
      else {
        const g = CITY[s.d].grid, b = g.spots('b')[0];
        s.runner.pos = { ...g.nearestWalkable(b) }; w.pos = g.nearestWalkable({ x: s.runner.pos.x + 2, y: s.runner.pos.y }); w.path = [];
        queue(s, { kind: 'spot', at: b, spot: 'bin', verb: 'search' }); run(s, 14);
      }
      if (w.affinity < was) { c++; expect(w.affinity).toBe(was - 1); expect(w.loyal).toBe(false); }
      else expect(w.loyal).toBe(!!set.loyal);
    }
    return c / n;
  };
  it('a crime mostly costs a heart, an odd act now and then', () => {
    const c = lost(40, 'steal', { affinity: 2 }), o = lost(40, 'odd', { affinity: 1 });
    expect(c).toBeGreaterThan(0.5); expect(c).toBeLessThan(0.95);
    expect(o).toBeGreaterThan(0.1); expect(o).toBeLessThan(0.6);
  }, 30000);
  it('a loyal friend minds only crimes, and seldom; contacts and strangers have nothing to lose', () => {
    const c = lost(40, 'steal', { loyal: true });
    expect(c).toBeGreaterThan(0.05); expect(c).toBeLessThan(0.5);
    expect(lost(10, 'odd', { loyal: true })).toBe(0);
    expect(lost(10, 'steal', { loyal: true, contact: true })).toBe(0);
    expect(lost(10, 'steal', { affinity: 0 })).toBe(0);
  }, 30000);
  it('the mark warns when somebody who likes you is watching', () => {
    const { s, w } = scene(true), g = CITY[s.d].grid, p = g.spots('b')[0];
    s.runner.pos = { ...g.nearestWalkable(p) }; w.pos = g.nearestWalkable({ x: s.runner.pos.x + 2, y: s.runner.pos.y }); s.runner.needs.hunger = 30;
    const loss = () => markOf(s, { kind: 'spot', spot: 'bin', p } as never)!.step.loss;
    expect(loss()).toBe('People get suspicious');
    w.affinity = 1; expect(loss()).toBe('The local may like you less');
  });
});

describe('swapping looks can be told on (decision 221)', () => {
  it('about one in four strangers describes your new look a while later; a friend never does', () => {
    let told = 0, swaps = 0;
    const s = newSim(1), n = s.npcs.find((x) => bagReady(s, x))!, bag = structuredClone(n);
    for (let i = 1; i <= 400; i++) {
      Object.assign(n, { bagUntil: 0 }, structuredClone(bag)); s.rng = i * 7919; s.runner.look = 'hacker'; s.told = null; n.loyal = i % 2 === 0;
      swapLook(s, n);
      if (n.loyal) { expect(s.told ?? null).toBeNull(); continue; }
      if (s.runner.look === 'hacker') continue;
      swaps++; if (s.told) told++;
    }
    expect(told / swaps).toBeGreaterThan(BAG.tells - 0.12); expect(told / swaps).toBeLessThan(BAG.tells + 0.12);
  });
  it('once told, the outfit is known; another change of clothes in time makes it worthless', () => {
    for (const changed of [false, true]) {
      const { s, w } = scene(false);
      s.runner.look = 'worker'; s.told = { npc: w.id, d: s.d, look: 'worker', at: s.t + 5 };
      if (changed) s.runner.look = 'cleaner';
      run(s, 6);
      expect(outfitKnown(s)).toBe(!changed);
      expect(s.told).toBeNull();
    }
  });
});
