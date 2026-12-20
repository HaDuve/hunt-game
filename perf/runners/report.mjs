// Merges result JSONs into one Markdown table and applies the gate from budgets.json.
// node runners/report.mjs [resultsDir=results] [--md results/RESULTS.md]  → exit 1 if a gated run fails a budget.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dir = process.argv[2] && !process.argv[2].startsWith('--') ? path.resolve(process.argv[2]) : path.join(root, 'results');
// --require-all: every gated profile/tier must be present (the merged CI report); a missing run fails.
const requireAll = process.argv.includes('--require-all');
const mdArg = process.argv.indexOf('--md');
const mdPath = mdArg > 0 ? path.resolve(process.argv[mdArg + 1]) : path.join(dir, 'RESULTS.md');
const { gate, budgets } = JSON.parse(fs.readFileSync(path.join(root, 'budgets.json'), 'utf8'));
// --also-gate phone/high,desktop/auto : gate extra runs for this report only (used to prove the gate bites).
const alsoArg = process.argv.indexOf('--also-gate');
if (alsoArg > 0) for (const pt of process.argv[alsoArg + 1].split(',')) { const [profile, tier] = pt.split('/'); gate.push({ profile, tier }); }

const walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.json') ? [path.join(d, e.name)] : []) : [];
const runs = walk(dir).map((f) => ({ f, r: JSON.parse(fs.readFileSync(f, 'utf8')) })).filter((x) => x.r.metrics && x.r.profile);
const order = ['desktop', 'phone', 'android-emulator', 'ios-simulator'];
runs.sort((a, b) => (order.indexOf(a.r.profile) - order.indexOf(b.r.profile)) || ['low', 'mid', 'high', 'auto'].indexOf(a.r.tierRequested) - ['low', 'mid', 'high', 'auto'].indexOf(b.r.tierRequested));

const gated = (r) => gate.some((g) => g.profile === r.profile && g.tier === r.tierRequested);
const cell = (r, k, fmt = (v) => v) => {
  const c = r.checks.find((x) => x.key === k); const v = r.metrics[k];
  const s = v === null || v === undefined ? 'n/a' : fmt(v);
  return c?.status === 'fail' ? `**${s}** ❌` : c?.status === 'info' ? `${s} ⓘ` : s;
};
const lim = (k) => `${budgets[k].op} ${budgets[k].value}${budgets[k].unit ? ' ' + budgets[k].unit : ''}`;
const lines = [
  `| Device / profile | Tier (final) | GPU | fps (${lim('fps')}) | p95 frame ms (${lim('frameMsP95')}) | p95 cost ms (${lim('workMsP95')}) | Draw calls (${lim('drawCalls')}) | GPU MB (${lim('gpuMB')}) | First load MB (${lim('firstLoadMB')}) | Gated | Result |`,
  '|---|---|---|---|---|---|---|---|---|---|---|',
];
let gateFail = [];
for (const { r } of runs) {
  const fails = r.checks.filter((c) => c.status === 'fail');
  const g = gated(r);
  if (g && fails.length) gateFail.push(`${r.profile}/${r.tierRequested}: ${fails.map((c) => `${c.key} ${c.actual} (${c.op} ${c.limit})`).join(', ')}`);
  const dev = r.profile === 'phone' ? `phone (Chrome, ${r.viewport}, CPU ×${r.cpuThrottle})` : r.profile === 'desktop' ? `desktop (Chrome, ${r.viewport})` : `${r.profile}${r.label ? ` (${r.label})` : ''}`;
  const gpu = r.softwareGpu ? 'software' : (r.gpu.length > 28 ? r.gpu.slice(0, 28) + '…' : r.gpu);
  lines.push(`| ${dev} | ${r.tierRequested}${r.tierRequested === 'auto' ? ` → ${r.tierFinal}` : ''} | ${gpu} | ${cell(r, 'fps')} | ${cell(r, 'frameMsP95')} | ${cell(r, 'workMsP95')} | ${cell(r, 'drawCalls')} | ${cell(r, 'gpuMB')} | ${cell(r, 'firstLoadMB')} | ${g ? 'yes' : 'no'} | ${fails.length ? (g ? '❌ fail' : '⚠️ over (not gated)') : '✅ pass'} |`);
}
const missing = gate.filter((g) => !runs.some(({ r }) => r.profile === g.profile && r.tierRequested === g.tier)).map((g) => `${g.profile}/${g.tier}`);
const md = [
  `## Performance budgets: ${gateFail.length || (requireAll && missing.length) || !runs.length ? '❌ FAIL' : '✅ PASS'}`,
  '',
  ...lines,
  '',
  'ⓘ measured but not gated: timing on a software GPU (SwiftShader) or a virtualized one (emulator/simulator on a CI VM) says nothing about a phone GPU. Draw calls, GPU memory and first load are gated on every run; fps, frame interval and frame cost only on a real GPU.',
  missing.length ? `\nGated runs not present in this report${requireAll ? ' (fails the gate)' : ''}: ${missing.join(', ')}.` : '',
  gateFail.length ? `\n**Gate failures**\n\n${gateFail.map((x) => `- ${x}`).join('\n')}` : '',
  '',
].join('\n');
fs.mkdirSync(path.dirname(mdPath), { recursive: true });
fs.writeFileSync(mdPath, md);
console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
if (!runs.length) { console.error(`no results under ${dir}`); process.exit(1); }
if (requireAll && missing.length) { console.error(`missing gated runs: ${missing.join(', ')}`); process.exit(1); }
process.exit(gateFail.length ? 1 : 0);
