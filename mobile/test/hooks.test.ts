// A hook behind a condition runs in one render and not in the next, and React stops the whole screen for it (error 310).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(__dirname, '../src');
const files = [join(__dirname, '../App.tsx'), ...(readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx')).map((f) => join(src, f))];

describe('hooks', () => {
  it('no component calls a hook only when something else is true', () => {
    const bad = files.flatMap((f) => readFileSync(f, 'utf8').split('\n').flatMap((l, i) => (/(&&|\|\||\?\?|\? )[^;={}]*\buse[A-Z]\w*\(/.test(l.replace(/\/\/.*$/, '')) ? [`${f.slice(src.length + 1)}:${i + 1} ${l.trim().slice(0, 90)}`] : [])));
    expect(bad).toEqual([]);
  });
});
