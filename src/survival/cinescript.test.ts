// The script check (cinescript.ts, docs/cinematics.md) over every cinematic, in both languages, and the check itself.
import { afterAll, describe, expect, it } from 'vitest';
import { lineAt, lintScript, redundancy, type Script } from './cinescript';
import { setLang } from './i18n';
import { INTRO_NEWS, INTRO_SHOTS, RUN_COUCH, RUN_LINES, RUN_NEWS, RUN_PLACE, RUN_SET, RUN_TAKES, RUN_VAN, type RunPast, type RunScene, type RunSet, introCam, introFrame, introScript, runFrame, runScene, runScript } from './story';

const KINDS = Object.keys(RUN_LINES) as RunScene[];
const SETS = Object.keys(RUN_TAKES) as RunSet[];
const runs = () => KINDS.flatMap((k) => RUN_LINES[k].map((_, i) => runScript(k, i)));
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

  it('they look different too: no alarm and no server-room screen in a run, other headlines, and each ending its own place', () => {
    for (const set of SETS) for (let ms = 0; ms <= RUN_TAKES[set].ms; ms += 50) expect(runFrame(set, ms).alarm).toBe(false);
    for (const n of Object.values(RUN_NEWS)) for (const h of Object.values(INTRO_NEWS)) expect(n.head).not.toEqual(h);
    expect([RUN_SET.caught, RUN_SET.collapsed, RUN_SET.won]).toEqual(['van', 'couch', 'street']);
    // Only the openings on the street have a headline: the drone's.
    for (const k of KINDS) expect(!!RUN_NEWS[k], k).toBe(RUN_SET[k] === 'street');
    expect(introCam()[0][3]).toBeLessThan(introCam()[2][3]);
  });

  it('the forecast lands with the newsreader, then your faces, and the city is locked before the crew say so and the hunters come', () => {
    const tv = INTRO_SHOTS[0].lines.find((l) => l.who === 'tv')!, run = INTRO_SHOTS[2].lines[3], dead = INTRO_SHOTS[2].lines[2];
    expect(introFrame(0, 1800).news).toMatchObject({ channel: 'hack', head: INTRO_NEWS.hack });
    expect(introFrame(0, tv.at).news).toMatchObject({ channel: 'forecast', head: INTRO_NEWS.arrest, faces: 'none' });
    expect(introFrame(0, INTRO_SHOTS[0].lines[2].at).news).toMatchObject({ head: ['', ''], faces: 'all', time: '00:00' });
    // The ticket they want, then the screen says why it will not work, then their own words for it (decision 224).
    expect(introFrame(2, INTRO_SHOTS[2].lines[1].to - 50).news.head).toEqual(['', '']);
    expect(introFrame(2, dead.at).news.head).toEqual(INTRO_NEWS.broke);
    expect(introFrame(2, run.at - 300).alarm).toBe(false);
    expect(introFrame(2, run.at).news.head).toEqual(INTRO_NEWS.lock);
    expect(introFrame(2, run.at).alarm).toBe(true);
    expect(introFrame(2, run.to).crew).toBe(1);
    expect(introFrame(3, 0).crew).toBe(0);
    expect(introFrame(3, INTRO_SHOTS[3].lines[0].to).hunters).toBe(1);
  });
});

describe('a run opens on what happened last time', () => {
  const past = (o: Partial<RunPast>): RunPast => ({ runs: 3, copies: 0, old: false, ...o }), kinds = (o: Partial<RunPast>) => new Set(Array.from({ length: 60 }, (_, i) => runScene(i * 7919 + 1, past(o)).kind));
  it('picks the scene from the past', () => {
    expect(kinds({ runs: 0 })).toEqual(new Set(['first']));
    expect(kinds({})).toEqual(new Set(['plain']));
    expect(kinds({ last: 'caught' })).toEqual(new Set(['caught']));
    expect(kinds({ last: 'caught', nemesis: 'Vex' })).toEqual(new Set(['caught', 'nemesis']));
    expect(kinds({ last: 'collapsed' })).toEqual(new Set(['collapsed']));
    expect(kinds({ last: 'win', copies: 1 })).toEqual(new Set(['won']));
    expect(kinds({ last: 'win', copies: 2 })).toEqual(new Set(['last']));
    expect(kinds({ last: 'win', old: true })).toEqual(new Set(['again']));
  });
  it('varies with the seed, fills in the hunter and leaves no slot', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 80; i++) { const s = runScene(i * 104729 + 3, past({ last: 'caught', nemesis: 'Vex' })); seen.add(s.lines[0]); expect(s.lines.join()).not.toMatch(/\{0\}/); if (s.kind === 'nemesis') expect(s.lines.join()).toContain('Vex'); expect(s.set).toBe('van'); }
    expect(seen.size).toBe(RUN_LINES.caught.length + RUN_LINES.nemesis.length);
  });
  it('caught: the van stops short of the three in the road, only then you are there, and all four end up where the run starts', () => {
    const at = (ms: number) => runFrame('van', ms), far = Math.hypot(at(0).van!.x - at(RUN_VAN.stop).van!.x, at(0).van!.z - at(RUN_VAN.stop).van!.z);
    expect(far).toBeCloseTo(RUN_VAN.len);
    const s = at(RUN_VAN.stop);
    expect(s.van!.hazard).toBe(true);
    for (const k of [0, 2, 3]) { const d = Math.hypot(s.seats[k].x - s.van!.x, s.seats[k].z - s.van!.z); expect(d).toBeGreaterThan(0.6); expect(d).toBeLessThan(1.8); }
    expect(s.seats[1].alpha).toBe(0);
    expect(at(RUN_VAN.open + 600).seats[1].alpha).toBe(1);
    expect(at(RUN_TAKES.van.ms).van!.alpha).toBe(0);
    at(RUN_TAKES.van.ms).seats.forEach((q, k) => { expect([q.x, q.z]).toEqual(RUN_PLACE.spots[k]); expect(q.alpha).toBe(1); });
    expect([at(0).dawn, at(RUN_TAKES.van.ms).dawn]).toEqual([0, 1]);
  });
  it('collapsed: you lie on the couch, stand up once they have told you, and the room is still there', () => {
    const lie = runFrame('couch', 2000), up = runFrame('couch', RUN_COUCH.go - 100);
    expect(lie.seats[1]).toMatchObject({ act: 'sleep', lift: RUN_COUCH.lift });
    expect(up.seats[1]).toMatchObject({ act: null, lift: 0 });
    expect(up.sink).toBe(0);
    expect([runFrame('couch', 0).dark, lie.dark]).toEqual([1, 0]);
  });
  it('nobody walks in or out (decision 343): the only steps are yours, out of the van; everyone else changes place only while out of sight', () => {
    for (const set of SETS) {
      let prev = runFrame(set, 0);
      for (let ms = 10; ms <= RUN_TAKES[set].ms; ms += 10) {
        const f = runFrame(set, ms);
        f.seats.forEach((q, k) => {
          const p = prev.seats[k], step = Math.hypot(q.x - p.x, q.z - p.z), seen = Math.min(q.alpha ?? 1, p.alpha ?? 1) > 0.05;
          if (seen && !(k === 1 && ms <= RUN_VAN.open + 1300)) expect(step, `${set} ${ms} seat ${k}`).toBeLessThan(1e-6);
          // Anyone still to be seen in the room is gone before it sinks into the street.
          if (f.sink > 0.12 && f.sink < 1) expect(q.alpha).toBe(0);
        });
        prev = f;
      }
    }
  });
  it('one camera with no jumps, ending where the street begins; reduced motion holds it still', () => {
    for (const set of SETS) {
      let prev = runFrame(set, 0).cam;
      for (let ms = 0; ms <= RUN_TAKES[set].ms; ms += 50) { const c = runFrame(set, ms).cam; expect(Math.hypot(c.x - prev.x, c.z - prev.z)).toBeLessThan(0.3); expect(Math.abs(Math.log(c.zoom / prev.zoom))).toBeLessThan(0.05); prev = c; }
      expect(prev.x).toBeCloseTo(RUN_PLACE.spots[1][0]); expect(prev.z).toBeCloseTo(RUN_PLACE.spots[1][1]); expect(prev.zoom).toBeCloseTo(1.5);
      expect(runFrame(set, 100, RUN_PLACE, true).cam).toEqual(runFrame(set, 3000, RUN_PLACE, true).cam);
    }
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
