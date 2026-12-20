// The slice's own rules: input mapping, pacing, the district builder's budget, and the full loop through Session.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { deadzone, screenToTiles } from './input';
import { Session, paceMinutes, SPEEDS } from './session';
import { buildDistrict, C } from './world3d';
import { assetBytes } from '../../render/src/scene';
import { CITY, KINDS, buildCity, planCity, type DistrictKey } from '../../../core/src/city';
import { rngOf } from '../../../core/src/meta';
import { MIN_PER_SEC, SLEEP_FF, SURVIVE_DAYS, huntersHere, type SimState } from '../../../core/src/sim';
import { playRun } from '../../../core/src/bot';
import { STEP_MIN } from '../../../core/src/api';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

describe('input', () => {
  it('dead zone drops drift and still reaches full tilt', () => {
    expect(deadzone(0.1, 0.05)).toEqual({ x: 0, y: 0 });
    const full = deadzone(1, 0); expect(full.x).toBeCloseTo(1); expect(full.y).toBe(0);
    const half = deadzone(0, 0.59); expect(half.y).toBeCloseTo(0.5, 1);
  });
  it('stick up walks away from the camera (north-west from the south-east camera)', () => {
    const up = screenToTiles({ x: 0, y: 1 }, Math.PI / 4);
    expect(up.x).toBeCloseTo(-Math.SQRT1_2); expect(up.y).toBeCloseTo(-Math.SQRT1_2);
    const right = screenToTiles({ x: 1, y: 0 }, Math.PI / 4);
    expect(right.x).toBeCloseTo(Math.SQRT1_2); expect(right.y).toBeCloseTo(-Math.SQRT1_2); // north-east
    const south = screenToTiles({ x: 0, y: 1 }, 0); expect(south.y).toBeCloseTo(-1); // camera due south: up is north
  });
});

describe('pacing (same as mobile/src/game/game.ts)', () => {
  const awake = { travel: null, runner: { sleep: null, idle: null, queue: [] } } as never;
  it('1x is MIN_PER_SEC game minutes per second, 2x and 4x scale it, pause stops it', () => {
    expect(paceMinutes(awake, 1000 / 60, 1)).toBeCloseTo(MIN_PER_SEC / 60);
    expect(paceMinutes(awake, 50, SPEEDS[2])).toBeCloseTo((2 * MIN_PER_SEC) / 20);
    expect(paceMinutes(awake, 50, 0)).toBe(0);
  });
  it('sleep fast-forwards, a long hitch is clamped', () => {
    const asleep = { travel: null, runner: { sleep: { quality: 'rough' }, idle: null, queue: [] } } as never;
    expect(paceMinutes(asleep, 50, 1)).toBeCloseTo((SLEEP_FF * MIN_PER_SEC) / 20);
    expect(paceMinutes(awake, 5000, 1)).toBeCloseTo(MIN_PER_SEC / 10);
  });
});

describe('district builder', () => {
  it('builds every district kind in 4 meshes, within the asset budget', () => {
    const keys = KINDS.map((k) => k.key as DistrictKey);
    const all = [];
    for (const batch of [keys.slice(0, 6), keys.slice(6)]) { buildCity(batch, false, planCity(batch.length, rngOf(3))); all.push(...CITY); }
    expect(new Set(all.map((d) => d.key)).size).toBe(KINDS.length);
    for (const d of all) {
      const b = buildDistrict(d);
      const meshes: THREE.Mesh[] = [];
      b.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
      expect(meshes.map((m) => m.name).sort()).toEqual(['buildings', 'ground', 'neon', 'props']);
      // Static geometry of a whole district stays well inside the 50 MB GPU budget (render targets need the rest).
      expect(assetBytes(b.root) / 1048576, d.key).toBeLessThan(16);
      expect(b.size.x).toBe(d.grid.CW * C);
      const lamps = d.grid.rows.reduce((n, r, y) => n + [...r].filter((c, x) => c === '.' && (x - 1) % 4 === 0 && (y - 1) % 4 === 0).length, 0);
      expect(b.counts.lamps).toBeLessThanOrEqual(lamps);
      expect(b.counts.buildings).toBe(d.grid.rows.join('').split('').filter((c) => c === '#').length);
      expect(b.lights.length).toBe(6); // fixed pool: no shader recompiles as you walk
    }
  });
});

describe('the loop: title -> loadout -> run -> caught -> end', () => {
  it('a run started from the loadout ends on the end screen, settled and saved', () => {
    const store = mem();
    const s = new Session(store);
    expect(s.screen).toBe('title');
    s.toLoadout();
    expect(s.screen).toBe('loadout');
    const core = s.start({ alias: 'tester', hood: 2, perks: ['bottle', 'burner'] }, 5);
    expect(s.screen).toBe('run');
    expect(s.meta.you).toEqual({ alias: 'tester', hood: 2 });
    // Walk straight at the nearest hunter in hacker clothes until they catch you (or 3 game days pass).
    let ms = 0;
    for (let i = 0; i < 60 * 60 * 20 && s.screen === 'run'; i++) {
      const st = core.state as SimState;
      if (!st.result && i % 30 === 0) {
        const h = huntersHere(st).sort((a, b) => Math.hypot(a.pos.x - st.runner.pos.x, a.pos.y - st.runner.pos.y) - Math.hypot(b.pos.x - st.runner.pos.x, b.pos.y - st.runner.pos.y))[0];
        const to = h ? CITY[st.d].grid.nearestWalkable(h.pos) : CITY[st.d].streets[(i / 30) % CITY[st.d].streets.length | 0];
        core.send({ kind: 'act', action: { kind: 'walk', to } });
      }
      s.setSpeed(3);
      s.frame(50);
      ms += 50;
    }
    const st = s.state!;
    expect(st.result?.kind).toBe('caught');
    expect(s.screen).toBe('end');
    expect(s.settled).not.toBeNull();
    expect(s.meta.runs).toBe(1);
    expect(JSON.parse(store.getItem('stc-slice-meta')!).runs).toBe(1);
    expect(ms).toBeGreaterThan(0);
    // Fixed steps: core only ever ticks whole STEP_MIN steps (the remainder carries to the next frame).
    expect(Number.isInteger(st.t / STEP_MIN)).toBe(true);
    s.toTitle(); expect(s.screen).toBe('title'); expect(s.state).not.toBeNull(); // the last run stays for the backdrop
  });
});

describe('overlays stop the runner', () => {
  it('opening a menu lets go of a held stick (core steer is sticky)', () => {
    const s = new Session(mem());
    const core = s.start({ alias: 'a', hood: 0, perks: [] }, 11);
    s.steer({ x: 1, y: 0 });
    for (let i = 0; i < 10; i++) s.frame(50);
    const before = { ...(core.state as SimState).runner.pos };
    expect(before.x).not.toBe(0);
    s.releaseSteer(); // what main.ts does when the act menu, a draft or pause opens
    expect(s.steering).toBe(false);
    for (let i = 0; i < 40; i++) s.frame(50);
    const after = (core.state as SimState).runner.pos;
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThanOrEqual(1); // at most finishes the step it was on
  });
});

describe('escaped, then run again', () => {
  it('a bot-played win settles through Session, and the next run starts clean', () => {
    const store = mem();
    const s = new Session(store);
    let won: SimState | null = null, seed = 2;
    for (; seed < 12 && !won; seed++) { const box: { s: SimState | null } = { s: null }; playRun(seed, SURVIVE_DAYS + 1, (x) => { box.s = x; }); if (box.s?.result?.kind === 'win') won = box.s; }
    expect(won).not.toBeNull();
    s.adopt(won!, seed);
    s.finish();
    expect(s.screen).toBe('end');
    expect(s.meta.wins).toBe(1);
    expect(s.meta.runs).toBe(1);
    s.toLoadout();
    const core = s.start({ alias: 'b', hood: 1, perks: [] }, 99);
    expect(s.screen).toBe('run');
    expect(s.state).toBe(core.state);
    expect(s.state!.result).toBeNull();
    expect(s.settled).toBeNull();
  });
});
