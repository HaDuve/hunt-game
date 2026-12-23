// Acting in the normal game (`setup.acting`): checks take over from suspicion by distance while your outfit has a part,
// and the old rules hold for the rest. The street test's own rules are in street.test.ts.
import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import { KINDS } from './city';
import { type Acting, newMeta, planRun } from './meta';
import { ALL_JOKERS } from './jokers';
import { type Action, DAY, START, type SimState, checksOn, exitOpen, grid, newSim, npcVerbs, queue, roofs, spotsNear, tick, trafficOptions } from './sim';
import { CORE, inPart, partAt, placesFor } from './street';
import { dist } from './world';

const setup = (seed: number, acting?: Acting) => ({ ...planRun({ ...newMeta(), unlocked: KINDS.map((k) => k.key) }, seed), acting });
const run = (s: SimState, min: number) => { for (let i = 0; i < min * 4 && !s.result; i++) tick(s, 0.25); };
/** A worker at noon in the whole game, one hunter, nobody else about. */
function noon(acting?: Acting, hour = 13) {
  const s = newSim(5, setup(5, acting));
  s.t = hour * 60; s.runner.look = 'worker'; s.runner.oocUntil = 0; s.knownLook = null; s.rivals = [];
  s.hunters = s.hunters.filter((h) => h.district === s.d).slice(0, 1); s.walkers = []; s.traffic = undefined; s.ping.next = 1e9;
  s.npcs.forEach((n) => { n.pos = { x: 1e4, y: 1e4 }; n.path = []; });
  s.hunters[0].pos = { x: 1e4, y: 1e4 }; s.hunters[0].path = [];
  return s;
}
function bring(s: SimState, d = 5) {
  const h = s.hunters[0], g = grid(s), r = s.runner.pos;
  h.pos = { ...g.FLOOR.find((q) => Math.abs(dist(q, r) - d) < 1 && g.lineOfSight(q, r))! };
  h.path = []; h.mode = 'patrol'; h.target = null; h.suspicion = 0; h.blindUntil = 0;
  return h;
}
function play(s: SimState) {
  const g = grid(s), r = s.runner;
  const at = placesFor(g, r.look, s.t).find((x) => partAt(g, r.look, x.at, s.t) && g.FLOOR.some((q) => Math.abs(dist(q, x.at) - 5) < 1 && g.lineOfSight(q, x.at)))!.at;
  r.pos = { ...at }; r.path = [];
  queue(s, { kind: 'spot', ...spotsNear(s, at).find((x) => x.verb === 'act')! } as Action); run(s, 1);
}

describe('acting in the whole game', () => {
  it('in part, a hunter checks you, is satisfied and leaves an opening', () => {
    const s = noon('whole'); play(s); expect(inPart(s)).toBeTruthy();
    const h = bring(s); run(s, 14);
    expect(s.street!.tally).toMatchObject({ checks: 1, passes: 1 });
    expect(h.suspicion).toBe(0); expect(h.openUntil).toBeGreaterThan(s.t);
  });
  it('nobody asks for a part this district has no place for', () => {
    let without = 0;
    for (let seed = 0; seed < 40; seed++) {
      const s = newSim(seed, setup(seed, 'whole')), g = grid(s);
      s.runner.look = 'worker'; s.runner.oocUntil = 0; s.knownLook = null; s.t = 9 * 60;
      const some = placesFor(g, 'worker', s.t).length > 0;
      if (!some) without++;
      expect(checksOn(s)).toBe(some);
    }
    expect(without).toBeGreaterThan(0);
  });
  it('a place offers your part once, not a plain seat beside it', () => {
    const s = noon('whole'); s.runner.look = 'local'; s.t = 11 * 60;
    const at = placesFor(grid(s), 'local', s.t).find((x) => x.place === 'bench')!.at, verbs = grid(s).spots('B').map((p) => spotsNear(s, p).map((x) => x.verb)).filter((v) => v.includes('act'));
    expect(at).toBeTruthy(); expect(verbs.length).toBeGreaterThan(0);
    for (const v of verbs) { expect(v).not.toContain('sit'); expect(v).toContain('sleep'); }
  });
  it('out of part, the check ends in suspicion', () => {
    // In the right place, but only standing there.
    const s = noon('whole'), at = placesFor(grid(s), 'worker', s.t)[0].at;
    s.runner.pos = { ...at };
    const h = bring(s); run(s, 13);
    expect(s.street!.tally).toMatchObject({ checks: 1, passes: 0 });
    expect(h.suspicion).toBeGreaterThan(0);
  });
  it('the old rules hold in hacker clothes, in a known outfit, looking odd, and at an hour without a part', () => {
    expect(checksOn(noon('whole'))).toBe(true);
    const hacker = noon('whole'); hacker.runner.look = 'hacker'; expect(checksOn(hacker)).toBe(false);
    const odd = noon('whole'); odd.runner.oocUntil = odd.t + 10; expect(checksOn(odd)).toBe(false);
    const known = noon('whole'); known.knownLook = 'worker'; expect(checksOn(known)).toBe(false);
    expect(checksOn(noon('whole', 23))).toBe(false);
    expect(checksOn(noon())).toBe(false);
  });
  it('the normal game offers no part and keeps no check state', () => {
    const s = noon(); expect(s.street).toBeUndefined();
    const at = placesFor(grid(s), 'worker', s.t)[0].at;
    expect(spotsNear(s, at).some((x) => x.verb === 'act')).toBe(false);
  });
  it('whole runs play to an end with needs, hacks and implants still there', () => {
    let checks = 0;
    for (const seed of [1, 7920, 15839]) {
      const r = playRun(seed, undefined, (s) => { if (!s.rpg) throw new Error('no implants'); }, undefined, setup(seed, 'whole'));
      expect(r.result).not.toBe('timeout'); checks += r.checks!.seen;
    }
    expect(checks).toBeGreaterThan(0);
  }, 60000);
});

describe('cut to the core', () => {
  const seeds = Array.from({ length: 12 }, (_, i) => i * 7919 + 1);
  it('starts in an outfit with a part, one of the eight hacks, no implants, and one shard on the map', () => {
    expect(CORE.hacks.length).toBe(8); expect(CORE.hacks.every((j) => ALL_JOKERS.includes(j))).toBe(true);
    for (const seed of seeds) {
      const s = newSim(seed, setup(seed, 'core'));
      expect(s.runner.look).not.toBe('hacker'); expect(checksOn(s)).toBe(true); expect(s.rpg).toBeUndefined(); expect(s.t).toBe(START);
      expect(s.jokers.length).toBeGreaterThan(0); for (const j of s.jokers) if (j !== 'safehouse') expect(CORE.hacks).toContain(j);
      expect(s.clues.filter((c) => c.known).length).toBe(1);
    }
  });
  it('offers no food, drink, ladders or tricks with traffic anywhere, and refuses them', () => {
    const s = newSim(1, setup(1, 'core')), g = grid(s), seen = new Set<string>();
    for (const c of 'FbTNKCiclyzBPSV') for (const p of g.spots(c as never)) for (const o of spotsNear(s, p)) seen.add(o.verb);
    for (const l of roofs(s).ladders) for (const o of spotsNear(s, l.foot)) seen.add(o.verb);
    for (const v of [...CORE.spots, 'climb']) expect(seen).not.toContain(v);
    for (const v of ['hide', 'swap', 'act', 'sleep']) expect(seen).toContain(v);
    expect(trafficOptions(s, s.runner.pos)).toEqual([]);
    for (const n of s.npcs) { n.affinity = 9; expect(npcVerbs(s, n)).not.toContain('water'); expect(npcVerbs(s, n)).not.toContain('food'); }
    queue(s, { kind: 'spot', at: s.runner.pos, spot: 'fountain', verb: 'drink' } as Action); expect(s.runner.queue.length).toBe(0);
  });
  it('needs never drop, one more shard shows each morning, and the exit opens after three days', () => {
    const s = newSim(1, setup(1, 'core')); s.hunters = [];
    const known = () => s.clues.filter((c) => c.known).length;
    for (const [day, n] of [[0, 1], [1, 2], [2, 3]]) { while (s.t < START + day * DAY + 5) tick(s, 0.25); expect(known()).toBe(n); }
    expect(s.runner.needs).toEqual({ thirst: 100, hunger: 100, energy: 100 }); expect(exitOpen(s)).toBe(false);
    while (s.t < START + 3 * DAY) tick(s, 0.25);
    expect(exitOpen(s)).toBe(true); expect(s.result).toBeNull();
  }, 60000);
  it('you sleep through the night and get up in the morning', () => {
    const s = newSim(1, setup(1, 'core')); s.hunters = []; s.t = START + 14 * 60; s.runner.sleep = { quality: 'rough' };
    run(s, 8 * 60); expect(s.runner.sleep).toBeTruthy();
    run(s, 2 * 60); expect(s.runner.sleep).toBeNull();
  }, 30000);
  it('whole runs play to an end, and only the eight hacks turn up', () => {
    for (const seed of seeds.slice(0, 4)) {
      const r = playRun(seed, undefined, (s) => { for (const j of [...s.jokers, ...(s.draft ?? [])]) if (!CORE.hacks.includes(j)) throw new Error(j); }, undefined, setup(seed, 'core'));
      expect(r.result).not.toBe('timeout'); expect(r.result).not.toBe('collapsed');
    }
  }, 90000);
});
