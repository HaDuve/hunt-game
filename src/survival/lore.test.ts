import { describe, expect, it } from 'vitest';
import { CONTACT_LORE, contactHistory, contactLore } from './lore';

describe('contact lore cards', () => {
  it('gives every role a hook, lore and a line on when to find them; the same person always gets the same lore', () => {
    for (const role of ['worker', 'cleaner', 'visitor', 'local'] as const) {
      const l = contactLore({ name: 'Ada Lind', role });
      expect(l.hook).toBe(CONTACT_LORE[role].hook);
      expect(CONTACT_LORE[role].lore).toContain(l.lore);
      expect(l.use.length).toBeGreaterThan(10);
      expect(contactLore({ name: 'Ada Lind', role })).toEqual(l);
    }
    // Cleaners never drive (sim: no lift verb for a cleaner); everyone else does.
    expect(CONTACT_LORE.cleaner.use).toContain('no lifts');
    for (const role of ['worker', 'visitor', 'local'] as const) expect(CONTACT_LORE[role].use).toContain('lifts until 23:00');
  });
  it('tells how they helped from the save, and never invents favours', () => {
    expect(contactHistory({ since: 3 })).toBe("On your side since run 3. Favours from before then weren't written down.");
    expect(contactHistory({ since: 2, help: { runs: 1 } })).toBe('On your side since run 2. No favours yet: ask for one.');
    expect(contactHistory({ since: 1, help: { runs: 1, food: 1 } })).toBe('On your side since run 1. 1 meal.');
    expect(contactHistory({ since: 1, help: { runs: 3, tips: 2, water: 1, couch: 2, lift: 1 } }))
      .toBe('On your side since run 1, in 3 runs. 2 shard rumours, 1 bottle of water, 2 nights on their couch and 1 lift.');
  });
});
