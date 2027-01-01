// What does App Store Connect say today, and where does it differ from store.config.json?
//   node scripts/store-diff.mjs        one line per difference, or "same". Changes nothing, here or at Apple.
// `eas metadata:pull` downloads every picture and often dies halfway without an error (eas-cli 28.5), so this pulls into
// throwaway folders, a few at once, until one pull gets through.
import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const dirs = [];
async function pull() {
  const dir = mkdtempSync(join(tmpdir(), 'store-'));
  dirs.push(dir);
  for (const f of ['app.json', 'eas.json', 'package.json', 'assets']) cpSync(f, join(dir, f), { recursive: true });
  symlinkSync(resolve('node_modules'), join(dir, 'node_modules'));
  await run('git', ['init', '-q'], { cwd: dir });
  const said = await run('npx', ['-y', 'eas-cli@latest', 'metadata:pull', '--non-interactive'], { cwd: dir, timeout: 120_000, maxBuffer: 1 << 26 })
    .then((r) => r.stdout + r.stderr, (e) => String(e.stderr || e.message));
  const file = join(dir, 'store.config.json');
  if (!existsSync(file)) throw new Error(said.trim().split('\n').pop());
  return JSON.parse(readFileSync(file, 'utf8')).apple;
}

let theirs, why;
try {
  for (let round = 0; round < 4 && !theirs; round++) theirs = await Promise.any([0, 1, 2, 3].map(pull)).catch((e) => void (why = e.errors[0]));
} finally { for (const d of dirs) try { rmSync(d, { recursive: true, force: true }); } catch { /* a slower pull still writes there */ } }
if (!theirs) { console.error(`No pull got through. Last words: ${why?.message}`); process.exit(1); }

const ours = JSON.parse(readFileSync('store.config.json', 'utf8')).apple;
const names = (sets) => Object.fromEntries(Object.entries(sets ?? {}).sort().map(([slot, files]) => [slot, files.map((f) => basename(f))]));
const show = (x) => (x === undefined ? 'nothing' : JSON.stringify(x));
const out = [];
const compare = (what, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) out.push(`${what}\n  ours:  ${show(a)}\n  Apple: ${show(b)}`); };
compare('version', ours.version, theirs.version);
compare('categories', ours.categories, theirs.categories);
for (const lang of new Set([...Object.keys(ours.info), ...Object.keys(theirs.info ?? {})])) {
  const [a, b] = [ours.info[lang] ?? {}, theirs.info?.[lang] ?? {}];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
    if (k === 'screenshots') compare(`${lang} pictures`, names(a[k]), names(b[k])); else compare(`${lang} ${k}`, a[k], b[k]);
}
console.log(out.length ? out.join('\n') : 'same');
console.log(`Only at Apple, the owner's own answers: ${JSON.stringify({ review: theirs.review ? 'filled in' : 'empty', release: theirs.release, advisory: theirs.advisory })}`);
process.exit(0);
