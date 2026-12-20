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
