// The flows behind the one mark (decision 209): what the next tap does on each thing, what is skipped, and what danger changes.
import { describe, expect, it } from 'vitest';
import { setLang } from './i18n';
import { caughtStep, chatNow, flowOf, leaveMark, loopStep, markOf, takeStep, talkMark, type Thing } from './flow';
import { CITY } from './city';
import { RIDE } from './traffic';
import { DURATION, onYourHeels, boardStage, checkStage, hacksOnOffer, useJoker, stopsCarried, tracesOf, CUP, DANGER, INSPECTOR, LOOP, START, bagReady, canAskBig, compass, getOff, hunterSeen, shareChance, inChase, inDanger, loopRisk, mood, newSim, queue, stopsAhead, tick, roomOffers, type SimState } from './sim';
import { BOSS } from './ranks';
import { type Pos, dist } from './world';

const run = (s: SimState, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
const calm = (seed: number) => { const s = newSim(seed); s.hunters = []; s.runner.look = 'local'; return s; };
/** Stand at the first `cell` of this district (or of the first one that has it). */
const at = (s: SimState, cell: 'F' | 'b' | 'B' | 'l' | 'i' | 'T' | 'S' | 'z', spot: string): Thing => {
  if (!CITY[s.d].grid.spots(cell).length) { s.d = CITY.findIndex((c) => c.grid.spots(cell).length); s.npcs = s.people[s.d]; }
  const p = CITY[s.d].grid.spots(cell)[0];
  s.runner.pos = CITY[s.d].grid.nearestWalkable(p);
  return { kind: 'spot', spot, p } as Thing;
};
const hunter = (s: SimState, mode: 'patrol' | 'chase') => {
  const h = newSim(1).hunters[0];
  Object.assign(h, { district: s.d, mode, pos: { x: s.runner.pos.x + 9, y: s.runner.pos.y }, path: [], target: { ...s.runner.pos }, suspicion: 0, blindUntil: 1e9 });
  s.hunters = [h];
  return h;
};
/** The street farthest from `p`. */
const far = (s: SimState, p: Pos) => CITY[s.d].streets.reduce((a, q) => (dist(q, p) > dist(a, p) ? q : a));
const ids = (s: SimState, x: Thing) => markOf(s, x)?.step.id ?? null;

describe('one flow per thing', () => {
  it('steps you do not need are skipped', () => {
    const s = calm(3), f = at(s, 'F', 'fountain');
    s.runner.needs.thirst = 40;
    expect(ids(s, f)).toBe('drink');
    s.runner.needs.thirst = 90;
    expect(markOf(s, f)).toBeNull(); // nothing to do here: no mark at all
    const b = at(s, 'b', 'bin');
    s.runner.needs.hunger = 40; expect(ids(s, b)).toBe('search');
    s.runner.needs.hunger = 95; expect(ids(s, b)).toBe('hide');
  });

  it('a tap takes one step, the mark then shows the next, and walking off ends the flow', () => {
    const s = calm(3), b = at(s, 'b', 'bin');
    s.runner.needs.hunger = 30;
    expect(takeStep(s, b)?.id).toBe('search');
    run(s, 1);
    expect(markOf(s, b)).toMatchObject({ step: { id: 'search' } });
    expect(markOf(s, b)!.progress).toBeGreaterThan(0);
    expect(takeStep(s, b)).toBeNull(); // still under way
    run(s, 14);
    expect(ids(s, b)).toBe('hide');
    queue(s, { kind: 'walk', to: CITY[s.d].grid.nearestWalkable({ x: s.runner.pos.x + 16, y: s.runner.pos.y }) });
    run(s, 10);
    expect(flowOf(s, b)).toBeNull();
  });

  it('a step says what you gain when its word does not, how it looks, and red only when there is something to lose', () => {
    const s = calm(4);
    s.runner.needs = { thirst: 20, hunger: 20, energy: 20 };
    const cover = markOf(s, at(s, 'B', 'bench'))!.step, drink = markOf(s, at(s, 'F', 'fountain'))!.step, odd = markOf(s, at(s, 'b', 'bin'))!.step;
    expect([cover.seen, drink.seen, odd.seen]).toEqual(['cover', 'neutral', 'odd']);
    expect(drink.loss).toBe(''); expect(odd.loss).not.toBe('');
    expect(drink.preview).toMatchObject({ need: 'thirst', to: 100 });
    for (const st of [cover, odd]) expect(st.gain).not.toBe('');
    expect(drink.gain).toBe(''); // "Drink" and the gauge say it
    // The colour is about how it looks to others, never about how much danger you are in.
    hunter(s, 'chase');
    expect(markOf(s, at(s, 'b', 'bin'))!.step.seen).toBe('odd');
  });

  it('in danger a bin hides first, and nobody sits or sleeps in a chase', () => {
    const s = calm(5), b = at(s, 'b', 'bin');
    s.runner.needs = { thirst: 20, hunger: 20, energy: 20 };
    expect(ids(s, b)).toBe('search');
    hunter(s, 'chase');
    expect(inChase(s)).toBe(true);
    expect(ids(s, b)).toBe('hide');
    expect(markOf(s, at(s, 'B', 'bench'))).toBeNull();
  });
});

describe('the mark keeps its word', () => {
  it('a café promises water exactly where somebody brings it', () => {
    const said = { yes: 0, no: 0 };
    for (let d = 0; d < CITY.length; d++) for (const [cell, spot] of [['C', 'cafe'], ['c', 'cafeIn']] as const) for (const p of CITY[d].grid.spots(cell)) {
      if (said.yes > 8 && spot === 'cafe' && said.no > 3) continue;
      const s = calm(1); s.d = d; s.npcs = s.people[d]; s.runner.look = 'cleaner'; s.t = START + 5 * 60; s.ping.next = 1e9;
      s.runner.pos = CITY[d].grid.nearestWalkable(p);
      run(s, 2);
      s.runner.needs = { thirst: 30, hunger: 100, energy: 100 };
      const x = { kind: 'spot', spot, p, ...(spot === 'cafeIn' ? { ref: { spot, p, piece: 'stool' } } : {}) } as Thing;
      if (spot === 'cafeIn' && !roomOffers(s, 'sit', p)) continue;
      const m = markOf(s, x)!, water = m.step.preview?.need === 'thirst';
      expect(m.step.id).toBe('sit');
      expect(m.step.gain.includes('water')).toBe(water);
      takeStep(s, x); run(s, 8);
      expect(s.runner.needs.thirst > 30 + CUP / 2, `${CITY[d].name} ${spot} ${p.x},${p.y}`).toBe(water);
      said[water ? 'yes' : 'no']++;
    }
    expect(said.yes).toBeGreaterThan(0); expect(said.no).toBeGreaterThan(0);
  });

  it('a fake tip is only on offer while a hunter can take it, and chancy things say so', () => {
    const s = calm(3), booth = at(s, 'T', 'phone');
    s.hunters = [];
    expect(ids(s, booth)).not.toBe('tip');
    hunter(s, 'patrol');
    expect(ids(s, booth)).toBe('tip');
    const b = at(s, 'b', 'bin'); s.hunters = []; s.runner.needs.hunger = 30;
    expect(markOf(s, b)!.step.gain).toMatch(/^Maybe /);
  });
});

describe('danger is what you can see (decision 209)', () => {
  it('a hunter near you is none; a "?" is, once it has shown for a moment, and it fades after', () => {
    const s = calm(6); at(s, 'F', 'fountain');
    s.hunters = [];
    const h = hunter(s, 'patrol'); h.blindUntil = 1e9;
    tick(s, 0.25);
    expect(inDanger(s)).toBe(false);
    h.suspicion = 60; s.danger = undefined as never;
    const looks = () => { h.suspicion = 60; h.heading = Math.PI; h.pos = { x: s.runner.pos.x + 6, y: s.runner.pos.y }; h.path = []; };
    looks(); tick(s, 0.25);
    expect(inDanger(s)).toBe(false); // it only just came up
    for (let i = 0; i < DANGER.sign * 4 + 4; i++) { looks(); tick(s, 0.25); }
    expect(inDanger(s)).toBe(true);
    s.hunters = []; tick(s, 0.25);
    expect(inDanger(s)).toBe(true);
    run(s, DANGER.after + 1);
    expect(inDanger(s)).toBe(false);
  });

  it('a flow you are in keeps its order when a "?" shows; a chase starts it over', () => {
    const s = calm(5), b = at(s, 'b', 'bin');
    s.runner.needs.hunger = 20;
    takeStep(s, b); run(s, 15);
    const before = ids(s, b);
    s.danger = { since: s.t, until: s.t + 50 } as never;
    expect(flowOf(s, b)).not.toBeNull();
    expect(ids(s, b)).toBe(before);
    hunter(s, 'chase');
    expect(flowOf(s, b)).toBeNull();
    expect(ids(s, b)).toBe('hide');
  });
});

describe('people', () => {
  it('chat first, then share, then the one big favour', () => {
    const s = calm(8);
    s.t = START + 13 * 60; // 21:00
    const n = s.npcs.find((x) => !x.staff && !x.fixer && mood(s, x) === 'neutral')!, x: Thing = { kind: 'npc', id: n.id };
    n.loyal = true; n.laundry = undefined; n.stock = { food: 1, water: 1, couch: 1 };
    n.pos = CITY[s.d].grid.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y }); n.path = [];
    s.runner.needs = { thirst: 20, hunger: 20, energy: 20 };
    const seen: (string | undefined)[] = [];
    for (let i = 0; i < 3; i++) { seen.push(takeStep(s, x)?.id); run(s, 14); }
    expect(seen).toEqual(['chat', 'share', 'couch']);
    expect(s.escort?.npc ?? s.stay?.npc).toBe(n.id);
  });

  it('people with a laundry bag are out by day, one near where you start, and offer a swap before anything else', () => {
    for (const seed of [1, 2, 3, 4]) {
      const s = newSim(seed), bags = s.npcs.filter((n) => bagReady(s, n));
      expect(bags.length).toBeGreaterThanOrEqual(3);
      expect(Math.min(...bags.map((n) => dist(n.pos, s.runner.pos)))).toBeLessThan(40);
      const n = bags.find((q) => bagReady(s, q))!;
      expect(ids(s, { kind: 'npc', id: n.id })).toBe('bag');
    }
  });
  it('a swap changes your outfit most of the time', () => {
    let ok = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = newSim(seed); s.hunters = [];
      const n = s.npcs.find((q) => bagReady(s, q))!;
      s.runner.pos = { ...n.pos };
      takeStep(s, { kind: 'npc', id: n.id }); run(s, 9);
      if (s.runner.look !== 'hacker') ok++;
    }
    expect(ok).toBeGreaterThanOrEqual(28); expect(ok).toBeLessThan(40);
  });
});

describe('the metro runs in a circle', () => {
  const aboard = (seed: number) => {
    const s = calm(seed); at(s, 'S', 'subway');
    takeStep(s, { kind: 'spot', spot: 'subway', p: CITY[s.d].grid.spots('S')[0] });
    for (let i = 0; i < 200 && !s.travel; i++) tick(s, 0.25);
    return s;
  };
  it('you get on and get off, in German too (it once said "Bestenliste")', () => {
    const s = calm(9); at(s, 'S', 'subway');
    const word = () => markOf(s, { kind: 'spot', spot: 'subway', p: CITY[s.d].grid.spots('S')[0] })!.step.word;
    expect(word()).toBe('Get on');
    setLang('de');
    try { expect(word()).toBe('Einsteigen'); } finally { setLang('en'); }
  });
  it('the mark says why to get off, not where; a ticket covers you and shows no risk', () => {
    const s = aboard(9), d = CITY[s.travel!.to];
    expect(loopStep(s)).toMatchObject({ word: 'Get off', gain: d.edge }); expect(loopStep(s)!.gain).not.toContain(d.name);
    s.ticket = true;
    // Both sides of it, the same as at the entrance: what it does and what it costs.
    expect(loopStep(s)).toMatchObject({ loss: 'Your ticket tells hunters where you get off', notes: [{ icon: 'ticket', text: 'Your ticket holds until you get off' }] });
    s.ticket = false; s.perks = ['transit'];
    expect(loopStep(s)).toMatchObject({ loss: '', notes: [{ icon: 'ticket', text: 'Your pass holds for every check' }] });
  });
  it('the risk of a ticket check rises with every station, and the mark says so without a number', () => {
    const s = aboard(9), shown: number[] = [];
    expect(s.travel?.loop).toBeTruthy();
    for (let i = 0; i < 400 && s.travel && !s.travel.loop!.caught && !s.travel.loop!.off && shown.length < 4; i++) {
      const k = loopRisk(s)!;
      if (k !== shown[shown.length - 1]) { shown.push(k); expect(loopStep(s)!.loss).toBe(`Stay on: ${k <= 0.1 ? 'inspectors on this line' : k <= 0.35 ? 'inspector in the next carriage' : 'inspector in your carriage'}`); }
      tick(s, 0.25);
    }
    expect(shown).toEqual(LOOP.risk.slice(0, shown.length));
  });
  it('get off, and you are out at the station coming up', () => {
    const s = aboard(9), to = s.travel!.to, due = s.travel!.depart + LOOP.leg;
    getOff(s);
    expect(loopStep(s)).toBeNull();
    expect(leaveMark(s)!.step).toMatchObject({ word: 'Getting off', gain: CITY[to].edge });
    for (let i = 0; i < 200 && s.travel; i++) tick(s, 0.25);
    expect(s.d).toBe(to);
    // Pressing at once saves no time: the leg is as long as ever.
    expect(s.t).toBeGreaterThanOrEqual(due); expect(s.t).toBeLessThan(due + 1);
  });
  it('a ticket is used up when the doors open, and the machine tells where', () => {
    const s = aboard(9), to = s.travel!.to; s.ticket = true; s.travel!.loop!.trace = undefined;
    getOff(s); expect(s.ticket).toBe(true); expect(loopRisk(s)).toBe(0); expect(s.leads).toEqual([]);
    for (let i = 0; i < 200 && s.travel; i++) tick(s, 0.25);
    expect(s.ticket).toBe(false); expect(s.leads).toMatchObject([{ d: to, why: 'the ticket machine logged your trip' }]);
    expect(s.onboard?.thrown).toBeUndefined();
  });
  describe('ticket.exe: a ticket for 4 hours', () => {
    const forge = (s: SimState) => { s.jokers = ['ticket']; useJoker(s, 0); return s; };
    /** On a trip no hack runs, so there it was forged as you got on. */
    const held = (s: SimState) => { s.buffs = { ticket: s.t + 240 }; return s; };
    it('opens the barrier: no crime, and the pill says how long it lasts', () => {
      const s = calm(9), x = at(s, 'S', 'subway'), n = s.npcs.find((q) => !q.staff)!; s.hunters = []; s.ping.next = 1e9; s.t = 13 * 60;
      Object.assign(n, { pos: { x: s.runner.pos.x + 1, y: s.runner.pos.y }, path: [], idleUntil: 1e9 });
      expect(markOf(s, x)!.step.seen).toBe('crime');
      forge(s);
      expect(markOf(s, x)!.step).toMatchObject({ seen: 'neutral', loss: '', notes: [{ icon: 'ticket', text: 'Your ticket holds for 4h' }] });
      s.t += 100;
      expect(markOf(s, x)!.step.notes).toEqual([{ icon: 'ticket', text: 'Your ticket holds for 2h 20m' }]);
      takeStep(s, x); for (let i = 0; i < 200 && !s.travel; i++) tick(s, 0.1);
      expect(s.travel?.loop).toBeTruthy(); expect(s.crimeAt).toBeUndefined();
    });
    it('covers every ride until it runs out, and says so a whole leg ahead; then the inspectors start far off', () => {
      const s = held(aboard(9)), ends = s.buffs!.ticket!;
      let warned = 0;
      for (let i = 0; i < 4000 && s.travel && !warned; i++) { if (loopRisk(s)) warned = s.t; else tick(s, 0.25); }
      expect(s.travel!.loop!.passed).toBeGreaterThan(15); expect(s.travel!.loop!.caught).toBeFalsy();
      // The next check comes when the train stops, after the ticket's last minute; there is a leg left to get off.
      expect(warned).toBeLessThanOrEqual(ends); expect(s.travel!.arrive).toBeGreaterThanOrEqual(ends); expect(s.travel!.arrive - warned).toBeGreaterThan(LOOP.leg - 1);
      expect(loopStep(s)!.loss).toBe('Stay on: inspectors on this line'); expect(loopRisk(s)).toBe(LOOP.risk[0]);
    });
    it('without one the inspectors still count every stop, also when a frame brings the train in a moment late', () => {
      const s = aboard(9); s.buffs = {}; s.ticket = false;
      for (let i = 0; i < 4000 && s.travel && !s.travel.loop!.caught && s.travel.loop!.passed < 6; i++) { expect(loopRisk(s)).toBeGreaterThan(0); expect(s.travel.loop!.free ?? 0).toBe(0); tick(s, 0.07); }
      expect(s.travel!.loop!.passed + (s.travel!.loop!.caught ? 1 : 0)).toBeGreaterThan(0);
    });
    it('no machine sold it: nobody learns where you got off, and a found ticket stays in your pocket', () => {
      const s = held(aboard(9)); s.ticket = true; s.travel!.loop!.trace = undefined;
      expect(loopStep(s)!.loss).toBe('');
      getOff(s); for (let i = 0; i < 200 && s.travel; i++) tick(s, 0.25);
      expect(s.travel).toBeNull(); expect(s.leads).toEqual([]); expect(s.ticket).toBe(true); expect(stopsCarried(s)).toBe(0);
    });
    it('is never handed to somebody with a pass, and never wasted by them', () => {
      const s = calm(9); expect(hacksOnOffer(s)).toContain('ticket');
      s.perks = ['transit']; expect(hacksOnOffer(s)).not.toContain('ticket');
      forge(s); expect(s.jokers).toEqual(['ticket']); expect(s.buffs?.ticket).toBeUndefined();
    });
  });
  it('the next stops are the ones the train really makes, in order', () => {
    const s = aboard(9), said = stopsAhead(s), seen: number[] = [];
    expect(said.length).toBe(Math.min(3, CITY.filter((d) => d.hasSubway).length));
    s.ticket = true; // no ticket check
    for (let i = 0; i < 400 && seen.length < said.length; i++) { if (seen[seen.length - 1] !== s.travel!.to) { expect(stopsAhead(s)[0]).toBe(s.travel!.to); seen.push(s.travel!.to); } tick(s, 0.25); }
    expect(seen).toEqual(said);
  });
  it('caught: thrown out at the next station with a hunter waiting, some way off', () => {
    let caught = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const s = aboard(seed);
      if (!s.travel?.loop) continue;
      s.hunters = newSim(seed).hunters;
      for (let i = 0; i < 2000 && s.travel; i++) tick(s, 0.25);
      expect(s.travel).toBeNull(); // nobody rides for ever
      caught++;
      const near = Math.min(...s.hunters.filter((h) => h.district === s.d).map((h) => dist(h.pos, s.runner.pos)));
      expect(near).toBeGreaterThan(5);
      // Their way up is flagged, so the camera shows the street and who waits in it.
      expect(s.onboard).toMatchObject({ phase: 'out', thrown: true });
      expect(near).toBeLessThan(INSPECTOR.away + 20);
    }
    expect(caught).toBeGreaterThan(5);
  });
});

describe('the metro mark is honest about who follows (metro audit, 2)', () => {
  /** At the entrance, nobody else about and no hunter in the district. */
  const entrance = (seed: number) => {
    const s = calm(seed), x = at(s, 'S', 'subway');
    s.hunters = []; for (const n of s.npcs) { n.pos = { ...far(s, s.runner.pos) }; n.path = []; n.idleUntil = 1e9; }
    return { s, x };
  };
  const board = (s: SimState, x: Thing) => markOf(s, x)!.step;
  it('nobody about: it says so', () => {
    const { s, x } = entrance(9);
    expect(tracesOf(s, 'subway')).toEqual([]);
    expect(board(s, x)).toMatchObject({ loss: '', notes: [{ icon: 'hide', text: 'Nobody sees you' }] });
  });
  it('a boss chasing two steps away gets you on the steps: no escape is promised, and it is true', () => {
    const { s, x } = entrance(9), h = newSim(9).hunters[0];
    Object.assign(h, { district: s.d, mode: 'chase', rank: BOSS, name: 'Holt', pos: CITY[s.d].grid.nearestWalkable({ x: s.runner.pos.x + 2, y: s.runner.pos.y }), blindUntil: 0 });
    s.hunters = [h];
    expect(tracesOf(s, 'subway')[0]).toMatchObject({ kind: 'seen', by: h });
    expect(board(s, x)).toMatchObject({ gain: '', loss: 'Boss Holt grabs you on the steps' });
    expect(board(s, x).notes).toBeUndefined();
    // The same hunter only walking past is no grab.
    h.mode = 'patrol';
    expect(board(s, x)).toMatchObject({ loss: 'Boss Holt sees you: hunters follow' }); expect(board(s, x).gain).toContain('Escape to');
  });
  it('whoever really catches you at the entrance was on the pill first; one far behind is not', () => {
    let caught = 0, away = 0;
    for (let seed = 1; seed <= 8; seed++) for (const far of [8, 10, 16, 22]) {
      const h = newSim(seed).hunters[seed % 3], { s, x } = entrance(9 + (seed % 5)), g = CITY[s.d].grid, me = g.nearestWalkable(x.kind === 'spot' ? x.p : s.runner.pos);
      const from = CITY[s.d].streets.filter((p) => dist(p, me) <= far && dist(p, me) > far / 2 && g.path(p, me).length === far);
      if (!from.length) continue;
      s.runner.pos = { ...me }; s.people = s.people.map(() => []); s.npcs = []; s.ping.next = 1e9; s.t = 13 * 60;
      Object.assign(h, { district: s.d, mode: 'chase', suspicion: 100, pos: { ...from[(seed * 7) % from.length] }, target: { ...me }, path: [], blindUntil: 0, z: 0, climb: null });
      s.hunters = [h];
      const said = board(s, x).loss.endsWith('grabs you on the steps');
      queue(s, board(s, x).action!);
      for (let i = 0; i < 400 && !s.travel && !s.result; i++) tick(s, 0.1);
      if (s.result) { caught++; expect(said).toBe(true); } else away++;
      if (far === 22) expect(said).toBe(false);
    }
    expect(caught).toBeGreaterThan(4); expect(away).toBeGreaterThan(4);
  });
  it('a hunter behind a corner close by, or still after you, may see you; far off and calm says nothing', () => {
    const { s, x } = entrance(9), h = newSim(9).hunters[0], g = CITY[s.d].grid, me = s.runner.pos;
    const hid = CITY[s.d].streets.filter((p) => !g.lineOfSight(p, me)).sort((a, b) => dist(a, me) - dist(b, me));
    Object.assign(h, { district: s.d, mode: 'patrol', rank: BOSS, name: 'Holt', pos: hid[0], blindUntil: 0 });
    s.hunters = [h];
    expect(dist(hid[0], me)).toBeLessThan(14);
    expect(board(s, x).loss).toBe('Boss Holt may see you get on');
    h.pos = hid[hid.length - 1];
    expect(board(s, x).loss).toBe('');
    // A chase goes on in the next district (follow.ts): the closer they are, the surer they get on too.
    h.mode = 'chase';
    expect(board(s, x).loss).toBe('They may take the next train');
    h.pos = hid.find((p) => { h.pos = p; const late = onYourHeels(s, me)[0].lag - DURATION.go - RIDE.board; return late > 5 && late < 8; })!;
    expect(board(s, x).loss).toBe('Boss Holt may get on too');
  });
  it('whenever leaving would leave a trace, the pill has a loss', () => {
    const { s, x } = entrance(9);
    s.wanted = 2;
    expect(tracesOf(s, 'subway').map((q) => q.kind)).toEqual(['cameras']);
    expect(board(s, x).loss).toBe('Cameras flag you: hunters follow');
    s.crimeAt = s.t;
    expect(board(s, x).loss).toBe('A witness tells hunters');
    s.wanted = 0; s.crimeAt = undefined; s.ticket = true;
    expect(board(s, x)).toMatchObject({ loss: 'Your ticket tells hunters where you get off', notes: [{ icon: 'ticket', text: 'Your ticket holds until you get off' }] });
  });
});

describe('getting off and on again is no way round the ticket check (metro audit, 8)', () => {
  const S = (s: SimState): Thing => ({ kind: 'spot', spot: 'subway', p: CITY[s.d].grid.spots('S')[0] });
  /** One stop and off again; false when an inspector got you. */
  const hop = (s: SimState) => {
    s.hunters = []; s.npcs = []; s.runner.pos = { ...CITY[s.d].grid.nearestWalkable(CITY[s.d].grid.spots('S')[0]) };
    takeStep(s, S(s));
    for (let i = 0; i < 200 && !s.travel; i++) tick(s, 0.25);
    tick(s, 0.25);
    const l = s.travel!.loop!;
    getOff(s);
    for (let i = 0; i < 200 && (s.travel || s.onboard); i++) tick(s, 0.25);
    return !l.caught;
  };
  it('each hop is checked at the risk of the stop you would have stayed on for', () => {
    const N = 200, caught = [0, 0, 0, 0];
    for (let seed = 1; seed <= N; seed++) {
      const s = calm(9); s.ping.next = 1e9; s.rng = seed * 7919;
      for (let k = 0; k < 4; k++) {
        expect(stopsCarried(s)).toBe(k);
        expect(boardStage(s)).toBe(k ? k - 1 : null);
        if (!hop(s)) caught[k]++;
      }
    }
    expect(caught[0]).toBe(0);
    LOOP.risk.slice(0, 3).forEach((p, i) => expect(Math.abs(caught[i + 1] / N - p)).toBeLessThan(0.08));
  });
  it('staying on after a hop goes on from there, and a game hour forgets one stop', () => {
    const s = calm(9); s.ping.next = 1e9;
    s.stops = { n: 3, at: s.t };
    expect(boardStage(s)).toBe(2);
    expect(stopsCarried({ ...s, t: s.t + 59 })).toBe(3);
    expect(stopsCarried({ ...s, t: s.t + 60 })).toBe(2);
    expect(stopsCarried({ ...s, t: s.t + 1000 })).toBe(0);
    s.hunters = []; s.npcs = [];
    at(s, 'S', 'subway');
    expect(markOf(s, S(s))!.step.loss).toBe('Inspector in the next carriage');
    s.ticket = true;
    expect(boardStage(s)).toBeNull();
    s.ticket = false; s.perks = ['transit'];
    expect(boardStage(s)).toBeNull();
    s.perks = [];
    takeStep(s, S(s));
    for (let i = 0; i < 200 && !s.travel; i++) tick(s, 0.25);
    expect(checkStage(s)).toBe(3);
    expect(loopRisk(s)).toBe(LOOP.risk[3]);
  });
  it('caught: the pill says so until the doors open, and only names a hunter who is there', () => {
    const s = calm(9); at(s, 'S', 'subway'); takeStep(s, S(s));
    for (let i = 0; i < 200 && !s.travel; i++) tick(s, 0.25);
    expect(caughtStep(s)).toBeNull();
    s.travel!.loop!.caught = true;
    const to = s.travel!.to, name = CITY[to].name, h = newSim(9).hunters[0];
    s.hunters = [{ ...h, district: to }];
    expect(loopStep(s)).toBeNull();
    expect(caughtStep(s)).toMatchObject({ word: 'Ticket check', loss: `Out at ${name}, hunter waiting`, action: null });
    s.hunters = [];
    expect(caughtStep(s)!.loss).toBe(`Out at ${name}`);
    for (let i = 0; i < 200 && s.travel; i++) { expect(caughtStep(s)).not.toBeNull(); tick(s, 0.25); }
    expect(s.d).toBe(to);
    expect(s.toasts.some((q) => q.text === `🎫 Thrown out at ${name}.`)).toBe(true);
  });
});

describe('a chat keeps its mark (decision 218)', () => {
  const person = (s: SimState) => {
    const n = s.npcs.find((x) => !x.staff && !x.fixer)!, x: Thing = { kind: 'npc', id: n.id };
    s.runner.needs = { thirst: 100, hunger: 100, energy: 100 };
    Object.assign(n, { role: 'visitor', contact: undefined, bag: undefined, affinity: 0, loyal: false, tipped: true, warmUntil: 1e9, snubUntil: 0, suspiciousUntil: 0, hostileUntil: 0 });
    s.pin = null;
    return { n, x };
  };
  const talkTo = (s: SimState, id: number, patience = 2) => { s.talk = { npc: id, patience, max: patience, last: s.t, on: true }; };

  it('says on the way until the step starts', () => {
    const s = calm(4), b = at(s, 'b', 'bin'), g = CITY[s.d].grid;
    s.runner.needs = { thirst: 20, hunger: 20, energy: 20 };
    s.runner.pos = g.nearestWalkable({ x: s.runner.pos.x + 24, y: s.runner.pos.y + 24 });
    takeStep(s, b);
    expect(markOf(s, b)).toMatchObject({ progress: 0, going: true });
    for (let i = 0; i < 400 && !s.runner.current; i++) run(s, 0.25);
    expect(s.runner.current).not.toBeNull();
    expect(markOf(s, b)!.going).toBeUndefined();
  });

  it('shows the stage, what staying may win, and that the next no ends it', () => {
    const s = calm(4), { n, x } = person(s);
    expect(talkMark(s, x)).toBeNull();
    talkTo(s, n.id);
    expect(talkMark(s, x)).toMatchObject({ step: { word: 'Chatting' }, progress: 0 });
    expect(chatNow(s, x)).toMatchObject({ hearts: 0, stage: 'Stranger', last: false, spent: false, risk: 'Checks the time' });
    expect(chatNow(s, x)!.next).toBe('Might share lunch');
    n.affinity = 1; s.talk!.patience = 1;
    expect(chatNow(s, x)).toMatchObject({ stage: 'Warm', last: true, risk: 'About to walk off' });
    n.affinity = 2;
    // A friend may ask for something first (decision 337); once somebody did today, only the news is left: small talk makes nobody loyal (decision 343).
    expect(chatNow(s, x)!.next).toBe('May need a favour');
    s.favourDay = 1;
    expect(chatNow(s, x)!.next).not.toBe('Lies to hunters for you');
  });

  it('a loyal friend with no rumour left is not worth staying for', () => {
    const s = calm(4), { n, x } = person(s);
    n.affinity = 3; n.loyal = true; s.exit.known = true; talkTo(s, n.id, 99);
    expect(chatNow(s, x)).toMatchObject({ hearts: 3, spent: true, risk: '' });
    n.tipped = false; s.clues[0].known = false;
    expect(chatNow(s, x)).toMatchObject({ spent: false, next: 'May have a lead' });
  });

  it('never puts a number in what a chat may bring or cost, whoever they are (decision 219)', () => {
    const s = calm(4), { n, x } = person(s), said: string[] = [];
    s.runner.needs = { thirst: 20, hunger: 20, energy: 20 };
    for (const affinity of [0, 1, 2, 3]) for (const patience of [1, 2, 3]) for (const h of [13, 23]) {
      Object.assign(n, { affinity, loyal: affinity === 3, stock: { food: 1, water: 1, couch: 1 } }); s.t = h * 60;
      talkTo(s, n.id, patience); s.flow = null;
      const c = chatNow(s, x)!; said.push(c.next, c.risk);
      const m = markOf(s, x); if (m) said.push(m.step.gain, m.step.loss);
    }
    s.talk = null; n.warmUntil = 0; n.suspiciousUntil = 1e9; const m = markOf(s, x)!; said.push(m.step.gain, m.step.loss);
    expect(said.filter((q) => /\d|%/.test(q))).toEqual([]);
  });

  it('strangers seldom share, warm people often, friends always', () => {
    const s = calm(4), { n } = person(s);
    expect(shareChance(s, n)).toBe(0.15); n.affinity = 1; expect(shareChance(s, n)).toBe(0.65); n.affinity = 2; expect(shareChance(s, n)).toBe(1);
  });

  it('one couch or ride per person in eight hours', () => {
    const s = calm(4), { n, x } = person(s);
    s.t = 21 * 60; n.affinity = 2; n.stock.couch = 2; talkTo(s, n.id);
    expect(canAskBig(s, n, 'couch')).toBe(true);
    queue(s, { kind: 'npc', npc: n.id, verb: 'couch' }); s.runner.pos = { ...n.pos };
    for (let i = 0; i < 200 && !n.bigAt; i++) tick(s, 0.25);
    expect(n.bigAt! - s.t).toBeGreaterThan(479); expect(x.kind).toBe('npc');
  });

  it('a loyal friend points to the nearest hunter and says which way, then has nothing new for an hour', () => {
    const s = calm(4), { n, x } = person(s);
    n.affinity = 3; n.loyal = true; s.runner.pos = { ...n.pos };
    const h = hunter(s, 'patrol'); h.pos = { x: n.pos.x + 60, y: n.pos.y - 60 };
    expect(chatNow(s, x)).toBeNull(); talkTo(s, n.id, 99);
    expect(chatNow(s, x)).toMatchObject({ spent: false, next: 'May spot a hunter' });
    for (let i = 0; i < 1200 && !s.talk?.point; i++) { h.pos = { x: n.pos.x + 60, y: n.pos.y - 60 }; h.suspicion = 0; tick(s, 0.25); }
    expect(s.talk!.point!.at).toEqual({ x: n.pos.x + 60, y: n.pos.y - 60 });
    expect(s.toasts.some((q) => q.who?.id === n.id && /north-east/.test(q.say ?? ''))).toBe(true);
    expect(hunterSeen(s, n)).toBeNull();
    expect(chatNow(s, x)!.spent).toBe(true);
    expect([compass({ x: 0, y: 0 }, { x: 0, y: -9 }), compass({ x: 0, y: 0 }, { x: -9, y: 0 }), compass({ x: 0, y: 0 }, { x: 5, y: 5 })]).toEqual(['north', 'west', 'south-east']);
  });
});
