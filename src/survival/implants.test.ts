// The bigger implant pool (owner QA, Dec 2026): more stat implants, and one-of-a-kind rare, epic and legendary implants
// that each bend a rule of the game. The offer deals them only at their tier, and each does what its card says.
import { describe, expect, it } from 'vitest';
import { IMPLANT_FX, RARITY, SKILLS, STAT_KEYS, UNIQUE_KEYS, UNIQUE_CHANCE, gainXp, isUnique, offerText, pickSkill, skillOffer, type Rarity, type SkillKey } from './rpg';
import { breathMax, camoOn, handSize, hearsRadio, lethalFor, loot, newSim, noticeRange, offGridAt, outfitKnown, revealing, tick, useJoker, type SimState } from './sim';
import { glyphOf } from './icons';

const run = (s: SimState, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
const give = (s: SimState, ...ks: SkillKey[]) => { for (const k of ks) s.rpg!.skills[k] = SKILLS[k].cap; };
const disguised = (s: SimState) => { s.runner.look = 'local'; s.runner.oocUntil = 0; };
const calm = (s: SimState) => { s.hunters = []; s.wanted = 0; };

describe('the implant table', () => {
  it('has many more implants: every one named, with text that reads, and one-of-a-kind ones at every tier above common', () => {
    expect(STAT_KEYS.length).toBeGreaterThanOrEqual(23);
    for (const t of [1, 2, 3] as const) expect(UNIQUE_KEYS.filter((k) => SKILLS[k].tier === t).length, RARITY[t].name).toBeGreaterThanOrEqual(7);
    const names = new Set<string>();
    for (const k of [...STAT_KEYS, ...UNIQUE_KEYS]) {
      const d = SKILLS[k];
      expect(d.name.length, k).toBeGreaterThan(3);
      names.add(d.name);
      const text = d.text(d.cap);
      expect(text.length, k).toBeGreaterThan(5);
      expect(text, k).not.toMatch(/undefined|NaN/);
    }
    expect(names.size).toBe(STAT_KEYS.length + UNIQUE_KEYS.length);
    // Most new icons are drawn; the rest fall back to their emoji like the first fourteen did.
    expect(UNIQUE_KEYS.filter((k) => glyphOf(SKILLS[k].icon)).length).toBeGreaterThanOrEqual(12);
  });
  it('rarer stat picks count for much more than a common one', () => {
    expect(RARITY.map((r) => r.mult)).toEqual([1, 2, 3, 5]);
    expect(UNIQUE_CHANCE[3]).toBe(1);
  });
});

describe('the offer', () => {
  it('deals one-of-a-kind implants only at their tier, never one you hold, never twice in a hand', () => {
    const s = newSim(21); calm(s);
    let uniques = 0;
    for (let i = 0; i < 400; i++) {
      s.rpg!.picks = 1; s.rpg!.offer = null;
      const o = skillOffer(s)!;
      expect(new Set(o.map((c) => c.key)).size).toBe(o.length);
      for (const c of o) {
        if (isUnique(c.key)) { uniques++; expect(c.rarity).toBe(SKILLS[c.key].tier); expect(s.rpg!.skills[c.key]).toBeFalsy(); }
      }
      // Every 20 hands, install the one-of-a-kind ones on offer: they must not show again.
      if (i % 20 === 19) for (const c of o) if (isUnique(c.key)) s.rpg!.skills[c.key] = 1;
    }
    // About one card in eight is one of a kind before Luck (rare 20% × 0.5, epic 3.2% × 0.8, legendary 0.8%).
    expect(uniques).toBeGreaterThan(120);
  });
  it('hacks that never burn: no implant against burning is dealt (owner QA, Dec 2026)', () => {
    const dealt = (perks: SimState['perks'], ...held: SkillKey[]) => {
      const s = newSim(22); calm(s); s.perks = perks; give(s, ...held);
      const seen = new Set<SkillKey>();
      for (let i = 0; i < 1500; i++) {
        s.rpg!.picks = 1; s.rpg!.offer = null;
        const o = skillOffer(s)!;
        expect(o.length).toBe(3);
        for (const c of o) seen.add(c.key);
      }
      return (['mirror', 'compiler'] as const).filter((k) => seen.has(k));
    };
    expect(dealt([])).toEqual(['mirror', 'compiler']);
    expect(dealt(['burner'])).toEqual([]);
    expect(dealt([], 'compiler')).toEqual([]);
  });
  it('epic and legendary cards are rare on a level-up, and never two in one offer', () => {
    const share = (lk: number) => {
      const s = newSim(24); calm(s); s.rpg!.skills.luck = lk;
      let hit = 0;
      for (let i = 0; i < 3000; i++) {
        s.rpg!.picks = 1; s.rpg!.offer = null;
        const top = skillOffer(s)!.filter((c) => c.rarity >= 2).length;
        expect(top).toBeLessThanOrEqual(1);
        if (top) hit++;
      }
      return hit / 3000;
    };
    // Before Luck about one offer in nine (was one in four and a half); Luck 5 at most about one in four (was 2 in 5).
    expect(share(0)).toBeGreaterThan(0.07); expect(share(0)).toBeLessThan(0.15);
    expect(share(5)).toBeLessThan(0.27);
  });
  it('a prototype boost (legendary loot, proto.exe) deals epic or better, and those are mostly one of a kind', () => {
    const s = newSim(22); calm(s);
    let unique = 0, n = 0;
    for (let i = 0; i < 60; i++) {
      s.rpg!.skills = {}; s.rpg!.picks = 1; s.rpg!.boost = 1; s.rpg!.offer = null;
      for (const c of skillOffer(s)!) { n++; expect(c.rarity).toBeGreaterThanOrEqual(2); if (isUnique(c.key)) unique++; }
    }
    expect(unique / n).toBeGreaterThan(0.7);
  });
  it('a one-of-a-kind pick is held whole; its card says what it does', () => {
    const s = newSim(23); calm(s);
    s.rpg!.picks = 1; s.rpg!.offer = [{ key: 'nullsig', rarity: 3 }, { key: 'face', rarity: 3 }, { key: 'lungs', rarity: 0 }];
    expect(offerText(s, s.rpg!.offer[0])).toBe('No ping ever finds you again');
    expect(offerText(s, s.rpg!.offer[1])).toContain('30%'); // a legendary stat pick maxes it at once
    pickSkill(s, 0);
    expect(s.rpg!.skills.nullsig).toBe(1);
  });
});

describe('legendary implants: another game', () => {
  it('🔋 null signal: no ping finds you', () => {
    const s = newSim(31); calm(s);
    expect(offGridAt(s, s.t + 600)).toBe(false);
    give(s, 'nullsig');
    expect(offGridAt(s, s.t + 6000)).toBe(true);
  });
  it('🦅 god\'s eye: every hunter shows, and you hear the radio', () => {
    const s = newSim(32);
    expect(revealing(s)).toBe(false);
    give(s, 'godeye');
    expect(revealing(s)).toBe(true);
    expect(hearsRadio(s)).toBe(true);
  });
  it('👁 phantom skin: disguised, noticed from 60% less far', () => {
    const s = newSim(33); calm(s); disguised(s);
    const base = noticeRange(s);
    give(s, 'phantom');
    expect(noticeRange(s)).toBeCloseTo(base * (1 - IMPLANT_FX.phantom.notice));
  });
  it('🔥 overclocked heart: faster, and sprinting costs no breath', () => {
    const s = newSim(34); calm(s);
    give(s, 'overclock');
    s.runner.sprint = true; s.runner.breath = breathMax(s);
    s.runner.path = [{ x: s.runner.pos.x + 30, y: s.runner.pos.y }];
    tick(s, 1);
    expect(s.runner.breath).toBe(breathMax(s));
  });
  it('☠ Lazarus loop: the first grab doesn\'t take, the second does', () => {
    const s = newSim(6);
    give(s, 'lazarus');
    s.hunters[0].pos = { x: s.runner.pos.x + 2, y: s.runner.pos.y };
    run(s, 1);
    expect(s.result).toBeNull();
    expect(s.hunters[0].blindUntil).toBeGreaterThan(s.t + 5);
    expect(s.wanted).toBe(0);
    s.hunters[0].blindUntil = 0; s.hunters[0].reelUntil = 0; s.hunters[0].pos = { x: s.runner.pos.x + 1, y: s.runner.pos.y };
    run(s, 2);
    expect(s.result?.kind).toBe('caught');
  });
  it('🪙 Midas protocol: double XP, and every find is rare or better', () => {
    const a = newSim(35), b = newSim(35); calm(a); calm(b);
    give(b, 'midas');
    expect(gainXp(b, 10)).toBe(gainXp(a, 10) * IMPLANT_FX.midas.xp);
    for (let i = 0; i < 40; i++) expect(loot(b)).toBeGreaterThanOrEqual(1);
  });
});

describe('epic implants: their rules, broken', () => {
  it('💥 grip breaker: once a day a grab fails', () => {
    const s = newSim(6);
    give(s, 'breaker');
    s.hunters[0].pos = { x: s.runner.pos.x + 2, y: s.runner.pos.y };
    run(s, 1);
    expect(s.result).toBeNull();
    s.hunters[0].blindUntil = 0; s.hunters[0].reelUntil = 0; s.hunters[0].pos = { x: s.runner.pos.x + 1, y: s.runner.pos.y };
    run(s, 2);
    expect(s.result?.kind).toBe('caught');
  });
  it('🫣 optic camo: still and disguised, nobody can pick you out', () => {
    const s = newSim(36); calm(s); disguised(s);
    give(s, 'camo');
    s.runner.path = []; s.runner.queue = [];
    run(s, 2);
    expect(camoOn(s)).toBe(true);
    expect(noticeRange(s)).toBe(0);
  });
  it('🫣 optic camo: a second ping on the same spot ends it there, a fooled one or one further off does not', () => {
    const start = () => { const s = newSim(36); calm(s); disguised(s); give(s, 'camo'); s.runner.path = []; s.runner.queue = []; s.speed = { day: 1, calls: 9, ready: 1e9, plan: null, hunt: null, judged: {} }; return s; };
    const ping = (s: SimState, decoy = false) => { s.ping.next = s.t; if (decoy) s.ping.decoy = { d: s.d, at: { ...s.runner.pos } }; run(s, 1); };
    const s = start(), told = () => s.toasts.some((x) => /Two pings on one spot/.test(x.text));
    run(s, 2); ping(s);
    expect([camoOn(s), told()]).toEqual([true, false]);
    ping(s, true);
    expect(camoOn(s)).toBe(true);
    // A few steps aside is still the same spot.
    const at = { ...s.runner.pos };
    s.runner.pos = { x: at.x + IMPLANT_FX.camo.spot - 1, y: at.y };
    ping(s);
    expect([camoOn(s), told()]).toEqual([false, true]);
    expect(noticeRange(s)).toBeGreaterThan(0);
    // Away from there it works again, and the next ping counts from one.
    s.runner.pos = { x: at.x + IMPLANT_FX.camo.spot + 5, y: at.y };
    expect(camoOn(s)).toBe(true);
    ping(s);
    expect(camoOn(s)).toBe(true);
  });
  it('🫣 optic camo: pinged twice, standing still at night no longer saves you', () => {
    let first = 0, second = 0;
    for (const seed of [1, 2, 3, 4]) for (const n of [0, 1]) {
      const s = newSim(seed), at = { ...s.runner.pos };
      s.t = Math.floor(s.t / 1440) * 1440 + 21 * 60;
      s.runner.look = 'visitor'; s.knownLook = null; s.runner.needs = { hunger: 100, thirst: 100, energy: 90 };
      s.speed = { day: 1, calls: 9, ready: 1e9, plan: null, hunt: null, judged: {} };
      give(s, 'camo'); s.stillSince = s.t - 5;
      s.ping.trail = [{ d: s.d, at, r: 14, t: 0 }]; s.ping.next = s.t;
      if (n) s.ping.hit = { d: s.d, at, n };
      for (let i = 0; i < 4 * 120 && !s.spotted; i++) { s.runner.path = []; tick(s, 0.25); }
      if (s.spotted) { if (n) second++; else first++; }
    }
    expect(first).toBe(0);
    expect(second).toBeGreaterThan(0);
  });
  it('🧥 chameleon weave: they never hold your outfit', () => {
    const s = newSim(37); disguised(s);
    s.knownLook = s.runner.look;
    expect(outfitKnown(s)).toBe(true);
    give(s, 'chameleon');
    expect(outfitKnown(s)).toBe(false);
  });
  it('💠 self-compiling deck: a hack you run stays on your deck', () => {
    const s = newSim(38); calm(s);
    give(s, 'compiler');
    s.perks = []; s.jokers = ['rations'];
    useJoker(s, 0);
    expect(s.jokers).toEqual(['rations']);
  });
  it('🎭 ghost echo: every other ping hits an echo far from you', () => {
    const s = newSim(39); calm(s);
    give(s, 'echo');
    const hits: boolean[] = [];
    for (let i = 0; i < 4; i++) { s.ping.next = s.t + 0.25; run(s, 1); hits.push(s.log.some((e) => e.kind === 'ping' && e.text === 'Ping hit your decoy' && e.t >= s.t - 1)); }
    expect(hits.filter(Boolean).length).toBe(2);
  });
});

describe('rare implants and the new stat implants', () => {
  it('🧮 cortex RAM: one more hack slot; 🥫 synth-gut: thirst and hunger hold a floor; 🩸 stem-cell drip: longer on empty', () => {
    const s = newSim(41); calm(s); s.perks = [];
    const h = handSize(s), l = lethalFor(s, 'thirst');
    give(s, 'cortex', 'synthgut', 'grit');
    expect(handSize(s)).toBe(h + 1);
    s.runner.needs.thirst = 5;
    run(s, 1);
    expect(s.runner.needs.thirst).toBeGreaterThanOrEqual(IMPLANT_FX.synthgut.floor);
    expect(lethalFor(s, 'thirst')).toBe(l * 2);
  });
  it('🌑 shadow weave works at night only', () => {
    const s = newSim(42); calm(s); disguised(s);
    const day = noticeRange(s);
    give(s, 'shadow');
    expect(noticeRange(s)).toBeCloseTo(day);
    s.t += 14 * 60; // 22:00
    const night = noticeRange(s);
    delete s.rpg!.skills.shadow;
    expect(night).toBeCloseTo(noticeRange(s) * (1 - IMPLANT_FX.shadow.notice));
  });
  it('📻 police-band ear: the radio, always', () => {
    const s = newSim(43);
    expect(hearsRadio(s)).toBe(false);
    give(s, 'policeband');
    expect(hearsRadio(s)).toBe(true);
  });
  it('every rarity tier draws its own pool', () => {
    for (const t of [1, 2, 3] as Rarity[]) expect(new Set(UNIQUE_KEYS.filter((k) => SKILLS[k].tier === t).map((k) => SKILLS[k].tag)).size).toBeGreaterThanOrEqual(3);
  });
});
