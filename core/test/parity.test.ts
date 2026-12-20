import { describe, expect, it } from 'vitest';
import { playRun as corePlay } from '../src/bot';
import { KINDS as coreKinds } from '../src/city';
import { newMeta as coreMeta, planRun as corePlan } from '../src/meta';
import { playRun as oldPlay } from '../../src/survival/bot';
import { KINDS as oldKinds } from '../../src/survival/city';
import { newMeta as oldMeta, planRun as oldPlan } from '../../src/survival/meta';

// The port must play exactly like the shipped rules: same seeds, same bot, byte-identical outcomes.
const digest = (r: ReturnType<typeof corePlay>) => JSON.stringify([r.result, r.cause, r.day, r.minutes, r.loops, r.chaseMin, r.log]);

describe('core plays like src/survival', () => {
  it('matches the shipped sim on 12 bot runs (half with planned runs)', () => {
    const cm = { ...coreMeta(), unlocked: coreKinds.map((k) => k.key), slots: 3 };
    const om = { ...oldMeta(), unlocked: oldKinds.map((k) => k.key), slots: 3 };
    for (let i = 0; i < 12; i++) {
      const seed = 1000 + i * 7919;
      const a = corePlay(seed, undefined, undefined, undefined, i % 2 ? corePlan(cm, seed) : undefined);
      const b = oldPlay(seed, undefined, undefined, undefined, i % 2 ? oldPlan(om, seed) : undefined);
      expect(digest(a), `seed ${seed}`).toBe(digest(b));
    }
  }, 120_000);
});
