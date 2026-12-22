// A lone night walker (owner QA, Dec 2026): the only person a hunter sees after dark gets followed.
import { describe, expect, it } from 'vitest';
import { LONE, LONE_NIGHT, START, TAIL, aloneAtNight, grid, newSim, tick } from './sim';
import { dist } from './world';

/** A hunter on an empty street 3 tiles from you at `hourOfDay`, no ping, nobody else out unless `crowd` locals stand by you. */
const setup = (hourOfDay = 23, crowd = 0) => {
  const s = newSim(21), g = grid(s), r = s.runner;
  s.t = START - 8 * 60 + hourOfDay * 60 + 24 * 60;
  const h = s.hunters.filter((x) => x.district === s.d)[0];
  s.hunters = [h];
  r.look = 'worker'; r.oocUntil = 0; s.knownLook = null; r.sleep = null as never; r.path = [];
  const spot = g.FLOOR.find((p) => dist(p, r.pos) > 2 && dist(p, r.pos) < 3.5 && g.lineOfSight(p, r.pos))!;
  h.pos = { ...spot }; h.path = []; h.mode = 'patrol'; h.target = null; h.suspicion = 0; h.blindUntil = 0; h.lead = null;
  h.torch = true; h.torchUntil = s.t + 999; h.heading = Math.atan2(r.pos.y - h.pos.y, r.pos.x - h.pos.x);
  s.walkers = [];
  s.npcs.forEach((n, i) => { if (!n) return; n.path = []; n.pos = i < crowd ? { ...g.nearestWalkable({ x: r.pos.x, y: r.pos.y + 1 + i }) } : { x: 1e4, y: 1e4 }; });
  // The last ping hit another district a moment ago: none due here for a long while.
  s.ping.last = { d: s.d + 1, at: { ...r.pos }, r: 0, t: s.t }; s.ping.next = s.t + 999; s.rivals = [];
  return { s, h, g, r };
};
const run = (s: ReturnType<typeof newSim>, min: number) => { for (let i = 0; i < min * 4 && !s.result; i++) tick(s, 0.25); };

describe('a lone figure out at night', () => {
  it('the only one a hunter sees at night: half sure at once, and they follow you', () => {
    const { s, h } = setup();
    expect(aloneAtNight(s, h)).toBe(true);
    tick(s, 0.25);
    expect(h.suspicion).toBeGreaterThanOrEqual(LONE.floor);
    expect(h.tail?.night).toBe(true);
    expect(h.mode).toBe('investigate');
    expect(h.lead).toBe('a lone figure out at night');
    // The player is told why, and the hunter says something.
    expect(s.toasts.some((t) => t.text?.includes('Nobody else is out'))).toBe(true);
    expect(s.toasts.some((t) => t.who?.id === h.id && (t.say ?? '').length > 0)).toBe(true);
  });
  it('by day, or with someone else in their sight, nothing happens', () => {
    const day = setup(12);
    expect(aloneAtNight(day.s, day.h)).toBe(false);
    tick(day.s, 0.25);
    expect(day.h.tail).toBeUndefined();
    const company = setup(23, LONE_NIGHT.crowd);
    expect(aloneAtNight(company.s, company.h)).toBe(false);
    tick(company.s, 0.25);
    expect(company.h.tail).toBeUndefined();
  });
  it("stay calm and they let you go, and don't follow you again for a while", () => {
    const { s, h } = setup();
    let chased = false;
    for (let i = 0; i < (TAIL.clear + 1) * 4; i++) { tick(s, 0.25); chased ||= h.mode === 'chase'; }
    expect(chased).toBe(false);
    expect(h.tail).toBeUndefined();
    expect(h.nightTailAfter).toBeGreaterThan(s.t + LONE_NIGHT.cooldown - TAIL.clear);
    // Still alone in their sight a minute later: no new tail (lingering by a hunter still raises suspicion the usual way).
    run(s, 1);
    expect(h.tail).toBeUndefined();
    expect(s.result).toBeFalsy();
  });
  it('the first follow of the night explains itself, later ones only talk', () => {
    const { s, h } = setup();
    tick(s, 0.25);
    const said = () => s.toasts.filter((t) => t.text?.includes('Nobody else is out')).length;
    expect(said()).toBe(1);
    h.tail = undefined; h.mode = 'patrol'; h.nightTailAfter = 0;
    tick(s, 0.25);
    expect(s.hunters[0].tail?.night).toBe(true);
    expect(said()).toBe(1);
  });
  it('break into a sprint while followed and the chase is on', () => {
    const { s, h, r } = setup();
    tick(s, 0.25);
    expect(h.tail).toBeDefined();
    r.sprint = true;
    tick(s, 0.25);
    expect(h.mode).toBe('chase');
  });
});
