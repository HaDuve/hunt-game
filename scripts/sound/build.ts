// Makes the game's sound files (needs ffmpeg and, the first time, the network):
//   mobile/assets/sound/foley.mp3    what is real in the street, every short sound on one sheet, opened by a click that marks its start
//   mobile/assets/sound/cues.mp3     the same in stereo for menus, stings and gadgets
//   mobile/assets/sound/voices.mp3   everything people say (voices.json), spoken by voices.py
//   mobile/assets/sound/CREDITS.md   who recorded what
//   src/survival/soundSheet.ts       where each take stands on its sheet
//   mobile/assets/sound/music/*.mp3  the pieces of music, each cut to a loop
// npm run sound               everything; the voices need python3 with numpy and onnxruntime (PYTHON=… for another one)
// npm run sound -- foley      only the short sounds: voices and music stay as they are
// npm run sound -- music day  only the music, or one piece of it
// The sounds in made.json were generated once and are kept in scripts/sound/made (see README.md there).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CUES, CUTS, type Cut, SOURCES, type Source, SYNC_AT } from './sources';
import MADE from './made.json';
import CLIPS from './orchestra/clips.json';
import SCORE_JSON from './music.json';
import book from './voices.json';
import { BEAT, BPM, LOOP } from '../../src/survival/score';

const ROOT = join(__dirname, '..', '..'), OUT = join(ROOT, 'mobile/assets/sound'), RAW = join(ROOT, 'node_modules/.cache/sound'), SAID = join(RAW, 'voice'), INDEX = join(ROOT, 'src/survival/soundSheet.ts');
mkdirSync(SAID, { recursive: true }); mkdirSync(OUT, { recursive: true });
const ff = (args: string[], input?: Buffer) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 30 });
/** What each sheet in scripts/sound/made was described as, and which model made it. */
type Made = Record<string, { text: string; by: 'MOSS-SoundEffect' | 'ACE-Step' | 'orchestra' }>;
/** The published copy of FSD50K, clip by clip. */
const FSD50K = 'https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/';
/** A sound as it was recorded, or as the model made it (scripts/sound/made, one file per line of made.json). */
async function raw(k: string) {
  if (k in MADE) return join(__dirname, 'made', `${k}.mp3`);
  const s: Source = SOURCES[k as keyof typeof SOURCES], lib = s.file.startsWith('fsd50k/'), f = join(RAW, `${s.id}.${lib ? 'wav' : 'mp3'}`);
  if (!existsSync(f)) {
    const r = await fetch(lib ? FSD50K + s.file.slice(7) : `https://cdn.freesound.org/previews/${s.file}`);
    if (!r.ok) throw new Error(`${s.title}: ${r.status}`);
    writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
  return f;
}
/** A file's sides as numbers: `sides` 1 mixes them together. */
const readSides = (f: string, sr: number, filters: string, sides: number) => { const b = ff(['-i', f, '-af', filters, '-ac', String(sides), '-ar', String(sr), '-f', 'f32le', '-']), x = new Float32Array(b.buffer, b.byteOffset, b.length / 4); return Array.from({ length: sides }, (_, c) => Float32Array.from({ length: x.length / sides }, (_, i) => x[i * sides + c])); };
const read = (f: string, sr: number, filters: string) => readSides(f, sr, filters, 1)[0];
const sidesOf = (f: string) => Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels', '-of', 'csv=p=0', f]).toString().trim());
const peakOf = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), rmsOf = (x: Float32Array) => Math.sqrt(x.reduce((q, v) => q + v * v, 0) / x.length);
/** What was asked for, the tempo it came out in, where its first bar starts (seconds), and how loud its loop is made (dB, on average). */
const SCORE = SCORE_JSON as Record<string, { text: string; key: string; bpm: number; from: number; loud?: number; /** Played by scripts/sound/orchestra, not generated: it sets its own loudness. */ by?: 'orchestra'; /** What the orchestra plays over. */ over?: 'ACE-Step'; /** One player, in the middle: a file with one side. */ solo?: true }>;
const db = (v: number) => 10 ** (v / 20);
/** One sound: a channel, or two. */
type Part = { key: string; x: Float32Array[] };
type Spots = Record<string, [number, number][]>;
/** Sets the takes one after the other behind the click, writes the file and says where each one stands (seconds after the click). */
function sheet(file: string, sr: number, kbps: number, parts: Part[]): Spots {
  const at: Spots = {}, set: [number, Float32Array[]][] = [], sides = parts[0].x.length;
  let t = SYNC_AT + 0.25;
  for (const { key, x } of parts) { const secs = x[0].length / sr; set.push([t, x]); (at[key] ??= []).push([+(t - SYNC_AT).toFixed(3), +secs.toFixed(3)]); t = +(t + secs + 0.1).toFixed(3); }
  const n = Math.ceil((t + 0.1) * sr), all = new Float32Array(n * sides);
  // The click: a millisecond's bump, its top exactly at SYNC_AT, low enough to come through an MP3 whole.
  const half = Math.round(sr / 2000), top = Math.round(SYNC_AT * sr);
  for (let i = -half; i <= half; i++) for (let c = 0; c < sides; c++) all[(top + i) * sides + c] = 0.95 * Math.cos((i / half) * (Math.PI / 2));
  for (const [a, x] of set) x.forEach((y, c) => { const from = Math.round(a * sr); for (let i = 0; i < y.length; i++) all[(from + i) * sides + c] = y[i]; });
  ff(['-f', 'f32le', '-ar', String(sr), '-ac', String(sides), '-i', '-', '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, '-map_metadata', '-1', join(OUT, file)], Buffer.from(all.buffer));
  console.log(`${file}: ${parts.length} sounds, ${t.toFixed(0)} s, ${(statSync(join(OUT, file)).size / 1024).toFixed(0)} KB`);
  return at;
}
/** How loud a sound is to the ear: its loudest 0.4 seconds, weighed as in ITU-R BS.1770 (dB). */
function loudOf(x: Float32Array[], sr: number) {
  const n = Math.round(sr * 0.4); let top = 0;
  const power = x.map((v) => {
    let y = v;
    for (const [f, q, shelf] of [[1682, 0.707, 4], [38, 0.5, 0]] as const) {
      const w = (2 * Math.PI * f) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (shelf / 40), m = 2 * Math.sqrt(A) * al, z = new Float32Array(y.length);
      const [b0, b1, b2, a0, a1, a2] = shelf ? [A * (A + 1 + (A - 1) * c + m), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - m), A + 1 - (A - 1) * c + m, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - m] : [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al];
      for (let i = 0; i < y.length; i++) z[i] = (b0 * y[i] + b1 * (y[i - 1] ?? 0) + b2 * (y[i - 2] ?? 0) - a1 * (z[i - 1] ?? 0) - a2 * (z[i - 2] ?? 0)) / a0;
      y = z;
    }
    return y.map((q) => q * q);
  });
  for (let i = 0, sum = 0; i < power[0].length; i++) { for (const p of power) sum += p[i] - (i >= n ? p[i - n] : 0); top = Math.max(top, sum / n / power.length); }
  return 10 * Math.log10(top + 1e-12);
}
/** The same peak is not the same loudness: takes of one sound were up to 10 dB apart, and which one you got was chance. Each keeps a
 *  third of its difference from the others, and all of them together stay as loud as they were (decision 353). */
function level(parts: Part[]) {
  for (const key of new Set(parts.map((p) => p.key))) {
    const all = parts.filter((p) => p.key === key), loud = all.map((p) => loudOf(p.x, SR)), mean = 10 * Math.log10(loud.reduce((q, v) => q + 10 ** (v / 10), 0) / all.length);
    // As loud as each can get without being cut off or sharp: the loudest stays within 3 dB of the one that can do least.
    const most = all.map((p, i) => loud[i] + 20 * Math.log10(Math.min(0.95 / Math.max(...p.x.map(peakOf)), Math.max(1, db(HURTS - Math.max(...p.x.map((q) => bite(q, SR)))))))), cap = Math.min(...most) + 3;
    if (all.length > 1) all.forEach((p, i) => {
      const g = db(Math.min(mean + (loud[i] - mean) / 3, most[i], cap) - loud[i]);
      p.x = p.x.map((q) => q.map((v) => v * g));
    });
  }
  return parts;
}
/** How sharp a sound is: the loudest tenth of a second of it between 2 and 6 kHz (dBFS). */
function bite(x: Float32Array, sr: number) {
  let y = x;
  for (const [f, high] of [[2000, true], [2000, true], [6000, false], [6000, false]] as const) {
    const w = (2 * Math.PI * f) / sr, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, b = high ? (1 + c) / 2 : (1 - c) / 2, a0 = 1 + al, z = new Float32Array(y.length);
    for (let i = 0; i < y.length; i++) z[i] = (b * y[i] + (high ? -2 : 2) * b * (y[i - 1] ?? 0) + b * (y[i - 2] ?? 0) + 2 * c * (z[i - 1] ?? 0) - (1 - al) * (z[i - 2] ?? 0)) / a0;
    y = z;
  }
  const n = Math.round(sr / 10); let top = 0;
  for (let i = 0; i < y.length; i += n) top = Math.max(top, Math.sqrt(y.subarray(i, i + n).reduce((q, v) => q + v * v, 0) / n));
  return 20 * Math.log10(top + 1e-9);
}
/** Sharper than this on its sheet, and it hurts: "spotted", level up and hacking were when the owner rated them 0 and 1 (decision 326). */
const HURTS = -18.5;
const fade = (x: Float32Array, a: number, z: number) => { const n = x.length; for (let j = 0; j < n; j++) x[j] *= Math.min(1, j / a) * Math.min(1, (n - 1 - j) / z); return x; };

const SR = 44100;
/** Makes one channel wide: what is above 250 Hz stands a little differently left and right, and added up it is the same as before. */
function widen(x: Float32Array, by: number): Float32Array[] {
  const taps = Array.from({ length: 24 }, (_, i) => [Math.round((0.0011 * (i + 1) + 0.0006 * Math.sin(i * 12.9898)) * SR), (i * 7) % 3 === 0 ? -1 : 1] as const), side = new Float32Array(x.length), a = Math.exp((-2 * Math.PI * 250) / SR);
  for (let i = 0; i < x.length; i++) for (const [d, sign] of taps) if (i >= d) side[i] += (sign * x[i - d]) / Math.sqrt(taps.length);
  for (let i = 0, low = 0; i < side.length; i++) { low = a * low + (1 - a) * side[i]; side[i] = (side[i] - low) * by; }
  return [x.map((v, i) => v + side[i]), x.map((v, i) => v - side[i])];
}
/** Cuts every take of a sheet out of its recording, cleans it and sets its loudness. */
async function takes(cuts: Record<string, Cut | Cut[]>, wide: boolean) {
  const parts: Part[] = [];
  for (const [key, all] of Object.entries(cuts)) for (const c of [all].flat()) {
    // In stereo: a recording with two sides keeps them, one without is made wide.
    const f = await raw(c.from), own = wide && c.wide === undefined && sidesOf(f) === 2;
    const src = readSides(f, SR, `highpass=f=${c.low}${c.high ? `,lowpass=f=${c.high}` : ''}${c.eq ? `,${c.eq}` : ''}`, own ? 2 : 1);
    const got = c.at.map(([a, d]) => src.map((x) => x.slice(Math.round(a * SR), Math.round((a + d) * SR)))), peaks = got.map((x) => Math.max(...x.map(peakOf))), top = Math.max(...peaks);
    got.forEach((x, i) => {
      if (c.loop) { const n = x[0].length - 0.5 * SR, g = db(c.peak) / peaks[i]; parts.push({ key, x: x.map((v) => { const y = v.slice(0, n); for (let j = 0; j < 0.5 * SR; j++) { const k = ((j / (0.5 * SR)) * Math.PI) / 2; y[j] = v[j] * Math.sin(k) + v[n + j] * Math.cos(k); } return y.map((q) => q * g); }) }); return; }
      // Two thirds of the way to the loudest take: they differ, but none drops out.
      const g = (db(c.peak) / top) * (top / peaks[i]) ** 0.67, y = x.map((v) => fade(v.map((q) => q * g), (c.soft ?? 0.002) * SR, Math.min((c.tail ?? 0.06) * SR, v.length / 2)));
      const w = wide && !own ? widen(y[0], c.wide ?? 0.3) : y, k = Math.min(1, 0.95 / Math.max(...w.map(peakOf)));
      const done = w.map((q) => q.map((v) => v * k)), sharp = Math.max(...done.map((q) => bite(q, SR)));
      if (sharp > HURTS && !c.sharp) throw new Error(`${key} is too sharp: ${sharp.toFixed(1)} dB between 2 and 6 kHz, at most ${HURTS}. Take a cleaner recording or cut it with \`high\`.`);
      parts.push({ key, x: done });
    });
  }
  return level(parts);
}
const foley = async () => sheet('foley.mp3', SR, 96, await takes(CUTS, false));
const cues = async () => sheet('cues.mp3', SR, 192, await takes(CUES, true));
/** The voices, each phrase without the silence round it and all equally loud: how near somebody is, the game says. */
function voices(): Spots {
  execFileSync(process.env.PYTHON ?? 'python3', [join(__dirname, 'voices.py'), SAID], { stdio: 'inherit' });
  const sr = 24000, parts: Part[] = [];
  for (const [name, v] of Object.entries(book.voices)) for (const mood of Object.keys(v.says)) book.lines[mood as keyof typeof book.lines].forEach((_, n) => {
    const x = read(join(SAID, `${name}-${mood}-${n}.wav`), sr, 'highpass=f=70'), least = peakOf(x) * 0.02;
    const from = Math.max(0, x.findIndex((q) => Math.abs(q) > least) - 0.02 * sr), till = Math.min(x.length, x.findLastIndex((q) => Math.abs(q) > least) + 0.06 * sr), y = x.slice(from, till);
    const g = Math.min(db(-19) / rmsOf(y), db(-1.5) / peakOf(y));
    parts.push({ key: `${name} ${mood}`, x: [fade(y.map((q) => q * g), 0.004 * sr, 0.04 * sr)] });
  });
  return sheet('voices.mp3', sr, 48, parts);
}
const list = (v: [number, number][]) => `[${v.map((q) => `[${q.join(', ')}]`).join(', ')}]`;
/** A piece of music as a loop of eight bars, exactly in the game's tempo: cut out of what the model made where its bar starts, its
 *  end faded into its beginning over a beat, and as loud as the others. Each has a file of its own, opened by the same click. */
async function music(only: string[]) {
  mkdirSync(join(OUT, 'music'), { recursive: true });
  for (const [bed, m] of Object.entries(SCORE)) {
    const f = join(RAW, 'music', `${bed}.wav`), n = Math.round(LOOP * SR);
    if (only.length && !only.includes(bed)) continue;
    if (!existsSync(f)) { console.log(`${bed}: no ${f}, its loop stays as it is`); continue; }
    // Played a hair faster or slower until its tempo is the game's (a chase counts double).
    const speed = (m.bpm > 120 ? BPM * 2 : BPM) / m.bpm, all = ff(['-i', f, '-af', `highpass=f=28,asetrate=48000*${speed},aresample=${SR}`, '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-']);
    const x = new Float32Array(all.buffer, all.byteOffset, all.length / 4), at = (i: number, c: number) => x[(Math.round((m.from / speed) * SR) + i) * 2 + c] ?? 0;
    // A beat of crossfade, or what is left of the piece.
    const over = Math.min(Math.round(BEAT * SR), Math.floor(x.length / 2 - (m.from / speed + LOOP) * SR));
    if (over < 0.2 * SR) throw new Error(`${bed}: too short to loop from ${m.from} s`);
    const loop = [0, 1].map((c) => Float32Array.from({ length: n }, (_, i) => { const k = Math.min(1, i / over); return at(i, c) * Math.sin((k * Math.PI) / 2) + (k < 1 ? at(n + i, c) * Math.cos((k * Math.PI) / 2) : 0); }));
    const loud = Math.sqrt(loop.reduce((q, y) => q + y.reduce((a, v) => a + v * v, 0), 0) / (2 * n)), g = Math.min(m.by ? 1 : db(m.loud ?? -17) / loud, 0.97 / Math.max(...loop.map(peakOf)));
    sheet(`music/${bed}.mp3`, SR, m.solo ? 64 : 128, [{ key: bed, x: (m.solo ? [loop[0].map((v, i) => (v + loop[1][i]) / 2)] : loop).map((y) => y.map((v) => v * g)) }]);
  }
}
async function main() {
  const only = process.argv[2];
  if (!only || only === 'music') await music(process.argv.slice(3));
  const old = existsSync(INDEX) ? readFileSync(INDEX, 'utf8') : '';
  const table = (at: Spots) => `{\n${Object.entries(at).map(([k, v]) => `  ${k}: ${list(v)},`).join('\n')}\n} satisfies Record<string, [number, number][]>;`;
  const short = `export const SHEET = ${table(await foley())}\n/** The same for cues.mp3, in stereo: what the game itself says, with menus, stings and gadgets. */\nexport const CUES = ${table(await cues())}`;
  let said = old.match(/export const VOICES = [^]*?\n\} as const;/)?.[0];
  if (!only || only === 'voices' || !said) {
    const at = voices();
    said = `export const VOICES = {\n${Object.entries(book.voices).map(([name, v]) => `  ${name}: {\n${Object.keys(v.says).map((mood) => `    ${mood}: ${list(at[`${name} ${mood}`])},`).join('\n')}\n  },`).join('\n')}\n} as const;`;
  }
  writeFileSync(INDEX, `// Made by scripts/sound/build.ts from scripts/sound/sources.ts and voices.json: change it there.
/** Where each take stands on foley.mp3: seconds after the opening click, and how long it is. */
${short}
export type Take = keyof typeof SHEET | keyof typeof CUES;
/** The same for voices.mp3: who says it, in which mood, the shortest phrase first. */
${said}
export type Voice = keyof typeof VOICES;
/** The pieces of music, each a file of its own (music.json, score.ts), beginning this long after its click (seconds). */
export const MUSIC_AT = 0.25;
export type Bed = ${Object.keys(SCORE).map((k) => `'${k}'`).join(' | ')};
`);
  const usedFor = (k: string) => Object.entries({ ...CUTS, ...CUES }).filter(([, c]) => [c].flat().some((q) => q.from === k)).map(([n]) => n).join(', ');
  writeFileSync(join(OUT, 'CREDITS.md'), `# Sounds in the game

Written by \`npm run sound\` from \`scripts/sound/sources.ts\`.

## Recordings

All CC0 1.0 (public domain), from freesound.org, most of them by way of [FSD50K](https://zenodo.org/records/4060432), which lists
each clip's licence.

| Used for | Recording | By |
|---|---|---|
${Object.entries(SOURCES).filter(([k]) => usedFor(k)).map(([k, s]) => `| ${usedFor(k)} | [${s.title.replace(/\|/g, '/')}](https://freesound.org/s/${s.id}/) | ${s.by} |`).join('\n')}

## Generated effects

Made from a description (\`scripts/sound/made.json\`) by [MOSS-SoundEffect v2.0](https://huggingface.co/OpenMOSS-Team/MOSS-SoundEffect-v2.0),
a sound model under the Apache 2.0 licence, run with [openmoss](https://github.com/pwilkin/openmoss), or by the music model below.

| Used for | Description | By |
|---|---|---|
${Object.entries(MADE as Made).filter(([k, m]) => m.by !== 'orchestra' && usedFor(k)).map(([k, m]) => `| ${usedFor(k)} | ${m.text} | ${m.by} |`).join('\n')}

## Played by the orchestra

Hits, signals and most of the music are played by a small orchestra in \`scripts/sound/orchestra\`: notes recorded by
[Versilian Studios](https://versilian-studios.com) and uploaded by [Samulis](https://freesound.org/people/Samulis/), CC0 1.0, soft synths, and in the
hits these recordings, CC0 1.0 as well:

| Recording | By |
|---|---|
${CLIPS.map((c) => `| [${c.title}](https://freesound.org/s/${c.id}/) | ${c.by} |`).join('\n')}

| Used for | What it plays |
|---|---|
${Object.entries(MADE as Made).filter(([k, m]) => m.by === 'orchestra' && usedFor(k)).map(([k, m]) => `| ${usedFor(k)} | ${m.text} |`).join('\n')}

## Music

Played by the orchestra above, or generated from a description (\`scripts/sound/music.json\`) by [ACE-Step 1.5](https://huggingface.co/ACE-Music/Ace-Step1.5), a music model
under the MIT licence, run with [acestep.cpp](https://github.com/ServeurpersoCom/acestep.cpp), then cut to loops in one tempo.

| Piece | Description | By |
|---|---|---|
${Object.entries(SCORE).map(([k, m]) => `| ${k} | ${m.text} | ${m.by ? (m.over ? `${m.by}, over ${m.over}` : m.by) : 'ACE-Step'} |`).join('\n')}

## Voices

Made-up words (\`scripts/sound/voices.json\`), spoken by [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), a speech model under the
Apache 2.0 licence. No real person is imitated and no real language is spoken.
`);
}
void main();
