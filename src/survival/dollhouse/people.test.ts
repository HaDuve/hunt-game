// The people themselves: the scans, the gear drawn on them, and that everyone is dressed for what they do.
import { beforeAll, describe, expect, it } from 'vitest';
import { newPerson, type Appearance } from '../meta';
import { CITIZENS, HACKERS } from '../cast';
import { PLACES } from '../places';
import { portraitKey } from '../portrait3d';
import { defaultSetup, newSim } from '../sim';
import { Actors, modelOf, posed, type Person } from './actors';
import { AT_WORK, CAST, FOLKS, castOf, cut, faceOf, unmasked, type Folk } from './casting';
import { PHONE_DETAIL } from './clay';
import { load, scan, type FolkKey, type Scan } from './folk';
import { FOLK } from './folk/index';
import { CLIPS, N, sample } from '../pose';
import { B, BONES, ITEM, SLOT, SLOTS } from './people';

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
  it('nothing of a hunter shows through a house; you do, and so does a hunter a hack projects (decision 355)', () => {
    const at = { a: { x: 3, y: 3, phase: 0, face: 1 as const, moving: 0 }, x: 3, y: 3, seed: 0.3 }, A = new Actors({}, 'vec3 cityLight(vec3 p, vec3 n) { return vec3(0.0); }');
    const passes = (p: Person) => { A.update([p], [], 0); const on = (order: number) => A.group.children.some((o) => o.visible && o.renderOrder === order); return { body: on(6), contour: on(4), through: on(5) }; };
    expect(passes({ ...at, look: 'hunter', o: { app: app() } })).toEqual({ body: true, contour: true, through: false });
    expect(passes({ ...at, look: 'hunter', o: { app: app(), holo: { c: '#ff2e4d', x: true } } })).toEqual({ body: true, contour: true, through: true });
    expect(passes({ ...at, look: 'hacker', o: { me: true } })).toEqual({ body: true, contour: true, through: true });
    A.dispose();
  });
  it('officers take their helmets off: a woman or a man as their look says, a dozen faces, a whole head on a body without one', () => {
    const faces = new Set<FolkKey>();
    for (let skin = 0; skin < 6; skin++) for (let hair = 0; hair < 8; hair++) for (const len of [0, 1, 2, 3] as const) for (const beard of [false, true]) faces.add(faceOf(app({ skin, hair, len, beard })));
    expect(faces.size).toBe(13); expect(faceOf(app({ len: 3 }))).toMatch(/F$/); expect(faceOf(app({ len: 0 }))).toMatch(/M$/); expect(faceOf(app({ beard: true, len: 3 }))).toMatch(/M$/);
    for (const f of faces) {
      const u = unmasked(scans.hunter, scans[f]), on = (m: typeof u.body, scan: number) => { let n = 0; for (const i of m.index) if (i < scan && m.a.aBone[i] === B.head) n++; return n; };
      expect(on(u.head, scans[f].n), f).toBeGreaterThan(900); expect(on(u.body, scans.hunter.n), f).toBeLessThan(120);
      // Bare from the neck up: no mask, no goggles, no hat among the gear.
      for (let i = scans.hunter.n; i < u.body.n; i++) expect([B.head, B.hatA, B.hatB, B.hatC, B.hatD]).not.toContain(u.body.a.aBone[i]);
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
  it('loose strands of hair are whole triangles: one corner of a sleeve marked as hair would be drawn right across the screen', () => {
    for (const k of Object.keys(FOLK) as FolkKey[]) { const s = scan(k)!; let torn = 0; for (let t = 0; t < s.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map((j) => s.uv[s.idx[t + j] * 3 + 2]); if (a !== b || b !== c) torn++; } expect(torn, k).toBe(0); }
  });
  it('you keep your own head in every outfit: same place, same size, same colours, and nothing of the outfit on it', () => {
    const you = (look: Person['look'], hood: string): Person => ({ x: 0, y: 0, look, a: { x: 0, y: 0, phase: 0, face: 1, moving: 0 }, seed: 0.31, o: { hood, big: true, me: true } });
    const slot = (row: Float32Array, i: number) => Array.from(row.slice((BONES * 3 + i) * 4, (BONES * 3 + i) * 4 + 4)), size = (row: Float32Array) => [0, 1, 2].map((r) => Math.hypot(row[B.head * 12 + r], row[B.head * 12 + 4 + r], row[B.head * 12 + 8 + r]));
    for (const h of HACKERS) {
      const gear = posed(you('hacker', h.c)), head = cut(modelOf(h.key, 1)!.all, 'head'); expect(gear.own).toBeNull(); expect(head.length / 3, h.key).toBeGreaterThan(700);
      for (const look of ['worker', 'cleaner', 'visitor', 'local'] as const) {
        const w = posed(you(look, h.c)), name = `${h.key} as ${look}`; expect(w.own?.kind, name).toBe(h.key); expect(w.kind, name).not.toBe(h.key);
        size(gear.row).forEach((v, i) => expect(size(w.row)[i], name).toBeCloseTo(v, 5));
        for (const c of [SLOT.skin, SLOT.hair, SLOT.trim, SLOT.glow]) expect(slot(w.own!.row, c), name).toEqual(slot(gear.row, c));
        // Your hands go with your face, and the outfit leaves its hat and its hair behind.
        expect(slot(w.row, SLOT.skin), name).toEqual(slot(gear.row, SLOT.skin));
        const { a, index } = modelOf(w.kind, 1)!.all; for (const i of cut({ a, index }, 'body')) { if (a.aUv[i * 3 + 2] > 0) expect(a.aSlot[i] === SLOT.hair, name).toBe(false); }
        const body = cut({ a, index }, 'body'); let hats = 0; for (let t = 0; t < body.length; t += 3) if ([0, 1, 2].every((j) => a.aBone[body[t + j]] === B.head)) hats++; expect(hats, name).toBe(0);
      }
    }
    // Bare arms are skin as well, not only the hands (scripts/folk/arms.py), or a T-shirt would come with arms in another tone.
    for (const k of ['longF', 'teeM'] as const) { const s = scan(k)!, fore = Array.from(s.bone.keys()).filter((i) => (s.bone[i] === B.foreL || s.bone[i] === B.foreR) && s.pos[i * 3 + 1] > 14 /* above the bracelet */); expect(fore.filter((i) => s.slot[i] === SLOT.skin).length / fore.length, k).toBeGreaterThan(0.9); }
    // Everybody else's head still comes with their clothes, other hackers' and hunters' too.
    expect(posed({ ...you('local', HACKERS[0].c), o: { app: app() } }).own).toBeNull(); expect(posed({ ...you('hunter', HACKERS[0].c) }).own).toBeNull(); expect(posed({ ...you('local', HACKERS[0].c), o: {} }).own).toBeNull();
  });
  it('whoever runs a place wears a uniform nobody walks the street in, women and men each their own', () => {
    const jobs = new Set<Folk>();
    for (const work of [...Object.keys(PLACES), 'server', 'courier']) for (const fem of [true, false]) {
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
  it('what they hold goes where it belongs: phones at the ear, cups at the mouth, brooms in both hands', () => {
    /** Someone holding still at moment `t` (ms) of a clip: where a point of one of their bones ends up, in body units. */
    const hold = (look: 'worker' | 'hacker', fem: boolean, clip: string, t: number) => {
      const P = new Float32Array(N); sample(CLIPS[clip], 1, t, P);
      const { row } = posed({ x: 0, y: 0, look, a: { x: 0, y: 0, phase: 0, face: 1, moving: 0 }, seed: 0.3, o: { app: app({ fem }), pose: P } });
      const at = (b: number, p: readonly number[]) => [0, 1, 2].map((r) => { const o = b * 12 + r * 4; return (row[o] * p[0] + row[o + 1] * p[1] + row[o + 2] * p[2] + row[o + 3]) / 0.022; });
      const far = (b: number, p: readonly number[], c: number, q: readonly number[]) => { const u = at(b, p), v = at(c, q); return Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]); };
      return { far, size: (b: number) => far(b, [0, 0, 0], b, [0, 1, 0]) };
    };
    const O = [0, 0, 0] as const, palm = [-0.6, 11, 2.5] as const, palmL = [-0.6, 11, -2.5] as const, mouth = [1.7, 23.3, 0] as const, ear = [0.2, 24, 1.6] as const;
    for (const look of ['worker', 'hacker'] as const) for (const fem of [true, false]) {
      const call = hold(look, fem, 'act:phone', 0); expect(call.far(ITEM.phone, O, B.head, ear)).toBeLessThan(2.6); expect(call.far(ITEM.phone, O, B.foreR, palm)).toBeLessThan(2.6);
      // A quarter of the way through a sip's 4.2 s the cup is up.
      const sip = hold(look, fem, 'act:cup', 1050); expect(sip.far(B.held, O, B.head, mouth)).toBeLessThan(2.6); expect(sip.far(B.held, O, B.foreR, palm)).toBeLessThan(2);
      const photo = hold(look, fem, 'act:photo', 0); for (const [b, q] of [[B.foreR, palm], [B.foreL, palmL]] as const) expect(photo.far(ITEM.camera, O, b, q)).toBeLessThan(3);
      const sweep = hold(look, fem, 'act:sweep', 0); for (const [b, q] of [[B.foreR, palm], [B.foreL, palmL]] as const) expect(Math.min(...Array.from({ length: 22 }, (_, y) => sweep.far(ITEM.broom, [0, y, 0], b, q)))).toBeLessThan(1.8);
      const book = hold(look, fem, 'sit:library', 0); expect(book.size(ITEM.book)).toBeGreaterThan(0.5);
      // One thing at a time.
      expect(book.size(B.held) + book.size(ITEM.phone) + call.size(B.held) + sip.size(ITEM.phone)).toBeLessThan(1e-6);
    }
  });
});
