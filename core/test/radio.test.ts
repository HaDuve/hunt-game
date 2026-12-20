// Decision 95: hunters radio sightings, sometimes form a mob from next door, then split up again.
import { describe, expect, it } from 'vitest';
import { CITY } from '../src/city';
import { MOB, huntersHere, newSim, radioCall, tick } from '../src/sim';

const count = (s: ReturnType<typeof newSim>) => CITY.map((c) => s.hunters.filter((h) => h.district === c.id).length);

describe('hunters talk', () => {
  it('a sighting sends the other hunters here to different sides of you', () => {
    const s = newSim(5);
    const [spotter, ...rest] = huntersHere(s);
    radioCall(s, spotter);
    expect(rest.every((h) => h.mode === 'investigate' && h.lead === 'a radio call')).toBe(true);
    const targets = new Set(rest.map((h) => `${h.target!.x},${h.target!.y}`));
    expect(targets.size).toBe(rest.length);
  });

  it('a mob comes over from next door, then splits up so every district is watched again', () => {
    const s = newSim(7);
    const chance = MOB.chance;
    MOB.chance = 1;
    try {
      const before = count(s)[s.d];
      radioCall(s, huntersHere(s)[0]);
      expect(s.mob?.members.length).toBeGreaterThan(0);
      for (let i = 0; i < (MOB.delay + 1) * 4; i++) tick(s, 0.25);
      if (!s.result) expect(count(s)[s.d]).toBeGreaterThan(before);
      // Lie low: no chase, past the mob's time.
      s.chase = null;
      for (const h of s.hunters) { h.mode = 'patrol'; h.target = null; }
      s.t = s.mob!.until + 1; s.result = null;
      s.runner.pos = { ...s.runner.pos };
      tick(s, 0.25);
      const n = count(s);
      expect(s.mob).toBeNull();
      expect(Math.max(...n) - Math.min(...n)).toBeLessThan(2);
    } finally { MOB.chance = chance; }
  });
});
