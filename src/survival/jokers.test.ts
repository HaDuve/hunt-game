// The owner's QA-round hacks (jokers.ts): the table is whole, drafts lean on rarity and Luck, and each new one does what its card says.
import { describe, expect, it } from 'vitest';
import { ALL_JOKERS, JOKERS, JOKER_DEFS, JOKER_FX, JOKER_GROUPS, START_JOKERS, activeBuffs, buffOn, drawJokers, type Joker } from './jokers';
import { queue, breathMax, dayOf, hearsRadio, huntersHere, newSim, noticeRange, outfitKnown, pickJoker, queueUpload, runUpload, skipDraft, tick, UPLOAD_SEC, useJoker } from './sim';
import { luck } from './rpg';
import { glyphOf } from './icons';
import { CITY } from './city';
import { dist } from './world';

const calm = (s: ReturnType<typeof newSim>) => { s.hunters = []; s.wanted = 0; };
const play = (s: ReturnType<typeof newSim>, j: Joker) => { s.jokers = [j]; useJoker(s, 0); };
const seq = (xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };

describe('the hack table', () => {
  it('has every group covered by at least 3 hacks, an icon that is drawn, a name, short line and text', () => {
    for (const g of Object.keys(JOKER_GROUPS)) expect(JOKERS.filter((j) => JOKER_DEFS[j].group === g).length).toBeGreaterThanOrEqual(3);
    for (const j of ALL_JOKERS) {
      const d = JOKER_DEFS[j];
      expect(glyphOf(d.icon), j).not.toBeNull();
      expect(d.name.length).toBeGreaterThan(2);
      expect(d.short.length).toBeLessThanOrEqual(24);
      expect(d.text.length).toBeGreaterThan(10);
    }
    expect(JOKERS).not.toContain('safehouse');
    expect(new Set(ALL_JOKERS.map((j) => JOKER_DEFS[j].name)).size).toBe(ALL_JOKERS.length);
    // The opening hand stays the first six: a fresh run opens as it always has.
    for (let seed = 1; seed < 30; seed++) expect(START_JOKERS).toContain(newSim(seed).jokers[0]);
  });
  it('drafts three different hacks, rarer ones less often, and Luck lifts the rare ones', () => {
    expect(new Set(drawJokers(JOKERS, 3, 1, Math.random)).size).toBe(3);
    const share = (k: number) => {
      let x = 7, rare = 0;
      const rand = () => ((x = (x * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 4000; i++) if (JOKER_DEFS[drawJokers(JOKERS, 1, k, rand)[0]].rarity >= 2) rare++;
      return rare / 4000;
    };
    expect(share(1)).toBeLessThan(0.15);
    expect(share(Math.pow(1.25, 5))).toBeGreaterThan(share(1) * 1.25) /* by the weights it is 1.39 times as often */;
    expect(drawJokers(['rations', 'implant'], 2, 1, seq([0]))).toEqual(['rations', 'implant']);
  });
});

describe('a shard\'s draft', () => {
  it('always offers one chase hack among three different ones', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = newSim(seed); calm(s);
      const c = s.clues[0];
      s.d = c.d; s.npcs = s.people[c.d]; s.jokers = [];
      s.runner.pos = CITY[c.d].grid.nearestWalkable(c.at);
      queue(s, { kind: 'spot', at: c.at, spot: 'clue', verb: 'pickup' });
      for (let i = 0; i < 90 && !s.draft; i++) tick(s, 0.25);
      expect(s.draft?.length).toBe(3);
      expect(new Set(s.draft).size).toBe(3);
      expect(s.draft!.some((j) => JOKER_DEFS[j].group === 'chase')).toBe(true);
    }
  });
});

describe('a full deck (decision 215)', () => {
  const full = () => { const s = newSim(3); s.jokers = ['smoke', 'scan', 'decoy']; s.draft = ['coffee', 'mask', 'reveal']; return s; };
  it('still gets a shard\'s draft', () => {
    const s = newSim(3); calm(s);
    const c = s.clues[0];
    s.d = c.d; s.npcs = s.people[c.d]; s.jokers = ['smoke', 'scan', 'decoy'];
    s.runner.pos = CITY[c.d].grid.nearestWalkable(c.at);
    queue(s, { kind: 'spot', at: c.at, spot: 'clue', verb: 'pickup' });
    for (let i = 0; i < 90 && !s.draft; i++) tick(s, 0.25);
    expect(s.draft?.length).toBe(3);
    expect(s.jokers).toEqual(['smoke', 'scan', 'decoy']);
  });
  it('the new hack takes the place of the one you drop', () => {
    const s = full();
    pickJoker(s, 'mask', 1);
    expect(s.jokers).toEqual(['smoke', 'mask', 'decoy']);
    expect(s.draft).toBeNull();
  });
  it('without a hack to drop, nothing changes and the offer stands', () => {
    const s = full();
    pickJoker(s, 'mask'); pickJoker(s, 'mask', 7);
    expect(s.jokers).toEqual(['smoke', 'scan', 'decoy']);
    expect(s.draft).toHaveLength(3);
  });
  it('skipping drops the offer and keeps the deck', () => {
    const s = full();
    skipDraft(s);
    expect(s.jokers).toEqual(['smoke', 'scan', 'decoy']);
    expect(s.draft).toBeNull();
  });
});

describe('the hacks in play', () => {
  it('scanner.exe lets you hear the radio for 4 h; so do tapped radios; otherwise you hear nothing', () => {
    const s = newSim(3); calm(s);
    expect(hearsRadio(s)).toBe(false);
    play(s, 'scanner');
    expect(hearsRadio(s)).toBe(true);
    expect(activeBuffs(s)[0]).toEqual({ j: 'scanner', left: 240 });
    s.t += 241;
    expect(hearsRadio(s)).toBe(false);
    play(s, 'reveal');
    expect(hearsRadio(s)).toBe(true);
  });
  it('flash.exe blinds and drops the chase of hunters close by, not far ones', () => {
    const s = newSim(4); calm(s);
    const g = CITY[s.d].grid, base = newSim(4).hunters[0];
    const near = { ...base, id: 0, district: s.d, mode: 'chase' as const, pos: g.nearestWalkable({ x: s.runner.pos.x + 6, y: s.runner.pos.y }), blindUntil: 0 };
    const far = { ...base, id: 1, district: s.d, mode: 'chase' as const, pos: g.nearestWalkable({ x: s.runner.pos.x + 60, y: s.runner.pos.y }), blindUntil: 0 };
    s.hunters = [near, far];
    play(s, 'flashbang');
    expect(dist(near.pos, s.runner.pos)).toBeLessThanOrEqual(JOKER_FX.flashbang.range);
    expect(near.mode).toBe('investigate'); expect(near.blindUntil).toBeGreaterThan(s.t);
    expect(far.mode).toBe('chase');
  });
  it('supplies: ration.exe fills food and water, wake.exe holds energy, stash.exe pays a rare find', () => {
    const s = newSim(5); calm(s);
    s.runner.needs = { thirst: 10, hunger: 10, energy: 10 };
    play(s, 'rations');
    expect(s.runner.needs.thirst).toBe(100); expect(s.runner.needs.hunger).toBe(100);
    play(s, 'pills');
    for (let i = 0; i < 400; i++) tick(s, 0.25);
    expect(s.runner.needs.energy).toBe(100);
    const before = s.rpg!.stats.loot.slice();
    play(s, 'stash');
    expect(s.rpg!.stats.loot.slice(1).reduce((a, b) => a + b, 0)).toBe(before.slice(1).reduce((a, b) => a + b, 0) + 1);
  });
  it('social: gift.exe warms locals near you and clears their grudges; presspass.exe stops calls', () => {
    const s = newSim(6); calm(s);
    const n = s.npcs.find(Boolean)!;
    n.pos = { ...s.runner.pos }; n.affinity = 0; n.snubUntil = s.t + 100; n.suspiciousUntil = s.t + 100;
    play(s, 'gift');
    expect(n.affinity).toBe(1); expect(n.snubUntil).toBe(0); expect(n.suspiciousUntil).toBe(0);
    s.callWarn = { npc: n.id, d: s.d, until: s.t + 5 };
    play(s, 'badge');
    expect(s.callWarn).toBeNull();
    expect(buffOn(s, 'badge')).toBe(true);
  });
  it('hiding: recolor.exe makes your outfit unknown, facejam.exe shrinks how far they notice you, coldtrail.exe drops the stars', () => {
    const s = newSim(7); calm(s);
    s.runner.look = 'local'; s.knownLook = 'local';
    expect(outfitKnown(s)).toBe(true);
    play(s, 'jacket');
    expect(outfitKnown(s)).toBe(false);
    const r0 = noticeRange(s);
    play(s, 'mask');
    expect(noticeRange(s)).toBeCloseTo(r0 * JOKER_FX.mask.notice, 5);
    s.wanted = 3;
    play(s, 'coldtrail');
    expect(s.wanted).toBe(0);
  });
  it('parkour: stride.exe adds breath, dronejam.exe keeps roof heat at zero', () => {
    const s = newSim(8); calm(s);
    const b0 = breathMax(s);
    play(s, 'springs');
    expect(breathMax(s)).toBeCloseTo(b0 * JOKER_FX.springs.breath, 5);
    play(s, 'dronejam');
    s.runner.z = 1;
    for (let i = 0; i < 40; i++) tick(s, 0.25);
    expect(s.roof?.time ?? 0).toBe(0);
  });
  it('level-ups: datadump.exe pays XP, focus.exe doubles it, rng.exe adds Luck, proto.exe banks an epic+ pick', () => {
    const s = newSim(9); calm(s);
    const e0 = s.rpg!.earned;
    play(s, 'datatape');
    expect(s.rpg!.earned).toBeGreaterThan(e0);
    const l0 = luck(s);
    play(s, 'coin');
    expect(luck(s)).toBe(l0 + JOKER_FX.coin.luck);
    const p0 = s.rpg!.picks;
    play(s, 'implant');
    expect(s.rpg!.picks).toBe(p0 + 1); expect(s.rpg!.boost).toBeGreaterThanOrEqual(1);
    expect(dayOf(s.t)).toBe(1);
  });
  it('no hunter left on the street ever sees the hack play out on someone else\'s district', () => {
    const s = newSim(10);
    play(s, 'coldtrail');
    expect(huntersHere(s).every((h) => h.suspicion === 0)).toBe(true);
  });
});

describe('a hack that would do nothing (hacking audit, 2)', () => {
  const kept = (j: Joker, set: (s: ReturnType<typeof newSim>) => void) => { const s = newSim(3); calm(s); s.runner.look = 'worker'; set(s); play(s, j); return s.jokers.includes(j) && !s.jokerReady?.[j] && !buffOn(s, j); };
  const far = (s: ReturnType<typeof newSim>) => s.npcs.forEach((n) => { n.pos = { x: s.runner.pos.x + 500, y: s.runner.pos.y }; });
  it('stays on your deck, ready, with the reason said', () => {
    expect(kept('flashbang', () => {})).toBe(true);
    expect(kept('gift', far)).toBe(true);
    for (const j of ['jacket', 'mask'] as Joker[]) {
      expect(kept(j, (s) => { s.runner.look = 'hacker'; })).toBe(true);
      expect(kept(j, () => {})).toBe(false);
    }
  });
  it('one local alone is told apart from a crowd', () => {
    const s = newSim(3); calm(s); far(s); s.npcs[0].pos = { ...s.runner.pos }; play(s, 'gift');
    expect(s.toasts.some((x) => x.text.includes('the one phone near you'))).toBe(true);
  });
});

describe('the upload queue (decision 270)', () => {
  const calm = (...jokers: Joker[]) => { const s = newSim(3); s.runner.look = 'worker'; s.hunters = []; s.npcs = []; s.jokers = jokers; return s; };
  it('runs hacks in order, UPLOAD_SEC each', () => {
    const s = calm('pills', 'coin');
    queueUpload(s, ['coin', 'pills']);
    expect(runUpload(s, UPLOAD_SEC - 0.1)).toBeNull();
    expect(runUpload(s, 0.2)).toBe('coin');
    expect(s.upload).toEqual({ queue: ['pills'], left: UPLOAD_SEC });
    expect(runUpload(s, UPLOAD_SEC)).toBe('pills');
    expect(s.upload).toBeUndefined();
    expect(s.jokers).toEqual([]);
  });
  it('a hack that has no use is skipped at once, one that needs somebody near only when it lands; both stay on the deck', () => {
    const s = calm('mask', 'flashbang');
    s.runner.look = 'hacker';
    queueUpload(s, ['mask', 'flashbang']);
    runUpload(s, 0.1); expect(s.upload).toEqual({ queue: ['flashbang'], left: UPLOAD_SEC });
    runUpload(s, 1); expect(s.upload!.left).toBe(UPLOAD_SEC - 1);
    expect(runUpload(s, UPLOAD_SEC)).toBeNull();
    expect(s.upload).toBeUndefined();
    expect(s.jokers).toEqual(['mask', 'flashbang']);
  });
  it('waits while you are stunned, and skips a hack that left the deck', () => {
    const s = calm('pills', 'coin');
    queueUpload(s, ['pills', 'coin']);
    s.runner.stun = 5 as never;
    runUpload(s, 3); expect(s.upload!.left).toBe(UPLOAD_SEC);
    s.runner.stun = 0 as never;
    s.jokers = ['coin'];
    runUpload(s, 1); expect(s.upload).toEqual({ queue: ['coin'], left: UPLOAD_SEC });
  });
});
