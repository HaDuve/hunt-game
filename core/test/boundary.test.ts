import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The split holds only if nothing in core reaches for a renderer, a platform or ambient randomness.
const SRC = join(__dirname, '../src');
const files = readdirSync(SRC).filter((f) => f.endsWith('.ts'));
const code = (f: string) => readFileSync(join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/`[^`]*`/g, '``');

describe('core boundary', () => {
  it('imports only core modules', () => {
    for (const f of files) for (const m of code(f).matchAll(/from\s+'([^']+)'/g)) expect(m[1], `${f} imports ${m[1]}`).toMatch(/^\.\/[a-z0-9]+$/);
  });
  it('uses no platform or ambient nondeterminism', () => {
    const banned = /\b(window\.|globalThis|document|navigator|localStorage|requestAnimationFrame|performance|Math\.random|Date\.now|new Date|setTimeout|setInterval|THREE|React)\b/;
    for (const f of files) {
      const hit = code(f).split('\n').find((l) => banned.test(l));
      expect(hit ?? null, `${f}: ${hit}`).toBeNull();
    }
  });
});
