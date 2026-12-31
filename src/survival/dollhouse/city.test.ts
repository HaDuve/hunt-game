import { afterEach, describe, expect, it } from 'vitest';
import type { Appearance } from '../meta';
import { HACKERS, HUNTER_KITS } from '../cast';
import { HIDEOUT_SEATS, RUN_COUCH } from '../story';
import { portraitKey, portraitModel } from '../portrait3d';
import { stageParts } from '../stage3d';
import { BUILD, gesture, posed } from './actors';
import { Clay, PHONE_DETAIL, withDetail } from './clay';
import { QUARTERS } from './districts';
import { hideoutParts } from './hideout';
import { landmark } from './landmarks';
import { TownBuilder } from './town';
import { CITY } from '../city';
import { drain } from '../work';
import { setLayerFactory, staticScene } from '../render';
import { chooseLook, dollhouse, hostLook, lookOffered, setDollhouse } from './look';
import { CAST } from './casting';
import { BONES, SLOTS } from './people';

const finite = (a: ArrayLike<number>) => Array.from(a).every(Number.isFinite);
const app = (kit?: number): Appearance => ({ skin: 1, hair: 2, len: 1, beard: false, ...(kit === undefined ? {} : { kit }) });

describe('dollhouse city', () => {
  afterEach(() => { hostLook(null); chooseLook(undefined); setDollhouse(false); });
  it.each(Object.keys(BUILD) as (keyof typeof BUILD)[])('%s: sound geometry, inside its budget, and lighter in the phone set', (kind) => {
    const k = BUILD[kind](), low = withDetail(PHONE_DETAIL, BUILD[kind]);
    for (const a of [k.pos, k.nor, k.col, k.glow, low.pos]) expect(finite(a)).toBe(true);
    expect(k.tris).toBeLessThan(kind === 'bird' ? 1500 : kind === 'home' ? 9000 : kind === 'flat' ? 24000 : 4500);
    expect(low.tris).toBeLessThan(k.tris * 0.8); expect(low.tris).toBeLessThan(10500);
    expect(Math.max(...k.bone)).toBeLessThan(BONES); expect(Math.max(...k.slot)).toBeLessThan(SLOTS);
  });
  it('every hacker and hunter kit has a model and a pose with no broken numbers', () => {
    for (const h of HACKERS) { const p = posed({ x: 0, y: 0, look: 'hacker', a: { x: 0, y: 0, phase: 0, face: 1, moving: 0 }, seed: 0.3, o: { hood: h.c } }); expect(p.kind).toBe(h.key); expect(finite(p.row)).toBe(true); }
    HUNTER_KITS.forEach((_, kit) => expect(finite(posed({ x: 0, y: 0, look: 'hunter', a: { x: 0, y: 0, phase: 0, face: 1, moving: 0 }, seed: 0.3, o: { app: app(kit) } }).row)).toBe(true));
    for (let seed = 0; seed < 1; seed += 0.07) expect(CAST).toHaveProperty(posed({ x: 0, y: 0, look: 'worker', a: { x: 0, y: 0, phase: 0, face: 1, moving: 0 }, seed, o: {} }).kind);
  });
  it('a citizen wears the same clothes on the street and in a portrait, whatever their seed', () => {
    const at = (seed: number) => posed({ x: 0, y: 0, look: 'local', a: { x: 0, y: 0, phase: 0, face: 1, moving: 0 }, seed, o: { app: app() } }).kind;
    expect(at(0.1)).toBe(at(0.9));
  });
  it('gestures stay in range and ease in and out', () => {
    for (let i = 0; i < 400; i++) { const g = gesture((i % 17) / 17, i * 377); expect(g.g).toBeGreaterThanOrEqual(0); expect(g.g).toBeLessThan(6); expect(g.k).toBeGreaterThanOrEqual(0); expect(g.k).toBeLessThanOrEqual(1); }
  });
  it('every dumpster lid is its own run of vertices, on its own dumpster (the one you peek out of lifts)', () => {
    const blank = new Proxy({}, { get: (_t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => undefined), set: () => true });
    setLayerFactory(() => ({ width: 0, height: 0, getContext: () => blank }) as never);
    setDollhouse(true);
    const sc = staticScene(CITY[0]), doll = new TownBuilder(sc, sc.town!, () => 0, []), g = { pos: [], nor: [], col: [], alt: [], glow: [], cell: [], mat: [], on: [], idx: [] } as Parameters<TownBuilder['lids']>[0];
    drain(doll.street());
    const lids = doll.lids(g);
    expect(lids.length).toBe(CITY[0].grid.rows.join('').split('b').length - 1);
    let next = 0;
    for (const l of lids) {
      expect(l.v0).toBe(next); expect(l.n).toBeGreaterThan(0); next = l.v0 + l.n;
      for (let i = l.v0; i < next; i++) { expect(Math.floor(g.pos[i * 3])).toBe(l.x); expect(Math.floor(g.pos[i * 3 + 2])).toBe(l.y); }
    }
    expect(next * 3).toBe(g.pos.length);
  });
  it('twelve districts, twelve landmarks', () => {
    expect(QUARTERS).toHaveLength(12); expect(new Set(QUARTERS.map((q) => q.landmark)).size).toBe(12);
    for (const q of QUARTERS) { const k = new Clay(); landmark(k, q); expect(k.tris).toBeGreaterThan(50); expect(finite(k.pos)).toBe(true); }
  });
  it('the hideout keeps the pieces the story moves, and nothing solid where the crew stand', () => {
    const P = hideoutParts(), Q = stageParts();
    expect(P.shards).toHaveLength(Q.shards.length);
    for (const p of [P.solid, P.ledA, P.ledB, P.door, P.doorS, P.beacon, ...P.shards]) { expect(finite(p.pos)).toBe(true); expect(finite(p.col)).toBe(true); }
    for (const [x, z] of [...HIDEOUT_SEATS, RUN_COUCH.stand, ...RUN_COUCH.by.flatMap((b) => (b ? [b] : []))]) for (let i = 0; i < P.solid.pos.length; i += 3) {
      if (P.solid.pos[i + 1] < 0.05 || P.solid.pos[i + 1] > 0.6) continue;
      expect(Math.hypot(P.solid.pos[i] - x, P.solid.pos[i + 2] - z)).toBeGreaterThan(0.12);
    }
  });
  it('portraits: the look has its own snapshots and the classic keys are unchanged', () => {
    const plain = portraitKey('local', app()); expect(portraitModel('local', app()).doll).toBeUndefined();
    setDollhouse(true); expect(portraitKey('local', app())).not.toBe(plain); expect(portraitModel('local', app()).doll).toBe(true);
  });
  it('the setting needs a 3D host that can draw it, and is on until the player turns it off', () => {
    chooseLook(true); expect(dollhouse()).toBe(false); expect(lookOffered()).toBe(false);
    hostLook(() => true); expect(dollhouse()).toBe(true); chooseLook(false); expect(dollhouse()).toBe(false); chooseLook(undefined); expect(dollhouse()).toBe(true);
    hostLook(() => false); chooseLook(true); expect(dollhouse()).toBe(false); expect(lookOffered()).toBe(false);
  });
});
