// Expo Observe (decision 357) must never stop the game: store builds from before it lack its native half.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo', () => ({ requireOptionalNativeModule: () => null }));

describe('Expo Observe', () => {
  it('does nothing in a build without its native half', async () => {
    const o = await import('../src/platform/observe');
    const Root = () => null;
    expect(o.observed(Root)).toBe(Root);
    expect(() => { o.markInteractive(); o.reportError(new Error('x'), 'test'); }).not.toThrow();
  });
  it('is loaded in one place only, behind that check', () => {
    const app = join(__dirname, '..'), src = join(app, 'src');
    const files = ['App.tsx', 'index.ts', ...(readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => join('src', f))];
    expect(files.filter((f) => /['"]expo-(observe|app-metrics)/.test(readFileSync(join(app, f), 'utf8')))).toEqual([join('src', 'platform', 'observe.ts')]);
  });
});
