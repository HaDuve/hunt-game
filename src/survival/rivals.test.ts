import { ALIASES, HOODS, HUNTER } from './meta';
import { describe, expect, it } from 'vitest';
import { DAY, START, mood, newSim, queue, tick, defaultSetup, CHASE_RUN, huntersHere, RIVALS, rivalsLeft, colourRivals, SIDES, BODY, SPEED } from './sim';
import { CHATTER, RIVAL_HANDLES } from './rivals';
import { HACKERS } from './cast';
import { dist } from './world';
import { CITY } from './city';

const run = (s: ReturnType<typeof newSim>, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
/** Keep hunters far away and harmless for rules tests. */
const calm = (s: ReturnType<typeof newSim>) => { s.hunters.forEach((h) => { h.pos = { x: 4, y: 4 + h.id * 30 }; h.path = []; }); s.hunters = []; };

describe('other hackers (QA feedback: the corp hunts every hacker)', () => {
  it('start with three named hackers whose pings are staggered and shown, without toasts', () => {
    const s = newSim(61);
    calm(s);
    expect(s.rivals!.length).toBe(RIVALS.count);
    expect(new Set(s.rivals!.map((x) => x.name)).size).toBe(RIVALS.count);
    for (const x of s.rivals!) expect((ALIASES as readonly string[]).includes(x.name)).toBe(false);
    for (let you = 0; you < HOODS.length; you++) {
      colourRivals(s, you);
      const hs = s.rivals!.map((x) => x.hood);
      expect(new Set(hs).size).toBe(RIVALS.count);
      expect(hs.includes(you)).toBe(false);
    }
    const nexts = s.rivals!.map((x) => x.next).sort((a, b) => a - b);
    expect(nexts[0]).toBeGreaterThan(s.t);
    expect(nexts[2]).toBeLessThan(s.t + RIVALS.every);
    const before = s.toasts.length;
    run(s, RIVALS.every);
    expect(s.rivals!.every((x) => x.last !== null)).toBe(true);
    expect(s.toasts.slice(before).some((t) => /pinged/i.test(t.text))).toBe(false);
  });
  it('one name, one person: no name is in two of the four lists (handles, crew, hunters, hackers)', () => {
    const all = [...ALIASES, ...RIVAL_HANDLES, ...HUNTER, ...HACKERS.map((h) => h.name)];
    expect(all.filter((n, i) => all.indexOf(n) !== i)).toEqual([]);
  });
  it("a rival ping in your district pulls the nearest patrolling hunter away to search it", () => {
    const s = newSim(62);
    s.runner.look = 'local';
    const x = s.rivals![0];
    x.d = s.d; x.at = { ...CITY[s.d].streets[0] }; x.next = s.t + 1; x.moveAt = 1e9;
    for (const h of huntersHere(s)) { h.blindUntil = 1e9; }
    run(s, 2);
    expect(huntersHere(s).filter((h) => h.lead === "another hacker's ping").length).toBe(RIVALS.hunters);
  });
  it('catches only notify you, and leave you with fewer hackers to share the hunt', () => {
    const s = newSim(63);
    calm(s);
    s.rivals!.forEach((x) => { x.next = s.t + 1; x.moveAt = 1e9; });
    // Force the dice: everyone pinged gets caught.
    s.rivals!.forEach((x) => { x.doomAt = s.t + 5; });
    run(s, 10);
    expect(rivalsLeft(s).length).toBe(0);
    expect(s.log.filter((e) => e.kind === 'rival').length).toBe(RIVALS.count);
    expect(s.toasts.some((t) => t.text.includes('You are the last hacker'))).toBe(true);
  });
  it('over four days most of the crew gets caught, few on day 1', () => {
    let day1 = 0, total = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = newSim(seed);
      calm(s);
      s.runner.needs = { thirst: 1e9, hunger: 1e9, energy: 1e9 };
      for (let i = 0; i < 4 * DAY && !s.result; i += 2) tick(s, 2);
      for (const x of s.rivals!) if (x.caught !== null) { total++; if (x.caught < START + DAY) day1++; }
    }
    expect(day1 / 30).toBeLessThan(1.2);
    expect(total / 30).toBeGreaterThan(1.5);
  });
});

describe('New Game+: the city has picked sides (decision 151)', () => {
  const ngSetup = (ng: number, crew?: { alias: string; hood: number }[]) => ({ ...defaultSetup(), ng, crew });
  it('a first playthrough has no fans and no informants', () => {
    const s = newSim(70);
    expect(s.people.flat().some((n) => n.informant || n.affinity > 0)).toBe(false);
  });
  it('after the story breaks, some locals start friendly and some are informants who stay wary of you', () => {
    let fans = 0, informants = 0, all = 0;
    for (let seed = 70; seed < 76; seed++) {
      const s = newSim(seed, ngSetup(1));
      for (const n of s.people.flat()) { all++; if (n.informant) informants++; else if (n.affinity >= 1) fans++; }
      const inf = s.people.flat().find((n) => n.informant)!;
      expect(mood(s, inf)).toBe('suspicious');
      inf.loyal = true;
      expect(mood(s, inf)).toBe('loyal');
    }
    expect(fans / all).toBeGreaterThan(SIDES.fans - 0.08);
    expect(fans / all).toBeLessThan(SIDES.fans + 0.08);
    expect(informants / all).toBeGreaterThan(SIDES.informants - 0.08);
    expect(informants / all).toBeLessThan(SIDES.informants + 0.08);
  });
  it('picking sides never reshuffles the run itself', () => {
    const a = newSim(71), b = newSim(71, ngSetup(1));
    expect(b.clues.map((c) => c.at)).toEqual(a.clues.map((c) => c.at));
    expect(b.exit).toEqual(a.exit);
    expect(b.runner.pos).toEqual(a.runner.pos);
  });
  it('the old crew runs as the other hackers, in their own colours', () => {
    const s = newSim(72, ngSetup(1, [{ alias: 'Moth', hood: 2 }, { alias: 'Wren', hood: 3 }]));
    expect(s.rivals!.map((x) => x.name).slice(0, 2)).toEqual(['Moth', 'Wren']);
    expect(s.rivals!.slice(0, 2).map((x) => x.hood)).toEqual([2, 3]);
    colourRivals(s, 2);
    // Your own colour goes to nobody else: Moth takes another.
    expect(s.rivals![0].hood).not.toBe(2);
    expect(s.rivals![1].hood).toBe(3);
    expect(new Set(s.rivals!.map((x) => x.hood)).size).toBe(s.rivals!.length);
  });
});

describe('the crew in the flesh (decision 154)', () => {
  /** Hunters that see nothing of you, so only the other hackers move them. */
  const blind = (s: ReturnType<typeof newSim>) => { s.runner.look = 'local'; for (const h of s.hunters) h.blindUntil = 1e12; };
  it('every run starts outside the hideout door, the crew around you, each waiting with a road out of their own', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = newSim(seed);
      expect(s.hideout).toBeTruthy();
      expect(s.runner.pos).toEqual(s.hideout!.out);
      const crew = s.rivals!.filter((x) => x.body);
      expect(crew.length).toBe(RIVALS.count);
      for (const x of crew) {
        expect(x.d).toBe(s.d);
        expect(x.body!.hold).toBe(true);
        expect(dist(x.body!.pos, s.runner.pos)).toBeLessThan(BODY.spread * 2 + 3);
      }
      // Different roads out where the district has enough of them.
      expect(new Set(crew.map((x) => `${x.body!.exit.x},${x.body!.exit.y}`)).size).toBe(RIVALS.count);
    }
  });
  it('the clock starts and they scatter: a word each, one after another, then they leave your district', () => {
    const s = newSim(5);
    blind(s);
    tick(s, 0.25);
    expect(s.rivals!.every((x) => x.body && !x.body.hold && x.body.path.length > 0)).toBe(true);
    run(s, BODY.say * RIVALS.count + 1);
    const said = s.toasts.filter((t) => t.who?.kind === 'rival');
    expect(new Set(said.map((t) => t.who!.id)).size).toBe(RIVALS.count);
    expect(new Set(said.map((t) => t.t)).size).toBe(RIVALS.count);
    // Each one gets out of your district (one may pass back through later: they roam, decision 154).
    const left = new Set<number>();
    for (let i = 0; i < 300 * 4; i++) { tick(s, 0.25); for (const x of s.rivals!) if (x.caught !== null || (!x.body && x.d !== s.d)) left.add(x.id); }
    expect(left.size).toBe(RIVALS.count);
  });
  it('a hacker pinged in your district bolts for a road out with the nearest patrolling hunter on their heels, and gets away', () => {
    const s = newSim(62);
    blind(s);
    run(s, 300); // the crew has gone
    const x = s.rivals!.find((r) => r.caught === null)!;
    x.d = s.d; x.at = { ...CITY[s.d].streets[3] }; x.next = s.t + 1; x.moveAt = 1e9; x.doomAt = null;
    run(s, 2);
    if (x.doomAt !== null) return; // this seed doomed them: covered by the next test
    expect(x.body?.why).toBe('pinged');
    const h = huntersHere(s).find((q) => q.prey === x.id)!;
    expect(h).toBeTruthy();
    expect(h.lead).toBe("another hacker's ping");
    expect(x.body!.speed).toBeGreaterThan(SPEED.chase * CHASE_RUN);
    run(s, 300);
    expect(x.body ?? null).toBeNull();
    expect(x.d).not.toBe(s.d);
    expect(x.caught).toBeNull();
    // Off this one's heels (another of the crew roaming through later may be next).
    expect(h.prey).not.toBe(x.id);
  });
  it('one the dice doomed runs slower and is grabbed in front of you: the radio says the stick was a fake', () => {
    const s = newSim(64);
    blind(s);
    run(s, 300);
    const x = s.rivals!.find((r) => r.caught === null)!;
    x.d = s.d; x.at = { ...CITY[s.d].streets[3] }; x.next = s.t + 1; x.moveAt = 1e9; x.doomAt = s.t + 60;
    for (const h of huntersHere(s)) { h.mode = 'patrol'; h.target = null; h.prey = undefined; }
    // A patrol a block away, so the chase plays out on screen whichever road they run for.
    const near = huntersHere(s)[0];
    near.pos = CITY[s.d].grid.nearestWalkable({ x: x.at.x + 10, y: x.at.y }); near.path = [];
    run(s, 2);
    expect(x.body?.chaser).not.toBeNull();
    expect(x.body?.doomed).toBe(true);
    expect(x.body!.speed).toBeLessThan(SPEED.chase * CHASE_RUN);
    for (let i = 0; i < 400 && x.caught === null; i++) run(s, 1);
    expect(x.caught).not.toBeNull();
    expect(x.body?.caughtAt).toBe(x.caught);
    expect(s.toasts.some((t) => t.who?.kind === 'hunter' && CHATTER.radioCaught.includes(t.say ?? ''))).toBe(true);
    expect(s.log.some((e) => e.kind === 'rival')).toBe(true);
    run(s, BODY.held + 1);
    expect(x.body ?? null).toBeNull();
  });
  it('a quiet spell sends one of them running across your streets; leaving the district settles everyone you could see', () => {
    const s = newSim(8);
    blind(s);
    run(s, 200);
    s.rivals!.forEach((x) => { x.next = 1e9; x.moveAt = 1e9; });
    let seen = false;
    for (let i = 0; i < BODY.lull + 300 && !seen; i++) { run(s, 1); seen = s.rivals!.some((x) => x.body && x.body.why === 'pinged'); }
    expect(seen).toBe(true);
    queue(s, { kind: 'spot', at: s.runner.pos, spot: 'gate', verb: 'leave' } as never);
    s.travel = { from: s.d, to: s.d === 0 ? 1 : 0, mode: 'walk', depart: s.t, arrive: s.t + 30, at: s.runner.pos } as never;
    tick(s, 0.25);
    expect(s.rivals!.every((x) => !x.body)).toBe(true);
    expect(s.hunters.every((h) => h.prey === undefined)).toBe(true);
  });
});
