import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
// Checks the classic look; the dollhouse look has tests of its own.
vi.hoisted(() => { vi.stubGlobal('location', { search: '?look=classic' }); });
import { CROWD, MOOD_ICON, crowdCover, crowdLocals, crowdOutlined, goalIcon, grid, newSim, noticeRange, START } from './sim';
import { ACTION_ICON, CROWD_OUTLINE, WORLD_SIGN } from './render';
import { EMOJI_RE, GLYPHS, drawGlyph, glyphOf, pathSegs, sayParts, stripEmoji } from './icons';
import { artName, artOf, fadeOf, isDark, paintArt, splitIcons } from './icons';
import { ICON_ART, VERB_ART } from './dollhouse/iconArt';
import { setDollhouse } from './dollhouse/look';
import { JOKER_DEFS } from './jokers';
import { CONTRACTS, SKILLS as IMPLANTS } from './rpg';
import { PERKS, TRAITS } from './meta';
import { VERB_ICON } from '../../mobile/src/game/game';
import { CITY } from './city';

const consts = (): string[] => [...Object.values(ACTION_ICON), ...Object.values(WORLD_SIGN), CROWD_OUTLINE.color];

describe('the world draws its own icons, not system emoji (#63)', () => {
  it('world-drawn string constants contain no emoji code points, and each names a drawn glyph', () => {
    for (const c of consts()) expect(EMOJI_RE.test(c), c).toBe(false);
    for (const c of [...Object.values(ACTION_ICON), ...Object.values(WORLD_SIGN)]) expect(GLYPHS[c], c).toBeTruthy();
  });
  it('mood icons and goal pins the world badges map to drawn glyphs', () => {
    for (const e of Object.values(MOOD_ICON)) expect(glyphOf(e), e).not.toBeNull();
    for (const e of [goalIcon({ lift: 1 } as never), goalIcon({ npc: null } as never), goalIcon({ npc: 1 } as never)]) expect(glyphOf(e), e).not.toBeNull();
    for (const d of CITY) expect(glyphOf(d.icon), d.name).not.toBeNull();
  });
  it('a spoken line is split into a sprite and emoji-free words; the radio is a structured flag', () => {
    const w = sayParts('🤨 Hey! What are you doing?');
    expect(w).toEqual({ icon: 'suspect', text: 'Hey! What are you doing?', radio: false });
    const r = sayParts('📻 Hoodie on the run!');
    expect(r).toEqual({ icon: 'radio', text: 'Hoodie on the run!', radio: true });
    expect(sayParts('Hello 👋 there').text).toBe('Hello there');
    expect(EMOJI_RE.test(stripEmoji('☎️ 🛒 call 📶 now'))).toBe(false);
  });
  it('drawGlyph traces every glyph path on a bare 2D context (arcs become cubics) and says false for an unknown icon', () => {
    const calls: string[] = [];
    const ctx = new Proxy({}, { get: (_t, k) => (typeof k === 'string' ? (...a: unknown[]) => { calls.push(k); void a; } : undefined), set: () => true }) as never;
    for (const name of Object.keys(GLYPHS)) { calls.length = 0; expect(drawGlyph(ctx, name, 0, 0, 20, '#fff'), name).toBe(true); expect(calls).toContain('moveTo'); }
    expect(drawGlyph(ctx, 'M', 0, 0, 20, '#fff')).toBe(false);
    for (const g of Object.values(GLYPHS)) for (const d of [g.d, g.f]) if (d) for (const seg of pathSegs(d)) for (const n of seg.slice(1)) expect(Number.isFinite(n), d).toBe(true);
  });
});

describe('clay icons (dollhouse look)', () => {
  const on = <T,>(f: () => T): T => { setDollhouse(true); try { return f(); } finally { setDollhouse(false); } };
  const widths = { clay: 1.6, flat: 0 } as Record<string, number>;
  it('stay out of the classic look', () => {
    expect(artOf('car')).toBeNull();
    expect(splitIcons('a 🛏️ shelter')).toEqual([{ text: 'a 🛏️ shelter' }]);
    expect(sayParts('👻 Boo').icon).toBeNull();
  });
  it('cover every glyph the classic look has', () => {
    for (const n of Object.keys(GLYPHS)) expect(ICON_ART[n], n).toBeTruthy();
  });
  it('cover every hack, mod, implant, trait and contract, and no two implants of one tier share a picture', () => {
    for (const d of [...Object.values(JOKER_DEFS), ...Object.values(IMPLANTS), ...Object.values(PERKS), ...Object.values(TRAITS), ...Object.values(CONTRACTS)]) expect(artName(d.icon), d.icon).not.toBeNull();
    for (const tier of [undefined, 1, 2, 3]) { const a = Object.values(IMPLANTS).filter((d) => d.tier === tier).map((d) => artName(d.icon)); expect(new Set(a).size, `tier ${tier}: ${a}`).toBe(a.length); }
  });
  it('show one icon per action in the menus and on the progress ring', () => {
    for (const [v, e] of Object.entries(VERB_ICON)) expect(artName(e), v).toBe(VERB_ART[v]);
    for (const v of Object.keys(ACTION_ICON)) expect(ICON_ART[VERB_ART[v]], v).toBeTruthy();
  });
  it('fit the 24-unit grid with their edges, and paint on a bare context', () => {
    const ctx = new Proxy({}, { get: (_t, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true }) as never;
    for (const [n, art] of Object.entries(ICON_ART)) {
      paintArt(ctx, art, '#ffffff');
      for (const l of art) {
        const m = widths[l.k] ?? ((l.w ?? 0) + (l.k === 'tube' ? 2 : 0)) / 2;
        for (const [, ...a] of pathSegs(l.d)) for (const v of a) { expect(Number.isFinite(v), n).toBe(true); expect(v - m, n).toBeGreaterThanOrEqual(-0.4); expect(v + m, n).toBeLessThanOrEqual(24.4); }
      }
    }
  });
  it('split text at every icon, and tell off and dark colours from state colours', () => {
    on(() => {
      expect(splitIcons('a 🛏️ shelter or 👻')).toEqual([{ text: 'a ' }, { icon: '🛏' }, { text: ' shelter or ' }, { icon: '👻' }]);
      expect(sayParts('👻 Boo')).toEqual({ icon: 'ghost', text: 'Boo', radio: false });
    });
    expect([fadeOf('#8893a4'), fadeOf('#5d6878'), fadeOf('#ff3b5c'), fadeOf('#eef2f6')]).toEqual([0.78, 0.42, 1, 1]);
    expect([isDark('#241800'), isDark('#5d6878')]).toEqual([true, false]);
  });
});

describe('crowd cover outline (#63)', () => {
  const setup = (k: number, role = 'worker') => {
    const s = newSim(5), g = grid(s), r = s.runner;
    r.look = 'worker'; s.t = START + 4 * 60;
    s.npcs.forEach((n, i) => { if (!n) return; n.role = role as never; n.pos = i < k ? { ...g.nearestWalkable({ x: r.pos.x + (i % 2), y: r.pos.y + 1 }) } : { x: 1e4, y: 1e4 }; });
    return s;
  };
  it('the outlined locals are exactly the locals the crowd cover counts', () => {
    for (const k of [2, 3, 4, 6]) {
      const s = setup(k);
      const counted = crowdLocals(s).map((n) => n.id).sort();
      expect(counted.length).toBeGreaterThanOrEqual(2);
      expect(crowdCover(s)).toBeLessThan(1);
      expect(crowdOutlined(s).map((n) => n.id).sort()).toEqual(counted);
      // The same count drives the notice range the sim uses.
      expect(CROWD.tiers.find(([t]) => counted.length >= t)?.[1]).toBe(crowdCover(s));
    }
  });
  it('no outline when the cover is off: one local, other clothes, night', () => {
    expect(crowdOutlined(setup(0))).toEqual([]);
    expect(crowdOutlined(setup(1))).toEqual([]);
    expect(crowdOutlined(setup(4, 'cleaner'))).toEqual([]);
    const s = setup(4); s.t = START + 15 * 60;
    expect(crowdLocals(s)).toEqual([]); expect(crowdOutlined(s)).toEqual([]); expect(crowdCover(s)).toBe(1);
  });
  it('sim behaviour is unchanged: the range tracks the cover tiers', () => {
    const s = setup(0), base = noticeRange(s);
    const s2 = setup(2); expect(noticeRange(s2)).toBeCloseTo(base * 0.75);
  });
});

describe('no emoji is drawn as text on the world canvas (#63)', () => {
  const files = ['../../mobile/src/game/game.ts', './render.ts', './render3d.ts'];
  /** The string literals handed to fillText / strokeText: quoted, template, or a constant's initialiser named in the call. */
  const drawn = (src: string): string[] => [...src.matchAll(/\b(?:fillText|strokeText)\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2]);
  it('the fillText and strokeText string literals of game.ts, render.ts and render3d.ts hold no emoji', () => {
    let n = 0;
    for (const f of files) {
      const lits = drawn(readFileSync(new URL(f, import.meta.url), 'utf8'));
      n += lits.length;
      for (const l of lits) expect(EMOJI_RE.test(l), `${f}: ${l}`).toBe(false);
    }
    expect(n).toBeGreaterThan(0);
  });
  it('the extractor does catch an emoji literal', () => {
    expect(drawn("ctx.fillText('📶 SHARD SIGNAL', 1, 2); ctx.strokeText(\"x\", 0, 0)").some((l) => EMOJI_RE.test(l))).toBe(true);
  });
});
