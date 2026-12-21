import { debrief } from './story';
import { ALIASES, HOODS } from './meta';
import { describe, expect, it } from 'vitest';
import { DRAIN, scheduleTarget, serving, FREE_FOOD, crowdCover, LONE, CLUE_HINT, aloneInPing, PING, pickJoker, pingEvery, useJoker, npcVerbs, DAY, START, SURVIVE_DAYS, mood, newSim, queue, tick, spotsNear, fenceHop, noticeRange, DISGUISED_RANGE, LETHAL, runnerSlow, defaultSetup, districtLight, ambientLight, lightAt, lightLevel, lightRange, nightK, NIGHT, inBeam, faceOf, torchOn, CALL, MIN_PER_SEC, grid, useJoker as playJoker, inChase, CHASE_RUN, outfitKnown, OUTFIT, GATE_GO_DEPTH, GUESS, chaseGuess, huntersHere, radioCall, REACT_GAP, CLUES, rumoured, catchLine, JOKER_TIME, CHILL, IDLE, WANTED_DECAY, layingLow, RIVALS, rivalsLeft, colourRivals, SIDES, gpsGoal, GOAL_LEASH, cancel, inputLocked, BODY, SPEED } from './sim';
import { SCALE, VIEW, centre, dist } from './world';
import { PIGEONS, flockKey, flockState, flocksHere, flocksOf } from './pigeons';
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
    expect(noticeRange(s)).toBe(VIEW);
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
    // No menu entry for it, even standing on it.
    expect(spotsNear(s, s.exit.at).some((x) => x.spot === 'exit')).toBe(false);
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
    s.runner.clues = 2;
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
    s.runner.pos = g.nearestWalkable(phone);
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
    run(s, 3);
    expect(s.runner.hiding).toBe(true);
    // Any new action climbs out.
    queue(s, { kind: 'walk', to: s.runner.pos });
    expect(s.runner.hiding).toBe(false);
    queue(s, { kind: 'spot', ...hide });
    run(s, 3);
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
    read();
    expect(s.clues.filter((c) => c.known).length).toBe(1);
  });

  it('a contact from an earlier run always passes on a rumour in a chat', () => {
    const s = newSim(14);
    calm(s);
    const n = s.people[s.d].find((x) => npcVerbs(s, x).includes('chat') && mood(s, x) !== 'busy' && mood(s, x) !== 'hostile')!;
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

  it('NPCs offer only a chat at first; a good chat starts a conversation that unlocks more and holds them still', () => {
    const s = newSim(15);
    calm(s);
    s.t = START + 2 * 60;
    const n = s.npcs.find((x) => { x.affinity = 1; const ok = mood(s, x) === 'friendly'; x.affinity = 0; return ok; })!;
    n.pos = CITY[0].grid.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y });
    s.t = START + 2 * 60; // 10:00, nobody tired
    expect(npcVerbs(s, n)).toEqual(['chat']);
    queue(s, { kind: 'npc', npc: n.id, verb: 'water' });
    run(s, 8);
    expect(s.toasts.some((t) => t.text.includes('chat first'))).toBe(true);
    n.affinity = 1; // friendly: always says yes to a chat
    n.snubUntil = 0;
    queue(s, { kind: 'npc', npc: n.id, verb: 'chat' });
    run(s, 12);
    expect(s.talk?.npc).toBe(n.id);
    expect(npcVerbs(s, n)).toEqual(expect.arrayContaining(['water', 'food', 'copy']));
    const at = { ...n.pos };
    run(s, 10);
    expect(n.pos).toEqual(at);
    // Walking off ends it.
    s.runner.pos = CITY[0].grid.FLOOR.find((p) => dist(p, n.pos) > 30)!;
    run(s, 1);
    expect(s.talk).toBeNull();
  });

  it('too many "no"s wear out their patience: they end the talk and stay cold', () => {
    const s = newSim(16);
    calm(s);
    const n = s.npcs[1];
    n.pos = CITY[0].grid.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y });
    s.t = START + 2 * 60;
    s.talk = { npc: n.id, patience: 1, last: s.t };
    n.suspiciousUntil = s.t + 500; // suspicious: never shares food
    queue(s, { kind: 'npc', npc: n.id, verb: 'food' });
    run(s, 12);
    expect(s.talk).toBeNull();
    expect(n.snubUntil).toBeGreaterThan(s.t);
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
  it('pace: pings start a minute+ apart and close in each day, never faster than before by day 4', () => {
    const s = newSim(17);
    const rivals = RIVALS.split * rivalsLeft(s).length;
    expect(pingEvery(s)).toBe(PING.every + rivals);
    expect(PING.every / MIN_PER_SEC).toBeGreaterThanOrEqual(60); // real seconds between day-1 pings, before rivals
    expect(PING.warn / MIN_PER_SEC).toBeGreaterThanOrEqual(7); // real seconds of warning
    s.t = START + 2 * DAY; // day 3
    expect(pingEvery(s)).toBe(PING.every - 2 * PING.perDay + rivals);
    expect(PING.every - (SURVIVE_DAYS - 1) * PING.perDay).toBeGreaterThanOrEqual(240);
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
    run(s, 5);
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
    run(s, 2);
    expect(s.runner.sleep?.quality).toBe('couch');
  });

  it('a lift means walking to their parked car together, then driving off from there', () => {
    const s = newSim(21);
    calm(s);
    const g = CITY[0].grid;
    s.t = START + 4 * 60; // 12:00
    const n = s.npcs[2];
    n.loyal = true;
    n.pos = g.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y }); n.path = [];
    s.talk = { npc: n.id, patience: 99, last: s.t };
    const to = CITY.find((c) => c.id !== s.d)!.id;
    queue(s, { kind: 'npc', npc: n.id, verb: 'lift', dest: to });
    run(s, 8);
    expect(s.escort?.lift).toBe(to);
    expect(s.travel).toBeFalsy();
    const car = { ...s.escort!.at };
    expect(dist(car, s.runner.pos)).toBeGreaterThan(2);
    for (let i = 0; i < 160 && s.escort; i++) run(s, 1);
    expect(s.travel?.mode).toBe('lift');
    expect(dist(s.runner.pos, car)).toBeLessThan(2);
  });
  it('people only share what they have; a couch means walking home together, then a full reset by morning', () => {
    const s = newSim(21);
    calm(s);
    const g = CITY[0].grid;
    s.t = START + 13 * 60; // 21:00
    const n = s.npcs[2];
    n.loyal = true; // always says yes
    n.pos = g.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y }); n.path = [];
    s.talk = { npc: n.id, patience: 99, last: s.t };
    n.stock = { food: 0, water: 1, couch: 1 };
    s.runner.needs = { thirst: 30, hunger: 30, energy: 30 };
    queue(s, { kind: 'npc', npc: n.id, verb: 'food' });
    run(s, 10);
    expect(s.runner.needs.hunger).toBeLessThan(30);
    expect(s.toasts.some((t) => t.text.includes('no food left'))).toBe(true);
    queue(s, { kind: 'npc', npc: n.id, verb: 'couch' });
    run(s, 8);
    expect(s.escort?.npc).toBe(n.id);
    expect(n.stock.couch).toBe(0);
    // Only favours they actually did count (a contact's card shows them later): the couch yes, the food they didn't have no.
    expect(n.favours).toEqual({ couch: 1 });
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
    const n = s.npcs[2];
    n.loyal = true;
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
    expect(e.why).toContain('still in your hacker look');
    expect(e.lead).toBe('a ping');
    s.result = { kind: 'caught', text: 'A corp hunter grabbed you.' };
    const html = debrief(s);
    expect(html).toContain('Recognised on sight');
    expect(html).toContain('The ping found you');
    expect(html).toContain('Fair catch');
  });

  it('actions have limits: fountains run all night, shop tap cooldown, naps get cut short', () => {
    const s = newSim(31);
    calm(s);
    const f = spots('F')[0];
    s.t = DAY + 2 * 60; // day 2, 02:00: water at night (playtest feedback)
    expect(spotsNear(s, f).find((o) => o.verb === 'drink')?.wait).toBeUndefined();
    s.t = DAY + 10 * 60;
    expect(spotsNear(s, f).find((o) => o.verb === 'drink')?.wait).toBeUndefined();
    const shop = spots('i')[0];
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
    const L = districtLight(s.d), g = CITY[s.d].grid;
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
    const lamp = districtLight(s.d).sources.find((l) => l.kind === 'lamp')!;
    s.t = START + 15 * 60;
    expect(ambientLight(s, lamp)).toBeGreaterThan(0.85);
    s.jokers = ['blackout'];
    playJoker(s, 0);
    expect(ambientLight(s, lamp)).toBe(0);
    s.t = START + 4 * 60; s.blackoutUntil = s.t + 30;
    expect(ambientLight(s, lamp)).toBe(1);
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
        if (h.district !== s.d) continue;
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
    expect(CALL.warn).toBe(2.5 * MIN_PER_SEC);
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
    expect(CALL.cooldown).toBe(60 * MIN_PER_SEC);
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
    const staff = s.people.flat().filter((n) => n.staff);
    expect(staff.some((n) => n.staff!.job === 'barista')).toBe(true);
    expect(staff.some((n) => n.staff!.job === 'server')).toBe(true);
    s.t = DAY + 12 * 60;
    for (const n of staff) expect(scheduleTarget(n, s.t)).toEqual(n.staff!.post);
    s.t = DAY + 23 * 60;
    for (const n of staff) expect(scheduleTarget(n, s.t)).toEqual(n.home);
  });
  it('water at night: the shop tap, a laundromat sink and the shelter all work at 03:00', () => {
    const s = newSim(43);
    calm(s);
    s.t = DAY + 3 * 60;
    for (const c of ['i', 'l', 'z'] as const) {
      const at = CITY[s.d].grid.spots(c)[0];
      if (!at) continue;
      const verb = c === 'i' ? 'tap' : 'sink';
      const o = spotsNear(s, at).find((x) => x.verb === verb)!;
      expect(o.wait).toBeUndefined();
      s.runner.pos = CITY[s.d].grid.nearestWalkable(at);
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
    const { s, h } = setup(12, 0);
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
  it('soup and leftovers are served in longer windows, and asked for at any hour with 85% / 25% odds; a no means a short wait', () => {
    const s = newSim(8);
    const at = (h: number) => { s.t = START - 8 * 60 + h * 60; return s; };
    expect(serving(at(14.5), 'soup')).toBe(true);
    expect(serving(at(20.25), 'soup')).toBe(true);
    expect(serving(at(16), 'soup')).toBe(false);
    expect(serving(at(22.5), 'leftovers')).toBe(true);
    expect(serving(at(12), 'leftovers')).toBe(false);
    const rate = (h: number) => {
      let got = 0;
      for (let seed = 1; seed <= 120; seed++) {
        const x = newSim(seed); calm(x);
        const g = CITY[x.d].grid, z = g.spots('z')[0];
        if (!z) continue;
        x.runner.pos = g.nearestWalkable(z); x.runner.needs.hunger = 20;
        x.t = START - 8 * 60 + h * 60;
        queue(x, { kind: 'spot', at: z, spot: 'shelter', verb: 'soup' });
        run(x, 12);
        if (x.runner.needs.hunger > 50) got++;
        else expect(x.cooldown.soup - x.t).toBeLessThanOrEqual(FREE_FOOD.retry);
      }
      return got / 120;
    };
    expect(rate(12)).toBeGreaterThan(0.7);
    const off = rate(16);
    expect(off).toBeGreaterThan(0.1);
    expect(off).toBeLessThan(0.4);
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
  /** A chase down a long street: the runner heads one way, then vanishes from sight. */
  const setup = () => {
    const s = newSim(12);
    const g = grid(s);
    s.hunters = s.hunters.filter((h) => h.district === s.d).slice(0, 1);
    const h = s.hunters[0];
    s.runner.pos = g.nearestWalkable({ x: g.W / 2, y: g.H / 2 });
    h.mode = 'chase'; h.chaseStart = s.t; h.chaseUntil = s.t + 60; h.giveUpAt = s.t + 60; h.target = { ...s.runner.pos };
    h.pos = g.nearestWalkable({ x: s.runner.pos.x - 20, y: s.runner.pos.y }); h.path = [];
    return { s, g, h };
  };
  it('just after losing you they run on along your heading, not to where they last saw you', () => {
    const { s, h } = setup();
    s.track = { d: s.d, at: { ...s.runner.pos }, t: s.t, vx: 1.2, vy: 0 };
    s.t += 3;
    const gs = chaseGuess(s, h)!;
    expect(gs.phase).toBe('line');
    expect(gs.at.x - s.track.at.x).toBeGreaterThan(5);
  });
  it('gone for long, they search a circle that grows with the time and your speed', () => {
    const { s, h } = setup();
    s.track = { d: s.d, at: { ...s.runner.pos }, t: s.t, vx: 0, vy: 1.2 };
    s.t += GUESS.line + 5;
    const r1 = chaseGuess(s, h)!.r;
    s.t += 10;
    const r2 = chaseGuess(s, h)!.r;
    expect(chaseGuess(s, h)!.phase).toBe('area');
    expect(r2).toBeGreaterThan(r1);
    expect(r2).toBeLessThanOrEqual(GUESS.maxR);
  });
  it('a sighting is called out over the radio, and responders head off where you are running', () => {
    const s = newSim(5);
    const [spotter, ...rest] = huntersHere(s);
    s.track = { d: s.d, at: { ...s.runner.pos }, t: s.t, vx: 1.2, vy: 0 };
    radioCall(s, spotter);
    expect(s.toasts.some((t) => t.who?.kind === 'hunter' && t.who.id === spotter.id && /my location/.test(t.say ?? ''))).toBe(true);
    // Ahead of you, on average: further along your heading than where you were seen.
    const ahead = rest.reduce((a, h) => a + h.target!.x - s.runner.pos.x, 0) / rest.length;
    expect(ahead).toBeGreaterThan(0);
  });
  it('locals react out loud at most once a real second', () => {
    expect(REACT_GAP).toBe(MIN_PER_SEC);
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
  it('pigeons scatter when a hunter heads your way', () => {
    const s = newSim(53);
    calm(s);
    s.runner.look = 'local';
    const o = sitAt(s, 'F', 'pigeons') ?? sitAt(s, 'P', 'pigeons');
    expect(o).not.toBeNull();
    run(s, 2);
    expect(s.runner.idle?.verb).toBe('pigeons');
    const g = CITY[s.d].grid;
    const s2 = newSim(53);
    const hunter = s2.hunters.find((x) => x.district === s2.d)!;
    s.hunters = [{ ...hunter, pos: g.nearestWalkable({ x: s.runner.pos.x + CHILL.pigeons - 2, y: s.runner.pos.y }), path: [g.nearestWalkable(s.runner.pos)], blindUntil: 1e9, mode: 'investigate', target: { ...s.runner.pos }, giveUpAt: 1e9 }];
    tick(s, 0.25);
    expect(s.toasts.some((t) => t.text.includes('pigeons burst'))).toBe(true);
  });
  it('feeding the pigeons ends by itself, and the fed flock stays on the ground for hours (decision 152)', () => {
    const s = newSim(53);
    calm(s);
    s.runner.look = 'local';
    expect(sitAt(s, 'F', 'pigeons') ?? sitAt(s, 'P', 'pigeons')).not.toBeNull();
    run(s, 2);
    expect(s.runner.idle?.verb).toBe('pigeons');
    const f = flocksHere(s).find((x) => x.key === flockKey(s.d, s.runner.idle!.at))!;
    expect(f).toBeDefined();
    expect(flockState(s, f)).toBe('ground');
    run(s, PIGEONS.feed);
    expect(s.runner.idle).toBeNull();
    expect(s.toasts.some((t) => t.text.includes('crumbs are gone'))).toBe(true);
    run(s, PIGEONS.stay - 30);
    expect(flockState(s, f)).toBe('ground');
    run(s, 60);
    expect(flockState(s, f)).not.toBe('ground');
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
  it('a wash takes your outfit off the description', () => {
    const s = newSim(54);
    calm(s);
    s.runner.look = 'local'; s.knownLook = 'local';
    const l = CITY.findIndex((c) => c.grid.spots('l').length);
    if (l < 0) return;
    s.d = l; s.npcs = s.people[l];
    expect(sitAt(s, 'l', 'wash')).not.toBeNull();
    run(s, CHILL.wash + 2);
    expect(s.knownLook).toBeNull();
    expect(outfitKnown(s)).toBe(false);
  });
});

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
    for (let i = 0; i < 200 && s.travel; i++) tick(s, 0.25);
    expect(s.d).toBe(to);
    expect(inputLocked(s)).toBe(false);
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
    expect(h.prey).toBeUndefined();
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
    expect(s.toasts.some((t) => t.who?.kind === 'hunter' && /fake|real one|decoy|blank/i.test(t.say ?? ''))).toBe(true);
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
