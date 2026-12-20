import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CROWD, MOOD_ICON, crowdCover, crowdLocals, crowdOutlined, goalIcon, grid, newSim, noticeRange, START } from './sim';
import { ACTION_ICON, CROWD_OUTLINE, WORLD_SIGN } from './render';
import { EMOJI_RE, GLYPHS, drawGlyph, glyphOf, pathSegs, sayParts, stripEmoji } from './icons';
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
