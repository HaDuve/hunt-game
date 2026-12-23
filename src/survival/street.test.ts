// The street test's rules (decision 207, issues #189 to #192), checked through the sim's own actions and ticks.
import { describe, expect, it } from 'vitest';
import { type Action, type SimState, canEscape, grid, huntersHere, newSim, queue, spotsNear, tick } from './sim';
import { PARTS, STREET, STREET_LOOKS, type PartRow, inPart, isStale, npcPart, partAt, partState, placesFor, shardWalk, streetLook, streetSetup, walkLength } from './street';
import { playStreet } from './streetBot';
import { type Pos, dist } from './world';

const start = (seed = 0) => newSim(seed, streetSetup(seed));
const run = (s: SimState, min: number, each?: () => void) => { for (let i = 0; i < min * 4 && !s.result; i++) { tick(s, 0.25); each?.(); } };
/** Seeds 0 to 3 are the worker, cleaner, tourist and local. */
const seedOf = (look: string) => STREET_LOOKS.indexOf(look as never);
/** A quiet street: you, one hunter out of the way, nobody walking past. */
function quiet(look: string, h = 12) {
  const s = start(seedOf(look));
  s.t = h * 60; s.hunters = s.hunters.slice(0, 1); s.walkers = []; s.traffic = undefined;
  s.npcs.forEach((n) => { n.pos = { x: 1e4, y: 1e4 }; n.path = []; });
  s.hunters[0].pos = { x: 1e4, y: 1e4 }; s.hunters[0].path = [];
  return s;
}
/** Put you in `row`'s kind of place, playing it. */
function play(s: SimState, row: PartRow): Pos {
  const g = grid(s), at = placesFor(g, row.look, s.t).find((x) => x.place === row.place && g.FLOOR.some((p) => near(s, p, x.at)))!.at;
  s.runner.pos = { ...at };
  const o = spotsNear(s, at).find((x) => x.verb === 'act')!;
  queue(s, { kind: 'spot', ...o } as Action); run(s, 1);
  return at;
}
/** A tile a few steps away with a clear view. */
const near = (s: SimState, p: Pos, at: Pos, d = 5) => Math.abs(dist(p, at) - d) < 1 && grid(s).lineOfSight(p, at);
function bring(s: SimState, d = 5) {
  const h = s.hunters[0], p = grid(s).FLOOR.find((q) => near(s, q, s.runner.pos, d))!;
  h.pos = { ...p }; h.path = []; h.mode = 'patrol'; h.target = null; h.suspicion = 0; h.openUntil = undefined; h.blindUntil = 0; s.street!.lullUntil = 0;
  return h;
}
const away = (s: SimState) => { s.hunters[0].pos = { x: 1e4, y: 1e4 }; s.hunters[0].path = []; s.hunters[0].mode = 'patrol'; s.hunters[0].target = null; };
const row = (look: string, place: string) => PARTS.find((r) => r.look === look && r.place === place)!;

describe('the street test district (#189)', () => {
  it('has one district, one shard and one exit, three hunters, and a fitting place near the shard, on 50 seeds', () => {
    for (let seed = 0; seed < 50; seed++) {
      const s = start(seed);
      expect(s.setup.keys).toHaveLength(1);
      expect(s.clues).toHaveLength(1);
      expect(s.exit.d).toBe(s.d);
      expect(s.hunters).toHaveLength(STREET.hunters);
      expect(shardWalk(s, s.clues[0].at), `seed ${seed}`).toBeLessThanOrEqual(STREET.fit);
      expect(s.runner.look).toBe(streetLook(seed));
      expect(grid(s).path(s.runner.pos, s.clues[0].at).length, `seed ${seed}: start to shard`).toBeGreaterThan(0);
      expect(grid(s).path(s.clues[0].at, s.exit.at).length, `seed ${seed}: shard to exit`).toBeGreaterThan(0);
    }
  });
  it('runs a full day without a ping, a need going down, XP, hacks, roofs or travel, then it is too late', () => {
    for (const seed of [0, 1, 2, 3]) {
      const s = start(seed);
      s.hunters = [];
      run(s, 13 * 60, () => {
        expect(s.ping.last).toBeNull();
        expect(s.runner.needs).toEqual({ thirst: 100, hunger: 100, energy: 100 });
        expect([s.rpg, s.draft ?? null, s.travel ?? null, s.jokers.length, s.runner.z ?? 0]).toEqual([undefined, null, null, 0, 0]);
      });
      expect(s.result?.kind).toBe('late');
      expect(s.t).toBe(STREET.to);
    }
  });
  it('refuses everything but walking, acting and the shard', () => {
    const s = quiet('worker');
    for (const a of [{ kind: 'npc', npc: 0, verb: 'chat' }, { kind: 'spot', at: s.runner.pos, spot: 'bin', verb: 'hide' }, { kind: 'spot', at: s.runner.pos, spot: 'subway', verb: 'go', dest: 1 }, { kind: 'spot', at: s.runner.pos, spot: 'ladder', verb: 'climb' }] as Action[]) {
      queue(s, a); expect(s.runner.queue).toHaveLength(0);
    }
  });
  it('taking the shard offers no hack and opens the exit; walking out wins', () => {
    const s = quiet('worker');
    s.hunters = [];
    expect(canEscape(s)).toBe(false);
    s.runner.pos = { ...s.exit.at }; run(s, 1);
    expect(s.result).toBeNull();
    s.runner.pos = { ...s.clues[0].at };
    queue(s, { kind: 'spot', at: s.clues[0].at, spot: 'clue', verb: 'pickup' }); run(s, STREET.hold + 1);
    expect(s.runner.clues).toBe(1);
    expect(s.draft ?? null).toBeNull();
    expect(canEscape(s)).toBe(true);
    queue(s, { kind: 'walk', to: s.exit.at }); run(s, 300);
    expect(s.result?.kind).toBe('win');
  });
  it('the normal game carries none of it', () => {
    const s = newSim(5);
    expect(s.street).toBeUndefined();
    expect(partState(s)).toBe('out');
    const g = grid(s);
    for (const p of [...g.spots('P'), ...g.spots('C')]) expect(spotsNear(s, p).some((o) => o.verb === 'act')).toBe(false);
  });
});

describe('acting the part (#190)', () => {
  it.each(PARTS)('$look at $place: offered in its hours, not outside, and not to another outfit', (r) => {
    const s = quiet(r.look), g = grid(s), [from, to] = r.hours[0];
    const at = placesFor(g, r.look).find((x) => x.place === r.place)!.at, offers = () => spotsNear(s, at).filter((o) => o.verb === 'act' && partAt(g, s.runner.look, o.at, s.t)?.place === r.place);
    s.t = from * 60; expect(offers().map((o) => o.act)).toEqual([r.act]);
    s.t = to * 60 - 1; expect(offers()).toHaveLength(1);
    for (const h of [from - 0.1, to]) if (!r.hours.some(([a, b]) => h >= a && h < b)) { s.t = h * 60; expect(offers(), `${h}:00`).toHaveLength(0); }
    s.t = from * 60;
    const other = STREET_LOOKS.find((l) => !PARTS.some((x) => x.look === l && x.place === r.place && x.hours.some(([a, b]) => from >= a && from < b)));
    if (other) { s.runner.look = other; expect(offers()).toHaveLength(0); }
  });
  it('city people standing at their place do what you would do there', () => {
    const seen = new Set<string>();
    for (const seed of [0, 2]) {
      const s = start(seed);
      s.hunters = [];
      run(s, 11 * 60, () => { for (const n of s.npcs) { const p = npcPart(s, n); if (p) { expect(p.look).toBe(n.role); expect(p).toBe(partAt(grid(s), n.role, n.pos, s.t)); seen.add(`${p.look} ${p.act}`); } } });
    }
    for (const r of PARTS) expect(seen, `${r.look} ${r.act}`).toContain(`${r.look} ${r.act}`);
  });
  it('in part a hunter 5 tiles away grows no surer; out of part they do', () => {
    const s = quiet('worker', 14); play(s, row('worker', 'cafe'));
    expect(partState(s)).toBe('in');
    let h = bring(s), most = 0;
    run(s, STREET.check + 4, () => { most = Math.max(most, h.suspicion); });
    expect(most).toBe(0);
    s.runner.idle = null; h = bring(s);
    run(s, STREET.check + 1);
    expect(h.suspicion).toBeGreaterThan(0);
  });
  it('moving ends the part', () => {
    const s = quiet('cleaner'), at = play(s, row('cleaner', 'sidewalk'));
    expect(inPart(s)).not.toBeNull();
    queue(s, { kind: 'walk', to: grid(s).FLOOR.find((p) => dist(p, at) > 6 && dist(p, at) < 9)! }); run(s, 0.5);
    expect(partState(s)).toBe('out');
    expect(s.runner.idle ?? null).toBeNull();
  });
  it('the part ends with its hours', () => {
    const s = quiet('worker', 18); s.t = 18 * 60 + 55; play(s, row('worker', 'cafe'));
    expect(partState(s)).toBe('in');
    run(s, 6);
    expect(partState(s)).toBe('out');
  });
});

describe('checks, slips and stale places (#191)', () => {
  it('passes: no suspicion, the hunter moves on, the place is stale', () => {
    const s = quiet('worker', 14); play(s, row('worker', 'cafe'));
    const h = bring(s); tick(s, 0.25);
    expect(s.street!.checker).toBe(h.id);
    const at = { ...h.pos }; run(s, STREET.check - 1);
    expect(h.pos).toEqual(at); // they stand still for it
    run(s, 2);
    expect(s.street!.tally.passes).toBe(1);
    expect([h.suspicion, h.mode]).toEqual([0, 'patrol']);
    expect(h.path.length).toBeGreaterThan(0);
    expect(isStale(s, 'cafe')).toBe(true);
    expect(partState(s)).toBe('stale');
  });
  it('leaving the part mid-check fails it at 50, and the slip says you were walking', () => {
    const s = quiet('worker', 14), at = play(s, row('worker', 'cafe')), h = bring(s);
    run(s, 4);
    queue(s, { kind: 'walk', to: grid(s).FLOOR.find((p) => dist(p, at) > 2 && dist(p, at) < 4)! });
    run(s, STREET.check - 2);
    expect(h.suspicion).toBe(STREET.half);
    expect(h.slip?.k).toBe('walk');
    expect(s.street!.fails).toBe(1);
  });
  it('a second failed check in a row starts a chase', () => {
    const s = quiet('worker', 14); s.runner.pos = { ...grid(s).spots('.')[0] };
    const h = bring(s); run(s, STREET.check + 1);
    expect([h.suspicion, h.slip?.k]).toEqual([STREET.half, 'place']);
    run(s, STREET.recheck + STREET.lull + STREET.check + 4, () => { if (h.mode !== 'chase') s.runner.path = []; });
    expect(s.log.some((e) => e.kind === 'spotted')).toBe(true);
    expect(s.street!.tally.slips.place).toBe(2);
  });
  it('a hunter who saw you slip checks again 20 minutes after the verdict', () => {
    const s = quiet('worker', 14); s.runner.pos = { ...grid(s).spots('.')[0] };
    const h = bring(s); run(s, STREET.check + 1);
    const due = h.recheckAt!; let again = 0;
    run(s, STREET.recheck + 4, () => { if (!again && h.check) again = h.check.since; });
    expect(again).toBeGreaterThanOrEqual(due); expect(again - due).toBeLessThan(1);
  });
  it('standing where your part fits without playing it says so, and does not blame the place', () => {
    const s = quiet('worker', 14); play(s, row('worker', 'cafe')); s.runner.idle = null;
    const h = bring(s); run(s, STREET.check + 1);
    expect(h.slip?.k).toBe('idle');
  });
  it('a pass in between resets the count', () => {
    const s = quiet('worker', 14); s.runner.pos = { ...grid(s).spots('.')[0] };
    let h = bring(s); run(s, STREET.check + 1); expect(s.street!.fails).toBe(1);
    play(s, row('worker', 'cafe')); h = bring(s); h.recheckAt = undefined;
    run(s, STREET.check + 1);
    expect(s.street!.tally.passes).toBe(1);
    expect(s.street!.fails).toBe(0);
  });
  it('a stale place fails; after 20 tiles away and back it convinces again', () => {
    const s = quiet('worker', 14), at = play(s, row('worker', 'cafe'));
    bring(s); run(s, STREET.check + 1); expect(s.street!.tally.passes).toBe(1);
    let h = bring(s); run(s, STREET.check + 1);
    expect([h.suspicion, h.slip?.k]).toEqual([STREET.half, 'stale']);
    away(s); h.recheckAt = undefined;
    s.runner.pos = { ...grid(s).FLOOR.find((p) => dist(p, at) > STREET.fresh + 1)! }; run(s, 1);
    expect(isStale(s, 'cafe')).toBe(false);
    s.runner.pos = { ...at }; queue(s, { kind: 'spot', at, spot: 'part', verb: 'act', act: 'cup' }); run(s, 1);
    h = bring(s); run(s, STREET.check + 1);
    expect(s.street!.tally.passes).toBe(2);
  });
  it('sprinting past them and taking the shard in view have their own sign and start a chase', () => {
    for (const k of ['sprint', 'shard'] as const) {
      const s = quiet('worker', 14), g = grid(s);
      if (k === 'shard') { s.runner.pos = { ...s.clues[0].at }; queue(s, { kind: 'spot', at: s.clues[0].at, spot: 'clue', verb: 'pickup' }); run(s, 1); } else {
        s.runner.sprint = true; queue(s, { kind: 'walk', to: s.clues[0].at }); run(s, 0.5);
      }
      const h = bring(s); expect(g.lineOfSight(h.pos, s.runner.pos)).toBe(true);
      run(s, 0.5);
      expect(h.slip?.k).toBe(k);
      expect(h.mode).toBe('chase');
    }
  });
  it('being near never makes them surer by itself, and nobody checks while someone else does, over whole runs', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const sure = new Map<number, number>();
      playStreet(seed, seed % 2 ? 'act' : 'ignore', (s) => {
        const checks = huntersHere(s).filter((h) => h.check);
        expect(checks.length).toBeLessThanOrEqual(1);
        for (const h of huntersHere(s)) {
          const was = sure.get(h.id) ?? 0;
          // Only a verdict (50) or being sure (100) ever raises it.
          if (h.suspicion > was) expect([STREET.half, 100], `seed ${seed}`).toContain(h.suspicion);
          sure.set(h.id, h.suspicion);
        }
      });
    }
  });
});

describe('openings (#192)', () => {
  /** A passed check at a café, with the hunter held in view. */
  function opened() {
    const s = quiet('worker', 14); play(s, row('worker', 'cafe'));
    const h = bring(s); run(s, STREET.check + 1);
    expect(h.openUntil).toBeGreaterThan(s.t);
    const until = h.openUntil!;
    s.runner.pos = { ...s.clues[0].at }; s.runner.idle = null;
    queue(s, { kind: 'spot', at: s.clues[0].at, spot: 'clue', verb: 'pickup' }); run(s, 0.5);
    const p = grid(s).FLOOR.find((q) => near(s, q, s.runner.pos))!;
    h.pos = { ...p }; h.path = []; h.openUntil = until;
    return { s, h };
  }
  it('that hunter ignores the shard and a sprint; another in range gives chase', () => {
    const { s, h } = opened();
    run(s, 1); expect([h.mode, h.suspicion]).toEqual(['patrol', 0]);
    const other = { ...structuredClone(h), id: h.id + 100, openUntil: undefined };
    s.hunters.push(other); run(s, 0.5);
    expect(other.mode).toBe('chase');
    expect(other.slip?.k).toBe('shard');
    expect(h.slip).toBeUndefined();
  });
  it('ends on time', () => {
    const { s, h } = opened();
    s.t = h.openUntil! - 1; run(s, 0.5); expect(h.mode).toBe('patrol');
    s.runner.current!.left = 99; h.pos = { ...grid(s).FLOOR.find((q) => near(s, q, s.runner.pos))! };
    run(s, 1.5);
    expect(h.openUntil).toBeUndefined();
    expect(h.mode).toBe('chase');
  });
  it('breaking off keeps no progress', () => {
    const s = quiet('worker', 14); s.hunters = [];
    const at = s.clues[0].at; s.runner.pos = { ...at };
    const take = () => queue(s, { kind: 'spot', at, spot: 'clue', verb: 'pickup' });
    take(); run(s, STREET.hold - 2); expect(s.runner.clues).toBe(0);
    queue(s, { kind: 'walk', to: s.exit.at }); run(s, 1);
    expect(s.runner.current).toBeNull();
    s.runner.pos = { ...at }; take(); run(s, STREET.hold - 2); expect(s.runner.clues).toBe(0);
    run(s, 3); expect(s.runner.clues).toBe(1);
  });
  it('is long enough for the walk from the nearest fitting place plus the hold, on 50 seeds', () => {
    for (let seed = 0; seed < 50; seed++) {
      const s = start(seed); s.hunters = []; s.walkers = []; s.traffic = undefined; s.npcs.forEach((n) => { n.pos = { x: 1e4, y: 1e4 }; });
      const g = grid(s), shard = s.clues[0].at;
      const from = placesFor(g, s.runner.look).filter((x) => dist(x.at, shard) <= STREET.fit).map((x) => ({ at: x.at, d: walkLength(x.at, g.path(x.at, shard)) })).sort((a, b) => a.d - b.d)[0].at;
      s.runner.pos = { ...from };
      queue(s, { kind: 'spot', at: shard, spot: 'clue', verb: 'pickup' }); run(s, STREET.opening);
      expect(s.runner.clues, `seed ${seed}`).toBe(1);
    }
  });
  it('a scripted run wins: part, passed check, opening, shard, exit', () => {
    const s = quiet('worker', 14), h = s.hunters[0], g = grid(s), shard = s.clues[0].at;
    const by = placesFor(g, 'worker', s.t).filter((x) => dist(x.at, shard) <= STREET.fit).sort((a, b) => dist(a.at, shard) - dist(b.at, shard))[0].at;
    s.runner.pos = { ...by };
    queue(s, { kind: 'spot', at: by, spot: 'part', verb: 'act', act: partAt(g, 'worker', by, s.t)!.act }); run(s, 1);
    bring(s); run(s, STREET.check + 1);
    expect(s.street!.last?.kind).toBe('pass');
    queue(s, { kind: 'spot', at: shard, spot: 'clue', verb: 'pickup' }); run(s, STREET.opening - 2);
    expect(s.runner.clues).toBe(1);
    expect(h.mode).not.toBe('chase');
    away(s); s.hunters = [];
    queue(s, { kind: 'walk', to: s.exit.at }); run(s, 400);
    expect(s.result?.kind).toBe('win');
  });
});
