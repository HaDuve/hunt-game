import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Until migration step 2 deletes them, the rule files live twice: in core and in src/survival (the shipped app).
// Any rule change must land in both. This fails as soon as the copies differ by more than the three known edits.
const KNOWN: Record<string, [string, string][]> = {
  sim: [['export function newSim(seed = Date.now() % 1e9, setup', 'export function newSim(seed: number, setup']],
  meta: [['r: () => number = Math.random)', 'r: () => number)']],
  story: [["import * as sfx from './audio';\n", '']],
};
const RULES = ['world', 'city', 'props', 'night', 'pigeons', 'meta', 'sim', 'bot', 'story'];

describe('core and src/survival hold the same rules', () => {
  for (const f of RULES) it(`${f}.ts`, () => {
    let shipped = readFileSync(join(__dirname, `../../src/survival/${f}.ts`), 'utf8');
    for (const [a, b] of KNOWN[f] ?? []) { expect(shipped, `${f}: known edit no longer applies`).toContain(a); shipped = shipped.replace(a, b); }
    expect(readFileSync(join(__dirname, `../src/${f}.ts`), 'utf8') === shipped, `${f}.ts differs: port the change to both copies`).toBe(true);
  });
});
