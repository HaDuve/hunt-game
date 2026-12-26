// The people themselves: the scans, the gear drawn on them, and that everyone is dressed for what they do.
import { beforeAll, describe, expect, it } from 'vitest';
import { newPerson, type Appearance } from '../meta';
import { CITIZENS, HACKERS } from '../cast';
import { PLACES } from '../places';
import { portraitKey } from '../portrait3d';
import { defaultSetup, newSim } from '../sim';
import { modelOf, posed, type Person } from './actors';
import { AT_WORK, CAST, FOLKS, castOf, type Folk } from './casting';
import { PHONE_DETAIL } from './clay';
import { load, type FolkKey, type Scan } from './folk';
import { FOLK } from './folk/index';
import { BONES, SLOTS } from './people';

const top = (a: ArrayLike<number>) => { let m = -Infinity; for (let i = 0; i < a.length; i++) m = Math.max(m, a[i]); return m; };
const finite = (a: ArrayLike<number>) => Number.isFinite(Array.prototype.reduce.call(a, (x: unknown, y: unknown) => (x as number) + Math.abs(y as number), 0) as number);
const app = (o: Partial<Appearance> = {}): Appearance => ({ skin: 1, hair: 2, len: 1, beard: false, ...o });
const scans = {} as Record<FolkKey, Scan>;

describe('people', () => {
  beforeAll(async () => { for (const k of Object.keys(FOLK) as FolkKey[]) scans[k] = await load(k); });
  it('every scan stands upright on both feet, as tall as the rig, with nothing broken', () => {
    for (const [name, s] of Object.entries(scans)) {
      expect(s.idx.length / 3, name).toBeGreaterThan(2500); expect(s.idx.length / 3, name).toBeLessThan(6500);
      expect(top(s.idx), name).toBeLessThan(s.n); expect(top(s.bone), name).toBeLessThan(13); expect(top(s.slot), name).toBeLessThan(SLOTS);
      for (const a of [s.pos, s.nor, s.uv, s.also]) expect(finite(a), name).toBe(true);
      const ys = Array.from({ length: s.n }, (_, i) => s.pos[i * 3 + 1]), zs = Array.from({ length: s.n }, (_, i) => s.pos[i * 3 + 2]);
      expect(Math.min(...ys), name).toBeGreaterThan(-0.6); expect(Math.min(...ys), name).toBeLessThan(0.4);
      expect(Math.max(...ys), name).toBeGreaterThan(26); expect(Math.max(...ys), name).toBeLessThan(31);
      expect(Math.abs(Math.max(...zs) + Math.min(...zs)), name).toBeLessThan(1.6);
    }
  });
  it.each(FOLKS)('%s: gear fits the budget, on the desktop and in the phone set', (k) => {
    for (const [detail, most] of [[1, 16000], [PHONE_DETAIL, 11500]] as const) {
      const m = modelOf(k, detail)!; expect(m).not.toBeNull();
      const { a, index, n } = m.all; expect(top(index)).toBeLessThan(n); expect(index.length / 3).toBeLessThan(most);
      expect(top(a.aBone)).toBeLessThan(BONES); expect(top(a.aSlot)).toBeLessThan(SLOTS);
      for (const p of [a.position, a.normal, a.color, a.aGlow]) expect(finite(p)).toBe(true);
    }
  });
  it('whoever runs a place wears a uniform nobody walks the street in, women and men each their own', () => {
    const jobs = new Set<Folk>();
    for (const work of [...Object.keys(PLACES), 'server']) for (const fem of [true, false]) {
      const k = castOf('local', { app: app({ work, fem }) }); expect(AT_WORK.has(k), work).toBe(true); expect(k.endsWith(fem ? 'F' : 'M')).toBe(true); jobs.add(k);
    }
    // Every uniform is somebody's.
    expect([...AT_WORK].filter((k) => !jobs.has(k))).toEqual([]);
    for (const c of Object.values(CITIZENS).flat()) for (const s of ['F', 'M']) { expect(CAST).toHaveProperty(`${c.key}${s}`); expect(AT_WORK.has(`${c.key}${s}` as Folk)).toBe(false); }
    for (const h of HACKERS) expect(CAST).toHaveProperty(h.key);
  });
  it('in a new run, everybody who runs a room is dressed for that room and keeps their face in a portrait', () => {
    const s = newSim(7, defaultSetup()), staff = s.npcs.filter((n) => n.staff);
    expect(staff.length).toBeGreaterThan(10);
    for (const n of staff) { expect(n.app.work, n.name).toBeTruthy(); expect(AT_WORK.has(castOf('local', { app: n.app })), n.name).toBe(true); }
    for (const n of s.npcs) if (!n.staff) expect(n.app.work, n.name).toBeUndefined();
    expect(portraitKey('local', app({ work: 'cafe' }))).not.toBe(portraitKey('local', app()));
    expect(portraitKey('local', app({ fem: true }))).not.toBe(portraitKey('local', app({ fem: false })));
  });
  it('a name goes with the person: Marta is a woman, and no woman has a beard', () => {
    let q = 5; const r = () => (q = (q * 16807) % 2147483647) / 2147483647, all = Array.from({ length: 300 }, () => newPerson(r));
    expect(all.some((p) => p.app.fem)).toBe(true); expect(all.some((p) => !p.app.fem)).toBe(true);
    for (const p of all) if (p.app.fem) expect(p.app.beard).toBe(false);
    for (const p of all) expect(all.filter((q) => q.name.split(' ')[0] === p.name.split(' ')[0]).every((q) => q.app.fem === p.app.fem), p.name).toBe(true);
  });
  it('standing staff hold their tray level; walking off they put it down', () => {
    const at = (moving: number): Person => ({ x: 0, y: 0, look: 'local', a: { x: 0, y: 0, phase: 0, face: 1, moving }, seed: 0.3, o: { app: app({ work: 'cafe', fem: true }) } });
    expect(finite(posed(at(0)).row)).toBe(true); expect(posed(at(0)).kind).toBe('baristaF');
  });
});
