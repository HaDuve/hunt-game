// Ladder contrast table (decision 175): `npx vite-node scripts/ladder-contrast.ts` prints, per district and block look, the
// worst case over its wall colours and all lights, for normal, deuteranope and protanope vision.
import { BLOCK_PAL, THEMES } from '../src/survival/render';
import { KINDS } from '../src/survival/city';
import { LADDER, LADDER_MIN, LIGHTS, ladderSalience, type Vision } from '../src/survival/ladder';

const sets: [string, string[]][] = [
  ...THEMES.map((t, i) => [KINDS[i]?.name ?? `kind ${i}`, t.walls] as [string, string[]]),
  ...Object.entries(BLOCK_PAL).map(([k, p]) => [`${k} blocks`, p!.walls] as [string, string[]]),
];
const lad = process.argv[2] ? { ...LADDER, fill: process.argv[2], edge: process.argv[3] ?? process.argv[2], glow: process.argv[4] ?? '#000000' } : LADDER;
const vis: Vision[] = ['normal', 'deuteranopia', 'protanopia', 'tritanopia'];
console.log(`Ladder ${lad.fill} on ${lad.edge}; bar: edge ≥ ${LADDER_MIN.edge}, ΔE ≥ ${LADDER_MIN.dE}\n`);
console.log('| Buildings | Walls | Worst edge contrast (normal / deut / prot / trit) | Worst ΔE2000 (normal / deut / prot / trit) | Worst light |');
console.log('|---|---|---|---|---|');
for (const [name, walls] of sets) {
  const be: number[] = [], de: number[] = [];
  let worst = { v: 99, at: '' };
  for (const v of vis) {
    let b = 99, d = 99;
    for (const w of walls) for (const L of Object.keys(LIGHTS)) {
      const r = ladderSalience(w, L, v, lad);
      b = Math.min(b, r.best); d = Math.min(d, r.dE);
      if (v !== 'tritanopia' && r.best / LADDER_MIN.edge < worst.v) worst = { v: r.best / LADDER_MIN.edge, at: `${L} on ${w}` };
    }
    be.push(b); de.push(d);
  }
  console.log(`| ${name} | ${walls.join(' ')} | ${be.map((x) => x.toFixed(2)).join(' / ')} | ${de.map((x) => x.toFixed(1)).join(' / ')} | ${worst.at} |`);
}
