import { debriefData } from './story';
import { describe, expect, it } from 'vitest';
import { freshNotice, placeAt, parkedCar, DRAIN, scheduleTarget, serving, crowdCover, LONE, CLUE_HINT, aloneInPing, PING, pickJoker, pingEvery, useJoker, getOff, givesAgain, TALK, WARM, DAY, START, SURVIVE_DAYS, mood, newSim, boothDoor, queue, tick, spotsNear, fenceHop, noticeRange, DISGUISED_RANGE, LETHAL, runnerSlow, defaultSetup, districtLight, ambientLight, lightAt, lightLevel, lightRange, nightK, NIGHT, inBeam, faceOf, torchOn, CALL, MIN_PER_SEC, grid, useJoker as playJoker, inChase, CHASE_RUN, outfitKnown, OUTFIT, GATE_GO_DEPTH, huntersHere, radioCall, REACT_GAP, CLUES, rumoured, catchLine, JOKER_TIME, CHILL, IDLE, WANTED_DECAY, layingLow, RIVALS, rivalsLeft, gpsGoal, GOAL_LEASH, cancel, inputLocked, SPEED, FAST_FF, BLACKOUT_SIGHT } from './sim';
import { glide } from './simCore';
import { HUNTER_VIEW, SCALE, VIEW, cellOf, centre, dist } from './world';
import { PIGEONS, flockState, flocksOf } from './pigeons';
import { CITY, GATE_CELL, GATES, OUTWARD, Side, gateDepth, gateStreet } from './city';
const spots = (t: Parameters<typeof CITY[0]['grid']['spots']>[0]) => CITY[0].grid.spots(t);
const lineOfSight = (a: { x: number; y: number }, b: { x: number; y: number }) => CITY[0].grid.lineOfSight(a, b);

const run = (s: ReturnType<typeof newSim>, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
/** Keep hunters far away and harmless for rules tests. */
const calm = (s: ReturnType<typeof newSim>) => { s.hunters.forEach((h) => { h.pos = { x: 4, y: 4 + h.id * 30 }; h.path = []; }); s.hunters = []; };

describe('survival sim', () => {
  it('starts day 1 at 08:00 in hacker look, out of hunter sight', () => {
    for (let seed = 1; seed < 10; seed++) {
      const s = newSim(seed);
      expect(s.t).toBe(START);
      expect(s.runner.look).toBe('hacker');
      for (const h of s.hunters.filter((x) => x.district === 0)) expect(dist(h.pos, s.runner.pos) > VIEW && !lineOfSight(h.pos, s.runner.pos)).toBe(true);
    }
  });

  it('an empty need slows you and warns, and only kills after its grace time', () => {
    const s = newSim(2);
    calm(s);
    s.runner.needs.thirst = 1;
    run(s, 30);
    expect(s.result).toBeNull();
    expect(s.runner.emptySince.thirst).not.toBeNull();
    expect(runnerSlow(s)).toBeLessThan(1);
    expect(s.toasts.some((t) => t.text.includes('Parched'))).toBe(true);
    run(s, LETHAL.thirst);
    expect(s.result?.text).toContain('thirst');
  });

  it('tapping a new action replaces the current one at once', () => {
    const s = newSim(9);
    calm(s);
    queue(s, { kind: 'walk', to: s.runner.pos });
    const f = spots('F')[0];
    const a = spotsNear(s, f).find((x) => x.verb === 'drink')!;
    queue(s, { kind: 'spot', ...a });
    expect(s.runner.queue).toHaveLength(1);
    expect(s.runner.queue[0].kind).toBe('spot');
  });

  it('drinking at the fountain refills thirst', () => {
    const s = newSim(3);
    calm(s);
    s.runner.needs.thirst = 20;
    const f = spots('F')[0];
    s.runner.pos = CITY[0].grid.nearestWalkable({ x: f.x + 12, y: f.y });
    const a = spotsNear(s, f).find((x) => x.verb === 'drink')!;
    queue(s, { kind: 'spot', ...a });
    run(s, 120);
    expect(s.runner.queue.length).toBe(0);
    expect(s.runner.needs.thirst).toBeGreaterThan(50);
  });

  it('a disguise shrinks how far hunters notice you', () => {
    const s = newSim(4);
    expect(noticeRange(s)).toBe(HUNTER_VIEW);
    s.runner.look = 'worker';
    expect(noticeRange(s)).toBe(DISGUISED_RANGE);
  });

  it('NPCs are tired at night', () => {
    const s = newSim(5);
    s.t = START + 15 * 60; // 23:00
    expect(mood(s, s.npcs[0])).toBe('tired');
  });

  it('a hunter standing next to an undisguised runner catches them', () => {
    const s = newSim(6);
    s.hunters[0].pos = { x: s.runner.pos.x + 2, y: s.runner.pos.y };
    run(s, 1);
    expect(s.result?.kind).toBe('caught');
  });

  it('the exit only works after surviving the days', () => {
    const s = newSim(7);
    calm(s);
    s.runner.clues = 3;
    s.d = s.exit.d;
    s.npcs = s.people[s.d];
    s.runner.pos = { ...s.exit.at };
    run(s, 5);
    expect(s.result).toBeNull();
    s.t = START + SURVIVE_DAYS * DAY;
    s.runner.needs = { thirst: 100, hunger: 100, energy: 100 };
    run(s, 5);
    expect(s.result?.kind).toBe('win');
  });

  it('the backdoor needs no action: walking into it once it opens is the escape', () => {
    const s = newSim(7);
    calm(s);
    s.runner.clues = 3;
    s.d = s.exit.d;
    s.npcs = s.people[s.d];
    s.t = START + SURVIVE_DAYS * DAY;
    s.runner.needs = { thirst: 100, hunger: 100, energy: 100 };
    // Unseen, it is nothing you could point at.
    s.exit.found = false; expect(spotsNear(s, s.exit.at).some((x) => x.spot === 'exit')).toBe(false);
    // A few tiles off: nothing yet. Then just walk there.
    const g = CITY[s.d].grid;
    s.runner.pos = g.nearestWalkable({ x: s.exit.at.x + 6, y: s.exit.at.y });
    run(s, 0.5);
    expect(s.result).toBeNull();
    queue(s, { kind: 'walk', to: s.exit.at });
    run(s, 20);
    expect(s.result?.kind).toBe('win');
  });

  it('without the whole key the backdoor does nothing, even when open', () => {
    const s = newSim(7);
    calm(s);
    s.runner.clues = CLUES - 1;
    s.d = s.exit.d;
    s.npcs = s.people[s.d];
    s.t = START + SURVIVE_DAYS * DAY;
    s.runner.needs = { thirst: 100, hunger: 100, energy: 100 };
    s.runner.pos = { ...s.exit.at };
    run(s, 5);
    expect(s.result).toBeNull();
  });

  it('walking out of a gate takes you to the neighbouring district', () => {
    const s = newSim(8);
    calm(s);
    const gate = centre(GATE_CELL.N);
    s.runner.pos = CITY[0].grid.nearestWalkable(gate);
    // No menu for it any more: you just walk in past the sign.
    expect(spotsNear(s, gate).some((x) => x.spot === 'gate')).toBe(false);
    queue(s, { kind: 'walk', to: gate });
    run(s, 10);
    expect(s.travel?.mode).toBe('walk');
    run(s, 40);
    expect(s.d).toBe(CITY[0].gates.N);
    expect(s.npcs).toBe(s.people[s.d]);
  });

  it('a hunter who sees you leave follows you to the next district', () => {
    const s = newSim(10);
    const gate = centre(GATE_CELL.E);
    s.runner.pos = CITY[0].grid.nearestWalkable(gate);
    s.runner.look = 'worker';
    // A hunter watching from down the street, out of grabbing range.
    const h = s.hunters[0];
    h.pos = CITY[0].grid.nearestWalkable({ x: s.runner.pos.x - 25, y: s.runner.pos.y });
    h.path = [];
    s.hunters = [h, ...s.hunters.filter((x) => x.district !== 0)];
    const dest = CITY[0].gates.E!;
    queue(s, { kind: 'walk', to: gate });
    run(s, 80);
    expect(s.d).toBe(dest);
    expect(s.hunters.filter((x) => x.district === dest).length).toBeGreaterThan(1);
  });

  it('you hop a fence to the far side, and anyone watching remembers it', () => {
    const s = newSim(11);
    calm(s);
    const g = CITY[0].grid;
    const fc = g.cells('f').find((c) => fenceHop(s, c))!;
    // No menu for it any more: running into the fence hops it.
    expect(spotsNear(s, centre(fc)).some((o) => o.verb === 'hop')).toBe(false);
    const opt = fenceHop(s, fc)!;
    s.runner.pos = opt.at;
    s.runner.look = 'local';
    // Recompute from the near side, then hop.
    const hop = fenceHop(s, fc)!;
    queue(s, { kind: 'spot', ...hop });
    run(s, 5);
    expect(dist(s.runner.pos, hop.land!)).toBeLessThan(2);
    // Landed on the other side of the fence's run, which goes through the middle of its cell (what you see is what you get).
    const c = centre(fc), alongX = Math.abs(hop.at.x - c.x) > Math.abs(hop.at.y - c.y);
    const side = (p: { x: number; y: number }) => Math.sign(alongX ? p.x - c.x : p.y - c.y);
    expect(side(s.runner.pos)).toBe(-side(hop.at));
    expect(side(hop.at)).not.toBe(0);
    expect(s.runner.oocUntil).toBeGreaterThan(s.t);
  });

  it('fences and closed doors block sight; standing in the doorway you see through', () => {
    const g = CITY[0].grid;
    const fc = g.cells('f')[0];
    const a = { x: fc.x * 8 - 2, y: fc.y * 8 + 4 }, b = { x: fc.x * 8 + 10, y: fc.y * 8 + 4 };
    expect(g.lineOfSight(a, b)).toBe(false);
    const dc = g.cells('d').find((c) => g.rows[c.y][c.x - 1] === '.' || g.rows[c.y - 1]?.[c.x] === '.')!;
    const out = g.rows[dc.y][dc.x - 1] === '.' ? { x: dc.x * 8 - 3, y: dc.y * 8 + 4 } : { x: dc.x * 8 + 4, y: dc.y * 8 - 3 };
    // The middle of the cell past the gate, or beside the bench that stands there.
    const inn = g.nearestWalkable(g.rows[dc.y][dc.x - 1] === '.' ? { x: dc.x * 8 + 12, y: dc.y * 8 + 4 } : { x: dc.x * 8 + 4, y: dc.y * 8 + 12 });
    expect(g.walkable(inn)).toBe(true);
    expect(g.lineOfSight(out, inn)).toBe(false);
    expect(g.lineOfSight({ x: dc.x * 8 + 4, y: dc.y * 8 + 4 }, inn)).toBe(true);
    expect(g.path(out, inn).length).toBeGreaterThan(0);
  });

  it('a fake tip from a phone booth sends a hunter far away, once every few hours', () => {
    const s = newSim(12);
    const g = CITY[0].grid;
    const phone = g.spots('T')[0];
    s.runner.pos = boothDoor(g, phone);
    s.runner.look = 'local';
    const h = s.hunters.find((x) => x.district === 0)!;
    s.hunters = [h];
    h.pos = g.nearestWalkable({ x: s.runner.pos.x + 30, y: s.runner.pos.y });
    const tip = spotsNear(s, phone).find((o) => o.verb === 'tip')!;
    queue(s, { kind: 'spot', ...tip });
    run(s, 6);
    expect(h.mode).toBe('investigate');
    expect(dist(h.target!, s.runner.pos)).toBeGreaterThan(80);
    queue(s, { kind: 'spot', ...tip });
    run(s, 6);
    expect(s.toasts.some((t) => t.text.includes("line's dead") || t.text.includes('Not again yet'))).toBe(true);
  });

  it('hiding in a dumpster keeps you out of sight, but not from a hunter on your heels', () => {
    const s = newSim(13);
    const g = CITY[0].grid;
    const bin = g.spots('b')[0];
    s.runner.pos = g.nearestWalkable(bin);
    s.runner.look = 'local';
    s.hunters = [];
    const hide = spotsNear(s, bin).find((o) => o.verb === 'hide')!;
    queue(s, { kind: 'spot', ...hide });
    run(s, 5);
    expect(s.runner.hiding).toBe(true);
    // Any new action climbs out.
    queue(s, { kind: 'walk', to: s.runner.pos });
    expect(s.runner.hiding).toBe(false);
    queue(s, { kind: 'spot', ...hide });
    run(s, 5);
    const h = newSim(13).hunters[0];
    h.district = 0; h.mode = 'chase'; h.chaseStart = s.t - 5; h.chaseUntil = s.t + 30; h.giveUpAt = s.t + 30;
    h.target = { ...s.runner.pos }; h.pos = g.nearestWalkable({ x: s.runner.pos.x + 6, y: s.runner.pos.y }); h.path = [];
    s.hunters = [h];
    run(s, 10);
    expect(s.result?.text).toContain('dumpster');
  });

  it('the notice board narrows a rumour down', () => {
    const s = newSim(14);
    calm(s);
    const board = CITY[0].grid.spots('N')[0];
    s.clues[0] = { d: 0, at: { ...board }, hint: { x: board.x + 12, y: board.y }, r: 24, known: true };
    s.runner.pos = CITY[0].grid.nearestWalkable(board);
    queue(s, { kind: 'spot', ...spotsNear(s, board).find((o) => o.verb === 'read')! });
    run(s, 8);
    expect(s.clues[0].r).toBe(12);
    expect(dist(s.clues[0].hint, s.clues[0].at)).toBeLessThanOrEqual(12);
    // What it said, for the map: the area now and the one before (decision 328).
    expect(freshNotice(s)).toEqual([{ d: 0, door: false, hint: s.clues[0].hint, r: 12, from: { hint: { x: board.x + 12, y: board.y }, r: 24 } }]);
  });

  it('starts a run not knowing where any shard is (decision 129)', () => {
    const s = newSim(14);
    expect(s.clues.length).toBe(CLUES);
    expect(s.clues.every((c) => !c.known)).toBe(true);
    expect(CITY.every((c) => rumoured(s, c.id) === 0)).toBe(true);
  });

  it('a notice board gives one new shard rumour, once', () => {
    const s = newSim(14);
    calm(s);
    s.clues = s.clues.filter((c) => c.d !== s.d);
    const board = grid(s).spots('N')[0];
    s.runner.pos = grid(s).nearestWalkable(board);
    const read = () => { queue(s, { kind: 'spot', ...spotsNear(s, board).find((o) => o.verb === 'read')! }); run(s, 10); };
    read();
    expect(s.clues.filter((c) => c.known).length).toBe(1);
    expect(s.log.some((e) => e.kind === 'rumour')).toBe(true);
    const c = s.clues.find((x) => x.known)!;
    expect(freshNotice(s)).toEqual([{ d: c.d, door: false, hint: c.hint, r: c.r, from: undefined }]);
    // Taken before anybody looked at the map: no news any more.
    const all = s.clues; s.clues = all.filter((x) => x !== c); expect(freshNotice(s)).toEqual([]); s.clues = all;
    read();
    expect(s.clues.filter((c) => c.known).length).toBe(1);
  });

  it('a contact from an earlier run always passes on a rumour in a chat', () => {
    const s = newSim(14);
    calm(s);
    const n = s.people[s.d].find((x) => !x.staff && !x.fixer && mood(s, x) !== 'busy' && mood(s, x) !== 'suspicious' && mood(s, x) !== 'hostile')!;
    n.contact = true; n.loyal = true;
    s.runner.pos = grid(s).nearestWalkable(n.pos);
    queue(s, { kind: 'npc', npc: n.id, verb: 'chat' });
    run(s, 15);
    expect(n.tipped).toBe(true);
    expect(s.clues.filter((c) => c.known).length).toBe(1);
  });

  it('the hunter who catches you radios in a win, not small talk', () => {
    const s = newSim(14), h = s.hunters[0];
    expect(catchLine(h)).toMatch(/^📻 .*(secured|custody|hacker)/i);
    expect(catchLine(h, 'dumpster')).toMatch(/^📻 /);
  });

  it('a chat runs on by itself, holds them still, and ends when you walk off', () => {
    const s = newSim(15);
    calm(s);
    s.t = START + 2 * 60; // 10:00, nobody tired
    const n = s.npcs.find((x) => { x.affinity = 1; const ok = !x.staff && !x.fixer && mood(s, x) === 'friendly'; x.affinity = 0; return ok; })!;
    n.pos = CITY[0].grid.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y });
    n.affinity = 1; n.loyal = true; // never tires of you
    queue(s, { kind: 'npc', npc: n.id, verb: 'chat' });
    run(s, 12);
    expect(s.talk?.npc).toBe(n.id);
    const at = { ...n.pos }, xp = s.toasts.length;
    run(s, TALK.every * 3);
    expect(s.toasts.length).toBeGreaterThan(xp);
    expect(s.talk?.npc).toBe(n.id);
    expect(n.pos).toEqual(at);
    // Walking off ends it.
    s.runner.pos = CITY[0].grid.FLOOR.find((p) => dist(p, n.pos) > 30)!;
    run(s, 1);
    expect(s.talk).toBeNull();
  });

  it('a stranger tires of a long chat or warms to you: about half end cold', () => {
    let cold = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = newSim(seed);
      calm(s);
      s.t = START + 2 * 60;
      const n = s.npcs.find((x) => !x.staff && !x.fixer && mood(s, x) === 'neutral')!;
      n.pos = CITY[0].grid.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y });
      queue(s, { kind: 'npc', npc: n.id, verb: 'chat' });
      run(s, 200);
      if (!s.talk && n.snubUntil > START) cold++;
    }
    expect(cold).toBeGreaterThanOrEqual(3);
    expect(cold).toBeLessThanOrEqual(9);
  });
  it('busy and suspicious people rarely warm up', () => {
    let warm = 0;
    const N = 200;
    for (let seed = 1; seed <= N; seed++) {
      const s = newSim(seed);
      calm(s);
      const n = s.npcs.find((x) => !x.staff && !x.fixer)!;
      n.suspiciousUntil = s.t + 500;
      n.pos = CITY[0].grid.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y });
      queue(s, { kind: 'npc', npc: n.id, verb: 'chat' });
      for (let i = 0; i < 80 && !(n.warmUntil || n.snubUntil > s.t); i++) tick(s, 0.25);
      if (n.warmUntil) warm++;
    }
    expect(warm / N).toBeGreaterThan(WARM.odds - 0.09);
    expect(warm / N).toBeLessThan(WARM.odds + 0.1);
  });
  it('strangers share mostly water, friends mostly food, and nothing twice in a row', () => {
    const got = { stranger: { food: 0, water: 0 }, friend: { food: 0, water: 0 } };
    for (let seed = 1; seed <= 240; seed++) for (const who of ['stranger', 'friend'] as const) {
      const s = newSim(seed);
      calm(s);
      s.t = START + 2 * 60;
      const n = s.npcs.find((x) => !x.staff && !x.fixer && mood(s, x) === 'neutral')!;
      n.stock = { food: 3, water: 3, couch: 0 };
      if (who === 'friend') n.loyal = true;
      n.pos = CITY[0].grid.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y });
      s.runner.needs = { thirst: 20, hunger: 20, energy: 90 };
      s.talk = { npc: n.id, patience: 3, last: s.t };
      queue(s, { kind: 'npc', npc: n.id, verb: 'share' });
      run(s, 12);
      if (n.stock.food < 3) got[who].food++;
      if (n.stock.water < 3) got[who].water++;
      expect(givesAgain(s, n)).toBe(false);
    }
    expect(got.friend.food).toBeGreaterThan(got.friend.water * 1.5);
    expect(got.stranger.water).toBeGreaterThan(got.stranger.food * 1.5);
    // A friend always says yes, a stranger not.
    expect(got.friend.food + got.friend.water).toBe(240);
    expect(got.stranger.food + got.stranger.water).toBeLessThan(110);
  });

  it('a ping warns you, then sends the two nearest hunters to a circle around you; sooner when wanted', () => {
    const s = newSim(17);
    s.runner.look = 'local';
    for (const h of s.hunters.filter((x) => x.district === 0)) { h.pos = CITY[0].grid.nearestWalkable({ x: 4, y: 4 }); h.path = []; h.blindUntil = 1e9; }
    // Step by step: a catch among the other hackers (decision 133) brings the ping a little sooner.
    for (let i = 0; i < PING.every + RIVALS.split * RIVALS.count && !s.ping.warned; i++) run(s, 1);
    expect(s.ping.warned).toBe(true);
    expect(s.toasts.some((t) => t.text.includes('Ping in'))).toBe(true);
    s.runner.pos = { ...s.runner.pos };
    const at = { ...s.runner.pos };
    for (let i = 0; i < PING.warn + 1 && !s.ping.last; i++) run(s, 1);
    expect(s.ping.last?.d).toBe(0);
    expect(dist(s.ping.last!.at, at)).toBeLessThanOrEqual(PING.radius * 0.6 + 2);
    expect(s.hunters.filter((h) => h.district === 0 && h.mode === 'investigate').length).toBe(PING.hunters);
    s.wanted = 2;
    expect(pingEvery(s)).toBe(PING.every - 2 * PING.perStar + RIVALS.split * rivalsLeft(s).length);
  });

  // Decision 149: the owner found pings and needs too fast in real time. These pin the pace a player feels at 1×.
  it('pace: pings start a minute+ apart and close in each day, never faster than before on the last day', () => {
    const s = newSim(17);
    const rivals = RIVALS.split * rivalsLeft(s).length;
    expect(pingEvery(s)).toBe(PING.every + rivals);
    expect(PING.every / MIN_PER_SEC).toBeGreaterThanOrEqual(60); // real seconds between day-1 pings, before rivals
    expect(PING.warn / MIN_PER_SEC).toBeGreaterThanOrEqual(7); // real seconds of warning
    s.t = START + 2 * DAY; // day 3
    expect(pingEvery(s)).toBe(PING.every - 2 * PING.perDay + rivals);
    expect(PING.every - (SURVIVE_DAYS - 1) * PING.perDay).toBeGreaterThanOrEqual(240);
  });

  // Decision 199: the owner wants the city calm, like The Sims. Decision 235: everyone 10% faster.
  it('pace: a day lasts at least 5 real minutes and nobody strolls faster than a jog at 1×', () => {
    expect(DAY / MIN_PER_SEC / 60).toBeGreaterThanOrEqual(5);
    expect(SPEED.npc * MIN_PER_SEC).toBeLessThanOrEqual(3.6); // tiles (metres) a real second
    expect(SPEED.runner * MIN_PER_SEC).toBeLessThanOrEqual(5.3);
    // A whole safe night passes at the fast key's speed, in under a minute (decision 306).
    expect((9 * 60) / (MIN_PER_SEC * FAST_FF)).toBeLessThanOrEqual(45);
  });
  it('people are drawn between tiles, so slow walking stays smooth', () => {
    const m = { pos: { x: 4, y: 4 }, path: [{ x: 5, y: 5 }], progress: Math.SQRT2 / 2 };
    expect(glide(m).x).toBeCloseTo(4.5); expect(glide(m).y).toBeCloseTo(4.5);
    expect(glide({ ...m, progress: 9 })).toEqual({ x: 5, y: 5 });
    expect(glide({ ...m, path: [] })).toEqual(m.pos);
    expect(glide({ ...m, path: [{ x: 20, y: 4 }] })).toEqual(m.pos);
  });

  it('pace: thirst and hunger take minutes of real play to turn red at 1×', () => {
    const s = newSim(5);
    s.runner.look = 'local';
    for (const h of s.hunters) h.blindUntil = 1e9;
    const redAfter = (k: 'thirst' | 'hunger') => (0.75 * DRAIN[k]) / MIN_PER_SEC; // real seconds from full to 25%
    expect(redAfter('thirst')).toBeGreaterThanOrEqual(150);
    expect(redAfter('hunger')).toBeGreaterThanOrEqual(240);
    s.runner.needs.thirst = 100;
    run(s, 60 * 12); // half a game day awake: 40 points of thirst, not 80
    expect(s.runner.needs.thirst).toBeGreaterThan(55);
  });

  it('jokers: a decoy draws the ping, smoke ends chases, the scanner pinpoints a clue, clues offer a draft', () => {
    const s = newSim(18);
    calm(s);
    s.jokers = ['decoy', 'smoke', 'scan'];
    const spot = { ...s.runner.pos };
    useJoker(s, 0);
    s.runner.pos = CITY[0].grid.nearestWalkable({ x: spot.x + 100, y: spot.y });
    s.ping.next = s.t + 0.5;
    run(s, 1);
    expect(dist(s.ping.last!.at, spot)).toBeLessThanOrEqual(PING.radius * 0.6 + 2);
    const h = newSim(18).hunters[0];
    h.district = 0; h.mode = 'chase'; h.pos = CITY[0].grid.nearestWalkable({ x: s.runner.pos.x + 20, y: s.runner.pos.y });
    s.hunters = [h];
    useJoker(s, 0); // smoke
    expect(h.mode).toBe('investigate');
    expect(h.suspicion).toBe(0);
    useJoker(s, 0); // scan
    expect(s.clues.some((c) => c.r === 4 && dist(c.hint, c.at) === 0)).toBe(true);
    expect(s.jokers).toEqual([]);
    // Picking up a clue offers three jokers.
    const c = s.clues[0];
    s.d = c.d; s.npcs = s.people[c.d]; s.hunters = [];
    s.runner.pos = CITY[c.d].grid.nearestWalkable(c.at);
    queue(s, { kind: 'spot', at: c.at, spot: 'clue', verb: 'pickup' });
    run(s, 20); // your hands are on it for a while (STREET.hold)
    expect(s.draft?.length).toBe(3);
    pickJoker(s, s.draft![1]);
    expect(s.jokers.length).toBe(1);
  });

  it('being spotted ends a conversation and flags the alert', () => {
    const s = newSim(19);
    const g = CITY[0].grid;
    s.talk = { npc: 0, patience: 3, last: s.t };
    s.runner.look = 'hacker';
    const h = s.hunters.find((x) => x.district === 0)!;
    s.hunters = [h];
    h.pos = g.FLOOR.find((t) => { const d = dist(t, s.runner.pos); return d > 8 && d < 14 && g.lineOfSight(t, s.runner.pos); })!;
    h.path = []; h.suspicion = 99;
    run(s, 1);
    expect(s.spotted?.hunter).toBe(h.id);
    expect(s.talk).toBeNull();
  });

  it('the night shelter gives a hidden bed after 20:00 and soup at mealtimes', () => {
    const s = newSim(20);
    calm(s);
    const g = CITY[0].grid;
    const z = g.spots('z')[0];
    s.runner.pos = g.nearestWalkable(z);
    s.t = START + 4 * 60; // 12:00
    s.runner.needs.hunger = 20;
    // 85% at mealtimes: ask again after a no.
    for (let i = 0; i < 4 && s.runner.needs.hunger < 60; i++) { s.cooldown.soup = 0; queue(s, { kind: 'spot', at: z, spot: 'shelter', verb: 'soup' }); run(s, 12); }
    expect(s.runner.needs.hunger).toBeGreaterThan(60);
    s.t = START + 13 * 60; // 21:00
    queue(s, { kind: 'spot', at: z, spot: 'shelter', verb: 'bed' });
    run(s, 5);
    expect(s.runner.sleep?.quality).toBe('couch');
  });

  it('a lift means walking to their parked car together, then driving off from there', () => {
    const s = newSim(21);
    calm(s);
    const g = CITY[0].grid;
    s.t = START + 4 * 60; // 12:00
    const n = s.npcs.find((x) => !x.staff && !x.fixer)!;
    n.loyal = true;
    n.pos = g.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y }); n.path = [];
    s.talk = { npc: n.id, patience: 99, last: s.t };
    const to = CITY.find((c) => c.id !== s.d)!.id;
    s.pin = to;
    queue(s, { kind: 'npc', npc: n.id, verb: 'lift' });
    run(s, 8);
    expect(s.escort?.lift).toBe(to);
    expect(s.travel).toBeFalsy();
    const car = { ...s.escort!.at };
    expect(dist(car, s.runner.pos)).toBeGreaterThan(2);
    for (let i = 0; i < 160 && s.escort; i++) run(s, 1);
    // At the car (a real one at the curb, owner QA Dec 2026): you both get in, then it drives you out of the district.
    expect(s.onboard?.mode).toBe('lift');
    expect(dist(s.runner.pos, car)).toBeLessThan(4);
    for (let i = 0; i < 400 && !s.travel; i++) tick(s, 0.25);
    expect(s.travel?.mode).toBe('lift');
  });
  it('a friend\'s car is round the corner in every district: one or two blocks off, never the length of the city', () => {
    const s = newSim(4);
    for (const c of CITY) {
      s.d = c.id;
      for (let i = 0; i < 12; i++) {
        const from = c.grid.FLOOR[Math.floor((i * c.grid.FLOOR.length) / 12)], car = parkedCar(s, from), way = c.grid.path(from, car).length;
        if (way) expect((Math.abs(car.x - from.x) + Math.abs(car.y - from.y)) / 24, `${c.name} ${i}`).toBeLessThanOrEqual(2.7);
      }
    }
  });
  it('people only share what they have; a couch means walking home together, then a full reset by morning', () => {
    const s = newSim(21);
    calm(s);
    const g = CITY[0].grid;
    s.t = START + 13 * 60; // 21:00
    const n = s.npcs.find((x) => !x.staff && !x.fixer)!;
    n.loyal = true; // always says yes
    n.pos = g.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y }); n.path = [];
    s.talk = { npc: n.id, patience: 99, last: s.t };
    n.stock = { food: 0, water: 1, couch: 1 };
    s.runner.needs = { thirst: 30, hunger: 30, energy: 30 };
    // A friend mostly shares food; with only water left, it is water.
    queue(s, { kind: 'npc', npc: n.id, verb: 'share' });
    run(s, 10);
    expect(s.runner.needs.hunger).toBeLessThan(30);
    expect(s.runner.needs.thirst).toBeGreaterThan(80);
    queue(s, { kind: 'npc', npc: n.id, verb: 'couch' });
    run(s, 8);
    expect(s.escort?.npc).toBe(n.id);
    expect(n.stock.couch).toBe(0);
    // Only favours they actually did count (a contact's card shows them later).
    expect(n.favours).toEqual({ water: 1, couch: 1 });
    // Their place is 3–5 blocks away.
    const from = { ...s.runner.pos };
    const homeBlocks = (Math.abs(Math.floor(n.home.x / 8) - Math.floor(from.x / 8)) + Math.abs(Math.floor(n.home.y / 8) - Math.floor(from.y / 8))) / 3;
    expect(homeBlocks).toBeGreaterThanOrEqual(2.9);
    for (let i = 0; i < 160 && s.escort; i++) run(s, 1);
    expect(s.escort).toBeNull();
    expect(s.runner.sleep?.quality).toBe('couch');
    expect(s.stay?.npc).toBe(n.id);
    for (let i = 0; i < 14 * 60 && s.runner.sleep; i++) run(s, 1);
    expect(s.runner.sleep).toBeNull();
    expect(s.toasts.some((t) => t.text.includes('brand new'))).toBe(true);
    expect(s.stay).toBeNull();
    expect(s.toasts.some((t) => t.who?.id === n.id && !!t.say)).toBe(true);
    expect(Math.min(...Object.values(s.runner.needs))).toBeGreaterThan(95);
  });

  it('a safehouse stay by day, pinged in your sleep, still ends in a full reset', () => {
    const s = newSim(22, { ...defaultSetup(), perks: ['safehouse'] });
    calm(s);
    s.t = START + 9 * 60; // 17:00
    s.runner.needs = { thirst: 20, hunger: 20, energy: 40 };
    useJoker(s, s.jokers.indexOf('safehouse'));
    for (let i = 0; i < 160 && s.escort; i++) run(s, 1);
    expect(s.stay?.npc).toBeNull();
    s.ping.next = s.t + 30;
    for (let i = 0; i < 14 * 60 && s.runner.sleep; i++) run(s, 1);
    expect(s.ping.last?.t).toBeGreaterThan(START + 9 * 60);
    expect(s.runner.sleep).toBeNull();
    expect(Math.min(...Object.values(s.runner.needs))).toBeGreaterThan(95);
  });

  it('in a chase everyone runs: you cover 25% more ground', () => {
    const walked = (chased: boolean) => {
      const s = newSim(23);
      const h = s.hunters.find((x) => x.district === s.d)!;
      calm(s);
      if (chased) { h.mode = 'chase'; h.pos = { x: 2, y: 2 }; h.path = []; h.chaseUntil = s.t + 999; h.blindUntil = s.t + 999; s.hunters = [h]; }
      expect(inChase(s)).toBe(chased);
      const from = { ...s.runner.pos };
      const to = spots('.').map((c) => ({ x: c.x + 0.5, y: c.y + 0.5 })).sort((a, b) => dist(b, from) - dist(a, from))[0];
      queue(s, { kind: 'walk', to });
      let moved = 0;
      for (let i = 0; i < 48; i++) { if (chased) h.mode = 'chase'; const p = { ...s.runner.pos }; tick(s, 0.25); moved += dist(p, s.runner.pos); }
      return moved;
    };
    expect(CHASE_RUN).toBe(1.25);
    const a = walked(true), b = walked(false);
    expect(a / b).toBeGreaterThan(1.15); expect(a / b).toBeLessThan(1.35);
  });

  it('hunters remember your outfit: seen or described, they spot it from farther; new clothes wipe it', () => {
    const s = newSim(24);
    calm(s);
    expect(outfitKnown(s)).toBe(true); // hacker gear is on every screen
    s.runner.look = 'worker'; s.runner.oocUntil = 0;
    expect(outfitKnown(s)).toBe(false);
    const base = noticeRange(s);
    s.knownLook = 'worker';
    expect(outfitKnown(s)).toBe(true);
    expect(noticeRange(s) / base).toBeCloseTo(OUTFIT.known, 5);
    // A dryer gives a new outfit: the description is useless.
    const g = CITY[0].grid, l = g.spots('l')[0];
    s.t = START + 4 * 60;
    s.runner.pos = g.nearestWalkable(l);
    for (let i = 0; i < 6 && s.runner.look === 'worker'; i++) { queue(s, { kind: 'spot', at: l, spot: 'laundry', verb: 'dryer' }); run(s, 15); s.used = {}; }
    expect(s.runner.look).not.toBe('worker');
    expect(outfitKnown(s)).toBe(false);
    expect(s.knownLook).toBeNull();
  });

  it('a hunter spotting you on the way cancels the couch', () => {
    const s = newSim(22);
    const g = CITY[0].grid;
    s.runner.look = 'hacker';
    s.escort = { npc: 0, at: g.nearestWalkable(s.npcs[0].home), since: s.t };
    const h = s.hunters.find((x) => x.district === 0)!;
    s.hunters = [h];
    h.pos = g.FLOOR.find((t) => { const d = dist(t, s.runner.pos); return d > 8 && d < 14 && g.lineOfSight(t, s.runner.pos); })!;
    h.path = []; h.suspicion = 99;
    run(s, 1);
    expect(s.escort).toBeNull();
    expect(s.toasts.some((t) => t.text.includes('couch is off'))).toBe(true);
  });

  it('a stray tap keeps the couch on your GPS: get there and it goes ahead (decision 138)', () => {
    const s = newSim(21);
    calm(s);
    const g = CITY[0].grid;
    s.t = START + 13 * 60;
    const n = s.npcs.find((x) => !x.staff && !x.fixer)!;
    n.loyal = true; n.stock.couch = 1;
    n.pos = g.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y }); n.path = [];
    s.talk = { npc: n.id, patience: 99, last: s.t };
    queue(s, { kind: 'npc', npc: n.id, verb: 'couch' });
    run(s, 8);
    expect(s.escort?.npc).toBe(n.id);
    const home = { ...s.escort!.at };
    // A tap next to you: the walk stops, the couch doesn't.
    queue(s, { kind: 'walk', to: g.nearestWalkable({ x: s.runner.pos.x, y: s.runner.pos.y + 2 }) });
    expect(s.escort).toBeNull();
    expect(s.goal?.npc).toBe(n.id);
    expect(gpsGoal(s)?.live).toBe(false);
    // They walk on home and wait; you head there yourself.
    run(s, 1);
    expect(s.goal?.npc).toBe(n.id);
    // Tap the goal again: you walk on together.
    queue(s, { kind: 'walk', to: home });
    run(s, 0.25);
    expect(s.escort?.npc).toBe(n.id);
    for (let i = 0; i < 160 && s.escort; i++) run(s, 1);
    expect(s.stay?.npc).toBe(n.id);
    expect(s.runner.sleep?.quality).toBe('couch');
  });

  it('a goal on your GPS is off once you stray more than a block from your host, or get spotted', () => {
    const s = newSim(21);
    calm(s);
    const g = CITY[0].grid;
    const n = s.npcs[2];
    n.pos = { ...s.runner.pos }; n.path = [];
    s.goal = { npc: n.id, at: g.nearestWalkable(n.home), since: s.t, d: 0 };
    s.runner.pos = g.FLOOR.find((t) => dist(t, n.pos) > GOAL_LEASH + 2 && dist(t, n.pos) < GOAL_LEASH + 8)!;
    run(s, 0.25);
    expect(s.goal).toBeNull();
    expect(s.toasts.some((t) => t.text.includes('lost them'))).toBe(true);
    const sh = newSim(22, { ...defaultSetup(), perks: ['safehouse'] });
    calm(sh);
    useJoker(sh, sh.jokers.indexOf('safehouse'));
    queue(sh, { kind: 'walk', to: sh.runner.pos });
    expect(sh.goal?.npc).toBeNull();
    // Far from a safehouse is fine: nobody to lose.
    run(sh, 3);
    expect(sh.goal).not.toBeNull();
    const h = newSim(22).hunters.find((x) => x.district === 0)!;
    sh.hunters = [h]; sh.runner.look = 'hacker';
    h.pos = CITY[0].grid.FLOOR.find((t) => { const d = dist(t, sh.runner.pos); return d > 8 && d < 14 && CITY[0].grid.lineOfSight(t, sh.runner.pos); })!;
    h.path = []; h.suspicion = 99;
    run(sh, 1);
    expect(sh.goal).toBeNull();
    expect(sh.toasts.some((t) => t.text.includes('safehouse is burned'))).toBe(true);
  });

  it('keeps a case file: why you were spotted feeds the debrief', () => {
    const s = newSim(22);
    const g = CITY[0].grid;
    s.runner.look = 'hacker';
    const h = s.hunters.find((x) => x.district === 0)!;
    s.hunters = [h];
    h.pos = g.FLOOR.find((t) => { const d = dist(t, s.runner.pos); return d > 8 && d < 14 && g.lineOfSight(t, s.runner.pos); })!;
    h.path = []; h.suspicion = 99; h.lead = 'a ping';
    run(s, 1);
    const e = s.log.find((x) => x.kind === 'spotted')!;
    expect(e.why).toContain('You were still in your hacker look.');
    expect(e.lead).toBe('a ping');
    s.result = { kind: 'caught', text: 'A corp hunter grabbed you.' };
    const d = debriefData(s);
    expect(d.card.title).toBe('Recognised on sight');
    expect(d.card.fix).toContain('Copy a local');
    expect(d.more.find((m) => m.heading === 'Also against you')!.rows.map((r) => r.title)).toContain('The ping found you');
    expect(d.more.find((m) => m.heading === 'The turning point')!.rows[0].sub).toMatch(/^A hunter sent by a ping saw you .+\. You were still in your hacker look\./);
  });

  it('actions have limits: fountains run all night, shop tap cooldown, naps get cut short', () => {
    const s = newSim(31);
    calm(s);
    const f = spots('F')[0];
    s.t = DAY + 2 * 60; // day 2, 02:00: water at night (playtest feedback)
    expect(spotsNear(s, f).find((o) => o.verb === 'drink')?.wait).toBeUndefined();
    s.t = DAY + 10 * 60;
    expect(spotsNear(s, f).find((o) => o.verb === 'drink')?.wait).toBeUndefined();
    const shop = spots('i').find((p) => placeAt(CITY[0], cellOf(p)) !== 'boutique')!;
    s.runner.pos = CITY[0].grid.nearestWalkable(shop);
    s.runner.needs.thirst = 20;
    queue(s, { kind: 'spot', at: shop, spot: 'shop', verb: 'tap' });
    run(s, 30);
    expect(s.runner.needs.thirst).toBeGreaterThan(40);
    expect(spotsNear(s, shop).find((o) => o.verb === 'tap')?.wait).toBeGreaterThan(100);
    const lib = spots('y')[0];
    s.runner.pos = CITY[0].grid.nearestWalkable(lib);
    s.runner.needs.energy = 5;
    queue(s, { kind: 'spot', at: lib, spot: 'library', verb: 'nap' });
    run(s, 10);
    expect(s.runner.sleep).not.toBeNull();
    run(s, 125);
    expect(s.runner.sleep).toBeNull();
    expect(s.toasts.some((t) => t.text.includes('Staff wake you'))).toBe(true);
  });
});

describe('arrivals (decision 85)', () => {
  it('never puts a hunter on top of you when you arrive or when a tail catches up', async () => {
    const { ARRIVE_CLEAR } = await import('./sim');
    let arrived = 0, tailed = 0;
    for (let seed = 1; seed < 25; seed++) {
      const s = newSim(seed);
      const dest = CITY[0].gates.N!;
      // A hunter waits right at the gate you'll come out of, and one saw you leave.
      const at = CITY[dest].grid.nearestWalkable(centre(GATE_CELL[(Object.keys(CITY[dest].gates) as ('N' | 'E' | 'S' | 'W')[]).find((k) => CITY[dest].gates[k] === 0)!]));
      const camper = s.hunters.find((h) => h.district === dest)!;
      camper.pos = { ...at };
      const watcher = s.hunters.find((h) => h.district === 0)!;
      s.runner.pos = CITY[0].grid.nearestWalkable(centre(GATE_CELL.N));
      watcher.pos = CITY[0].grid.nearestWalkable({ x: s.runner.pos.x, y: s.runner.pos.y + 6 }); watcher.blindUntil = 0;
      queue(s, { kind: 'walk', to: centre(GATE_CELL.N) });
      for (let i = 0; i < 400 && (s.travel || s.d !== dest) && !s.result; i++) tick(s, 0.25);
      if (s.result) continue;
      expect(s.d).toBe(dest);
      arrived++;
      for (const h of s.hunters.filter((x) => x.district === dest)) expect(dist(h.pos, s.runner.pos)).toBeGreaterThanOrEqual(ARRIVE_CLEAR - 1);
      // Stand still at the gate until the tail arrives: they show up out of reach.
      const before = s.hunters.filter((x) => x.district === dest).length;
      for (let i = 0; i < 40 && s.hunters.filter((x) => x.district === dest).length === before && !s.result; i++) tick(s, 0.25);
      if (s.result) continue;
      for (const h of s.hunters.filter((x) => x.district === dest && x.lead?.startsWith('a trace'))) { tailed++; expect(dist(h.pos, s.runner.pos)).toBeGreaterThan(10); }
    }
    expect(arrived).toBeGreaterThan(10);
    expect(tailed).toBeGreaterThan(5);
  });
});

describe('safehouse night (playtest bug: pinged in a daytime safehouse, no reset)', () => {
  it('a daytime safehouse stays asleep through a ping until the full reset counts', () => {
    const s = newSim(5);
    calm(s);
    s.t = START + 6 * 60; // 14:00
    s.runner.needs = { thirst: 40, hunger: 40, energy: 60 };
    s.jokers = ['safehouse'];
    useJoker(s, 0);
    for (let i = 0; i < 200 && !s.stay; i++) run(s, 1);
    expect(s.stay).not.toBeNull();
    const since = s.t;
    s.ping.next = s.t + 30; // pinged half an hour in
    for (let i = 0; i < 24 * 60 && s.runner.sleep; i++) run(s, 1);
    expect(s.toasts.some((t) => t.text.includes("you're safe in here"))).toBe(true);
    expect(s.t - since).toBeGreaterThanOrEqual(4 * 60);
    for (const v of Object.values(s.runner.needs)) expect(v).toBeGreaterThan(99);
    expect(s.log.some((l) => l.kind === 'couch')).toBe(true); // the full reset happened
  });
});

describe('night: light and dark (decision 99)', () => {
  it('lamps light their corner, the middle of a block stays dark, and daytime is all light', () => {
    const s = newSim(3);
    calm(s);
    const L = districtLight(s.d, s.t), g = CITY[s.d].grid;
    const lamp = L.sources.find((l) => l.kind === 'lamp')!;
    expect(lamp).toBeTruthy();
    expect(L.map[Math.floor(lamp.y) * g.W + Math.floor(lamp.x)]).toBeGreaterThan(0.85);
    // Somewhere walkable at least 3 lamp radii from every source is pitch dark.
    const darkTile = g.FLOOR.find((p) => L.sources.every((l) => Math.hypot(p.x - l.x, p.y - l.y) > l.r + 1))!;
    expect(darkTile).toBeTruthy();
    expect(L.map[darkTile.y * g.W + darkTile.x]).toBe(0);
    s.t = START + 4 * 60; // noon
    expect(ambientLight(s, darkTile)).toBe(1);
    s.t = START + 15 * 60; // 23:00
    expect(nightK(s.t)).toBe(1);
    expect(ambientLight(s, darkTile)).toBe(0);
    expect(lightLevel(s, darkTile)).toBe('dark');
    expect(lightLevel(s, { x: lamp.x, y: lamp.y })).toBe('spotlit');
    s.t = START + 12 * 60; // 20:00: half night
    expect(ambientLight(s, darkTile)).toBeCloseTo(0.5, 1);
  });

  it('darkness shrinks how close a hunter must be to notice you, to 55% at full night', () => {
    expect(lightRange(1)).toBe(1);
    expect(lightRange(0)).toBeCloseTo(NIGHT.darkRange);
  });

  it('a blackout at night puts every lamp out; by day it changes nothing', () => {
    const s = newSim(3);
    calm(s);
    const lamp = districtLight(s.d, s.t).sources.find((l) => l.kind === 'lamp')!;
    s.t = START + 15 * 60;
    expect(ambientLight(s, lamp)).toBeGreaterThan(0.85);
    s.jokers = ['blackout'];
    playJoker(s, 0);
    expect(ambientLight(s, lamp)).toBe(0);
    s.t = START + 4 * 60; s.blackoutUntil = s.t + 30;
    expect(ambientLight(s, lamp)).toBe(1);
  });

  it('a blackout shortens hunters\' sight only as far as it is night, and by day it stays on your deck', () => {
    const s = newSim(3);
    calm(s);
    const share = (h: number) => {
      s.t = START + (h - 8) * 60;
      s.blackoutUntil = 0; const usual = noticeRange(s);
      s.blackoutUntil = s.t + 30; return noticeRange(s) / usual;
    };
    expect(share(12)).toBe(1);
    expect(share(20)).toBeCloseTo((1 + BLACKOUT_SIGHT) / 2);
    expect(share(23)).toBeCloseTo(BLACKOUT_SIGHT);
    s.t = START + 4 * 60; s.blackoutUntil = 0; s.jokers = ['blackout'];
    useJoker(s, 0);
    expect(s.jokers).toEqual(['blackout']);
    expect(s.blackoutUntil).toBe(0);
    s.t = START + 14 * 60;
    useJoker(s, 0);
    expect(s.jokers).toEqual([]);
    expect(s.blackoutUntil).toBe(s.t + JOKER_TIME.blackout);
  });
});

describe('night: flashlights and sweeps (decisions 100, 101)', () => {
  const night = (seed: number) => {
    const s = newSim(seed);
    s.t = START + 14 * 60 - 1; // 21:59
    run(s, 2);
    return s;
  };
  it('each night about half the hunters get a flashlight, rolled again the next night', () => {
    let carry = 0, total = 0;
    for (let seed = 1; seed <= 40; seed++) { const s = night(seed); carry += s.hunters.filter((h) => h.torch).length; total += s.hunters.length; }
    expect(carry / total).toBeGreaterThan(0.35);
    expect(carry / total).toBeLessThan(0.65);
    const s = night(5), first = s.torchNight;
    s.t += 24 * 60; run(s, 1);
    expect(s.torchNight).toBe(first + 1);
  });
  it('a flashlight goes on when the hunter loses you in a chase, and the beam lights you fully in the dark', () => {
    const s = night(9);
    calm(s);
    const g = grid(s);
    const h = { ...newSim(9).hunters[0], district: s.d, torch: true, torchUntil: 0 };
    s.hunters = [h];
    h.pos = g.nearestWalkable({ x: s.runner.pos.x + 12, y: s.runner.pos.y });
    h.mode = 'chase'; h.target = { ...s.runner.pos }; h.chaseUntil = s.t + 30; h.giveUpAt = s.t + 30;
    s.runner.hiding = true; // out of view
    run(s, 0.5);
    expect(torchOn(s, h)).toBe(true);
    // Point it straight at a dark tile in the open: that tile now counts as fully lit.
    s.runner.hiding = false;
    h.heading = Math.atan2(s.runner.pos.y - h.pos.y, s.runner.pos.x - h.pos.x) - (faceOf(s, h) - (h.heading ?? 0));
    if (g.lineOfSight(h.pos, s.runner.pos)) {
      expect(inBeam(s, h, s.runner.pos)).toBe(true);
      expect(lightAt(s, s.runner.pos)).toBe(1);
    }
  });
  it('searching hunters sweep wide (about ±50°), patrols only a little', () => {
    const s = night(2), h = s.hunters[0];
    h.heading = 0; h.path = []; h.sweepAmp = undefined;
    h.mode = 'investigate';
    let lo = 0, hi = 0;
    for (let i = 0; i < 40; i++) { s.t += 1; const f = faceOf(s, h); lo = Math.min(lo, f); hi = Math.max(hi, f); }
    expect(hi).toBeGreaterThan(0.8); expect(lo).toBeLessThan(-0.8);
    h.mode = 'patrol'; h.path = [{ ...h.pos }]; h.sweepAmp = undefined;
    lo = 0; hi = 0;
    for (let i = 0; i < 40; i++) { s.t += 1; const f = faceOf(s, h); lo = Math.min(lo, f); hi = Math.max(hi, f); }
    expect(hi).toBeLessThan(0.2);
  });
  it('hunters turn smoothly: facing never jumps more than the turn limit between ticks', () => {
    const s = night(7);
    const last = new Map<number, number>();
    let worst = 0;
    for (let i = 0; i < 4 * 90 && !s.result; i++) {
      tick(s, 0.25);
      for (const h of s.hunters) {
        // Off to another district and back (follow.ts): seen anew.
        if (h.district !== s.d) { last.delete(h.id); continue; }
        const f = faceOf(s, h), p = last.get(h.id);
        if (p !== undefined) worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(f - p), Math.cos(f - p))));
        last.set(h.id, f);
      }
    }
    // Turning (0.6 rad/min) plus the look-around (at most 0.87 · 2π/32 rad/min), over a quarter minute. Before: 1.58 rad.
    expect(worst).toBeLessThan(0.25 * (NIGHT.turn.max + (NIGHT.sweep.wide * 2 * Math.PI) / NIGHT.sweep.period) + 0.02);
  });
  it('no flashlights by day', () => {
    const s = newSim(4), h = s.hunters[0];
    h.torch = true; h.torchUntil = s.t + 100;
    expect(torchOn(s, h)).toBe(false);
  });
});

describe('locals calling the corp: warning first (decision 103)', () => {
  const setup = () => {
    const s = newSim(21);
    calm(s);
    const g = CITY[0].grid;
    s.t = START + 4 * 60;
    const n = s.npcs[2];
    n.pos = g.nearestWalkable({ x: s.runner.pos.x + 5, y: s.runner.pos.y }); n.path = [];
    n.hostileUntil = s.t + 600;
    s.npcs.forEach((o) => { if (o !== n) o.pos = g.nearestWalkable({ x: 1, y: 1 }); });
    return { s, n, g };
  };
  it('a hostile local warns you, and calls once the warning runs out', () => {
    const { s, n } = setup();
    if (!grid(s).lineOfSight(n.pos, s.runner.pos)) return;
    run(s, 1);
    expect(s.callWarn?.npc).toBe(n.id);
    expect(n.memory).not.toBeNull();
    expect(s.toasts.some((t) => t.say?.includes('What are you doing'))).toBe(true);
    run(s, CALL.warn);
    expect(s.callWarn).toBeNull();
    expect(s.log.some((l) => l.kind === 'called')).toBe(true);
    expect(CALL.warn / MIN_PER_SEC).toBeGreaterThanOrEqual(2.5); // real seconds at 1×
  });
  it('getting away in time stops the call', () => {
    const { s, n, g } = setup();
    if (!g.lineOfSight(n.pos, s.runner.pos)) return;
    run(s, 1);
    expect(s.callWarn).not.toBeNull();
    // Somewhere out of their sight (the start is outside the crew's hideout, decision 154, so a fixed offset may not do).
    s.runner.pos = { ...CITY[s.d].streets.find((p) => dist(p, n.pos) > 30 && !g.lineOfSight(n.pos, p))! }; s.runner.path = [];
    run(s, 1);
    expect(s.callWarn).toBeNull();
    run(s, CALL.warn);
    expect(s.log.some((l) => l.kind === 'called')).toBe(false);
  });
  it('one call per district per real minute at 1×', () => {
    const { s, n } = setup();
    if (!grid(s).lineOfSight(n.pos, s.runner.pos)) return;
    run(s, CALL.warn + 2);
    expect(s.log.filter((l) => l.kind === 'called').length).toBe(1);
    n.calledAt = -1e9; // even the same local, or another, can't call again inside the cooldown
    run(s, 60);
    expect(s.callWarn).toBeNull();
    expect(s.log.filter((l) => l.kind === 'called').length).toBe(1);
    expect(CALL.cooldown / MIN_PER_SEC).toBeGreaterThanOrEqual(60);
  });
});

describe('idle actions and café staff (playtest feedback)', () => {
  it('sitting on a bench rests you a little, stops looking odd, and ends when you do something else', () => {
    const s = newSim(41);
    calm(s);
    const b = CITY[s.d].grid.spots('B')[0];
    s.runner.pos = CITY[s.d].grid.nearestWalkable(b);
    s.runner.needs.energy = 40;
    s.runner.oocUntil = s.t + 60; s.runner.oocWhat = 'hopping a fence';
    const opt = spotsNear(s, b).find((o) => o.verb === 'sit')!;
    queue(s, { kind: 'spot', at: opt.at, spot: opt.spot, verb: 'sit' });
    run(s, 60);
    expect(s.runner.idle?.verb).toBe('sit');
    expect(s.runner.needs.energy).toBeGreaterThan(42);
    expect(s.runner.needs.energy).toBeLessThan(50);
    expect(s.runner.oocUntil).toBeLessThanOrEqual(s.t);
    queue(s, { kind: 'walk', to: CITY[s.d].streets[0] });
    expect(s.runner.idle).toBeFalsy();
  });
  it('every café has a barista inside and most a server on the terrace, at work by day and home at night', () => {
    const s = newSim(42);
    const staff = s.people.flat().filter((n) => n.staff?.job === 'server' || (n.staff?.job === 'barista' && n.staff.shift[0] === 7));
    expect(staff.some((n) => n.staff!.job === 'barista')).toBe(true);
    expect(staff.some((n) => n.staff!.job === 'server')).toBe(true);
    s.t = DAY + 12 * 60;
    for (const n of staff) expect(scheduleTarget(n, s.t)).toEqual(n.staff!.post);
    s.t = DAY + 23 * 60;
    for (const n of staff) expect(scheduleTarget(n, s.t)).toEqual(n.home);
  });
  it('water at night: a laundromat sink and the shelter work at 03:00', () => {
    const s = newSim(43);
    calm(s);
    s.t = DAY + 3 * 60;
    for (const c of ['l', 'z'] as const) {
      const at = CITY[s.d].grid.spots(c)[0];
      if (!at) continue;
      const verb = 'sink';
      const o = spotsNear(s, at).find((x) => x.verb === verb)!;
      expect(o.wait).toBeUndefined();
      s.runner.pos = { ...o.at };
      s.runner.needs.thirst = 20;
      queue(s, { kind: 'spot', at: o.at, spot: o.spot, verb });
      run(s, 15);
      expect(s.runner.needs.thirst).toBeGreaterThan(90);
    }
  });
});


describe('pings: a lone figure is the obvious suspect (playtest feedback)', () => {
  const setup = (hourOfDay: number, crowd: number) => {
    const s = newSim(21), g = grid(s);
    s.t = START - 8 * 60 + hourOfDay * 60;
    const others = s.hunters.filter((h) => h.district === s.d);
    const h = others[0];
    s.hunters = [h];
    // A hunter in plain sight 7 tiles away, nobody else around unless asked.
    const r = s.runner;
    const spot = g.FLOOR.find((p) => dist(p, r.pos) > 6 && dist(p, r.pos) < 8 && g.lineOfSight(p, r.pos))!;
    h.pos = { ...spot }; h.path = []; h.mode = 'patrol'; h.target = null; h.suspicion = 0; h.blindUntil = 0; h.lead = null;
    s.npcs.forEach((n, i) => { if (!n) return; n.path = []; n.pos = i < crowd ? { ...g.nearestWalkable({ x: r.pos.x, y: r.pos.y + 1 + i }) } : { x: 1e4, y: 1e4 }; });
    s.ping.last = { d: s.d, at: { ...r.pos }, r: PING.radius, t: s.t - 5 };
    s.ping.next = s.t + 999;
    return { s, h };
  };
  it('the rumoured shard area is twice as wide as before', () => {
    expect(CLUE_HINT).toBe(48);
    expect(newSim(3).clues.every((c) => c.r === 48 && dist(c.at, c.hint) <= c.r)).toBe(true);
  });
  it('alone in the pinged area by day: the hunter walks over, half sure at once', () => {
    // 07:00: no outfit has a part to play yet, so how close and how alone you are still counts (decision 208).
    const { s, h } = setup(7, 0);
    // In a disguise: they tail you to make sure (decision 176); in hacker gear it's a chase at once.
    s.runner.look = 'worker';
    expect(aloneInPing(s, h)).toBe(true);
    tick(s, 0.25);
    expect(h.mode).toBe('investigate');
    expect(h.lead).toContain('lone');
    expect(h.suspicion).toBeGreaterThanOrEqual(LONE.floor);
    expect(s.toasts.some((t) => t.text?.includes('only one in the pinged area'))).toBe(true);
  });
  it('a local in sight hides you by day, but not at night; and it wears off after the window', () => {
    const day = setup(12, 1);
    expect(aloneInPing(day.s, day.h)).toBe(false);
    const night = setup(23, 1);
    expect(aloneInPing(night.s, night.h)).toBe(true);
    expect(aloneInPing(setup(23, 2).s, setup(23, 2).h)).toBe(false);
    const late = setup(12, 0);
    late.s.ping.last!.t = late.s.t - LONE.window - 1;
    expect(aloneInPing(late.s, late.h)).toBe(false);
  });
  it('at night hunters grow sure of anyone faster', () => {
    const grow = (hr: number) => { const { s, h } = setup(hr, 3); s.ping.last = null; h.pos = { ...g2(s) }; tick(s, 0.25); return h.suspicion; };
    const g2 = (s: ReturnType<typeof newSim>) => grid(s).FLOOR.find((p) => dist(p, s.runner.pos) > 2 && dist(p, s.runner.pos) < 4 && grid(s).lineOfSight(p, s.runner.pos))!;
    expect(grow(23)).toBeGreaterThan(grow(12));
  });
});

describe('crowd cover (playtest feedback)', () => {
  it('by day, 2+ locals in your outfit within 4 tiles shrink notice range ×0.75, 4+ ×0.5; not at night or in other clothes', () => {
    const s = newSim(5), g = grid(s), r = s.runner;
    r.look = 'worker';
    const place = (k: number, role = 'worker') => s.npcs.forEach((n, i) => { if (!n) return; n.role = role as never; n.pos = i < k ? { ...g.nearestWalkable({ x: r.pos.x + (i % 2), y: r.pos.y + 1 }) } : { x: 1e4, y: 1e4 }; });
    s.t = START + 4 * 60;
    const base = (place(0), noticeRange(s));
    place(2); expect(crowdCover(s)).toBe(0.75); expect(noticeRange(s)).toBeCloseTo(base * 0.75);
    place(4); expect(crowdCover(s)).toBe(0.5);
    place(4, 'cleaner'); expect(crowdCover(s)).toBe(1);
    place(4); s.t = START + 15 * 60; expect(crowdCover(s)).toBe(1);
  });
});

describe('free food any time (playtest feedback)', () => {
  it('soup and leftovers are always given in their windows, and never outside them (decision 223: no hidden dice)', () => {
    const s = newSim(8);
    const at = (h: number) => { s.t = START - 8 * 60 + h * 60; return s; };
    expect(serving(at(14.5), 'soup')).toBe(true);
    expect(serving(at(20.25), 'soup')).toBe(true);
    expect(serving(at(16), 'soup')).toBe(false);
    expect(serving(at(22.5), 'leftovers')).toBe(true);
    expect(serving(at(12), 'leftovers')).toBe(false);
    const rate = (h: number) => {
      let got = 0, asked = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const x = newSim(seed); calm(x);
        const g = CITY[x.d].grid, z = g.spots('z')[0];
        if (!z) continue;
        x.runner.pos = g.nearestWalkable(z); x.runner.needs.hunger = 20;
        x.t = START - 8 * 60 + h * 60;
        queue(x, { kind: 'spot', at: z, spot: 'shelter', verb: 'soup' });
        run(x, 12);
        if (x.runner.needs.hunger > 50) got++;
        else expect(x.cooldown.soup).toBe(0);
        asked++;
      }
      return got / asked;
    };
    expect(rate(12)).toBe(1);
    expect(rate(16)).toBe(0);
  });
});

describe('roads out (QA notes)', () => {
  it('three roads out on every side with a neighbour, each a pocket cut into the edge buildings', () => {
    newSim(3);
    for (const d of CITY) for (const side of Object.keys(d.gates) as Side[]) {
      expect(GATES[side]).toHaveLength(3);
      for (let lane = 0; lane < 3; lane++) {
        const c = GATES[side][lane], st = gateStreet(side, lane);
        expect(d.grid.rows[c.y][c.x]).toBe('G');
        expect(d.grid.rows[st.y][st.x]).toBe('.');
        // Buildings on both sides of the pocket: it sticks out of the district, not along the street.
        const o = OUTWARD[side], sx = o.y, sy = o.x;
        expect(d.grid.rows[c.y + sy]?.[c.x + sx] ?? '#').toBe('#');
        expect(d.grid.rows[c.y - sy]?.[c.x - sx] ?? '#').toBe('#');
      }
    }
  });
  it('walking into a pocket up to its sign sets off, by the same lane; the street in front does not', () => {
    const s = newSim(8);
    calm(s);
    const side = (Object.keys(CITY[0].gates) as Side[])[0], c = GATES[side][2], o = OUTWARD[side];
    const at = (k: number) => ({ x: c.x * SCALE + (o.x > 0 ? k - 1 : o.x < 0 ? SCALE - k : 4), y: c.y * SCALE + (o.y > 0 ? k - 1 : o.y < 0 ? SCALE - k : 4) });
    s.runner.pos = at(0); s.runner.path = [];
    expect(gateDepth(0, s.runner.pos)).toBe(0);
    tick(s, 0.25);
    expect(s.travel).toBeNull();
    s.runner.pos = at(1); s.runner.path = [];
    expect(gateDepth(0, s.runner.pos)).toBeGreaterThanOrEqual(GATE_GO_DEPTH);
    tick(s, 0.25);
    expect(s.travel?.mode).toBe('walk');
    expect(s.travel?.to).toBe(CITY[0].gates[side]);
    run(s, 40);
    // You come out on the street in front of the matching lane, not inside the pocket (or you'd walk straight back).
    expect(s.d).toBe(CITY[0].gates[side]);
    expect(grid(s).cellAt(s.runner.pos)).not.toBe('G');
    const back = (Object.keys(CITY[s.d].gates) as Side[]).find((k) => CITY[s.d].gates[k] === 0)!;
    expect(dist(s.runner.pos, centre(gateStreet(back, 2)))).toBeLessThan(SCALE);
  });
  it('a road-out pocket opens no menu', () => {
    const s = newSim(8);
    const side = (Object.keys(CITY[0].gates) as Side[])[0];
    expect(spotsNear(s, centre(GATES[side][0]))).toEqual([]);
  });
});

describe('hunters on your trail (QA notes)', () => {
  it('a sighting is called out over the radio, and responders head off where you are running', () => {
    const s = newSim(5);
    const [spotter, ...rest] = huntersHere(s);
    // An elite spots you, so the radio carries orders (owner QA, Dec 2026).
    for (const h of s.hunters) if (h.rank === 1 && h !== spotter) h.rank = 0;
    spotter.rank = 1;
    s.track = { d: s.d, at: { ...s.runner.pos }, t: s.t, vx: 1.2, vy: 0 };
    radioCall(s, spotter);
    expect(s.toasts.some((t) => t.who?.kind === 'hunter' && t.who.id === spotter.id && /📻/.test(t.say ?? ''))).toBe(true);
    expect(s.toasts.some((t) => /gives the order/.test(t.text))).toBe(true);
    // Ahead of you, on average: further along your heading than where you were seen.
    const ahead = rest.reduce((a, h) => a + h.target!.x - s.runner.pos.x, 0) / rest.length;
    expect(ahead).toBeGreaterThan(0);
  });
  it('locals react out loud at most once a real second', () => {
    expect(REACT_GAP / MIN_PER_SEC).toBeGreaterThanOrEqual(1);
  });
});

describe('quiet moments (QA feedback: calm between the peaks)', () => {
  const sitAt = (s: ReturnType<typeof newSim>, cell: 'F' | 'P' | 'l' | 'C' | 'B', verb: string) => {
    const at = CITY[s.d].grid.spots(cell)[0];
    if (!at) return null;
    s.runner.pos = CITY[s.d].grid.nearestWalkable(at);
    const o = spotsNear(s, at).find((x) => x.verb === verb)!;
    queue(s, { kind: 'spot', at: o.at, spot: o.spot, verb: o.verb });
    return o;
  };
  it('regeneration: the next ping finds nothing for 10 h and sends nobody, then pings resume', () => {
    const s = newSim(51);
    s.runner.look = 'local';
    for (const h of s.hunters) { h.pos = CITY[h.district].grid.nearestWalkable({ x: 4, y: 4 }); h.path = []; h.blindUntil = 1e9; }
    s.jokers = ['regen'];
    useJoker(s, 0);
    expect(s.jokers).toEqual([]);
    expect(s.offGridUntil).toBe(s.t + JOKER_TIME.regen);
    run(s, pingEvery(s) + RIVALS.split * RIVALS.count + 1);
    expect(s.ping.last).toBeNull();
    expect(s.toasts.some((t) => t.text.includes('Ping in'))).toBe(false);
    expect(s.toasts.some((t) => t.text.includes('finds nothing'))).toBe(true);
    expect(s.hunters.every((h) => h.lead !== 'a ping')).toBe(true);
    // A speedhunt would hold the next ping back.
    s.speed = { ...s.speed!, plan: null, hunt: null, ready: 1e9 };
    run(s, JOKER_TIME.regen);
    expect(s.ping.last).not.toBeNull();
  });
  it('laying low: sitting calmly cools a wanted star twice as fast', () => {
    const s = newSim(52);
    calm(s);
    expect(sitAt(s, 'B', 'sit')).not.toBeNull();
    s.wanted = 1; s.calmSince = s.t;
    run(s, WANTED_DECAY / CHILL.layLow + IDLE.calm + 2);
    expect(layingLow(s)).toBe(true);
    expect(s.wanted).toBe(0);
    expect(s.toasts.some((t) => t.text.includes('Laying low'))).toBe(true);
  });
  it('unfed flocks perch or fly about half and half by day, and roost at night (decision 152)', () => {
    const s = newSim(55);
    const fs = flocksOf(s.d);
    expect(fs.length).toBeGreaterThan(0);
    let perch = 0, n = 0;
    for (let w = 0; w < 200; w++) for (const f of fs.slice(0, 5)) {
      s.t = Math.floor(w / 20) * 1440 + 9 * 60 + (w % 20) * PIGEONS.window; // daytime windows, 09:00–19:00
      if (flockState(s, f) === 'perch') perch++;
      n++;
    }
    expect(perch / n).toBeGreaterThan(0.3);
    expect(perch / n).toBeLessThan(0.7);
    s.t = 23 * 60;
    expect(fs.every((f) => flockState(s, f) === 'perch')).toBe(true);
  });
});

describe('sleep and transport lock (owner, Dec 2026): once in, nothing you press ends them early', () => {
  /** Into a safehouse by day, as the joker does it. */
  const inSafehouse = () => {
    const s = newSim(22, { ...defaultSetup(), perks: ['safehouse'] });
    calm(s);
    s.t = START + 9 * 60; // 17:00
    s.runner.needs = { thirst: 20, hunger: 20, energy: 40 };
    useJoker(s, s.jokers.indexOf('safehouse'));
    for (let i = 0; i < 160 && s.escort; i++) run(s, 1);
    expect(s.stay?.npc).toBeNull();
    expect(s.runner.sleep?.quality).toBe('couch');
    return s;
  };
  it('a safehouse or couch night locks input till morning, and still ends in the full reset', () => {
    const s = inSafehouse();
    expect(inputLocked(s)).toBe(true);
    queue(s, { kind: 'walk', to: { ...s.runner.pos, x: s.runner.pos.x + 4 } });
    cancel(s, 0);
    s.jokers.push('decoy'); useJoker(s, s.jokers.length - 1);
    expect(s.runner.sleep?.quality).toBe('couch');
    expect(s.stay).not.toBeNull();
    expect(s.runner.queue).toEqual([]);
    expect(s.ping.decoy).toBeFalsy();
    for (let i = 0; i < 14 * 60 && s.runner.sleep; i++) run(s, 1);
    expect(s.runner.sleep).toBeNull();
    expect(inputLocked(s)).toBe(false);
    expect(Math.min(...Object.values(s.runner.needs))).toBeGreaterThan(95);
  });
  it('sleeping rough, a shelter bed and the walk to a couch stay interruptible (you may need to run)', () => {
    const s = newSim(21);
    calm(s);
    s.runner.sleep = { quality: 'rough' };
    expect(inputLocked(s)).toBe(false);
    cancel(s, 0);
    expect(s.runner.sleep).toBeNull();
    s.runner.sleep = { quality: 'couch' }; // a shelter bed: up once rested
    expect(inputLocked(s)).toBe(false);
    const t = newSim(22, { ...defaultSetup(), perks: ['safehouse'] });
    calm(t);
    useJoker(t, t.jokers.indexOf('safehouse'));
    run(t, 1);
    expect(t.escort).not.toBeNull();
    expect(inputLocked(t)).toBe(false);
  });
  it('a ride (metro, van, lift, walking out) locks input until you arrive', () => {
    const s = newSim(23);
    calm(s);
    const to = CITY.find((c) => c.id !== s.d && c.hasSubway)!.id;
    queue(s, { kind: 'spot', at: { ...s.runner.pos }, spot: 'subway', verb: 'go', dest: to });
    for (let i = 0; i < 40 && !s.travel; i++) tick(s, 0.25);
    expect(s.travel?.mode).toBe('subway');
    expect(inputLocked(s)).toBe(true);
    const tr = s.travel;
    queue(s, { kind: 'walk', to: { ...s.runner.pos } });
    cancel(s, 0);
    s.jokers.push('decoy'); useJoker(s, s.jokers.length - 1);
    expect(s.travel).toBe(tr);
    expect(s.runner.queue).toEqual([]);
    // The train runs in a loop till you get off.
    for (let i = 0; i < 400 && s.travel; i++) { if (s.travel.to === to) getOff(s); tick(s, 0.25); }
    expect(s.d).toBe(to);
    // Up the metro stairs first (owner QA, Dec 2026): still yours to wait out.
    expect(inputLocked(s)).toBe(true);
    for (let i = 0; i < 40 && s.onboard; i++) tick(s, 0.25);
    expect(inputLocked(s)).toBe(false);
  });
});
