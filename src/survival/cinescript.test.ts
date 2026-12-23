// The script check (cinescript.ts, docs/cinematics.md) over every cinematic, in both languages, and the check itself.
import { afterAll, describe, expect, it } from 'vitest';
import { lineAt, lintScript, redundancy, type Script } from './cinescript';
import { setLang } from './i18n';
import { HIDEOUT_CAM, HIDEOUT_SEATS, HIDEOUT_SHOTS, INTRO_SHOTS, RUN_LINES, type RunPast, type RunScene, hideoutFrame, hideoutScript, introCam, introFrame, introScript, runScene, shuffleAt } from './story';

const KINDS = Object.keys(RUN_LINES) as RunScene[];
const runs = () => KINDS.flatMap((k) => RUN_LINES[k].map((_, i) => hideoutScript(k, i)));
afterAll(() => setLang('en'));

describe('the scripts read well', () => {
  for (const lang of ['en', 'de'] as const) {
    it(`the intro and every run opening pass the check (${lang})`, () => {
      setLang(lang);
      expect(lintScript(introScript())).toEqual([]);
      expect(runs().flatMap(lintScript)).toEqual([]);
    });
    it(`a run's opening never repeats the intro (${lang})`, () => {
      setLang(lang);
      // 'first' only plays for a player who skipped the intro: it has to say the rule again.
      for (const r of runs().filter((x) => !x.name.startsWith('run:first'))) {
        const d = redundancy(introScript(), r);
        expect(d.lines).toEqual([]); expect(d.beats).toEqual([]);
        expect(d.words.length, `${r.name}: ${d.words}`).toBeLessThanOrEqual(1);
      }
      setLang('en');
    });
  }

  it('they look different too: no alarm, no trace, no file in a run; the camera moves the other way', () => {
    for (let ms = 0; ms <= 4200; ms += 50) { const f = hideoutFrame(ms); expect(f.alarm).toBe(false); expect(f.trace).toBe(0); expect(f.screen!.title).toBe('cam07.loop'); }
    expect(HIDEOUT_CAM[0][3]).toBeGreaterThan(HIDEOUT_CAM[2][3]);
    expect(introCam()[0][3]).toBeLessThan(introCam()[2][3]);
    expect(HIDEOUT_SHOTS.some((x) => INTRO_SHOTS.some((b) => (b.id as string) === x.id))).toBe(false);
  });

  it('the names stop on the four of you before anyone says so, and the crew turns back only once camera 7 has them', () => {
    const hit = INTRO_SHOTS[1].lines.find((l) => l.who === 3)!;
    expect(introFrame(1, hit.at).list).toEqual({ row: 20, hit: true });
    expect(introFrame(1, 1500).list!.hit).toBe(false);
    expect(introFrame(3, 3500).lock.op).toBe(1);
    expect(introFrame(3, 5600).lock.op).toBe(0);
    expect(introFrame(4, 6000).crew).toBe(0);
    expect(introFrame(4, 6000).hunters).toBe(1);
  });
});

describe('a run opens on what happened last time', () => {
  const past = (o: Partial<RunPast>): RunPast => ({ runs: 3, copies: 0, old: false, ...o }), kinds = (o: Partial<RunPast>) => new Set(Array.from({ length: 60 }, (_, i) => runScene(i * 7919 + 1, past(o)).kind));
  it('picks the scene from the past', () => {
    expect(kinds({ runs: 0 })).toEqual(new Set(['first']));
    expect(kinds({})).toEqual(new Set(['shuffle']));
    expect(kinds({ last: 'caught' })).toEqual(new Set(['caught']));
    expect(kinds({ last: 'caught', nemesis: 'Vex' })).toEqual(new Set(['caught', 'nemesis']));
    expect(kinds({ last: 'collapsed' })).toEqual(new Set(['collapsed']));
    expect(kinds({ last: 'win', copies: 1 })).toEqual(new Set(['won']));
    expect(kinds({ last: 'win', copies: 2 })).toEqual(new Set(['last']));
    expect(kinds({ last: 'win', old: true })).toEqual(new Set(['again']));
  });
  it('varies with the seed, fills in the hunter and leaves no slot', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 80; i++) { const s = runScene(i * 104729 + 3, past({ last: 'caught', nemesis: 'Vex' })); seen.add(s.lines[0]); expect(s.lines.join()).not.toMatch(/\{0\}/); expect(s.back).toBe(true); }
    expect(seen.size).toBeGreaterThanOrEqual(7);
  });
  it('caught last time: you come in at the door while the others wait at the table', () => {
    const [x, z] = HIDEOUT_SEATS[1], a = hideoutFrame(0, undefined, 'e', true).seats, b = hideoutFrame(2000, undefined, 'e', true).seats;
    expect(Math.hypot(a[1].x - x, a[1].z - z)).toBeGreaterThan(3);
    expect(Math.hypot(b[1].x - x, b[1].z - z)).toBeLessThan(0.05);
    expect(a[0].moving).toBe(false);
  });
  it('the shell game: every stick ends in its own place on the table, never off it, and moves without jumps', () => {
    let prev = shuffleAt(0).at;
    for (let ms = 0; ms <= 2600; ms += 20) {
      const s = shuffleAt(ms); expect([...s.slot].sort()).toEqual([0, 1, 2, 3]);
      s.at.forEach(([dx, dz], k) => { expect(Math.abs(dz)).toBeLessThanOrEqual(0.17); expect(Math.hypot(dx - prev[k][0], dz - prev[k][1])).toBeLessThan(0.45); });
      prev = s.at;
    }
    const end = shuffleAt(2600); expect(end.slot).not.toEqual([0, 1, 2, 3]);
    end.at.forEach(([dx, dz], k) => { expect(HIDEOUT_SEATS[k][0] + dx).toBeCloseTo(HIDEOUT_SEATS[end.slot[k]][0], 5); expect(dz).toBeCloseTo(0, 5); });
  });
});

describe('the check itself', () => {
  const s = (lines: Script['beats'][0]['lines'], o = {}): Script => ({ name: 'x', beats: [{ id: 'a', ms: 5000, link: 'open', lines, ...o }] });
  it('catches what a script editor would', () => {
    expect(lintScript(s([{ who: 1, at: 0, to: 1500, text: 'Run!' }]))).toEqual([]);
    expect(lintScript(s([{ who: 1, at: 0, to: 700, text: 'Run!' }]))[0]).toMatch(/up for 700 ms/);
    expect(lintScript(s([{ who: 1, at: 0, to: 1400, text: 'Somebody has to say all of this' }]))[0]).toMatch(/characters a second/);
    expect(lintScript(s([{ who: 1, at: 0, to: 1500, text: 'Run!' }, { who: 2, at: 1400, to: 3000, text: 'Where?' }]))[0]).toMatch(/talks over/);
    expect(lintScript(s([{ who: 1, at: 4000, to: 6000, text: 'Run!' }]))[0]).toMatch(/outside its beat/);
    expect(lintScript(s([{ who: 'sub', at: 0, to: 4000, text: 'They ran.' }]))[0]).toMatch(/narrator/);
    expect(lintScript(s([{ who: 1, at: 0, to: 1500, text: 'Run!' }], { link: 'therefore' }))[0]).toMatch(/opens/);
  });
  it('finds the line that is up, or the silence', () => {
    const b = s([{ who: 1, at: 1000, to: 3000, text: 'Run!' }]).beats[0];
    expect(lineAt(b, 500)).toBe(null); expect(lineAt(b, 2000)!.op).toBe(1); expect(lineAt(b, 1040)!.op).toBeLessThan(0.5); expect(lineAt(b, 3000)).toBe(null);
  });
});
