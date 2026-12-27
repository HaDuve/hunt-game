import { describe, expect, it } from 'vitest';
import { CITY, type DistrictKey } from './city';
import { markOf, stepsOf, type Thing } from './flow';
import { guestSeat, guestsOf } from './guests';
import { FITS, PIECES, PLACES, type PieceId, type PlaceKind, bedsFree, boxOf, stateAt, turnBox } from './places';
import {
  type Action, CLOSED, DAY, FOOD, LIMIT, type SimState, type SpotVerb, bedsLeft, defaultSetup, doorstep, drive, eyesAt, huntersHere, locked, newSim, npcInBed, pieceLit, pieceTile, placeAt, queue, roomCell, roomIn,
  roomState, runnerHidden, spotsNear, staffOnPost, tick,
} from './sim';
import { districtLight } from './night';
import { solidAt } from './simCore';
import { inFront, signCovers } from './render3d';
import { type Pos, SCALE, cellOf, centre, dist, doorFacing, eq, roomDoorCell } from './world';

const run = (s: SimState, min: number) => { for (let i = 0; i < min * 5; i++) tick(s, 0.2); };
/** A quiet city: nobody hunts, no ping, no calls. */
const calm = (seed = 1, keys?: DistrictKey[]): SimState => {
  const s = newSim(seed, keys ? { ...defaultSetup(), keys } : undefined);
  for (const h of s.hunters) { h.district = (s.d + 1) % CITY.length; }
  s.ping.next = 1e9; s.nextSpread = 1e9;
  s.runner.needs = { thirst: 60, hunger: 60, energy: 100 };
  return s;
};
/** The first room of this kind in the city, with you in its district at hour `h`. */
const at = (kind: PlaceKind, h: number, seed = 1): { s: SimState; c: Pos } => {
  for (let k = seed; k < seed + 12; k++) {
    const s = calm(k, [['civic', 'campus', 'market', 'station'], undefined, ['strip', 'suburbs', 'yards', 'harbor']][k % 3] as DistrictKey[] | undefined);
    for (const d of CITY) for (const [i, v] of d.places) if (v === kind) {
      s.d = d.id; s.npcs = s.people[d.id]; for (const o of s.hunters) o.district = (d.id + 1) % CITY.length;
      s.t = DAY + h * 60;
      const c = { x: i % d.grid.CW, y: Math.floor(i / d.grid.CW) };
      s.runner.pos = doorstep(d.grid, c); s.runner.path = [];
      for (const n of s.npcs) { n.path = []; if (n.staff && h >= n.staff.shift[0] && h < n.staff.shift[1]) n.pos = { ...n.staff.post }; }
      return { s, c };
    }
  }
  throw new Error(`no ${kind}`);
};
const act = (s: SimState, c: Pos, verb: SpotVerb): Extract<Action, { kind: 'spot' }> | null => { const o = spotsNear(s, centre(c)).find((x) => x.verb === verb); return o ? { ...o, kind: 'spot' } : null; };
const use = (s: SimState, c: Pos, verb: SpotVerb, min = 25) => { const a = act(s, c, verb); expect(a, verb).toBeTruthy(); queue(s, a!); run(s, min); };
const inside = (s: SimState, c: Pos) => { s.runner.pos = CITY[s.d].grid.nearestWalkable(centre(c)); s.runner.path = []; };

describe('places (decision 223)', () => {
  const KEYS: DistrictKey[][] = [['oldtown', 'downtown', 'harbor', 'riverside'], ['market', 'campus', 'station', 'yards'], ['suburbs', 'strip', 'civic', 'underpass']];
  it('has three pieces at most in a room, each with a free place to use it from that you can walk to from the street', () => {
    for (const p of Object.values(PLACES)) expect(p.pieces.length).toBeLessThanOrEqual(3);
    const seen = new Set<string>();
    for (const keys of KEYS) {
      newSim(1, { ...defaultSetup(), keys });
      for (const d of CITY) for (const [i, kind] of d.places) {
        const g = d.grid, c = { x: i % g.CW, y: Math.floor(i / g.CW) }, f = doorFacing(g.rows, c.x, c.y)!;
        seen.add(kind);
        for (const id of PLACES[kind].pieces) {
          const p = pieceTile(g, c, id), way = g.path(doorstep(g, c), p), say = `${d.key} ${kind} ${id}`;
          expect(eq(roomCell(g, p)!, c), say).toBe(true); expect(g.walkable(p), say).toBe(true); expect(guestSeat(g, p), say).toBe(false);
          expect(way.length > 0 && way.length < 32 && eq(way[way.length - 1], p), say).toBe(true);
          // You stand at the thing itself, not across the room from it.
          const [x0, y0, x1, y1] = boxOf(id, f), u = (p.x + 0.5) / SCALE - c.x, v = (p.y + 0.5) / SCALE - c.y;
          expect(Math.hypot(Math.max(x0 - u, 0, u - x1), Math.max(y0 - v, 0, v - y1)), say).toBeLessThan(0.3);
        }
      }
    }
    expect(seen.size).toBe(Object.keys(PLACES).length);
  });
  it('has something of its own in every front area, on both ways a door can face', () => {
    for (const [kind, { turned }] of Object.entries(FITS)) expect(turned.length, kind).toBeGreaterThan(0);
    expect(turnBox([1.2, 0.1, 1.4, 0.2], [1, 0])).toEqual([1.2, 0.1, 1.4, 0.2]);
    expect(turnBox([1.2, 0.1, 1.4, 0.2], [0, 1])).toEqual([0.1, 1.2, 0.2, 1.4]);
    // The window seat is by the street, whichever way that is.
    expect(boxOf('window', [1, 0])[2]).toBeGreaterThan(1.9); expect(boxOf('window', [0, 1])[3]).toBeGreaterThan(1.9);
  });
  it('the window seat is its own thing, also for whoever has a part to play in a café', () => {
    const { s, c } = at('cafeIn', 12); inside(s, c); s.runner.look = 'worker';
    const on = (piece: PieceId) => markOf(s, { kind: 'spot', spot: 'cafeIn', p: centre(c), ref: { spot: 'cafeIn', p: centre(c), piece } })?.step;
    expect(on('window')?.id).toBe('watch'); expect(on('stool')?.id).toBe('sit');
    // Water comes with a drink you order, not with the chair.
    expect(on('stool')?.word).toBe('Ask for a drink');
  });
  it('a door icon steps back for whoever stands before it or under it, not for people beside or behind the house', () => {
    // Over a door in the east wall of cell (4, 4): at (5.02, 4.5), pulled toward the camera.
    const pull = 0.61237 * 0.35, at = { x: 5.02 + pull, y: 0.52 + 0.175, z: 4.5 + pull };
    expect(inFront({ x: 5.3, y: 4.5 }, at, 0.16)).toBe(true); expect(inFront({ x: 5.1, y: 4.45 }, at, 0.16)).toBe(true);
    expect(inFront({ x: 5.3, y: 6 }, at, 0.16)).toBe(false); expect(inFront({ x: 7, y: 6.2 }, at, 0.16)).toBe(false); expect(inFront({ x: 3.5, y: 3.5 }, at, 0.16)).toBe(false);
  });
  it('the metro sign turns to glass while it hangs over you, not while you stand before or beside it', () => {
    // The M on its pole at the near corner of cell (4, 4), pulled toward the camera; the stairs are inside the cell.
    const pull = 0.61237 * 0.35, at = { x: 4.855 + pull, y: 2.4 * 0.2 / 0.61237 + 0.175, z: 4.855 + pull };
    expect(signCovers({ x: 4.5, y: 4.5 }, at, 0.17)).toBe(true);
    expect(signCovers({ x: 5.6, y: 5.6 }, at, 0.17)).toBe(false); expect(signCovers({ x: 6, y: 4 }, at, 0.17)).toBe(false);
  });
  it('fills the dance floor and the lecture with people, but only while they are open', () => {
    for (const [kind, on, off] of [['club', 23, 12], ['lectureHall', 11, 20]] as const) {
      const { s, c } = at(kind, on), g = CITY[s.d].grid, mine = (h: number) => guestsOf(g, h).filter((q) => eq(q.room, c));
      expect(mine(on).length).toBeGreaterThanOrEqual(6); expect(mine(off)).toEqual([]);
      const p = { x: Math.floor(mine(on)[0].x * SCALE), y: Math.floor(mine(on)[0].y * SCALE) };
      expect(solidAt(s, p, s.runner)).toBe(true);
      s.t = DAY + off * 60; expect(solidAt(s, p, s.runner)).toBe(false);
    }
  });
  it('is open, closing within the hour, or closed', () => {
    expect([20.1, 20.5, 21, 3, 7].map((h) => stateAt('shop', h))).toEqual(['closing', 'closing', 'closed', 'closed', 'open']);
    expect([8, 9, 17.2, 18].map((h) => stateAt('courthouse', h))).toEqual(['closed', 'open', 'closing', 'closed']);
    expect([19, 23, 3.5, 4].map((h) => stateAt('club', h))).toEqual(['closed', 'open', 'closing', 'closed']);
    expect([0, 12, 23.9].map((h) => stateAt('laundromat', h))).toEqual(['open', 'open', 'open']);
  });
  it('offers exactly what is lit, and what is lit works', () => {
    const { s, c } = at('shelter', 12);
    expect(pieceLit(s, c, 'soup')).toBe(true); expect(pieceLit(s, c, 'beds')).toBe(false);
    s.runner.needs.hunger = 20; use(s, c, 'soup');
    expect(s.runner.needs.hunger).toBeGreaterThan(55); expect(pieceLit(s, c, 'soup')).toBe(false);
  });
  it('fills the shelter bed by bed, the same for everybody, and never the other way round', () => {
    let full22 = 0, full2 = 0;
    for (let n = 0; n < 400; n++) {
      const f = [20, 21, 22, 23, 24, 26].map((h) => bedsFree(9, 5, 7, n, h % 24));
      for (let i = 1; i < f.length; i++) expect(f[i]).toBeLessThanOrEqual(f[i - 1]);
      expect(f[0]).toBeGreaterThan(0);
      if (!f[2]) full22++; if (!f[5]) full2++;
    }
    expect(full22 / 400).toBeGreaterThan(0.08); expect(full22 / 400).toBeLessThan(0.22);
    expect(full2 / 400).toBeGreaterThan(0.3); expect(full2 / 400).toBeLessThan(0.5);
    const { s, c } = at('shelter', 20);
    s.runner.needs.energy = 20; expect(bedsLeft(s, c)).toBeGreaterThan(0); use(s, c, 'bed', 20);
    expect(s.runner.sleep?.quality).toBe('couch');
  });
  it('every room is run by one resident at their post, who never gives a couch or a lift there', () => {
    const { s, c } = at('shop', 12);
    const n = s.npcs.find((x) => x.staff?.job === 'clerk' && eq(cellOf(x.staff.post), c))!;
    expect(n).toBeTruthy(); expect(staffOnPost(s, n)).toBe(true);
    n.loyal = true; n.affinity = 3; n.stock = { food: 1, water: 1, couch: 1 } as typeof n.stock; s.pin = (s.d + 1) % CITY.length;
    inside(s, c);
    expect(stepsOf(s, { kind: 'npc', id: n.id }).map((q) => q.id)).not.toEqual(expect.arrayContaining(['couch']));
    expect(stepsOf(s, { kind: 'npc', id: n.id }).map((q) => q.id)).toContain('share');
    for (const kind of ['laundromat', 'library'] as const) { const r = at(kind, 12); expect(r.s.npcs.some((x) => x.staff && eq(cellOf(x.staff.post), r.c)), kind).toBe(true); }
  });
});

describe('a closed place', () => {
  const thing = (s: SimState, c: Pos): Thing => ({ kind: 'spot', spot: spotsNear(s, centre(c))[0].spot, p: centre(c) });
  it('keeps you and your stick out, and says when it opens', () => {
    const { s, c } = at('library', 22);
    expect(locked(s, c)).toBe(true);
    queue(s, { kind: 'walk', to: centre(c) }); run(s, 20);
    expect(roomIn(s)).toBeNull(); expect(s.runner.queue).toEqual([]);
    expect(s.toasts.some((q) => q.text.includes('Opens at 9:00'))).toBe(true);
    const g = CITY[s.d].grid, d = centre(roomDoorCell(g.rows, c.x, c.y)!), me = s.runner.pos;
    for (let i = 0; i < 100; i++) { drive(s, { x: Math.sign(d.x - me.x), y: Math.sign(d.y - me.y) }); tick(s, 0.2); }
    expect(roomIn(s)).toBeNull();
    expect(markOf(s, thing(s, c))!.step.id).toBe('picklock');
  });
  it('a closed shop offers nothing but its lock', () => {
    const { s, c } = at('shop', 23);
    expect(roomState(s, c)).toBe('closed');
    s.runner.needs.thirst = 20;
    expect(stepsOf(s, thing(s, c)).map((q) => q.id)).toEqual(['picklock']);
  });
  it('stealing the jacket in the lobby bar gives a new outfit and loot, and is a crime', () => {
    const { s, c } = at('lobbyBar', 20), look = s.runner.look, ooc = s.runner.oocUntil;
    const x = thing(s, c);
    expect(stepsOf(s, x).find((q) => q.id === 'jacket')).toMatchObject({ id: 'jacket', seen: 'crime' });
    use(s, c, 'jacket');
    expect(s.runner.look).not.toBe(look); expect(s.runner.oocUntil).toBeGreaterThan(ooc);
    expect(pieceLit(s, c, 'jacket')).toBe(false);
  });
  it('opens to a picked lock; staying an hour brings a hunter, leaving earlier does not', () => {
    for (const stay of [true, false]) {
      const { s, c } = at('library', 23), g = CITY[s.d].grid;
      use(s, c, 'picklock', 25);
      expect(roomIn(s)).toEqual(c); expect(locked(s, c)).toBe(false);
      expect(spotsNear(s, centre(c)).some((o) => o.verb === 'jack')).toBe(true);
      const h = s.hunters[0]; h.district = s.d; h.mode = 'patrol'; h.path = [];
      h.pos = g.FLOOR.reduce((a, b) => (dist(b, s.runner.pos) > dist(a, s.runner.pos) ? b : a));
      if (!stay) { queue(s, { kind: 'walk', to: doorstep(g, c) }); run(s, 15); expect(roomIn(s)).toBeNull(); }
      s.toasts = []; for (let i = 0; i < CLOSED.alarm + 5; i++) { s.runner.needs = { thirst: 90, hunger: 90, energy: 90 }; run(s, 1); }
      expect(s.toasts.some((q) => q.text.includes('alarm panel calls it in')) || s.log.some((q) => q.text.includes('alarm panel calls it in'))).toBe(stay);
    }
  });
  it('sends you out at closing time, unless you sit locked in the restroom', () => {
    const { s, c } = at('cafeIn', 21.9);
    inside(s, c); run(s, 20);
    expect(roomIn(s)).toBeNull();
    const b = at('cafeIn', 21.8);
    inside(b.s, b.c); use(b.s, b.c, 'restroom', 8);
    expect(runnerHidden(b.s)).toBe(true);
    run(b.s, 40);
    expect(roomIn(b.s)).toEqual(b.c); expect(runnerHidden(b.s)).toBe(true); expect(b.s.trespass).toBeTruthy();
  });
  it('has staff who let you past in a one-tile aisle', () => {
    const { s, c } = at('cafeIn', 12), n = s.npcs.find((x) => x.staff && dist(x.pos, centre(c)) < 6)!;
    expect(solidAt(s, n.pos, s.runner)).toBe(false);
    n.staff = undefined;
    expect(solidAt(s, n.pos, s.runner)).toBe(true);
  });
  it('is no way out of a chase', () => {
    const { s, c } = at('library', 23);
    const h = s.hunters[0]; h.district = s.d; h.mode = 'chase'; h.pos = { ...s.runner.pos, x: s.runner.pos.x + 6 }; h.giveUpAt = 1e9;
    expect(markOf(s, thing(s, c))!.step).toMatchObject({ id: 'shut', action: null });
  });
  it('throws no light on the street', () => {
    const { s, c } = at('library', 23), g = CITY[s.d].grid, d = roomDoorCell(g.rows, c.x, c.y)!;
    const lit = (h: number) => districtLight(s.d, h * 60).sources.filter((l) => l.kind === 'door' && Math.hypot(l.x - centre(d).x, l.y - centre(d).y) < 6).length;
    expect(lit(12)).toBe(1); expect(lit(23)).toBe(0);
  });
});

describe('whoever works there', () => {
  it('waits at the door before opening, locks up at closing, goes home and inside, and is back the next day', () => {
    const { s } = at('library', 12), n = s.npcs.find((x) => x.staff?.job === 'librarian' && x.staff.step)!, w = n.staff!, [a, b] = w.shift;
    s.runner.pos = { ...CITY[s.d].streets[0] };
    const till = (h: number) => { for (let i = 0; i < 1440 * 5 && Math.abs(((s.t / 60) % 24) - h) > 0.01; i++) { s.runner.needs = { thirst: 100, hunger: 100, energy: 100 }; for (const o of s.hunters) o.district = (s.d + 1) % CITY.length; tick(s, 0.2); } };
    till(b + 0.02); expect(dist(n.pos, w.step!)).toBeLessThan(3);
    till(b + 0.2 + w.lead / 60); expect(npcInBed(s, n)).toBe(true);
    till(a - 0.02); expect(dist(n.pos, w.step!)).toBeLessThan(3);
    till(a + 0.5); expect(staffOnPost(s, n)).toBe(true); expect(eq(cellOf(n.pos), cellOf(w.post))).toBe(true);
  });
});

describe('the pieces', () => {
  it('feed you what they promise', () => {
    for (const [kind, h, verb] of [['shop', 12, 'snack'], ['foodHall', 13, 'trays'], ['bakery', 6, 'bread']] as const) {
      const { s, c } = at(kind, h); s.runner.needs.hunger = 30; const t0 = s.t;
      use(s, c, verb, 20);
      expect(s.runner.needs.hunger, verb).toBeGreaterThan(30 + FOOD[verb] - (s.t - t0) * 0.12);
      expect(pieceLit(s, c, PLACES[kind].pieces.find((p) => PIECES[p].verbs[0] === verb) as PieceId)).toBe(false);
    }
  });
  it('the restroom hides you and ends with a knock', () => {
    const { s, c } = at('cafe', 12) ?? at('cafeIn', 12);
    inside(s, c); use(s, c, 'restroom', 8);
    expect(runnerHidden(s)).toBe(true); expect(s.runner.needs.thirst).toBeGreaterThan(90);
    run(s, LIMIT.restroomMax);
    expect(runnerHidden(s)).toBe(false); expect(pieceLit(s, c, 'restroom')).toBe(false);
  });
  it('the window seat looks out on the street', () => {
    const { s, c } = at('cafeIn', 12);
    inside(s, c); expect(eyesAt(s)).toBe(s.runner.pos);
    use(s, c, 'watch', 8);
    expect(eyesAt(s)).toEqual(doorstep(CITY[s.d].grid, c)); expect(huntersHere(s)).toEqual([]);
  });
  it('the court file costs a star less, the ticket skips a check', () => {
    const { s, c } = at('courthouse', 12); s.wanted = 2; s.calmSince = s.t;
    use(s, c, 'records', 60); expect(s.wanted).toBe(1);
    const k = at('ticketHall', 12); use(k.s, k.c, 'ticket', 20); expect(k.s.ticket).toBe(true);
  });
  it('a lecture lets out on the hour', () => {
    const { s, c } = at('lectureHall', 12.2);
    inside(s, c); use(s, c, 'crowd', 15); expect(s.runner.idle?.verb).toBe('crowd');
    run(s, 50); expect(s.runner.idle).toBeFalsy();
  });
  it('rooms never leave somebody standing at a locked door', () => {
    for (const kind of ['library', 'cafeIn'] as const) { const { s } = at(kind, 23); run(s, 5); expect(placeAt(CITY[s.d], cellOf(s.npcs[0].pos)) === kind && locked(s, cellOf(s.npcs[0].pos))).toBe(false); }
  });
});
