// What a hunter makes of seeing you sprint or change clothes (decisions 313, 320).
import { describe, expect, it } from 'vitest';
import { KINDS } from './city';
import { stepsOf } from './flow';
import { newMeta, planRun } from './meta';
import { ODD, ODD_LOOK } from './odd';
import { type SimState, checksOn, grid, newSim, setSprint, swapLook, tick, useJoker } from './sim';
import { STREET } from './street';
import { atPosts } from './testkit';
import { dist } from './world';

const setup = (seed: number) => planRun({ ...newMeta(), unlocked: KINDS.map((k) => k.key) }, seed);
const run = (s: SimState, min: number) => { for (let i = 0; i < min * 4 && !s.result; i++) tick(s, 0.25); };
/** You as a worker at `hour`, one hunter `d` tiles away in plain sight (or behind a wall), nobody else about. */
function scene(hour: number, d: number, inSight = true, at0?: { x: number; y: number }) {
  const s = atPosts(newSim(5, setup(5))), g = grid(s), r = s.runner;
  s.t = hour * 60; r.look = 'worker'; r.oocUntil = 0; s.knownLook = null; s.rivals = []; r.path = [];
  s.hunters = s.hunters.filter((h) => h.district === s.d).slice(0, 1); s.walkers = []; s.traffic = undefined;
  s.ping.last = { d: s.d + 1, at: { ...r.pos }, r: 0, t: s.t }; s.ping.next = 1e9;
  s.npcs.forEach((n) => { n.pos = { x: 1e4, y: 1e4 }; n.path = []; });
  // A spot of yours that has somewhere to put the hunter, on open street.
  const h = s.hunters[0], fits = (p: { x: number; y: number }) => g.FLOOR.find((q) => Math.abs(dist(q, p) - d) < 1 && g.lineOfSight(q, p) === inSight);
  const at = at0 ?? g.FLOOR.find((p) => g.cellAt(p) === '.' && fits(p))!;
  r.pos = { ...at }; h.pos = { ...fits(at)! };
  h.heading = Math.atan2(r.pos.y - h.pos.y, r.pos.x - h.pos.x); h.sweepAmp = 0;
  h.path = []; h.mode = 'patrol'; h.target = null; h.suspicion = 0; h.blindUntil = 0; h.lead = null; h.nightTailAfter = 1e9;
  return { s, h, r, g };
}
/** Run off, away from the hunter, for a moment. */
function bolt({ s, r, g, h }: ReturnType<typeof scene>, sprint = true) {
  const to = g.FLOOR.filter((q) => dist(q, r.pos) > 3 && dist(q, r.pos) < 6 && g.lineOfSight(q, r.pos) && g.lineOfSight(q, h.pos)).sort((a, b) => dist(b, h.pos) - dist(a, h.pos))[0];
  r.path = g.path(r.pos, to); expect(r.path.length).toBeGreaterThan(0);
  setSprint(s, sprint); tick(s, 0.25);
}
/** By day without parts to play: the old rules, as at night. */
const plain = (x: ReturnType<typeof scene>) => { x.s.street = undefined; return x; };
/** Swap a look out of a bag right here: the one change of clothes nobody else frowns at. */
function change(s: SimState) {
  const n = s.npcs.find((x) => !x.staff)!;
  n.laundry = { site: 0, leg: 'drop', until: 0 }; n.bagUntil = 0; n.hostileUntil = 0; n.snubUntil = 0; n.loyal = true;
  const was = s.runner.look;
  for (let i = 0; i < 40 && s.runner.look === was; i++) { n.bagUntil = 0; swapLook(s, n); }
  expect(s.runner.look).not.toBe(was);
}
const FAR = 24;

describe('a hunter who sees you sprint', () => {
  it.each([13, 23])('is suspicious at once and comes to look, from far beyond the usual range (%i:00)', (hour) => {
    const x = scene(hour, FAR); bolt(x);
    expect(x.h.suspicion).toBeGreaterThanOrEqual(ODD_LOOK); expect(x.h.suspicion).toBeLessThan(ODD.change.jump![1]);
    expect(x.h).toMatchObject({ mode: 'investigate', lead: 'somebody sprinting', slip: { k: 'sprint' } });
    expect(x.s.toasts.some((t) => t.who?.id === x.h.id && !!t.say)).toBe(true);
  });
  it('does not care when you walk, or when they cannot see it', () => {
    const walk = scene(23, FAR); bolt(walk, false);
    expect(walk.h).toMatchObject({ mode: 'patrol', suspicion: 0 });
    const wall = scene(23, FAR, false), { g, r, h } = wall;
    r.path = [g.FLOOR.find((q) => dist(q, r.pos) === 1 && !g.lineOfSight(q, h.pos))!];
    setSprint(wall.s, true); tick(wall.s, 0.25);
    expect(h.lead).toBeNull();
  });
  it('calms down once you stop, at night', () => {
    const x = scene(23, 30); bolt(x); setSprint(x.s, false); x.r.path = [];
    x.h.pos = { x: 1e4, y: 1e4 }; run(x.s, 6);
    expect(x.h.suspicion).toBe(0); expect(x.h.mode).not.toBe('chase');
  });
  it('by day a sprint right beside them is no chase at once, but after two seconds it is', () => {
    const x = scene(13, 8); expect(checksOn(x.s)).toBe(true);
    const at = { ...x.h.pos }, me = { ...x.r.pos };
    const hold = (n: number) => { for (let i = 0; i < n; i++) { x.h.pos = { ...at }; x.r.pos = { ...me }; x.r.drive = { x: 0.01, y: 0 }; x.r.breath = 100; setSprint(x.s, true); tick(x.s, 0.25); } };
    hold(4); expect(x.h.mode).not.toBe('chase'); expect(x.h.suspicion).toBeGreaterThanOrEqual(ODD_LOOK);
    hold(36); expect(x.h.mode).toBe('chase');
  });
  it('by day it is a check as soon as they reach you, not yet a slip', () => {
    const x = scene(13, FAR); expect(checksOn(x.s)).toBe(true); bolt(x);
    expect(x.s.street!.fails).toBe(0); expect(x.h.recheckAt).toBeDefined();
    setSprint(x.s, false); x.r.path = [];
    for (let i = 0; i < 160 && !x.h.check; i++) tick(x.s, 0.25);
    expect(x.h.check).toBeTruthy(); expect(dist(x.h.pos, x.r.pos)).toBeLessThanOrEqual(STREET.notice);
  });
});

describe('a hunter who sees you change clothes', () => {
  it.each([true, false])('is highly suspicious and comes after you (with checks: %s)', (checks) => {
    const x = checks ? scene(13, FAR) : plain(scene(13, FAR)); change(x.s); tick(x.s, 0.25);
    expect(x.h.suspicion).toBeGreaterThanOrEqual(ODD.change.jump![1]); expect(x.h.suspicion).toBeLessThan(100);
    expect(x.h).toMatchObject({ mode: 'investigate', lead: 'somebody changing clothes', slip: { k: 'change' } });
    expect(x.s.toasts.some((t) => t.text?.includes('saw you change'))).toBe(true);
    // They stay that sure for as long as they see you.
    const s1 = x.h.suspicion; run(x.s, 1); expect(x.h.suspicion).toBeGreaterThanOrEqual(s1);
  });
  it('does not notice behind a wall, and a second look says nothing new', () => {
    const wall = plain(scene(13, FAR, false)); change(wall.s); tick(wall.s, 0.25); expect(wall.h).toMatchObject({ mode: 'patrol', suspicion: 0 });
    const x = plain(scene(13, FAR)); change(x.s); run(x.s, 1);
    expect(x.s.toasts.filter((t) => t.text?.includes('saw you change')).length).toBe(1); expect(x.r.did).toBeUndefined();
  });
  it('by day it is your first slip: the next one starts a chase', () => {
    const x = scene(13, FAR); change(x.s); x.r.look = 'worker'; tick(x.s, 0.25);
    expect(checksOn(x.s)).toBe(true); expect(x.s.street!.fails).toBe(1); expect(x.s.street!.tally.slips.change).toBe(1);
  });
  it('is sure of you if they were tailing you already', () => {
    const x = plain(scene(13, 8)); x.h.mode = 'investigate'; x.h.tail = { since: x.s.t, seenAt: x.s.t };
    change(x.s); tick(x.s, 0.25); expect(x.h.mode).toBe('chase');
  });
  it('recolor.exe counts too', () => {
    const x = scene(23, FAR); x.s.jokers = ['jacket']; useJoker(x.s, 0); run(x.s, 1); tick(x.s, 0.25);
    expect(x.h.lead).toBe('somebody changing clothes');
  });
  it('the mark on a clothes bin names who would see it, and says nothing of it behind a wall', () => {
    const g = grid(newSim(5, setup(5))), bin = g.spots('K')[0], stand = g.nearestWalkable(bin);
    const loss = (inSight: boolean) => {
      const { s, h } = scene(13, 12, inSight, stand); s.knownLook = 'worker';
      return { h, loss: stepsOf(s, { kind: 'spot', spot: 'clothes', p: bin }).find((q) => q.id === 'swap')!.loss };
    };
    const seen = loss(true); expect(seen.loss).toContain(`${seen.h.name} sees you change`);
    expect(loss(false).loss).not.toContain('sees you change');
  });
});
