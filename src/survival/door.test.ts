// The backdoor hides like a shard (decision 284): a rough area first, then the door itself once you see it; the hours until
// it opens are said out loud; and a false trail sends the lockdown somewhere else.
import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { backdoor, doorSpots, noDoorOn } from './door';
import { escapePlan } from './escapePlan';
import { fmtLeft, fmtTrip } from './timeLeft';
import { CLUES, CLUE_HINT, DAY, DOOR_HUNT, START, SURVIVE_DAYS, type SimState, canTrail, doorIn, doorLead, doorWhen, hearRumour, newSim, noticesLeft, queue, spotsNear, tick, useJoker } from './sim';
import { storiesAt } from './heights';
import { dist } from './world';

const run = (s: SimState, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
const calm = (seed: number) => { const s = newSim(seed); s.hunters = []; s.ping.next = s.ping.at = 1e9; s.fedUntil = 1e9; return s; };
/** Stand in the door's district, out of its sight, or right in front of it. */
const near = (s: SimState) => { s.d = s.exit.d; s.runner.pos = { ...s.exit.at }; };
const OPENS = START + SURVIVE_DAYS * DAY;
const said = (s: SimState) => s.toasts.map((x) => x.text).join('\n');

describe('where the backdoor is', () => {
  it('every district has many walls it can hide at, each on ground you can reach and in a house taller than one storey', () => {
    for (const d of CITY) {
      const all = doorSpots(d);
      expect(all.length, d.name).toBeGreaterThan(8);
      for (const p of all) expect(d.grid.nearestWalkable(p), `${d.name} ${p.x},${p.y}`).toEqual(p);
      for (const p of all) {
        const w = backdoor(d.grid.rows, p, noDoorOn(d));
        expect(w.shed).toBeUndefined();
        expect(storiesAt(d, Math.floor(w.x - w.nx), Math.floor(w.y - w.ny)), `${d.name} ${p.x},${p.y}`).toBeGreaterThan(1);
      }
    }
  });
  it('is somewhere else from run to run, and never in sight of the start', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = newSim(seed);
      seen.add(`${s.exit.d}:${s.exit.at.x},${s.exit.at.y}`);
      if (s.exit.d === s.d) expect(dist(s.exit.at, s.runner.pos)).toBeGreaterThan(50);
      expect(dist(s.exit.at, s.exit.hint!)).toBeLessThanOrEqual(CLUE_HINT);
    }
    expect(seen.size).toBeGreaterThan(35);
  });
});

describe('finding it', () => {
  it('starts unknown; the first rumour is a shard, a later one may be the door, and it is told once', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = calm(seed);
      expect(doorLead(s)).toBe('lost');
      expect(hearRumour(s)!.door).toBe(false);
      const rest = Array.from({ length: CLUES }, () => hearRumour(s)!);
      expect(rest.filter((x) => x.door)).toEqual([{ d: s.exit.d, door: true }]);
      expect(doorLead(s)).toBe('signal');
      expect(hearRumour(s)).toBeNull();
    }
  });
  it('is found by standing near it with a clear view, not by being in its district', () => {
    const s = calm(3), g = CITY[s.exit.d].grid;
    s.d = s.exit.d; s.runner.pos = g.nearestWalkable({ x: g.W - 1 - s.exit.at.x, y: g.H - 1 - s.exit.at.y });
    expect(dist(s.runner.pos, s.exit.at)).toBeGreaterThan(DOOR_HUNT.seen);
    run(s, 1); expect(doorLead(s)).toBe('lost');
    near(s); run(s, 1);
    expect(doorLead(s)).toBe('found');
    expect(said(s)).toContain(`You found the backdoor! It opens in ${fmtLeft(doorIn(s))}`);
    expect(s.log.filter((e) => e.kind === 'door')).toHaveLength(1);
    run(s, 5); expect(s.log.filter((e) => e.kind === 'door')).toHaveLength(1);
  });
  it('a notice board in its district halves the area', () => {
    const s = calm(4), board = CITY[s.exit.d].grid.spots('N').sort((a, b) => dist(b, s.exit.at) - dist(a, s.exit.at))[0];
    s.clues = []; s.exit.known = true; s.d = s.exit.d; s.npcs = s.people[s.d]; s.runner.pos = CITY[s.d].grid.nearestWalkable(board);
    expect(noticesLeft(s, false, board)).toBe(true);
    const was = dist(s.exit.at, s.exit.hint!);
    queue(s, { kind: 'spot', ...spotsNear(s, board).find((o) => o.verb === 'read')! }); run(s, 10);
    expect(s.exit.r).toBe(CLUE_HINT / 2);
    expect(dist(s.exit.at, s.exit.hint!)).toBeLessThanOrEqual(was / 2 + 1);
    expect(said(s)).toContain('narrows the 🚪 backdoor down');
  });
  it('the last shard always leaves you with somewhere to look', () => {
    const s = calm(5), at = CITY[s.d].grid.nearestWalkable(s.runner.pos);
    s.runner.clues = CLUES - 1; s.clues = [{ d: s.d, at, hint: at, r: 4, known: true }];
    queue(s, { kind: 'spot', ...spotsNear(s, at).find((o) => o.verb === 'pickup')! }); run(s, 25);
    expect(s.runner.clues).toBe(CLUES);
    expect(doorLead(s)).toBe('signal');
    expect(said(s)).toContain(`The backdoor is somewhere in ${CITY[s.exit.d].name}`);
  });
  it('the tracer goes for the door once no shard is left', () => {
    const s = calm(6); s.clues = []; s.jokers = ['scan'];
    useJoker(s, 0);
    expect(doorLead(s)).toBe('signal'); expect(s.exit.r).toBe(4); expect(s.exit.hint).toEqual(s.exit.at);
  });
});

describe('the hours until it opens', () => {
  it('counts down out loud at 12, 3 and 1 hours, once each', () => {
    const s = calm(7), lines: string[] = [];
    for (const h of [13, 12, 11.9, 3, 2.9, 1, 0.9]) { s.t = OPENS - h * 60; s.toasts = []; run(s, 0.25); lines.push(said(s).match(/opens in (\d+h)/)?.[1] ?? '-'); }
    expect(lines).toEqual(['-', '12h', '-', '3h', '-', '1h', '-']);
  });
  it('reads as hours, then minutes, then open', () => {
    const s = calm(8);
    s.t = OPENS - 33 * 60; expect(doorWhen(s)).toBe('opens in 33h');
    s.t = OPENS - 40; expect(doorWhen(s)).toBe(`opens in ${fmtLeft(40)}`);
    s.t = OPENS; expect(doorWhen(s)).toBe('is open now'); expect(doorIn(s)).toBe(0);
    expect(fmtTrip(320)).toBe('5h 20m');
  });
});

describe('a false trail', () => {
  const locked = (trail: boolean) => {
    const s = newSim(15), away = (s.exit.d + 1) % CITY.length;
    s.exit.known = s.exit.found = true; if (trail) s.exit.trail = away;
    s.hunters.forEach((h) => { h.district = (s.exit.d + 2) % CITY.length; });
    s.d = (s.exit.d + 2) % CITY.length; s.npcs = s.people[s.d]; s.runner.hiding = true;
    s.fedUntil = 1e9; s.runner.needs = { thirst: 100, hunger: 100, energy: 100 };
    s.t = OPENS - 1; s.rpg!.contractDay = SURVIVE_DAYS + 1; s.ping.next = 1e9;
    const text: string[] = []; for (let i = 0; i < 6 && !s.rpg!.lockdown; i++) { tick(s, 0.25); text.push(said(s)); }
    return { s, away, text: text.join('\n') };
  };
  it('needs the door found, another district and no lockdown yet', () => {
    const s = calm(9); s.d = (s.exit.d + 1) % CITY.length;
    expect(canTrail(s)).toBe(false);
    s.exit.known = s.exit.found = true; expect(canTrail(s)).toBe(true);
    s.exit.trail = s.d; expect(canTrail(s)).toBe(false);
    s.exit.trail = undefined; s.d = s.exit.d; expect(canTrail(s)).toBe(false);
    s.d = (s.exit.d + 1) % CITY.length; s.rpg!.lockdown = true; expect(canTrail(s)).toBe(false);
  });
  it('sends the lockdown to the district you jacked in, not to the door', () => {
    const a = locked(false), b = locked(true);
    expect(a.s.rpg!.lockdown && b.s.rpg!.lockdown).toBe(true);
    expect(b.text).toContain(`falls for your false trail and searches ${CITY[b.away].name}`);
    expect(a.text).not.toContain('false trail');
    const bound = (s: SimState, d: number) => s.hunters.filter((h) => (h.transit?.to ?? h.district) === d).length;
    expect(bound(a.s, a.s.exit.d)).toBeGreaterThan(0);
    expect(bound(b.s, b.s.exit.d)).toBe(0);
    expect(bound(b.s, b.away)).toBeGreaterThan(0);
  });
});

describe('runs saved before you had to look for it', () => {
  it('whoever has the whole key still knows the door, everybody else starts looking', () => {
    for (const [clues, lead] of [[CLUES, 'found'], [CLUES - 1, 'lost']] as const) {
      const s = calm(10); s.d = (s.exit.d + 1) % CITY.length; s.npcs = s.people[s.d];
      s.exit = { d: s.exit.d, at: s.exit.at }; s.runner.clues = clues;
      run(s, 0.5);
      expect(doorLead(s)).toBe(lead); expect(s.exit.hint).toBeTruthy();
    }
  });
});

describe('the escape plan', () => {
  it('asks for the shards and the door, then offers the false trail, and says when to leave', () => {
    const s = calm(11); s.d = (s.exit.d + 1) % CITY.length;
    const say = () => escapePlan(s).steps.map((x) => `${x.done ? '✓' : '○'} ${x.text}`);
    expect(say()).toEqual(['○ Find 1 more shard', '○ Find the backdoor']);
    expect(escapePlan(s)).toMatchObject({ way: null, leave: null, go: null });
    s.exit.known = true;
    expect(say()[1]).toBe(`○ Find the backdoor in ${CITY[s.exit.d].name}`);
    s.exit.found = true; s.runner.clues = CLUES;
    expect(say()).toEqual(['✓ The key is whole', `✓ Backdoor found in ${CITY[s.exit.d].name}`, `○ Lay a false trail: finish a jack-in outside ${CITY[s.exit.d].name}`]);
    expect(escapePlan(s).go).toEqual({ d: s.exit.d, at: s.exit.at });
    expect(escapePlan(s).leave).toBeNull(); // still days away
    s.t = OPENS - 12 * 60; const p = escapePlan(s);
    expect(p.way).toBeGreaterThan(0); expect(p.leave).toMatch(/^\d\d:\d\d$/);
    s.t = OPENS; expect(escapePlan(s)).toMatchObject({ open: true, left: 0, leave: null });
  });
});
