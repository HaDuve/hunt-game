// Neon noir palette (decision 155): the one place the neon colours live. The mobile UI tokens
// (mobile/src/ui/theme.ts) and the world renderer both import from here, so in-world neon matches the UI.
// Amber = actions + focus ring; ONE danger red; magenta and cyan = world, telemetry, crew.

export const NEON = {
  /** Actions and the focus ring. The only "do it" colour. */
  amber: '#ffc847',
  amberDeep: '#e8a317',
  /** World, signage, crew. */
  magenta: '#ff2bd6',
  magentaDeep: '#b0148f',
  /** Telemetry and the active state. */
  cyan: '#2ee6ff',
  cyanDeep: '#1aa9cc',
  /** Good news. */
  mint: '#4fe3a0',
  /** The one danger red: every danger use points here. */
  danger: '#ff3b5c',
  dangerDeep: '#c8203a',
} as const;

export type NeonName = keyof typeof NEON;

/** The dark metal of in-world dressing (sign housings, billboard frames, cables): near-black with a violet cast. */
export const NOIR = { housing: '#1b1626', cable: '#120f1a' } as const;
/** The colours neon signs, shop fronts and billboards take, in the order the world renderer cycles through them. */
export const SIGN_NEONS = [NEON.magenta, NEON.cyan, NEON.amber, NEON.mint] as const;

/** `a` pulled `k` (0..1) of the way towards `b`, both `#rrggbb`. */
export const blend = (a: string, b: string, k: number): string => {
  const ch = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), x = ch(a), y = ch(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
};
/** The colour of each district kind on the city map (#54): neon hues and blends of them, never the danger red. */
export const DISTRICT_NEON = {
  oldtown: NEON.amber, downtown: NEON.cyan, harbor: NEON.cyanDeep, riverside: NEON.mint, market: blend(NEON.amber, NEON.magenta, 0.5),
  campus: blend(NEON.cyan, NEON.magenta, 0.5), station: blend(NEON.mint, NEON.cyanDeep, 0.5), yards: blend(NEON.amber, NEON.mint, 0.5),
  suburbs: blend(NEON.magenta, '#ffffff', 0.5), strip: NEON.magenta, civic: blend(NEON.cyan, '#ffffff', 0.55), underpass: NEON.magentaDeep,
} as const;
