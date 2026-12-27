import { afterAll, describe, expect, it } from 'vitest';
import { markOf, stepsOf, thingPos, type Thing } from './flow';
import { HAIL_AGAIN, hail, newSim, tick, type SimState } from './sim';
import { guestsOf } from './guests';
import { guestCatch, guestLine, passerLine } from './brushoff';
import { CITY, STARTER, buildCity } from './city';
import type { Walker } from './transit';

/** A run on a busy morning, with somebody crossing the district. */
function withPasser(seed = 3): { s: SimState; w: Walker; x: Thing } {
  const s = newSim(seed);
  s.t = Math.floor(s.t / 1440) * 1440 + 11 * 60;
  s.hunters = []; s.traffic = undefined;
  let w: Walker | undefined;
  for (let i = 0; i < 400 && !w; i++) { tick(s, 0.5); w = s.walkers?.find((q) => q.kind === 'npc' && q.path.length > 20); }
  return { s, w: w!, x: { kind: 'walker', id: w!.id } };
}

describe('chatting with passers-by', () => {
  it('offers a chat, and they brush you off without stopping', () => {
    const { s, w, x } = withPasser(), at = { ...w.pos };
    expect(markOf(s, x)?.step).toMatchObject({ id: 'hail', icon: 'chat', action: null });
    expect(thingPos(s, x)).toEqual(w.pos);
    expect(hail(s, { kind: 'walker', id: w.id })).toBe(true);
    expect(s.toasts.at(-1)).toMatchObject({ text: '', who: { kind: 'walker', id: w.id } });
    expect(s.toasts.at(-1)!.say).toBeTruthy();
    expect(s.talk).toBeNull();
    for (let i = 0; i < 20; i++) tick(s, 0.5);
    expect(w.pos).not.toEqual(at);
  });
  it('leaves them alone for a while, then gets a shorter answer', () => {
    const { s, w, x } = withPasser();
    hail(s, { kind: 'walker', id: w.id });
    expect(stepsOf(s, x)).toEqual([]);
    expect(hail(s, { kind: 'walker', id: w.id })).toBe(false);
    s.t += HAIL_AGAIN;
    expect(hail(s, { kind: 'walker', id: w.id })).toBe(true);
    expect(s.toasts.at(-1)!.say).toBe('Still no.');
  });
  it('rolls no dice and pays nothing, and hunters walking off are not for chatting', () => {
    const { s, w } = withPasser(), rng = s.rng, xp = JSON.stringify(s.rpg);
    hail(s, { kind: 'walker', id: w.id });
    expect(s.rng).toBe(rng); expect(JSON.stringify(s.rpg)).toBe(xp);
    w.kind = 'hunter'; w.askedAt = undefined;
    expect(markOf(s, { kind: 'walker', id: w.id })).toBeNull();
    expect(hail(s, { kind: 'walker', id: w.id })).toBe(false);
  });
});

describe('chatting with the guests of a room', () => {
  afterAll(() => buildCity(STARTER));
  it('they answer from inside their room only, once, and roll no dice', () => {
    const s = newSim(3); s.t = 1440 + 13 * 60; s.hunters = [];
    const d = CITY.findIndex((c) => guestsOf(c.grid, 13).length > 0); s.d = d; s.npcs = s.people[d];
    const q = guestsOf(CITY[d].grid, 13)[0], x: Thing = { kind: 'guest', id: q.id }, rng = s.rng;
    s.runner.pos = { x: 2, y: 2 };
    expect(markOf(s, x)).toBeNull(); expect(hail(s, { kind: 'guest', id: q.id })).toBe(false);
    s.runner.pos = CITY[d].grid.nearestWalkable({ x: q.room.x * 8 + 4, y: q.room.y * 8 + 4 });
    expect(markOf(s, x)?.step).toMatchObject({ id: 'hail', loss: guestCatch(q) });
    expect(hail(s, { kind: 'guest', id: q.id })).toBe(true);
    expect(s.toasts.at(-1)).toMatchObject({ say: guestLine(q, false), who: x });
    expect(markOf(s, x)).toBeNull(); expect(s.rng).toBe(rng); expect(s.talk).toBeNull();
  });
  it('people who sit together never say the same, and keep their place as the room empties', () => {
    for (const keys of [['oldtown', 'downtown', 'harbor', 'riverside'], ['market', 'campus', 'station', 'yards'], ['suburbs', 'strip', 'civic', 'underpass']] as const) {
      buildCity([...keys]);
      for (const D of CITY) for (const h of [9, 13, 20, 23]) {
        const rooms = new Map<string, string[]>();
        for (const q of guestsOf(D.grid, h)) { const k = `${q.room.x},${q.room.y}`; rooms.set(k, [...(rooms.get(k) ?? []), guestLine(q, false)]); }
        for (const l of rooms.values()) if (l.length <= 4) expect(new Set(l).size).toBe(l.length);
      }
    }
  });
  it('a passer-by tells the truth about where they go and when', () => {
    const say = (w: Partial<Walker>, to: string | null, h: number) => [0, 1, 2, 3].map((id) => passerLine({ id, look: 'worker', ...w } as Walker, to, h));
    expect(say({}, 'Harbor', 8)).toEqual(expect.arrayContaining(['They’re waiting for me in Harbor.', 'I’m late for work.']));
    expect(say({ metro: true }, null, 12)).toEqual(expect.arrayContaining(['My train leaves in two minutes.', 'I have twenty minutes for lunch.']));
    expect(new Set(say({}, 'Harbor', 23))).toEqual(new Set(['I don’t talk to strangers at night.']));
  });
});
