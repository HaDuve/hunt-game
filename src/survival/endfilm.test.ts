// The ending films (decision 244): who stands where when a run ends.
import { describe, expect, it } from 'vitest';
import { BODY_TALL } from './catch';
import { CITY, KINDS, buildCity } from './city';
import { DOOR, FILM, backdoor, backdoorOf, doorOpen, endFilm, filmFocus, filmFolk, filmMe } from './endfilm';
import { roofsOf } from './roofs';
import { CLUES, START, SURVIVE_DAYS, DAY, newSim } from './sim';
import { IN } from './simCore';
import { SCALE, cellOf, dist } from './world';

const caught = (seed = 5) => {
  const s = newSim(seed), h = s.hunters.find((x) => x.district === s.d)!;
  h.pos = { x: s.runner.pos.x + 1, y: s.runner.pos.y + 1 }; h.path = [];
  s.result = { kind: 'caught', text: '', by: h.id };
  return { s, h, f: endFilm(s, { pos: s.runner.pos, h: 0 })! };
};
const won = (seed = 5) => {
  const s = newSim(seed); s.d = s.exit.d; s.runner.pos = { ...s.exit.at }; s.runner.clues = CLUES; s.t = START + SURVIVE_DAYS * DAY + 1;
  s.result = { kind: 'win', text: '' };
  return { s, f: endFilm(s, { pos: s.runner.pos, h: 0 })! };
};

describe('caught', () => {
  it('nothing moves in the freeze; then the hunter stands beside you, never in front, and you face the camera with your hands up', () => {
    for (const seed of [5, 6, 7, 8]) {
      const { s, h, f } = caught(seed), at = (ms: number) => { f.ms = ms; return filmFolk(f, `h${h.id}`)!.pos; };
      expect(at(FILM.act)).toEqual(h.pos);
      const p = at(FILM.placed), dx = p.x - s.runner.pos.x, dy = p.y - s.runner.pos.y;
      expect(dx + dy).toBeLessThanOrEqual(0.01); // not nearer the camera than you
      expect(dist(p, s.runner.pos)).toBeGreaterThan(2);
      expect(filmMe(f)).toMatchObject({ act: 'surrender', yaw: Math.PI / 4, alpha: 1 });
    }
  });
  it('whoever stood in front of you steps aside', () => {
    const { s, h } = caught(), o = s.hunters.find((x) => x !== h)!;
    o.district = s.d; o.pos = { x: s.runner.pos.x + 2, y: s.runner.pos.y + 2 };
    const f = endFilm(s, { pos: s.runner.pos, h: 0 })!; f.ms = FILM.placed;
    const p = filmFolk(f, `h${o.id}`)!.pos, side = Math.abs((p.x - s.runner.pos.x) - (p.y - s.runner.pos.y)) * Math.SQRT1_2;
    expect(side).toBeGreaterThan(4);
  });
});

describe('escaped', () => {
  it('the door opens, you go through it, it shuts, and only then the word lands', () => {
    const { s, f } = won(), at = (ms: number) => { f.ms = ms; return { me: filmMe(f), door: doorOpen(f) }; };
    expect(at(0)).toMatchObject({ door: 0, me: { pos: s.exit.at, alpha: 1 } });
    expect(at(FILM.act).door).toBe(1);
    const D = backdoorOf(s), end = at(FILM.word);
    expect(end.me.alpha).toBe(0); expect(end.door).toBe(0);
    expect(dist(end.me.pos, { x: D.x * SCALE - 0.5, y: D.y * SCALE - 0.5 })).toBeLessThan(0.5);
    expect(dist(filmFocus(f), end.me.pos)).toBeLessThan(SCALE);
  });
  it('is tall enough to walk through', () => expect(DOOR.h).toBeGreaterThan(BODY_TALL / 0.61237));
  it('every corner of every district has a wall or a lawn for it, on a side you see, with no ladder in the way', () => {
    for (let i = 0; i < KINDS.length; i += 3) {
      buildCity(KINDS.slice(i, i + 3).map((k) => k.key));
      for (const d of CITY) {
        const g = d.grid, R = roofsOf(d);
        for (const c of [{ x: IN + 4, y: IN + 4 }, { x: g.W - IN - 4, y: IN + 4 }, { x: IN + 4, y: g.H - IN - 4 }, { x: g.W - IN - 4, y: g.H - IN - 4 }]) {
          const at = g.nearestWalkable(c), D = backdoor(g.rows, at, (x, y, f) => R.ladders.some((l) => l.cell.x === x && l.cell.y === y && l.face === f)), house = cellOf({ x: (D.x - 0.5 * D.nx) * SCALE, y: (D.y - 0.5 * D.ny) * SCALE });
          expect(g.rows[house.y][house.x] === '#', d.key).toBe(!D.shed);
          if (D.shed) expect('PH', d.key).toContain(g.rows[house.y][house.x]);
          expect(R.ladders.some((l) => l.cell.x === house.x && l.cell.y === house.y && l.face === (D.nx ? 'E' : 'S')), d.key).toBe(false);
          expect(g.walkable({ x: Math.floor((D.x + D.nx * 0.4) * SCALE), y: Math.floor((D.y + D.ny * 0.4) * SCALE) }), d.key).toBe(true);
        }
      }
    }
  });
});

it('no film for an ending that has none', () => {
  const s = newSim(5); s.result = { kind: 'collapsed', text: '' };
  expect(endFilm(s, { pos: s.runner.pos, h: 0 })).toBeNull();
});
