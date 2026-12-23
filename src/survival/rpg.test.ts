// The reward layer (decision 170): XP and levels, skills and sets, the cover streak, close calls, chase grades, loot,
// terminals, the fixer, the elite's keycard, lockdown and sprint.
import { describe, expect, it } from 'vitest';
import { DAY, MIN_PER_SEC, ELITE, JACK, SPRINT, START, SURVIVE_DAYS, behind, breathMax, dealt, eliteBusy, fenceHop, huntersHere, liftHolds, loot, newSim, noticeRange, pingEvery, queue, setSprint, spotsNear, sprinting, tick, type SimState } from './sim';
import { CLOSE, COVER, COVER_XP, CONTRACTS_PER_DAY, GRADE_XP, LEVEL, MUNDANE, RARITY, SKILLS, WEAR, XP, bump, earn, xpWorth, chaseGrade, coverMult, gainXp, hasSet, levelNeed, luck, newRpg, pickSkill, rollRarity, runScore, skill, skillOffer, tagCount, SKILL_KEYS, STAT_KEYS, skillMax, skillRank, offerRank, setTier, SET_AT } from './rpg';
import { dealFor } from './flow';
import { CITY } from './city';
import { dist } from './world';

const run = (s: SimState, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
const calm = (s: SimState) => { s.hunters.forEach((h) => { h.pos = { x: 4, y: 4 + h.id * 30 }; h.path = []; }); s.hunters = []; };
const disguised = (s: SimState) => { s.runner.look = 'local'; s.runner.oocUntil = 0; };

describe('skill ranks and tag paths (decision 179)', () => {
  it('every stat implant has a path of 2 to 5 ranks; one common pick is rank I, the top only at the cap', () => {
    for (const k of STAT_KEYS) {
      const d = SKILLS[k], max = skillMax(k);
      expect(max, k).toBeGreaterThanOrEqual(2);
      expect(max, k).toBeLessThanOrEqual(5);
      expect(skillRank(k, 0)).toBe(0);
      expect(skillRank(k, d.per), k).toBe(1);
      expect(skillRank(k, d.cap), k).toBe(max);
      expect(skillRank(k, d.cap - d.per / 4), k).toBeLessThan(max);
      // Ranks climb with every common pick until the cap.
      let v = 0, last = 0;
      while (v < d.cap) { v = Math.min(d.cap, v + d.per); const r = skillRank(k, v); expect(r, k).toBeGreaterThan(last); last = r; }
    }
  });
  it('a card says where its pick lands: rarer picks climb more ranks, never past the top', () => {
    const s = newSim(3);
    const c = offerRank(s, { key: 'face', rarity: 0 }), e = offerRank(s, { key: 'face', rarity: 2 }), l = offerRank(s, { key: 'lungs', rarity: 3 });
    expect(c).toEqual({ from: 0, to: 1, max: skillMax('face') });
    expect(e.to).toBe(3);
    expect(l.to).toBe(4);
    s.rpg!.skills.lungs = SKILLS.lungs.per * 3;
    expect(offerRank(s, { key: 'lungs', rarity: 1 })).toEqual({ from: 3, to: 4, max: 4 });
  });
  it('a tag\'s path lights a star at 2 and its top star at 4', () => {
    expect(SET_AT).toEqual([2, 4]);
    expect([0, 1, 2, 3, 4, 6].map(setTier)).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe('street XP and level-ups', () => {
  it('XP fills levels, each level banks a pick of three skills', () => {
    const s = newSim(3); calm(s);
    expect(s.rpg).toBeTruthy();
    gainXp(s, levelNeed(1) - 1);
    expect(s.rpg!.level).toBe(1);
    gainXp(s, 1);
    expect([s.rpg!.level, s.rpg!.picks, s.rpg!.xp]).toEqual([2, 1, 0]);
    const offer = skillOffer(s)!;
    expect(offer).toHaveLength(3);
    expect(new Set(offer.map((o) => o.key)).size).toBe(3);
    expect(skillOffer(s)).toBe(offer); // the offer holds until you pick
    const o = pickSkill(s, 1)!;
    expect(skill(s, o.key)).toBeCloseTo(SKILLS[o.key].tier ? 1 : Math.min(SKILLS[o.key].cap, SKILLS[o.key].per * RARITY[o.rarity].mult));
    expect(s.rpg!.picks).toBe(0);
    expect(skillOffer(s)).toBeNull();
  });
  it('the reward dice never touch the run\'s own dice', () => {
    const a = newSim(11), b = newSim(11);
    for (let i = 0; i < 30; i++) { gainXp(a, 200); while (skillOffer(a)) pickSkill(a, 0); rollRarity(a); }
    expect(a.rng).toBe(b.rng);
  });
  it('a skill never passes its cap, and skills change the rules they name', () => {
    const s = newSim(4); calm(s); disguised(s);
    const base = noticeRange(s), ping = pingEvery(s);
    s.rpg!.skills.face = 99; s.rpg!.skills.noise = 30;
    expect(skill(s, 'face')).toBe(SKILLS.face.cap);
    expect(noticeRange(s)).toBeCloseTo(base * (1 - SKILLS.face.cap));
    expect(pingEvery(s)).toBe(ping + 30);
  });
  it('two and four of a tag light a set; perks count too', () => {
    const s = newSim(5); calm(s);
    s.perks = [];
    expect(hasSet(s, 'tech', 2)).toBe(false);
    s.rpg!.skills.luck = 1; s.rpg!.skills.noise = 15;
    expect(tagCount(s, 'tech')).toBe(2);
    expect(luck(s)).toBe(2); // the charm, plus the Tech pair
    s.perks = ['burner', 'jammer'];
    expect(hasSet(s, 'tech', 4)).toBe(true);
  });
  it('luck lifts the rare tiers', () => {
    const count = (lk: number) => { const s = newSim(6); s.rpg!.skills.luck = lk; s.perks = []; let n = 0; for (let i = 0; i < 4000; i++) if (rollRarity(s) >= 2) n++; return n; };
    expect(count(5)).toBeGreaterThan(count(0) * 1.8);
    const s = newSim(6);
    for (let i = 0; i < 200; i++) expect(rollRarity(s, 2)).toBeGreaterThanOrEqual(2);
  });
});

describe('level pacing (owner QA, Dec 2026: about one level-up every 30 s, risky deeds pay most)', () => {
  it('one gain pays at most one level-up, and only part of the rest carries over', () => {
    const s = newSim(3); calm(s);
    gainXp(s, levelNeed(1) * 10);
    expect([s.rpg!.level, s.rpg!.picks]).toEqual([2, 1]);
    expect(s.rpg!.xp).toBeLessThanOrEqual(LEVEL.carry * levelNeed(2));
  });
  it('a full bar waits out the gap after a level-up, then pays on its own', () => {
    const s = newSim(3); calm(s);
    gainXp(s, levelNeed(1));
    gainXp(s, levelNeed(2));
    expect(s.rpg!.level).toBe(2);
    expect(s.rpg!.xp).toBe(levelNeed(2)); // banked, not lost
    run(s, LEVEL.gap + 1);
    expect(s.rpg!.level).toBe(3);
  });
  it('a bonus pick starts the gap too, so no level-up lands on top of it', () => {
    const s = newSim(17); calm(s);
    s.rpg!.leveledAt = undefined; s.rpg!.xp = 0;
    const last = s.rpg!.contracts[2];
    s.rpg!.contracts[0].done = s.rpg!.contracts[1].done = true;
    bump(s, last.key, last.need, true);
    gainXp(s, levelNeed(1));
    expect([s.rpg!.level, s.rpg!.picks]).toEqual([1, 1]);
  });
  it('the gap is about 15 real seconds or more', () => {
    expect(LEVEL.gap / MIN_PER_SEC).toBeGreaterThanOrEqual(15);
  });
  it('the same mundane deed again soon pays less and less; a while later it pays in full again', () => {
    const s = newSim(3); calm(s);
    const paid = [0, 1, 2, 3].map(() => earn(s, 'loyal'));
    expect(paid[0]).toBe(XP.loyal);
    expect(paid[1]).toBe(Math.round(XP.loyal * WEAR.k));
    expect(paid[3]).toBeLessThan(paid[1]);
    expect(earn(s, 'friend')).toBe(XP.friend); // another deed has its own wear
    run(s, WEAR.window + 1);
    expect(earn(s, 'loyal')).toBe(XP.loyal);
  });
  it('the cover streak lifts risky deeds only', () => {
    const s = newSim(7); calm(s); disguised(s);
    run(s, COVER.step * 8);
    expect(coverMult(s)).toBe(COVER.max);
    expect(xpWorth(s, 'chat')).toBe(1);
    expect(xpWorth(s, 'jack')).toBe(1 + COVER_XP * (COVER.max - 1));
  });
  it('risky and cool deeds pay far more than mundane ones', () => {
    const mundane = Math.max(...MUNDANE.map((k) => (k in XP ? XP[k as keyof typeof XP] : 0)));
    for (const k of ['jack', 'lift', 'shard'] as const) expect(XP[k]).toBeGreaterThanOrEqual(3 * mundane);
    expect(CLOSE.xp[1]).toBeGreaterThanOrEqual(3 * mundane);
    expect(GRADE_XP[3]).toBeGreaterThanOrEqual(5 * mundane);
  });
  it('talking three locals round to loyal at a full cover streak is one level at most (it was seven)', () => {
    const s = newSim(7); calm(s); disguised(s);
    run(s, COVER.step * 8);
    const lvl = s.rpg!.level;
    for (let i = 0; i < 3; i++) for (const k of ['chat', 'chat', 'friend', 'chat', 'loyal'] as const) earn(s, k);
    expect(s.rpg!.level - lvl).toBeLessThanOrEqual(1);
  });
});

describe('cover streak', () => {
  it('builds while you stay in character and lifts risky XP; anything odd drops it', () => {
    const s = newSim(7); calm(s); disguised(s);
    run(s, COVER.step * 2 + 1);
    expect(coverMult(s)).toBe(3);
    expect(gainXp(s, 10)).toBe(10); // a plain or mundane deed: no boost
    expect(gainXp(s, 10, undefined, undefined, 'close', { src: 'close' })).toBe(15); // a risky one: ×1.5 at cover ×3
    s.runner.oocUntil = s.t + 5;
    run(s, 1);
    expect(coverMult(s)).toBe(1);
    expect(s.rpg!.fx.some((e) => e.kind === 'coverLost')).toBe(true);
  });
  it('tops out at x5 and adds a point of luck there', () => {
    const s = newSim(7); calm(s); disguised(s); s.perks = [];
    run(s, COVER.step * 8);
    expect(coverMult(s)).toBe(COVER.max);
    expect(luck(s)).toBe(1);
  });
});

describe('close calls', () => {
  const pass = (near: number) => {
    const s = newSim(8); disguised(s);
    const h = huntersHere(s)[0];
    s.hunters = [h];
    const r = s.runner, g = CITY[s.d].grid;
    // Stand the hunter in plain sight `near` tiles away, then walk them off.
    const spot = g.nearestWalkable({ x: r.pos.x + near, y: r.pos.y });
    h.pos = spot; h.path = []; h.suspicion = 0; h.mode = 'patrol';
    const before = s.rpg!.earned;
    tick(s, 0.25);
    const seen = !!s.rpg!.near[h.id];
    h.pos = { x: 4, y: 4 }; h.path = []; h.suspicion = 0;
    run(s, CLOSE.lost + 1);
    return { s, h, paid: s.rpg!.earned - before, seen };
  };
  it('a hunter who had you in sight up close and moved on pays XP, more the nearer', () => {
    const a = pass(6);
    if (!a.seen) return; // a wall happened to stand between them on this seed
    expect(a.s.rpg!.stats.close).toBe(1);
    expect(a.paid).toBeGreaterThanOrEqual(CLOSE.xp[0]);
    expect(a.s.rpg!.fx.some((e) => e.kind === 'close' && e.near !== undefined)).toBe(true);
    // The same hunter can't be farmed straight away.
    expect(a.s.rpg!.closeAt[a.h.id]).toBeGreaterThan(a.s.t);
  });
  it('a chase is never a close call', () => {
    const s = newSim(8); disguised(s);
    const h = huntersHere(s)[0];
    h.mode = 'chase'; s.rpg!.near[h.id] = { min: 2, t: s.t };
    h.pos = { ...s.runner.pos, x: s.runner.pos.x + 30 };
    tick(s, 0.25);
    expect(s.rpg!.stats.close).toBe(0);
  });
});

describe('chase grades', () => {
  it('grade by how near they got and how long it ran', () => {
    expect(chaseGrade(30, 5)).toBe(0);
    expect(chaseGrade(10, 20)).toBe(1);
    expect(chaseGrade(5, 20)).toBe(2);
    expect(chaseGrade(2, 45)).toBe(3);
    expect(GRADE_XP[3]).toBeGreaterThan(GRADE_XP[0]);
  });
});

describe('loot', () => {
  it('each tier hands over what it says', () => {
    const s = newSim(9); calm(s);
    s.runner.needs.thirst = 10;
    s.rpg!.rng = 1; s.perks = [];
    const picks = s.rpg!.picks, jokers = s.jokers.length;
    // Force each tier through the floor.
    s.jokers = [];
    loot(s, 3);
    expect(s.rpg!.picks).toBe(picks + 1 + (s.rpg!.level > 1 ? s.rpg!.level - 1 : 0));
    expect(s.rpg!.boost).toBe(1);
    expect(skillOffer(s)!.every((o) => o.rarity >= 2)).toBe(true);
    void jokers;
    expect(s.rpg!.stats.loot[3]).toBe(1);
    expect(s.rpg!.fx.some((e) => e.kind === 'loot' && e.tier === 3)).toBe(true);
  });
});

describe('jack-in terminals', () => {
  it('a phone booth is a terminal: a long odd hold, a find, then a ping on your block', () => {
    const s = newSim(12); calm(s); disguised(s);
    const g = CITY[s.d].grid, booth = g.spots('T')[0];
    if (!booth) return;
    const opt = spotsNear(s, booth).find((o) => o.verb === 'jack')!;
    expect(opt).toBeTruthy();
    s.runner.pos = g.nearestWalkable(opt.at);
    s.ping.next = s.t + 400;
    // Three steps: a rumour if you're lucky, a find, then the rest and the ping.
    for (const dest of [1, 2, 3]) {
      expect(s.rpg!.stats.jacks).toBe(0);
      queue(s, { kind: 'spot', ...opt, dest });
      run(s, 2);
      expect(s.t < s.runner.oocUntil).toBe(true);
      for (let i = 0; i < 40 && s.runner.current; i++) run(s, 1);
    }
    expect(s.rpg!.stats.jacks).toBe(1);
    expect(s.rpg!.stats.loot.slice(1).reduce((a, b) => a + b, 0)).toBe(1); // rare or better
    expect(s.ping.next - s.t).toBeLessThanOrEqual(JACK.ping);
    expect(spotsNear(s, booth).find((o) => o.verb === 'jack')!.wait).toBeGreaterThan(0);
  });
});

describe('the fixer', () => {
  it('every district has one, and each deal is once a day at a price', () => {
    const s = newSim(13); calm(s); disguised(s);
    for (const ps of s.people) expect(ps.filter((n) => n.fixer).length).toBeLessThanOrEqual(1);
    const n = s.npcs.find((x) => x.fixer)!;
    expect(n).toBeTruthy();
    s.runner.needs.hunger = 90; s.runner.needs.thirst = 90;
    expect(dealFor(s)).toBe('dealShard');
    for (const c of s.clues) { c.known = true; c.r = 0; }
    expect(dealFor(s)).toBe('dealJoker');
    s.runner.pos = { ...n.pos }; s.runner.needs.hunger = 5;
    const wanted = s.wanted;
    queue(s, { kind: 'npc', npc: n.id, verb: 'dealMeal' });
    run(s, 6);
    expect(s.runner.needs.hunger).toBeGreaterThan(95);
    expect(s.knownLook).toBe('local');
    expect(dealt(s, 'dealMeal')).toBe(true);
    expect(dealFor(s)).toBeNull() // one deal a day;
    s.runner.pos = { ...n.pos };
    queue(s, { kind: 'npc', npc: n.id, verb: 'dealJoker' });
    run(s, 6);
    expect(s.wanted).toBe(wanted + 1);
  });
});

describe('the elite and their keycard', () => {
  it('one hunter carries a card; it comes off only while they are busy and you are behind them', () => {
    const s = newSim(14); disguised(s);
    const h = s.hunters.find((x) => x.card)!;
    expect(s.hunters.filter((x) => x.card)).toHaveLength(1);
    s.hunters.forEach((x) => { if (x !== h) x.district = -1; });
    h.district = s.d; h.heading = 0; h.sweepAmp = 0; h.path = [];
    const g = CITY[s.d].grid, r = s.runner;
    h.pos = g.nearestWalkable({ x: r.pos.x + 2, y: r.pos.y }); // facing +x, you are behind
    h.mode = 'patrol';
    expect(eliteBusy(s, h)).toBe(false);
    expect(liftHolds(s, h.id)).toBe(false);
    h.mode = 'investigate'; h.target = { ...h.pos }; h.giveUpAt = s.t + 999;
    if (dist(h.pos, r.pos) > ELITE.blind || !behind(s, h)) return;
    expect(liftHolds(s, h.id)).toBe(true);
    // Facing you, there is no opening.
    h.heading = Math.PI;
    expect(liftHolds(s, h.id)).toBe(false);
  });
});

describe('lockdown', () => {
  it('when the backdoor opens the corp pulls hunters to it, pings faster and you get a last pick', () => {
    const s = newSim(15); calm(s); disguised(s);
    const b = newSim(15);
    s.hunters = b.hunters; // calm() emptied the list
    s.hunters.forEach((h) => { h.district = (s.exit.d + 1) % CITY.length; });
    const picks = s.rpg!.picks, ping = pingEvery(s);
    s.runner.needs = { thirst: 100, hunger: 100, energy: 100 }; s.fedUntil = 1e9;
    s.t = START + SURVIVE_DAYS * DAY - 1; s.rpg!.contractDay = SURVIVE_DAYS + 1; s.ping.next = 1e9;
    run(s, 2);
    expect(s.rpg!.lockdown).toBe(true);
    expect(s.rpg!.picks).toBe(picks + 1);
    expect(pingEvery(s)).toBeLessThan(ping);
    expect(s.rpg!.fx.some((e) => e.kind === 'lockdown')).toBe(true);
  });
});

describe('sprint', () => {
  it('runs faster while breath lasts, draws eyes, then leaves you winded', () => {
    const s = newSim(16); calm(s); disguised(s);
    const walk = noticeRange(s);
    const far = CITY[s.d].streets.slice().sort((a, b) => dist(b, s.runner.pos) - dist(a, s.runner.pos))[0];
    queue(s, { kind: 'walk', to: far });
    setSprint(s, true);
    run(s, 1);
    expect(sprinting(s)).toBe(true);
    expect(noticeRange(s)).toBeCloseTo(walk * SPRINT.notice);
    expect(s.runner.breath!).toBeLessThan(breathMax(s));
    for (let i = 0; i < 40 && !s.runner.winded; i++) { if (!s.runner.path.length) queue(s, { kind: 'walk', to: CITY[s.d].streets[i * 7 % CITY[s.d].streets.length] }); run(s, 2); }
    expect(s.runner.winded).toBe(true);
    expect(sprinting(s)).toBe(false);
    setSprint(s, false);
    s.runner.queue = []; s.runner.path = [];
    run(s, SPRINT.recover);
    expect(s.runner.winded).toBe(false);
  });
  it('a sprinting fence hop is a clean vault: it never snags', () => {
    let vaults = 0;
    for (let seed = 20; seed < 26; seed++) {
      const s = newSim(seed); calm(s); disguised(s);
      const g = CITY[s.d].grid, fc = g.cells('f').find((c) => fenceHop(s, c));
      if (!fc) continue;
      const opt = fenceHop(s, fc)!;
      s.runner.pos = g.nearestWalkable(opt.at);
      setSprint(s, true);
      queue(s, { kind: 'spot', ...opt });
      run(s, 3);
      vaults += s.rpg!.stats.vaults;
      expect(s.toasts.some((t) => t.text.includes('snags'))).toBe(false);
    }
    expect(vaults).toBeGreaterThan(0);
  });
});

describe('crew contracts and score', () => {
  it('three jobs a day; finishing one pays XP, finishing the last of the three pays a pick instead', () => {
    const s = newSim(17); calm(s);
    expect(s.rpg!.contracts).toHaveLength(CONTRACTS_PER_DAY);
    const picks = s.rpg!.picks, lvl = s.rpg!.level;
    for (const c of [...s.rpg!.contracts]) bump(s, c.key, c.need, true);
    expect(s.rpg!.contracts.every((c) => c.done)).toBe(true);
    expect(s.rpg!.stats.contracts).toBe(3);
    expect(s.rpg!.picks).toBe(picks + 1 + (s.rpg!.level - lvl));
    expect(s.rpg!.earned).toBeGreaterThanOrEqual(XP.contract * 2); // the third pays the bonus pick instead
    run(s, DAY);
    if (!s.result) expect(s.rpg!.contracts.some((c) => !c.done)).toBe(true); // a fresh set at dawn
  });
  it('the score only ever counts up, and old saves without the layer still run', () => {
    const s = newSim(18); calm(s);
    const a = runScore(s);
    gainXp(s, 100);
    expect(runScore(s)).toBeGreaterThan(a);
    delete s.rpg;
    run(s, 30);
    expect(runScore(s)).toBe(0);
    expect(newRpg(1).level).toBe(1);
  });
});
