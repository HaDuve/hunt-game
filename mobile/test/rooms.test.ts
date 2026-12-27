// A finger finds what is under it in a room (indoor audit): a tap on the middle of a piece picks that piece.
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { Game, Store } from '../src/game/game';
import { setAudioPlatform } from '../../src/survival/audio';
import { CITY, STARTER, buildCity, type DistrictKey } from '../../src/survival/city';
import { PLACES, type PlaceKind } from '../../src/survival/places';
import { defaultSetup, grid, placeAt } from '../../src/survival/sim';
import { drawnGuests, drawnNpcs, drawnRivals, toScreen } from '../../src/survival/render';
import { offBody, silhouette } from '../../src/survival/hit';
import { markOf } from '../../src/survival/flow';
import { guestsOf } from '../../src/survival/guests';
import { SCALE, cellOf } from '../../src/survival/world';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
afterAll(() => buildCity(STARTER));
const KEYS: DistrictKey[][] = [['oldtown', 'downtown', 'harbor', 'riverside'], ['market', 'campus', 'station', 'yards'], ['suburbs', 'strip', 'civic', 'underpass']];

let t = 1000, g: Game;
beforeEach(() => {
  const m = new Map<string, string>(), store: Store = { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } };
  t = 1000; g = new Game(store, { now: () => t, seed: () => 424242, setTimeout: () => 0 }); g.setLayout(360, 740, 90, 600);
});
const frames = (n: number) => { for (let i = 0; i < n; i++) { t += 50; g.frame(t); } };

describe('taps in a room', () => {
  it('the middle of every piece picks it, unless a body is drawn there', () => {
    const seen = new Set<PlaceKind>(); let picked = 0, answered = 0; const hidden: string[] = []; const covered: string[] = [];
    for (const keys of KEYS) {
      g.loadRun(7, { ...defaultSetup(), keys }); g.screen = 'none'; (g as unknown as { started: boolean }).started = true;
      for (const D of CITY) for (const [i, kind] of D.places) {
        const c = { x: i % D.grid.CW, y: Math.floor(i / D.grid.CW) };
        if (seen.has(kind) || placeAt(D, c) !== kind) continue;
        seen.add(kind);
        const s = g.s; s.d = D.id; s.npcs = s.people[D.id]; s.hunters = []; s.clues = []; s.ping.next = 1e9;
        const [a, b] = PLACES[kind].hours, mid = ((a + ((b - a + 24) % 24 || 24) / 2) % 24) | 0;
        s.t = 1440 + mid * 60;
        const seat = grid(s).nearestWalkable({ x: (c.x + 0.6) * SCALE, y: (c.y + 0.6) * SCALE });
        const stand = () => { Object.assign(s.runner, { pos: { ...seat }, path: [], queue: [], current: null, idle: null, z: 0, needs: { hunger: 40, thirst: 40, energy: 40 } }); s.flow = null; s.talk = null; };
        stand(); g.tip = null; frames(60);
        // Every guest has some part of their body where a tap reaches them, whatever they stand behind.
        for (const q of guestsOf(grid(s), mid).filter((w) => w.room.x === c.x && w.room.y === c.y)) {
          const k = g.view.tw / 64, f = toScreen(g.view, q.x, q.y); let got = false;
          for (let up = 4; up <= 32 && !got; up += 4) for (const side of [-4, 0, 4]) {
            stand(); g.tip = null; g.closeControls(); drawnNpcs.length = 0; drawnRivals.length = 0; drawnGuests.length = 0; s.guestsAsked = {}; s.toasts.length = 0; (g as unknown as { lastTapAt: number }).lastTapAt = -1e9;
            drawnGuests.push({ id: q.id, ...f });
            g.tap(f.x + side * k, f.y - up * k);
            if (s.toasts.at(-1)?.who?.kind === 'guest') { got = true; break; }
          }
          if (!got) hidden.push(`${kind} ${q.act} ${q.seat}`);
        }
        for (const o of g.objectsHere().filter((q) => q.piece)) {
          stand(); g.tip = null; g.closeControls(); drawnNpcs.length = 0; drawnRivals.length = 0; drawnGuests.length = 0; s.guestsAsked = {}; s.toasts.length = 0;
          for (const q of guestsOf(grid(s), mid)) if (q.room.x === c.x && q.room.y === c.y) drawnGuests.push({ id: q.id, ...toScreen(g.view, q.x, q.y) });
          for (const n of s.npcs) if (n.staff) { const p = cellOf(n.pos); if (p.x === c.x && p.y === c.y) drawnNpcs.push({ id: n.id, ...toScreen(g.view, (n.pos.x + 0.5) / SCALE, (n.pos.y + 0.5) / SCALE) }); }
          const x = { kind: 'spot' as const, spot: o.spot, p: o.p, ref: { spot: o.spot, p: o.p, piece: o.piece } };
          if (!markOf(s, x)) continue;
          const pts = silhouette(g.view, o).flat(), pt = { x: (Math.min(...pts.map((q) => q.x)) + Math.max(...pts.map((q) => q.x))) / 2, y: (Math.min(...pts.map((q) => q.y)) + Math.max(...pts.map((q) => q.y))) / 2 };
          const me = toScreen(g.view, (s.runner.pos.x + 0.5) / SCALE, (s.runner.pos.y + 0.5) / SCALE), k = g.view.tw / 64;
          if (offBody(me, pt, k) === 0 || drawnNpcs.some((q) => offBody(q, pt, k) === 0)) { covered.push(`${kind} ${o.piece}`); continue; }
          (g as unknown as { picked: unknown }).picked = null; (g as unknown as { flowThing: unknown }).flowThing = null;
          (g as unknown as { lastTapAt: number }).lastTapAt = -1e9;
          g.tap(pt.x, pt.y);
          // On the dance floor a dancer may answer first; the next tap goes through to the floor.
          for (let n = 0; n < 8 && s.toasts.at(-1)?.who?.kind === 'guest'; n++) { s.toasts.length = 0; answered++; if (o.piece !== 'floor') hidden.push(`${kind} ${o.piece} behind a guest`); (g as unknown as { lastTapAt: number }).lastTapAt = -1e9; g.tap(pt.x, pt.y); }
          const on = (g as unknown as { picked: { x: { ref?: { piece?: string } } } | null; flowThing: { ref?: { piece?: string } } | null }), got = on.picked?.x.ref?.piece ?? on.flowThing?.ref?.piece;
          expect(got, `${kind} ${o.piece}`).toBe(o.piece); picked++;
        }
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(12);
    expect(picked).toBeGreaterThan(25);
    expect(hidden, hidden.join(', ')).toEqual([]);
    expect(answered, `answered ${answered}`).toBeLessThan(3);
    expect(covered.length, covered.join(', ')).toBeLessThan(8);
  }, 60000);
});
