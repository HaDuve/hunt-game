// Cuts the recordings in sources.ts into the game's sound files (needs ffmpeg and, the first time, the network):
//   mobile/assets/sound/foley.mp3        every short sound on one sheet, opened by a click that marks its start
//   mobile/assets/sound/{day,night}.mp3  the city's air, seamless loops
//   mobile/assets/sound/CREDITS.md       who recorded what
//   src/survival/soundSheet.ts           where each take stands on the sheet
// npm run sound
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BEDS, BED_MARGIN, CUTS, SOURCES, SYNC_AT } from './sources';

const ROOT = join(__dirname, '..', '..'), OUT = join(ROOT, 'mobile/assets/sound'), RAW = join(ROOT, 'node_modules/.cache/sound'), SR = 44100;
mkdirSync(RAW, { recursive: true }); mkdirSync(OUT, { recursive: true });
const ff = (args: string[], input?: Buffer) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 30 });
async function raw(k: keyof typeof SOURCES) {
  const s = SOURCES[k], f = join(RAW, `${s.id}.mp3`);
  if (!existsSync(f)) {
    const r = await fetch(`https://cdn.freesound.org/previews/${s.file}`);
    if (!r.ok) throw new Error(`${s.title}: ${r.status}`);
    writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
  return f;
}
const read = async (k: keyof typeof SOURCES, ch: 1 | 2, low: number) => {
  const b = ff(['-i', await raw(k), '-af', `highpass=f=${low}`, '-ac', String(ch), '-ar', String(SR), '-f', 'f32le', '-']);
  return new Float32Array(b.buffer, b.byteOffset, b.length / 4);
};
const mp3 = (x: Float32Array, ch: 1 | 2, kbps: number, f: string) =>
  ff(['-f', 'f32le', '-ar', String(SR), '-ac', String(ch), '-i', '-', '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, '-map_metadata', '-1', join(OUT, f)], Buffer.from(x.buffer, x.byteOffset, x.byteLength));
const peakOf = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

async function sheet() {
  const index: Record<string, [number, number][]> = {}, parts: { at: number; x: Float32Array }[] = [];
  let t = SYNC_AT + 0.25;
  for (const [name, c] of Object.entries(CUTS)) {
    const src = await read(c.from, 1, c.low);
    const takes = c.at.map(([a, d]) => src.slice(Math.round(a * SR), Math.round((a + d) * SR)));
    const peaks = takes.map(peakOf), top = Math.max(...peaks);
    index[name] = [];
    takes.forEach((x, i) => {
      // Two thirds of the way to the loudest take: they differ, but none drops out.
      const g = (10 ** (c.peak / 20) / top) * (top / peaks[i]) ** 0.67, n = x.length, a = 0.002 * SR, z = Math.min(0.06 * SR, n / 3);
      for (let j = 0; j < n; j++) x[j] *= g * Math.min(1, j / a) * Math.min(1, (n - 1 - j) / z);
      parts.push({ at: t, x });
      index[name].push([+(t - SYNC_AT).toFixed(3), +(n / SR).toFixed(3)]);
      t = +(t + n / SR + 0.1).toFixed(3);
    });
  }
  const all = new Float32Array(Math.ceil((t + 0.1) * SR));
  // The click: a millisecond's bump, its top exactly at SYNC_AT, low enough to come through an MP3 whole.
  const half = Math.round(SR / 2000), top = Math.round(SYNC_AT * SR);
  for (let i = -half; i <= half; i++) all[top + i] = 0.95 * Math.cos((i / half) * (Math.PI / 2));
  for (const p of parts) all.set(p.x, Math.round(p.at * SR));
  mp3(all, 1, 128, 'foley.mp3');
  return index;
}
/** The calmest stretch of a recording, its end faded into its start, with a margin of the loop itself on both sides. */
async function bed(name: string) {
  const b = BEDS[name], x = await read(b.from, 2, b.low), n = b.loop * SR, f = 2 * SR, hop = SR / 2, len = x.length / 2;
  const level: number[] = [];
  for (let i = 0; i + hop <= len; i += hop) { let e = 0; for (let j = 0; j < hop * 2; j++) e += x[i * 2 + j] ** 2; level.push(10 * Math.log10(e / (hop * 2) + 1e-12)); }
  let best = 0, least = Infinity;
  for (let i = 4; i + (n + f) / hop < level.length - 2; i++) {
    const w = level.slice(i, i + (n + f) / hop), m = w.reduce((q, v) => q + v, 0) / w.length, sd = Math.sqrt(w.reduce((q, v) => q + (v - m) ** 2, 0) / w.length);
    if (sd < least) { least = sd; best = i; }
  }
  const s = best * hop, round = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) {
    const k = i < f ? i / f : 1, here = x[(s + i) * 2 + c], after = i < f ? x[(s + n + i) * 2 + c] : 0;
    round[i * 2 + c] = here * Math.sin((k * Math.PI) / 2) + after * Math.cos((k * Math.PI) / 2);
  }
  // Both ears alike: a recording that leans to one side would sound like something is there.
  const ear = [0, 1].map((c) => { let e = 0; for (let i = 0; i < n; i++) e += round[i * 2 + c] ** 2; return Math.sqrt(e / n); });
  for (let i = 0; i < n; i++) for (const c of [0, 1]) round[i * 2 + c] *= Math.sqrt(ear[0] * ear[1]) / ear[c];
  const rms = Math.sqrt(round.reduce((q, v) => q + v * v, 0) / round.length), g = Math.min(10 ** (-24 / 20) / rms, 0.9 / peakOf(round)), m = BED_MARGIN * SR, out = new Float32Array((n + 2 * m) * 2);
  for (let i = 0; i < n + 2 * m; i++) for (let c = 0; c < 2; c++) out[i * 2 + c] = round[((((i - m) % n) + n) % n) * 2 + c] * g;
  mp3(out, 2, 80, `${name}.mp3`);
  console.log(`${name}: from ${(s / SR).toFixed(1)} s, level varies by ${least.toFixed(1)} dB`);
}
async function main() {
  const index = await sheet();
  await Promise.all(Object.keys(BEDS).map(bed));
  writeFileSync(join(ROOT, 'src/survival/soundSheet.ts'), `// Made by scripts/sound/build.ts from scripts/sound/sources.ts: change it there. Where each take stands on foley.mp3: seconds after
// the opening click, and how long it is.
export const SHEET = {
${Object.entries(index).map(([k, v]) => `  ${k}: [${v.map((q) => `[${q.join(', ')}]`).join(', ')}],`).join('\n')}
} satisfies Record<string, [number, number][]>;
export type Take = keyof typeof SHEET;
/** The loops: how long one round is, and how much of it the file repeats on either side (seconds). */
export const LOOPS = { ${Object.entries(BEDS).map(([k, b]) => `${k}: ${b.loop}`).join(', ')} } as const;
export type Loop = keyof typeof LOOPS;
export const LOOP_MARGIN = ${BED_MARGIN};
`);
  writeFileSync(join(OUT, 'CREDITS.md'), `# Recordings in the game

All CC0 1.0 (public domain), from freesound.org. Written by \`npm run sound\` from \`scripts/sound/sources.ts\`.

| Used for | Recording | By |
|---|---|---|
${Object.entries(SOURCES).map(([k, s]) => `| ${[...Object.entries(CUTS), ...Object.entries(BEDS)].filter(([, c]) => c.from === k).map(([n]) => n).join(', ')} | [${s.title}](https://freesound.org/s/${s.id}/) | ${s.by} |`).join('\n')}
`);
  for (const f of ['foley', ...Object.keys(BEDS)]) console.log(`${f}.mp3 ${(statSync(join(OUT, `${f}.mp3`)).size / 1024).toFixed(0)} KB`);
}
void main();
