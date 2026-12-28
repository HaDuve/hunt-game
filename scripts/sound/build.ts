// Makes the game's sound files (needs ffmpeg and, the first time, the network):
//   mobile/assets/sound/foley.mp3    every short sound on one sheet, opened by a click that marks its start: cut from the
//                                    recordings in sources.ts, and two far-off ones made here
//   mobile/assets/sound/voices.mp3   everything people say (voices.json), spoken by voices.py
//   mobile/assets/sound/CREDITS.md   who recorded what
//   src/survival/soundSheet.ts       where each take stands on its sheet
// npm run sound               both; the voices need python3 with numpy and onnxruntime (PYTHON=… for another one)
// npm run sound -- foley      only the short sounds: the voices stay as they are
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CUTS, SOURCES, SYNC_AT } from './sources';
import book from './voices.json';

const ROOT = join(__dirname, '..', '..'), OUT = join(ROOT, 'mobile/assets/sound'), RAW = join(ROOT, 'node_modules/.cache/sound'), SAID = join(RAW, 'voice'), INDEX = join(ROOT, 'src/survival/soundSheet.ts');
mkdirSync(SAID, { recursive: true }); mkdirSync(OUT, { recursive: true });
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
const read = (f: string, sr: number, filters: string) => { const b = ff(['-i', f, '-af', filters, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-']); return new Float32Array(b.buffer, b.byteOffset, b.length / 4); };
const peakOf = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), rmsOf = (x: Float32Array) => Math.sqrt(x.reduce((q, v) => q + v * v, 0) / x.length);
const db = (v: number) => 10 ** (v / 20);
type Part = { key: string; x: Float32Array };
type Spots = Record<string, [number, number][]>;
/** Sets the takes one after the other behind the click, writes the file and says where each one stands (seconds after the click). */
function sheet(file: string, sr: number, kbps: number, parts: Part[]): Spots {
  const at: Spots = {}, set: [number, Float32Array][] = [];
  let t = SYNC_AT + 0.25;
  for (const { key, x } of parts) { set.push([t, x]); (at[key] ??= []).push([+(t - SYNC_AT).toFixed(3), +(x.length / sr).toFixed(3)]); t = +(t + x.length / sr + 0.1).toFixed(3); }
  const all = new Float32Array(Math.ceil((t + 0.1) * sr));
  // The click: a millisecond's bump, its top exactly at SYNC_AT, low enough to come through an MP3 whole.
  const half = Math.round(sr / 2000), top = Math.round(SYNC_AT * sr);
  for (let i = -half; i <= half; i++) all[top + i] = 0.95 * Math.cos((i / half) * (Math.PI / 2));
  for (const [a, x] of set) all.set(x, Math.round(a * sr));
  ff(['-f', 'f32le', '-ar', String(sr), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, '-map_metadata', '-1', join(OUT, file)], Buffer.from(all.buffer));
  console.log(`${file}: ${t.toFixed(0)} s, ${(statSync(join(OUT, file)).size / 1024).toFixed(0)} KB`);
  return at;
}
const fade = (x: Float32Array, a: number, z: number) => { const n = x.length; for (let j = 0; j < n; j++) x[j] *= Math.min(1, j / a) * Math.min(1, (n - 1 - j) / z); return x; };

const SR = 44100;
/** Far-off sounds that no recording had clean enough: an owl, and a ship's horn down at the harbour, in the music's key (D minor). */
const MADE: Record<string, Float32Array[]> = {
  owl: [[[0, 0.42], [0.95, 0.16], [1.2, 0.16], [1.48, 0.62]]].map((hoots) => {
    const x = new Float32Array(2.3 * SR);
    for (const [at, secs] of hoots) { let ph = 0; for (let i = 0; i < secs * SR; i++) { const k = i / (secs * SR), f = 349 * (1 + 0.05 * Math.sin(Math.PI * k) - 0.03 * k), e = Math.sin(Math.PI * k) ** 0.8; ph += (2 * Math.PI * f) / SR; x[Math.round(at * SR) + i] += 0.5 * e * (Math.sin(ph) + 0.09 * Math.sin(2 * ph) + 0.05 * Math.sin(3 * ph)); } }
    return x;
  }),
  horn: [2.6].map((secs) => {
    const x = new Float32Array(3.2 * SR);
    for (const [f0, v] of [[73.42, 1], [110, 0.55]]) for (let h = 1; h <= 9; h++) for (let i = 0; i < x.length; i++) {
      const t = i / SR, e = Math.min(1, t / 0.35) * (t < secs ? 1 : Math.exp((secs - t) * 9));
      x[i] += 0.2 * v * e * h ** -1.5 * Math.sin(2 * Math.PI * f0 * h * t + 0.3 * Math.sin(2 * Math.PI * 0.7 * t + h));
    }
    return x;
  }),
};
async function foley() {
  const parts: Part[] = [];
  for (const [key, c] of Object.entries(CUTS)) {
    const src = read(await raw(c.from), SR, `highpass=f=${c.low}${c.high ? `,lowpass=f=${c.high}` : ''}`);
    const takes = c.at.map(([a, d]) => src.slice(Math.round(a * SR), Math.round((a + d) * SR))), peaks = takes.map(peakOf), top = Math.max(...peaks);
    // Two thirds of the way to the loudest take: they differ, but none drops out.
    takes.forEach((x, i) => { const g = (db(c.peak) / top) * (top / peaks[i]) ** 0.67; parts.push({ key, x: fade(x.map((v) => v * g), 0.002 * SR, Math.min(0.06 * SR, x.length / 3)) }); });
  }
  for (const [key, all] of Object.entries(MADE)) for (const x of all) { const g = db(-6) / peakOf(x); parts.push({ key, x: fade(x.map((v) => v * g), 0.01 * SR, 0.1 * SR) }); }
  return sheet('foley.mp3', SR, 96, parts);
}
/** The voices, each phrase without the silence round it and all equally loud: how near somebody is, the game says. */
function voices(): Spots {
  execFileSync(process.env.PYTHON ?? 'python3', [join(__dirname, 'voices.py'), SAID], { stdio: 'inherit' });
  const sr = 24000, parts: Part[] = [];
  for (const [name, v] of Object.entries(book.voices)) for (const mood of Object.keys(v.says)) book.lines[mood as keyof typeof book.lines].forEach((_, n) => {
    const x = read(join(SAID, `${name}-${mood}-${n}.wav`), sr, 'highpass=f=70'), least = peakOf(x) * 0.02;
    const from = Math.max(0, x.findIndex((q) => Math.abs(q) > least) - 0.02 * sr), till = Math.min(x.length, x.findLastIndex((q) => Math.abs(q) > least) + 0.06 * sr), y = x.slice(from, till);
    const g = Math.min(db(-19) / rmsOf(y), db(-1.5) / peakOf(y));
    parts.push({ key: `${name} ${mood}`, x: fade(y.map((q) => q * g), 0.004 * sr, 0.04 * sr) });
  });
  return sheet('voices.mp3', sr, 48, parts);
}
const list = (v: [number, number][]) => `[${v.map((q) => `[${q.join(', ')}]`).join(', ')}]`;
async function main() {
  const only = process.argv[2], old = existsSync(INDEX) ? readFileSync(INDEX, 'utf8') : '';
  const short = `export const SHEET = {\n${Object.entries(await foley()).map(([k, v]) => `  ${k}: ${list(v)},`).join('\n')}\n} satisfies Record<string, [number, number][]>;`;
  let said = old.match(/export const VOICES = [^]*?\n\} as const;/)?.[0];
  if (only !== 'foley' || !said) {
    const at = voices();
    said = `export const VOICES = {\n${Object.entries(book.voices).map(([name, v]) => `  ${name}: {\n${Object.keys(v.says).map((mood) => `    ${mood}: ${list(at[`${name} ${mood}`])},`).join('\n')}\n  },`).join('\n')}\n} as const;`;
  }
  writeFileSync(INDEX, `// Made by scripts/sound/build.ts from scripts/sound/sources.ts and voices.json: change it there.
/** Where each take stands on foley.mp3: seconds after the opening click, and how long it is. */
${short}
export type Take = keyof typeof SHEET;
/** The same for voices.mp3: who says it, in which mood, the shortest phrase first. */
${said}
export type Voice = keyof typeof VOICES;
`);
  writeFileSync(join(OUT, 'CREDITS.md'), `# Sounds in the game

Written by \`npm run sound\` from \`scripts/sound/sources.ts\`.

## Recordings

All CC0 1.0 (public domain), from freesound.org.

| Used for | Recording | By |
|---|---|---|
${Object.entries(SOURCES).map(([k, s]) => `| ${Object.entries(CUTS).filter(([, c]) => c.from === k).map(([n]) => n).join(', ')} | [${s.title}](https://freesound.org/s/${s.id}/) | ${s.by} |`).join('\n')}

## Voices

Made-up words (\`scripts/sound/voices.json\`), spoken by [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), a speech model under the
Apache 2.0 licence. No real person is imitated and no real language is spoken.
`);
}
void main();
