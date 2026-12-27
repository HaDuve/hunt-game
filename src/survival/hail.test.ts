import { describe, expect, it } from 'vitest';
import { markOf, stepsOf, thingPos, type Thing } from './flow';
import { HAIL_AGAIN, hail, newSim, tick, type SimState } from './sim';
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
    expect(hail(s, w.id)).toBe(true);
    expect(s.toasts.at(-1)).toMatchObject({ text: '', who: { kind: 'walker', id: w.id } });
    expect(s.toasts.at(-1)!.say).toBeTruthy();
    expect(s.talk).toBeNull();
    for (let i = 0; i < 20; i++) tick(s, 0.5);
    expect(w.pos).not.toEqual(at);
  });
  it('leaves them alone for a while, then gets a shorter answer', () => {
    const { s, w, x } = withPasser();
    hail(s, w.id);
    expect(stepsOf(s, x)).toEqual([]);
    expect(hail(s, w.id)).toBe(false);
    s.t += HAIL_AGAIN;
    expect(hail(s, w.id)).toBe(true);
    expect(['You again? Still no.', 'I’m still walking.']).toContain(s.toasts.at(-1)!.say);
  });
  it('rolls no dice and pays nothing, and hunters walking off are not for chatting', () => {
    const { s, w } = withPasser(), rng = s.rng, xp = JSON.stringify(s.rpg);
    hail(s, w.id);
    expect(s.rng).toBe(rng); expect(JSON.stringify(s.rpg)).toBe(xp);
    w.kind = 'hunter'; w.askedAt = undefined;
    expect(markOf(s, { kind: 'walker', id: w.id })).toBeNull();
    expect(hail(s, w.id)).toBe(false);
  });
});
