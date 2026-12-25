// The script check (cinescript.ts, docs/cinematics.md) over every cinematic, in both languages, and the check itself.
import { afterAll, describe, expect, it } from 'vitest';
import { lineAt, lintScript, redundancy, type Script } from './cinescript';
import { setLang } from './i18n';
import { HIDEOUT_CAM, HIDEOUT_MS, HIDEOUT_SEATS, HIDEOUT_SHOTS, INTRO_NEWS, INTRO_SHOTS, RUN_LINES, RUN_NEWS, type RunPast, type RunScene, hideoutFrame, hideoutScript, introCam, introFrame, introScript, runScene } from './story';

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

  it('they look different too: no alarm in a run, other headlines; the camera moves the other way', () => {
    for (let ms = 0; ms <= HIDEOUT_MS; ms += 50) expect(hideoutFrame(ms).alarm).toBe(false);
    for (const n of Object.values(RUN_NEWS)) for (const h of Object.values(INTRO_NEWS)) expect(n.head).not.toEqual(h);
    expect(HIDEOUT_CAM[0][3]).toBeGreaterThan(HIDEOUT_CAM[2][3]);
    expect(introCam()[0][3]).toBeLessThan(introCam()[2][3]);
    expect(HIDEOUT_SHOTS.some((x) => INTRO_SHOTS.some((b) => (b.id as string) === x.id))).toBe(false);
  });

  it('the forecast lands with the newsreader, then your faces, the city is locked before anyone runs, and the crew turns back only once camera 7 has them', () => {
    const tv = INTRO_SHOTS[0].lines.find((l) => l.who === 'tv')!, run = INTRO_SHOTS[2].lines[2];
    expect(introFrame(0, 1800).news).toMatchObject({ channel: 'hack', head: INTRO_NEWS.hack });
    expect(introFrame(0, tv.at).news).toMatchObject({ channel: 'forecast', head: INTRO_NEWS.arrest, faces: 'none' });
    expect(introFrame(0, INTRO_SHOTS[0].lines[2].at).news).toMatchObject({ head: ['', ''], faces: 'all', time: '00:00' });
    expect(introFrame(2, run.at - 300).alarm).toBe(false);
    expect(introFrame(2, run.at).news.head).toEqual(INTRO_NEWS.lock);
    expect(introFrame(2, run.at).alarm).toBe(true);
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
    for (let i = 0; i < 80; i++) { const s = runScene(i * 104729 + 3, past({ last: 'caught', nemesis: 'Vex' })); seen.add(s.lines[0]); expect([...s.lines, ...s.news.head].join()).not.toMatch(/\{0\}/); if (s.kind === 'nemesis') expect(s.news.head[0]).toContain('VEX'); expect(s.back).toBe(true); }
    expect(seen.size).toBeGreaterThanOrEqual(7);
  });
  it('caught last time: you come in at the door while the others watch the news', () => {
    const [x, z] = HIDEOUT_SEATS[1], a = hideoutFrame(0, undefined, 'e', true).seats, b = hideoutFrame(2400, undefined, 'e', true).seats;
    expect(Math.hypot(a[1].x - x, a[1].z - z)).toBeGreaterThan(3);
    expect(Math.hypot(b[1].x - x, b[1].z - z)).toBeLessThan(0.05);
    expect(a[0].moving).toBe(false);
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
