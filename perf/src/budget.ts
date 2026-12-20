// Budget evaluation, run in the page so every runner (headless Chrome, emulator, simulator, a phone by hand)
// reports the same verdicts. Runners only aggregate `checks` and apply the gate list from budgets.json.
export type Budget = { op: '<' | '<=' | '>=' | '>'; value: number; unit: string; gpuOnly: boolean; label: string };
export type Budgets = { budgets: Record<string, Budget>; gate: { profile: string; tier: string }[] };
export type Check = { key: string; label: string; actual: number | null; op: string; limit: number; unit: string;
  /** pass/fail are gated; "info" means measured but not meaningful here (timing on a software GPU). */
  status: 'pass' | 'fail' | 'info' };
export type Result = {
  scene: string; tierRequested: string; tierFinal: string; tierChanges: { atMs: number; from: string; to: string; why: string }[];
  label: string; ua: string; gpu: string; softwareGpu: boolean; gpuTimer: boolean;
  viewport: string; pixelRatio: number; drawingBuffer: string; frames: number; seconds: number;
  metrics: Record<string, number | null>;
  checks: Check[];
  gpuTop?: { kind: string; mb: number }[];
};

export function evaluate(r: Result, b: Budgets, timingOff = false): Check[] {
  return Object.entries(b.budgets).map(([key, x]) => {
    const actual = r.metrics[key] ?? null;
    const ok = actual === null ? false
      : x.op === '<' ? actual < x.value : x.op === '<=' ? actual <= x.value : x.op === '>=' ? actual >= x.value : actual > x.value;
    // A metric that should have been measured but is missing fails: a broken tracker must not pass the gate.
    const status = x.gpuOnly && (r.softwareGpu || timingOff) ? 'info' : ok ? 'pass' : 'fail';
    return { key, label: x.label, actual, op: x.op, limit: x.value, unit: x.unit, status };
  });
}
