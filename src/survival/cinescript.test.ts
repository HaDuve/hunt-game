// The script check (cinescript.ts, docs/cinematics.md) over every cinematic, in both languages, and the check itself.
import { afterAll, describe, expect, it } from 'vitest';
import { lineAt, lintScript, redundancy, type Script } from './cinescript';
import { setLang } from './i18n';
import { CREW_GAP, dipAt, INTRO_NEWS, INTRO_SHOTS, RUN_COUCH, RUN_LINES, RUN_NEWS, RUN_PLACE, RUN_SET, RUN_TAKES, RUN_VAN, type RunPast, type RunScene, type RunSet, introCam, introFrame, introScript, runFrame, runScene, runScript, vanSpots } from './story';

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
    expect(introCam().room[0][3]).toBeLessThan(introCam().room[3][3]);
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
  /** Where the car's scene plays: the run starts where it leaves the four of you. */
  const ROAD = { ...RUN_PLACE, spots: vanSpots(RUN_PLACE) }, placeOf = (set: RunSet) => (set === 'van' ? ROAD : RUN_PLACE);
  it('caught: one stops the car, one opens its door, you get out, they let it through, and all four are where the run starts', () => {
    const at = (ms: number) => runFrame('van', ms, ROAD), gap = (ms: number, k: number) => Math.hypot(at(ms).seats[k].x - at(ms).van!.x, at(ms).seats[k].z - at(ms).van!.z), T = RUN_TAKES.van.ms;
    expect(Math.hypot(at(0).van!.x - at(RUN_VAN.stop).van!.x, at(0).van!.z - at(RUN_VAN.stop).van!.z)).toBeCloseTo(RUN_VAN.len);
    // He is in its way before it stops, arms out, and it stops short of him.
    const s = at(RUN_VAN.stop);
    expect(s.seats[0].act).toBe('halt'); expect(s.van!.hazard).toBe(true);
    expect(gap(RUN_VAN.stop, 0)).toBeGreaterThan(0.6); expect(gap(RUN_VAN.stop, 0)).toBeLessThan(0.9);
    // The door opens by the hand of whoever stands at it, and only then are you there.
    expect(at(RUN_VAN.open - 50).van!.door).toBe(0); expect(at(RUN_VAN.open).seats[2].act).toBe('pull'); expect(gap(RUN_VAN.open, 2)).toBeLessThan(0.5);
    expect(at(RUN_VAN.out).van!.door).toBe(1); expect(at(RUN_VAN.out).seats[1].alpha).toBe(0); expect(at(RUN_VAN.out + 200).seats[1].alpha).toBe(1);
    // The road is clear before it drives on, and it is gone before the count.
    const O = RUN_PLACE.out;
    for (let ms = RUN_VAN.go; ms < T; ms += 50) at(ms).seats.forEach((q) => expect(Math.abs(q.x - O[0])).toBeGreaterThan(0.3));
    expect(at(T).van!.alpha).toBe(0);
    at(T).seats.forEach((q, k) => { expect(q.x).toBeCloseTo(ROAD.spots[k][0]); expect(q.z).toBeCloseTo(ROAD.spots[k][1]); expect(q.alpha ?? 1).toBe(1); });
    ROAD.spots.forEach((a, i) => ROAD.spots.forEach((b, j) => { if (i < j) expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(CREW_GAP); }));
    expect([at(0).dawn, at(T).dawn]).toEqual([0, 1]);
  });
  it('collapsed: you lie on the couch, stand up once they have told you, and the room is still there', () => {
    const lie = runFrame('couch', 2000), up = runFrame('couch', RUN_COUCH.go - 100);
    expect(lie.seats[1]).toMatchObject({ act: 'sleep', lift: RUN_COUCH.lift });
    expect(up.seats[1]).toMatchObject({ act: null, lift: 0 });
    expect(up.sink).toBe(0);
    expect([runFrame('couch', 0).dark, lie.dark]).toEqual([1, 0]);
  });
  it('nobody runs about (decision 345): a few steps at the car, no more than a walk, and otherwise places change only in the dark', () => {
    for (const set of SETS) {
      let prev = runFrame(set, 0, placeOf(set)); const gone = [0, 0, 0, 0];
      for (let ms = 10; ms <= RUN_TAKES[set].ms; ms += 10) {
        const f = runFrame(set, ms, placeOf(set));
        f.seats.forEach((q, k) => {
          const p = prev.seats[k], step = Math.hypot(q.x - p.x, q.z - p.z);
          if (f.dark > 0.99 || (q.alpha ?? 1) < 0.05) return;
          if (set === 'van') { expect(step, `${ms} seat ${k}`).toBeLessThan(0.025); gone[k] += step; } else if (!(set === 'couch' && k === 1)) expect(step, `${set} ${ms} seat ${k}`).toBeLessThan(1e-6);
        });
        // Nothing sinks in front of you: the room is there, or it is gone, and it goes in the dark.
        expect([0, 1]).toContain(f.sink);
        if (f.sink !== prev.sink) expect(f.dark).toBe(1);
        prev = f;
      }
      gone.forEach((d) => expect(d).toBeLessThan(1.5));
    }
  });
  it('one camera that only jumps in the dark, ending where the street begins; reduced motion holds it still', () => {
    expect([dipAt(0, 100), dipAt(100 + 300, 100), dipAt(5000, 100)]).toEqual([0, 1, 0]);
    for (const set of SETS) {
      const P = placeOf(set);
      let prev = runFrame(set, 0, P).cam;
      for (let ms = 0; ms <= RUN_TAKES[set].ms; ms += 50) { const f = runFrame(set, ms, P), c = f.cam; if (f.dark < 0.99) { expect(Math.hypot(c.x - prev.x, c.z - prev.z)).toBeLessThan(0.3); expect(Math.abs(Math.log(c.zoom / prev.zoom))).toBeLessThan(0.05); } prev = c; }
      expect(prev.x).toBeCloseTo(P.spots[1][0]); expect(prev.z).toBeCloseTo(P.spots[1][1]); expect(prev.zoom).toBeCloseTo(1.5);
      expect(runFrame(set, 100, P, true).cam).toEqual(runFrame(set, 3000, P, true).cam);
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
