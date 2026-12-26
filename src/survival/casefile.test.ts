// The case file's sentences and its one reason (endings audit, Dec 2026, problems 8 and 11).
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { LEADS, doingText, foundYou, isOdd, oddBefore, sawYou } from './casefile';
import { CatchScene, VERB_LABEL, newSim } from './sim';
import { debriefData } from './story';
import { setLang } from './i18n';

const src = readdirSync(__dirname).filter((f) => /\.ts$/.test(f) && !/\.test\.|i18n/.test(f)).map((f) => readFileSync(join(__dirname, f), 'utf8')).join('\n');
const quoted = (re: RegExp) => [...new Set([...src.matchAll(re)].map((m) => m[1].replace(/\\'/g, "'")))];

const caught = (scene: Partial<CatchScene>, look = 'visitor') => {
  const s = newSim(3);
  s.runner.look = look as never;
  s.log = [{ t: s.t, d: 0, kind: 'end', text: 'Grabbed', scene: { hunters: 1, sides: 1, chaseMin: 0, asleep: false, hiding: false, indoors: false, empty: [], wanted: 0, look, why: [], ...scene } }];
  s.result = { kind: 'caught', text: '' };
  return debriefData(s);
};

describe('what you were doing, in words', () => {
  it('every step has its own phrase, never its button label', () => {
    for (const verb of Object.keys(VERB_LABEL)) {
      const p = doingText(`do.${verb}`);
      expect(p, verb).toMatch(/^[a-z]+ing\b/);
    }
  });
  it('every odd thing the sim notes has its words after the fact', () => {
    const whats = quoted(/(?:witnessOOC|crime)\(s, [^,]+, N_\('((?:[^'\\]|\\.)*)'\)/g);
    expect(whats.length).toBeGreaterThan(12);
    for (const w of [...whats, 'doing something odd', 'taking somebody\'s laundry']) expect(doingText(`after.${w}`), w).toMatch(/^right after /);
  });
  it('every lead the sim gives a hunter has its sentences', () => {
    const leads = quoted(/(?:\.lead = (?:[^;]*? )?|sendNearest\([^;]*?|heardOnRoof\([^;]*?)N_\('((?:[^'\\]|\\.)*)'\)/g);
    expect(leads.length).toBeGreaterThan(14);
    expect(leads.filter((l) => !LEADS[l])).toEqual([]);
  });
  it('makes whole sentences', () => {
    expect(sawYou('a slip', 'do.climb')).toBe('A hunter back after a check that went wrong saw you climbing up.');
    expect(sawYou(null, 'after.sleeping rough')).toBe('A hunter on patrol saw you right after you slept outside.');
    expect(sawYou('a trace (your driver talked)', 'walking')).toBe('A hunter on your trail saw you walking.');
    expect(foundYou('a trace (your driver talked)')).toBe('They tracked you here: your driver talked');
    // A run saved by an older version has the words themselves.
    expect(doingText('sitting on a bench')).toBe('sitting on a bench');
  });
  it('says an odd thing once', () => {
    expect(oddBefore('climbing a building', 'do.climb')).toBe(null);
    expect(oddBefore('digging through a bin', 'after.digging through a bin')).toBe(null);
    expect(oddBefore('digging through a bin', 'idle.bench')).toBe('right after digging through a bin');
  });
  it('knows what gives you away and what anybody does', () => {
    for (const d of ['do.climb', 'do.tip', 'do.pickup', 'dumpster', 'after.hopping a fence']) expect(isOdd(d), d).toBe(true);
    for (const d of ['walking', 'standing', 'toCouch', 'indoors', 'idle.bench', 'idle.shop', 'do.chat', 'do.drink']) expect(isOdd(d), d).toBe(false);
  });
  it('reads in German', () => {
    setLang('de');
    try { expect(sawYou('a ping', 'do.climb')).toBe('Ein Jäger, den ein Ping geschickt hat, hat dich beim Hochklettern gesehen.'); } finally { setLang('en'); }
  });
});

describe('the reason card', () => {
  it('leads with your first mistake, and tells how they closed in after it', () => {
    const d = caught({ hunters: 3, sides: 2, wanted: 3, doing: 'walking' });
    expect(d.card).toMatchObject({ title: 'Wanted ★★★', text: 'Three stars let hunters see you from further away and run faster. 3 hunters closed in from 2 sides.' });
    expect(d.card.fix).toBeTruthy(); expect(d.card.luck).toBeUndefined();
    expect(caught({ chaseMin: 20, doing: 'do.climb' }).card).toMatchObject({ title: 'Caught red-handed', text: 'They saw you climbing up. They stayed on your heels for 20 min.' });
  });
  it('without a mistake it is tough luck, and says so', () => {
    expect(caught({ hunters: 3, sides: 2, doing: 'walking' }).card).toEqual({ icon: '🎯', title: 'Surrounded', text: '3 hunters closed in from 2 sides. Every way out was covered.', luck: 'Tough luck. You played it clean.' });
    expect(caught({ doing: 'idle.bench' }).card).toMatchObject({ title: 'Wrong corner', luck: 'Tough luck. You played it clean.' });
  });
  it('keeps your other mistakes in the full case file', () => {
    const d = caught({ wanted: 2, empty: ['thirst'], doing: 'do.climb' });
    expect(d.card.title).toBe('Caught red-handed');
    expect(d.more[0]).toMatchObject({ heading: 'Also against you' });
    expect(d.more[0].rows.map((r) => r.title)).toEqual(['Too weak to run', 'Wanted ★★']);
  });
});
