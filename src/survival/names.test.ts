import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAT, DECK, JOKER_NAME, PERK_NAME, SKILL_NAME } from './names';
import { JOKER_INFO } from './sim';
import { PERKS, newMeta, parseMeta, rewardInfo } from './meta';
import { SKILLS } from './rpg';
import { GLYPHS, glyphOf } from './icons';

const OLD = /\b(jokers?|perks?|skills?)\b/i;

describe('the cyberpunk rebrand: hacks, mods, implants (decision 178)', () => {
  it('every item takes its name from the one strings table', () => {
    for (const [k, v] of Object.entries(JOKER_INFO)) expect(v.name, k).toBe(JOKER_NAME[k as keyof typeof JOKER_NAME]);
    for (const [k, v] of Object.entries(PERKS)) expect(v.name, k).toBe(PERK_NAME[k as keyof typeof PERK_NAME]);
    for (const [k, v] of Object.entries(SKILLS)) expect(v.name, k).toBe(SKILL_NAME[k as keyof typeof SKILL_NAME]);
  });
  it('ids stay as they were, so old saves keep working', () => {
    // The first seven ids stay; the QA round's new hacks (decision 184) only add to them.
    expect(Object.keys(JOKER_NAME)).toEqual(expect.arrayContaining(['blackout', 'decoy', 'regen', 'reveal', 'safehouse', 'scan', 'smoke']));
    expect(Object.keys(PERK_NAME).sort()).toEqual(['bosstap', 'bottle', 'burner', 'gobag', 'hobo', 'jammer', 'lightfeet', 'pockets', 'safehouse', 'speedhack', 'streetsmarts', 'transit']);
    // The first fourteen keep their ids; new implants only add (owner QA, Dec 2026).
    expect(Object.keys(SKILL_NAME)).toEqual(expect.arrayContaining(['camel', 'charm', 'cool', 'crowd', 'face', 'gossip', 'hands', 'luck', 'lungs', 'noise', 'quick', 'scav', 'slip', 'wind']));
    const old = { ...newMeta(), runs: 3, perks: ['bottle', 'burner', 'safehouse', 'pockets'], loadout: ['pockets', 'burner'], offer: { cards: [{ kind: 'perk', key: 'jammer', why: 'New perk' }], picks: 1 } };
    const m = parseMeta(JSON.stringify(old));
    expect(m.perks).toEqual(old.perks);
    expect(m.loadout).toEqual(old.loadout);
    expect(rewardInfo(m.offer!.cards[0])).toMatchObject({ name: 'Signal jammer', tag: 'Mod' });
  });
  it('names are unique, and each system reads differently: hacks are programs, mods and implants are not', () => {
    const all = [...Object.values(JOKER_NAME), ...Object.values(PERK_NAME), ...Object.values(SKILL_NAME)];
    expect(new Set(all).size).toBe(all.length);
    for (const n of Object.values(JOKER_NAME)) expect(n).toMatch(/^[a-z]+\.exe$/);
    for (const n of [...Object.values(PERK_NAME), ...Object.values(SKILL_NAME)]) expect(n).not.toMatch(/\.exe$/);
  });
  it('no player-facing item text says joker, perk or skill any more', () => {
    for (const v of [...Object.values(JOKER_INFO), ...Object.values(PERKS)]) { expect(v.name).not.toMatch(OLD); expect(v.text).not.toMatch(OLD); }
    for (const v of Object.values(SKILLS)) { expect(v.name).not.toMatch(OLD); expect(v.text(1)).not.toMatch(OLD); }
    for (const c of Object.values(CAT)) for (const w of [c.one, c.many, c.One, c.Many, c.blurb]) expect(w).not.toMatch(OLD);
    expect(DECK.one).toBe('deck');
    expect(rewardInfo({ kind: 'slot' }).name).toBe('Third mod slot');
  });
  it('each system has its own drawn glyph and lead emoji', () => {
    for (const c of Object.values(CAT)) { expect(GLYPHS[c.glyph], c.glyph).toBeTruthy(); expect(glyphOf(c.emoji), c.emoji).toBe(GLYPHS[c.glyph]); }
    for (const v of Object.values(PERKS)) expect(glyphOf(v.icon), v.name).not.toBeNull();
  });
  it('the UI has no hard-coded joker, perk or skill words left in its strings', () => {
    const dirs = [join(__dirname, '../../mobile/src/ui'), join(__dirname, '../../mobile/src/game')];
    const bad: string[] = [];
    for (const d of dirs) for (const f of readdirSync(d).filter((x) => /\.tsx?$/.test(x))) {
      const src = readFileSync(join(d, f), 'utf8');
      // Quoted text and JSX text only, comments stripped: code names (togglePerk, s.jokers, 'joker' as an id) are allowed.
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
      for (const m of code.matchAll(/(['"`])((?:(?!\1)[^\n])*?)\1|>([^<>{}\n]+)</g)) {
        const t = (m[2] ?? m[3] ?? '').replace(/\$\{[^}]*\}/g, '');
        if (/\s/.test(t.trim()) && OLD.test(t)) bad.push(`${f}: ${t}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
