import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The split holds only if nothing in core reaches for a renderer, a platform or ambient randomness.
const SRC = join(__dirname, '../src');
const files = readdirSync(SRC).filter((f) => f.endsWith('.ts'));
/** Source without comments and without the literal text of strings (template `${…}` expressions are kept). */
export function codeOf(src: string): string {
  let out = '', i = 0;
  const depth: number[] = []; // brace depth inside each open `${`
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { i = src.indexOf('*/', i + 2); i = i < 0 ? src.length : i + 2; continue; }
    if (c === "'" || c === '"') { // keep the quotes and the text: import specifiers live here
      const q = c; let j = i + 1;
      while (j < src.length && src[j] !== q && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      out += src.slice(i, j + 1); i = j + 1; continue;
    }
    if (c === '`' || (c === '}' && depth.length && depth[depth.length - 1] === 0)) {
      if (c === '}') depth.pop();
      out += '`'; i++;
      while (i < src.length && src[i] !== '`' && !(src[i] === '$' && src[i + 1] === '{')) i += src[i] === '\\' ? 2 : 1;
      if (src[i] === '$') { depth.push(0); out += '${'; i += 2; } else { out += '`'; i++; }
      continue;
    }
    if (depth.length) { if (c === '{') depth[depth.length - 1]++; else if (c === '}') depth[depth.length - 1]--; }
    out += c; i++;
  }
  return out;
}
/** Every module a file pulls in: static, side-effect, re-export, dynamic import and require, either quote style. */
export function specifiers(code: string): string[] {
  const re = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)(['"`])([^'"`]+)\1/g;
  return [...code.matchAll(re)].map((m) => m[2]);
}
// Globals as identifiers only: `LONE.window` (a property) and `{ window: 30 }` (a key) are fine. tsc without the DOM lib
// backs this up: any real use of a browser global fails to compile.
export const BANNED = /(?<![.\w$])(window|document|navigator|localStorage|globalThis|requestAnimationFrame|performance|setTimeout|setInterval|THREE|React)\b(?!\s*:(?!:))|Math\.random|Date\.now|new Date\b/;
const NO_STRINGS = (code: string) => code.replace(/'[^'\n]*'|"[^"\n]*"/g, "''");

describe('core boundary', () => {
  it('imports only core modules', () => {
    for (const f of files) for (const m of specifiers(codeOf(readFileSync(join(SRC, f), 'utf8')))) expect(m, `${f} imports ${m}`).toMatch(/^\.\/[a-z0-9]+$/);
  });
  it('uses no platform or ambient nondeterminism', () => {
    for (const f of files) {
      const hit = NO_STRINGS(codeOf(readFileSync(join(SRC, f), 'utf8'))).split('\n').find((l) => BANNED.test(l));
      expect(hit ?? null, `${f}: ${hit}`).toBeNull();
    }
  });
  it('catches the ways around it', () => {
    const imports = (s: string) => specifiers(codeOf(s));
    expect(imports(`import { WebGLRenderer } from "three";`)).toEqual(['three']);
    expect(imports(`import 'three';`)).toEqual(['three']);
    expect(imports(`const t = await import('three');`)).toEqual(['three']);
    expect(imports(`const t = require("three");`)).toEqual(['three']);
    expect(imports(`export * from './sim';`)).toEqual(['./sim']);
    expect(imports(`// import x from 'three'\n/* require('three') */`)).toEqual([]);
    const banned = (s: string) => BANNED.test(NO_STRINGS(codeOf(s)));
    expect(banned('const a = `roll ${Math.random()}`;')).toBe(true);
    expect(banned('const a = `${x ? `${Date.now()}` : ""}`;')).toBe(true);
    expect(banned('const a = `the window ${n} opens`;')).toBe(false);
    expect(banned("const a = 'Math.random';")).toBe(false);
    expect(banned('// Math.random')).toBe(false);
    expect(banned('const w = window.innerWidth;')).toBe(true);
    expect(banned('const P = { window: 30 }; P.window;')).toBe(false);
  });
});
