// Your cover story (decision 335): who asks, which answers fit, what a wrong one costs, and who speaks for you afterwards.
import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { doorAtStep } from './homes';
import { COVER, answer, canExplain, startCover, vouches } from './cover';
import { markOf, stepsOf, takeStep } from './flow';
import { CALL, type Npc, type SimState, newSim, outfitKnown, sees, tick } from './sim';
import { STREET } from './street';
import { centre, dist } from './world';

const run = (s: SimState, min: number, until?: () => boolean) => { for (let i = 0; i < min * 4 && !until?.(); i++) { s.runner.needs = { thirst: 90, hunger: 90, energy: 90 }; tick(s, 0.25); } };
/** You and one wary local on an open street at noon, everybody else far off. */
function scene(o: { look?: string; deed?: string; seed?: number } = {}) {
  const s = newSim(o.seed ?? 5), g = CITY[s.d].grid, r = s.runner;
  s.ping.next = 1e9; s.clues = []; s.rivals = []; s.t = 12 * 60; s.hunters = [];
  const at = CITY[s.d].streets.filter((p) => g.lineOfSight(p, g.nearestWalkable({ x: p.x + 3, y: p.y }))).sort((a, b) => dist(a, { x: 110, y: 110 }) - dist(b, { x: 110, y: 110 }))[0];
  r.pos = { ...at }; r.look = (o.look ?? 'worker') as typeof r.look;
  const n = s.npcs.find((x) => !x.fixer && !x.staff && !x.contact && !x.informant && x.role === 'local')!;
  for (const x of s.npcs) if (x !== n) { x.pos = { ...CITY[s.d].streets.reduce((a, p) => (dist(p, at) > dist(a, at) ? p : a)) }; x.path = []; x.idleUntil = 1e9; }
  Object.assign(n, { pos: g.nearestWalkable({ x: at.x + 3, y: at.y }), path: [], idleUntil: 1e9, affinity: 0, loyal: false, laundry: undefined, suspiciousUntil: 1e9 });
  if (o.deed) { r.oocWhat = o.deed; r.oocUntil = s.t + 30; }
  return { s, n, thing: { kind: 'npc' as const, id: n.id } };
}
/** Answers everything, right or wrong, until it is over. */
function talk(s: SimState, right: boolean) {
  const said: string[] = [];
  for (let i = 0; i < 40 && s.cover; i++) {
    if (s.cover.phase === 'ask') { said.push(s.cover.plan[s.cover.at]); const k = s.cover.answers.findIndex((a) => a.fits === right); answer(s, Math.max(0, k)); }
    run(s, 12, () => !s.cover || s.cover.phase === 'ask');
  }
  return said;
}
const hold = (s: SimState, n: Npc) => { s.callWarn = { npc: n.id, d: s.d, until: s.t + CALL.warn }; };

describe('who listens', () => {
  it('a wary local does, and the mark says what is at stake', () => {
    const { s, thing } = scene();
    expect(markOf(s, thing)!.step).toMatchObject({ id: 'explain', word: 'Explain', gain: 'Covers for you once', loss: 'Could call the corp' });
  });
  it('with the phone in hand it is the only thing to do, unless they saw a crime', () => {
    const { s, n, thing } = scene(); hold(s, n);
    expect(stepsOf(s, thing).map((x) => x.id)).toEqual(['explain']);
    s.callWarn!.sure = true;
    expect(canExplain(s, n)).toBe(false);
  });
  it('somebody hostile only with the phone in hand, and nobody who asked a moment ago', () => {
    const { s, n, thing } = scene();
    n.hostileUntil = 1e9; expect(canExplain(s, n)).toBe(false); expect(markOf(s, thing)).toBeNull();
    hold(s, n); expect(canExplain(s, n)).toBe(true); expect(markOf(s, thing)!.step.id).toBe('explain');
    startCover(s, n); expect(s.cover!.plan[0]).toBe('screens'); s.cover = null; n.hostileUntil = 0;
    n.coverAt = s.t + 1; expect(canExplain(s, n)).toBe(false);
  });
  it('they wait for you while you walk over', () => {
    const { s, n, thing } = scene(); hold(s, n); s.callWarn!.until = s.t + 1;
    takeStep(s, thing); run(s, 10, () => !!s.cover);
    expect(s.cover).toMatchObject({ npc: n.id, called: true });
    expect(s.callWarn).toBeNull();
  });
});

describe('somebody you pass', () => {
  const passing = () => { const x = scene(); x.n.suspiciousUntil = 0; x.s.runner.oocUntil = 0; return x; };
  it('calls out once a day, and walking on costs nothing', () => {
    const { s, n } = passing(); run(s, 1);
    expect(canExplain(s, n)).toBe(true); expect(s.toasts.some((x) => ['Are you new here?', 'Do I know you?', 'Haven’t seen you before.'].includes(x.say!))).toBe(true);
    expect(markOf(s, { kind: 'npc', id: n.id })!.step.word).toBe('Answer');
    // They wait for you, even with somewhere else to be.
    const at = { ...n.pos }; n.home = n.work = n.cafe = n.park = { x: at.x + 40, y: at.y }; run(s, 5); expect(n.pos).toEqual(at);
    n.suspiciousUntil = 0; run(s, 30); expect(canExplain(s, n)).toBe(false); expect(s.log.some((l) => l.kind === 'called')).toBe(false);
  });
  it('not while you are wanted or lack something', () => {
    const a = passing(); a.s.wanted = 1; a.s.calmSince = a.s.t; run(a.s, 1); expect(canExplain(a.s, a.n)).toBe(false);
    const b = passing(); b.s.runner.needs.thirst = 30; tick(b.s, 0.25); expect(canExplain(b.s, b.n)).toBe(false);
  });
});

describe('the questions', () => {
  it('always have an answer that fits, and one that does not when it is about facts', () => {
    for (let seed = 1; seed < 13; seed++) for (const look of ['worker', 'cleaner', 'visitor', 'local', 'hacker']) {
      const { s, n } = scene({ look, seed, deed: seed % 2 ? 'digging through a bin' : undefined });
      startCover(s, n);
      for (let i = 0; i < 40 && s.cover; i++) {
        if (s.cover.phase === 'ask') {
          const c = s.cover, q = c.plan[c.at], fit = c.answers.filter((a) => a.fits);
          expect(c.answers.length).toBe(3); expect(new Set(c.answers.map((a) => a.say)).size).toBe(3);
          expect(fit.length).toBe(q === 'name' || q === 'since' ? 3 : 1);
          answer(s, c.answers.indexOf(fit[0]));
        }
        run(s, 12, () => !s.cover || s.cover.phase === 'ask');
      }
      expect(vouches(s)?.npc).toBe(n.id);
    }
  });
  it('one of them is what you told them yourself, asked at the end', () => {
    const { s, n } = scene(); startCover(s, n);
    const said = talk(s, true);
    expect(['recallName', 'recallSince']).toContain(said[said.length - 1]);
  });
  it('skips the place once everything near you is out of reach', () => {
    for (let seed = 1, n = 0; n < 3 && seed < 25; seed++) {
      const x = scene({ seed }); startCover(x.s, x.n); if (!x.s.cover!.plan.includes('place')) continue;
      n++; x.s.t = 26 * 60 + 30; x.s.cover!.until = x.s.t + COVER.answer; x.s.runner.pos = { x: 2, y: 2 }; x.n.pos = { x: 4, y: 2 };
      expect(() => talk(x.s, true)).not.toThrow(); expect(x.s.cover).toBeNull();
    }
  });
  it('a place you name exists: the real one is open and near, the others are nowhere in the district', () => {
    let seen = 0;
    for (let seed = 1; seed < 25; seed++) {
      const { s, n } = scene({ seed }); startCover(s, n);
      const at = s.cover!.plan.indexOf('place'); if (at < 0) continue;
      while (s.cover && !(s.cover.at === at && s.cover.phase === 'ask')) { if (s.cover.phase === 'ask') answer(s, s.cover.answers.findIndex((a) => a.fits)); run(s, 12, () => !s.cover || s.cover.phase === 'ask'); }
      seen++;
      const g = CITY[s.d].grid, near = [...g.places!].some(([k]) => dist(centre({ x: k % g.CW, y: Math.floor(k / g.CW) }), s.runner.pos) <= COVER.near);
      expect(near).toBe(true);
    }
    expect(seen).toBeGreaterThan(5);
  });
});

describe('what it comes to', () => {
  it('believed: they warm up and nobody calls', () => {
    const { s, n } = scene({ deed: 'hopping a fence' }); hold(s, n); startCover(s, n); talk(s, true);
    expect(n.affinity).toBe(1); expect(s.callWarn).toBeNull(); expect(s.log.some((l) => l.kind === 'called')).toBe(false);
  });
  it('two answers that do not fit: they call, and your outfit is known', () => {
    const { s, n } = scene({ deed: 'hopping a fence' }); startCover(s, n); talk(s, false);
    expect(s.log.some((l) => l.kind === 'called')).toBe(true); expect(outfitKnown(s)).toBe(true); expect(vouches(s)).toBeNull();
  });
  it('saying nothing counts as a bad answer', () => {
    const { s, n } = scene(); startCover(s, n); run(s, COVER.answer + 1);
    expect(s.cover!.slips).toBe(1);
    run(s, 200, () => !s.cover);
    expect(s.cover).toBeNull(); expect(s.log.some((l) => l.kind === 'called')).toBe(true);
  });
  it('walk off and whoever held the phone picks it up again', () => {
    const { s, n } = scene(); hold(s, n); startCover(s, n);
    s.runner.pos = CITY[s.d].grid.nearestWalkable({ x: n.pos.x + COVER.range + 2, y: n.pos.y }); run(s, 0.5);
    expect(s.cover).toBeNull(); expect(s.callWarn?.npc).toBe(n.id);
    expect(canExplain(s, n)).toBe(false); // no second try
  });
  /** One hunter four tiles off, about to check you. */
  const hunt = (s: SimState) => { const h = newSim(5).hunters[0]; Object.assign(h, { district: s.d, pos: CITY[s.d].grid.nearestWalkable({ x: s.runner.pos.x + 4, y: s.runner.pos.y }), path: [], mode: 'patrol', suspicion: 0, blindUntil: 0 }); s.hunters = [h]; s.street!.lullUntil = 0; s.runner.oocUntil = 0; return h; };
  const lines = (s: SimState, from: number) => s.toasts.slice(from).filter((x) => x.say).map((x) => [x.who!.kind, x.say]);
  it('at the next check that would go wrong they greet you with your story, and the hunter walks on; once a run', () => {
    const { s, n } = scene(); startCover(s, n); talk(s, true);
    const hi = s.vouch!.name ? `${s.vouch!.name}! Long day at the office?` : 'Long day at the office?', was = s.street!.tally.passes, from = s.toasts.length, h = hunt(s);
    run(s, STREET.check + 6, () => !!h.check?.known); expect(lines(s, from)).toEqual([['npc', hi]]); // the greeting first, while the check still runs
    run(s, STREET.check + 6, () => s.street!.tally.passes > was);
    expect(s.street!.tally.passes).toBe(was + 1); expect(lines(s, from)).toEqual([['npc', hi]]); // and the hunter adds nothing to it
    startCover(s, Object.assign(n, { coverAt: 0, warmUntil: 0, suspiciousUntil: 1e9 })); s.hunters = []; talk(s, true);
    expect(vouches(s)).toBeNull();
  });
  /** Believed, then far away: what happens at the check. */
  const help = (s: SimState, away: () => void) => {
    s.vouch = { npc: s.npcs.findIndex((x) => x.role === 'local' && !x.fixer && !x.staff && !x.contact && !x.informant), d: s.d, look: s.runner.look, name: 'Robin' };
    away();
    const was = s.street!.tally.passes, from = s.toasts.length, h = hunt(s); let door = false;
    run(s, 60, () => { const c = s.coming; if (c && s.npcs[c.npc].through) { door = true; expect(doorAtStep(CITY[s.d], s.npcs[c.npc].through!.at)).not.toBeNull(); expect(dist(s.npcs[c.npc].pos, s.runner.pos)).toBeGreaterThanOrEqual(COVER.door); } return s.street!.tally.passes > was || h.mode === 'chase'; });
    return { passed: s.street!.tally.passes - was, said: lines(s, from), door };
  };
  it('from the far end of the district they come out of a front door near you', () => {
    const { s, n } = scene();
    const got = help(s, () => { n.pos = CITY[s.d].streets.reduce((a, p) => (dist(p, s.runner.pos) > dist(a, s.runner.pos) ? p : a)); });
    expect(got).toEqual({ passed: 1, said: [['npc', 'Robin! Long day at the office?']], door: true });
  });
  it('in another district they change places with a stranger there', () => {
    const { s } = scene(), app = () => s.people[s.vouch!.d][s.vouch!.npc].app; let me!: unknown;
    const got = help(s, () => { const o = s.d === 0 ? 1 : 0; s.vouch!.d = o; s.vouch!.npc = s.people[o].findIndex((x) => x.role === 'local' && !x.fixer && !x.staff && !x.contact && !x.informant); me = app(); });
    expect(got).toEqual({ passed: 1, said: [['npc', 'Robin! Long day at the office?']], door: true });
    expect(s.npcs.filter((x) => x.app === me).length).toBe(1);
  });
  it('in another outfit they stick to small talk', () => {
    const { s, n } = scene();
    expect(help(s, () => { s.vouch!.look = 'visitor'; n.idleUntil = 1e9; }).said).toEqual([['npc', 'Robin! Coming over later?']]);
  });
});
