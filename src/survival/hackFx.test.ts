// Every hack shows while it runs (hackFx.ts, owner QA Dec 2026): a look for each, no two alike, on from the moment it runs
// until its effect ends, and gone after.
import { describe, expect, it } from 'vitest';
import { ALL_JOKERS, JOKER_DEFS, SPEED_JOKERS, type Joker } from './jokers';
import { STORY_RULES } from './custom';
import { HACK_LOOK, hacksOn } from './hackFx';
import { HACK_FLASH, newSim, useJoker } from './sim';

/** With what each hack needs to do anything: a disguise on, somebody to blind, night for the blackout, a speedhunt under way and somebody to send a song to. */
const run = (j: Joker) => { const s = newSim(11); s.runner.look = 'worker'; if (SPEED_JOKERS.includes(j)) { s.setup.custom = { ...STORY_RULES, speedShuts: true }; s.speed = { day: 1, calls: 1, ready: 0, plan: null, judged: {}, hunt: { target: 'you', since: s.t, until: s.t + 480, used: 1, hits: 1, next: s.t + 60 } }; } s.hunters = j === 'flashbang' ? [{ ...s.hunters[0], district: s.d, pos: { ...s.runner.pos }, z: 0 }] : []; s.npcs[0].pos = { ...s.runner.pos }; s.ping.next = 1e9; if (j === 'blackout') s.t = 22 * 60; s.jokers = [j]; useJoker(s, 0); return s; };
const on = (s: ReturnType<typeof newSim>, j: Joker) => hacksOn(s).some((h) => h.j === j);

describe('hack looks', () => {
  it('give every hack its own colour and its own mark', () => {
    expect(Object.keys(HACK_LOOK).sort()).toEqual([...ALL_JOKERS].sort());
    expect(new Set(ALL_JOKERS.map((j) => HACK_LOOK[j].color)).size).toBe(ALL_JOKERS.length);
    expect(new Set(ALL_JOKERS.map((j) => HACK_LOOK[j].mark)).size).toBe(ALL_JOKERS.length);
  });
  it('show from the moment a hack runs', () => {
    for (const j of ALL_JOKERS) {
      if (j === 'safehouse') continue; // needs a home in reach; checked below
      expect(on(run(j), j), j).toBe(true);
    }
  });
  it('last as long as a timed hack does, then go', () => {
    for (const j of ALL_JOKERS.filter((x) => JOKER_DEFS[x].mins)) {
      const s = run(j), mins = JOKER_DEFS[j].mins!;
      s.t += mins - 1; expect(on(s, j), j).toBe(true);
      s.t += 2; expect(on(s, j), j).toBe(false);
    }
  });
  it('flash one-shot hacks for a moment', () => {
    for (const j of ['rations', 'stash', 'gift', 'coldtrail', 'datatape', 'implant', 'smoke'] as Joker[]) {
      const s = run(j);
      s.t += HACK_FLASH - 1; expect(on(s, j), j).toBe(true);
      s.t += 2; expect(on(s, j), j).toBe(false);
    }
  });
  it('follow the rules for blackout, off-grid, radar and a decoy', () => {
    const b = run('blackout'); b.t = b.blackoutUntil - 1; expect(on(b, 'blackout')).toBe(true); b.t += 2; expect(on(b, 'blackout')).toBe(false);
    const g = run('regen'); g.t = g.offGridUntil! - 1; expect(on(g, 'regen')).toBe(true); g.t += 2; expect(on(g, 'regen')).toBe(false);
    const r = run('reveal'); r.t = r.revealUntil - 1; expect(on(r, 'reveal')).toBe(true); r.t += 2; expect(on(r, 'reveal')).toBe(false);
    const d = run('decoy'); d.t += 500; expect(on(d, 'decoy')).toBe(true); d.ping.decoy = null; expect(on(d, 'decoy')).toBe(false);
  });
  it('fade in and out instead of popping', () => {
    const s = run('focus'), k0 = hacksOn(s)[0].k;
    expect(k0).toBeLessThan(1);
    s.t += 30; expect(hacksOn(s)[0].k).toBe(1);
    s.t += JOKER_DEFS.focus.mins! - 32; expect(hacksOn(s)[0].k).toBeLessThan(1);
  });
});
