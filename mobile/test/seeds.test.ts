// Every game a test starts has a fixed run seed. Without `seed` on its clock, `Game` picks one from the time and
// Math.random: another city and start district on every run, and a test that fails now and then.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

/** Lines that start a game on a random city: no clock, an inline clock without a seed, or a file whose clock has none. */
const unseeded = (name: string, code: string): string[] => {
  const src = ts.createSourceFile(name, code, ts.ScriptTarget.Latest, true), bad: string[] = [];
  let declares = false;
  const calls: { line: number; clock?: ts.Expression }[] = [];
  const visit = (n: ts.Node) => {
    // A clock's seed is a function; `seed: 1` in other test data is not one.
    if ((ts.isPropertyAssignment(n) || ts.isPropertyDeclaration(n)) && n.name.getText() === 'seed' && n.initializer && ts.isArrowFunction(n.initializer)) declares = true;
    if (ts.isNewExpression(n) && n.expression.getText() === 'Game') {
      let clock = n.arguments?.[1];
      while (clock && ts.isAsExpression(clock)) clock = clock.expression;
      calls.push({ line: src.getLineAndCharacterOfPosition(n.getStart()).line + 1, clock });
    }
    ts.forEachChild(n, visit);
  };
  visit(src);
  for (const { line, clock } of calls) {
    const inline = clock && ts.isObjectLiteralExpression(clock);
    const ok = clock && clock.getText() !== 'undefined' && (inline ? clock.properties.some((p) => p.name?.getText() === 'seed') : declares);
    if (!ok) bad.push(`${name}:${line}`);
  }
  return bad;
};

describe('run seeds in tests', () => {
  it('every Game in the tests is on a fixed city', () => {
    const files = readdirSync(__dirname).filter((f) => f.endsWith('.test.ts'));
    expect(files.flatMap((f) => unseeded(f, readFileSync(join(__dirname, f), 'utf8')))).toEqual([]);
  });
  it('spots a game on a random city', () => {
    const at = (code: string) => unseeded('x.ts', code).length;
    expect(at('new Game(store)')).toBe(1);
    expect(at('new Game(store, undefined, true)')).toBe(1);
    expect(at('new Game(store, { now: () => 0, setTimeout: () => {} } as never)')).toBe(1);
    expect(at('class FakeClock { now = () => 0; } new Game(store, new FakeClock())')).toBe(1);
    expect(at('const row = { seed: 1 }, clock = { now: () => 0 }; new Game(store, clock)')).toBe(1);
    expect(at('class FakeClock { seed = () => 1; } new Game(store, new FakeClock())')).toBe(0);
    expect(at('new Game(store, { now: () => 0, seed: () => 1, setTimeout: () => {} })')).toBe(0);
  });
});
