import { readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// macOS and Windows disks ignore letter case: Slam.tsx and slam.ts are the same name there, and the import
// of one silently loads the other (it broke the release on the owner's Mac). Module names must differ by more than case.
const root = resolve(__dirname, '../..');
const walk = (dir: string, out: string[] = []): string[] => {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.')) continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out); else if (/\.(tsx?|cjs|mjs|js)$/.test(n)) out.push(p);
  }
  return out;
};

describe('module names on case-insensitive disks', () => {
  it('no two source modules differ only in letter case', () => {
    const files = [...walk(join(root, 'src')), ...walk(join(root, 'mobile/src')), ...walk(join(root, 'mobile/test'))];
    const key = (f: string) => f.replace(/\.(web\.)?(tsx?|cjs|mjs|js)$/, '$1').toLowerCase();
    const seen = new Map<string, string>(), clashes: string[] = [];
    for (const f of files) {
      const k = key(f), prev = seen.get(k);
      if (prev && prev !== f) clashes.push(`${prev} ~ ${f}`); else seen.set(k, f);
    }
    expect(clashes).toEqual([]);
  });
});
