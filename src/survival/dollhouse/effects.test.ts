// The dollhouse look's effects (marks.ts, toys.ts, hacks.ts): sound little models, and every hack told apart at a glance.
import { describe, expect, it } from 'vitest';
import { STORY_RULES } from '../custom';
import { ALL_JOKERS, SPEED_JOKERS, type Joker } from '../jokers';
import { SCALE } from '../world';
import { newSim, useJoker } from '../sim';
import { FxList } from './marks';
import { hackToys } from './hacks';
import { TOYS, toyMesh } from './toys';
import { SIGN } from '../brand';
import { STATE } from './marks';
import { breathColour } from './signals';

/** Run hacks, wait until they show, and say what lands in the list. */
function drawn(js: Joker[], hidden = false) {
  const s = newSim(11); s.runner.look = 'worker'; s.npcs[0].pos = { ...s.runner.pos }; s.ping.next = 1e9; s.escort = null;
  s.hunters = js.includes('flashbang') ? [{ ...s.hunters[0], district: s.d, pos: { ...s.runner.pos }, z: 0 }] : [];
  if (js.includes('blackout')) s.t = 22 * 60;
  if (js.some((j) => SPEED_JOKERS.includes(j))) { s.setup.custom = { ...STORY_RULES, speedShuts: true }; s.speed = { day: 1, calls: 1, ready: 0, plan: null, judged: {}, hunt: { target: 'you', d: s.d, since: s.t, until: s.t + 480, used: 1, hits: 1, next: s.t + 60 } }; }
  for (const j of js) { s.jokers = [j]; s.jokerReady = {}; useJoker(s, 0); }
  if (js.includes('safehouse') && !s.escort) s.escort = { at: { ...s.runner.pos }, npc: null, until: s.t + 500 } as never;
  s.t += 10;
  const L = new FxList(), me = { x: (s.runner.pos.x + 0.5) / SCALE, y: (s.runner.pos.y + 0.5) / SCALE, h: 0, hidden };
  const out = hackToys(L, { now: 5000, calm: false, me, hunters: [], npcs: [{ id: 1, x: me.x + 1, y: me.y }], near: () => true } as never, s);
  return { L, out, toys: TOYS.filter((t) => L.nt[t] > 0) };
}

describe('dollhouse effects', () => {
  it.each(TOYS)('toy %s: sound geometry, cheap, and small enough to float beside you', (t) => {
    const k = toyMesh(t);
    expect([k.pos, k.nor, k.col, k.glow].every((a) => a.every(Number.isFinite))).toBe(true);
    expect(k.tris).toBeGreaterThan(20); expect(k.tris).toBeLessThan(3000);
    expect(Math.max(...k.idx)).toBeLessThan(k.pos.length / 3);
    expect(Math.max(...k.pos.map(Math.abs))).toBeLessThan(0.75);
  });
  it('every hack draws something', () => {
    for (const j of ALL_JOKERS) { const { L, out, toys } = drawn([j]); expect(L.nf + L.nb + toys.length + out.dim + out.white, j).toBeGreaterThan(0); }
  });
  it('no two hacks show the same toys and marks', () => {
    const looks = ALL_JOKERS.map((j) => { const { L, toys } = drawn([j]); return [toys.join('+'), [...new Set(Array.from({ length: L.nf }, (_, i) => L.fAt[i * 4 + 3]))].sort().join(), [...new Set(Array.from({ length: L.nb }, (_, i) => L.bAt[i * 4 + 3]))].sort().join()].join('|'); });
    expect(new Set(looks).size).toBe(ALL_JOKERS.length);
  });
  it('four hacks at once each float in their own place', () => {
    const { L, toys } = drawn(['coffee', 'badge', 'coin', 'scanner']);
    const at = toys.map((t) => [L.tAt[t][0], L.tAt[t][1], L.tAt[t][2]]);
    expect(at.length).toBe(4);
    for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1], at[i][2] - at[j][2])).toBeGreaterThan(0.15);
  });
  it('grow faint, never vanish, while you hide', () => {
    const a = drawn(['badge']), b = drawn(['badge'], true);
    expect(b.L.tCol.card[3]).toBeGreaterThan(0.1); expect(b.L.tCol.card[3]).toBeLessThan(a.L.tCol.card[3]);
  });
  it('empties for the next frame', () => {
    const { L } = drawn([...ALL_JOKERS]); L.view = [{ x: 0, y: 0 }]; L.clear();
    expect(L.view).toBeNull();
    expect(L.nf + L.nb + L.nFan + TOYS.reduce((n, t) => n + L.nt[t], 0)).toBe(0);
  });
});

describe('the ring under you', () => {
  it('says in a chase whether they see you, and is plain breath otherwise', () => {
    expect(breathColour('hunted')).toBe(STATE.hunted);
    expect(breathColour('dodging')).toBe(STATE.dodging);
    expect(STATE.hunted).not.toBe(STATE.dodging);
    for (const calm of ['safe', 'watched'] as const) expect(breathColour(calm)).toBe(SIGN.cyan);
  });
});
