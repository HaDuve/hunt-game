// The "dollhouse" look (asset PoC): cyberpunk meets The Sims. STYLE.md next to this file is the art guide; this file holds
// the switch and the palette. Off by default: nothing here changes a frame until `setDollhouse(true)`.
import { NEON } from '../neon';

let on = false;
/** Is the PoC look on? Read when a district, a frame's people or its vehicles are built. */
export const dollhouse = () => on;
/** Flip the look. The renderer notices by the scene key, so a running district rebuilds on its next frame. */
export function setDollhouse(v: boolean) { on = v; }
/** Web hosts: `?look=dollhouse` in the address, or localStorage `stc_look` = `dollhouse`. */
export function wantsDollhouse(): boolean {
  try { return new URLSearchParams(location.search).get('look') === 'dollhouse' || localStorage.getItem('stc_look') === 'dollhouse'; } catch { return false; }
}

let ui: boolean | undefined;
/** The same switch for the interface, read once: menus draw before the 3D canvas starts, so they can't wait for `setDollhouse`. False on native. */
export function dollhouseUI(): boolean { return (ui ??= wantsDollhouse()); }

/** Palette with roles (STYLE.md). Two families: warm and lived-in for what people touch, plum for the city's metal. */
export const PAL = {
  // The city's bones: never pure black or grey, always a violet cast.
  ink: '#1f1830', plum: '#33284a', plumMid: '#4c3f68', plumLight: '#766a96',
  steel: '#8d8aa6', steelLight: '#c3c1d6',
  // The dollhouse: cream, wood, clay, cloth.
  cream: '#f4e3c8', creamShade: '#d9bd98', wood: '#b9783f', woodLight: '#dba062', woodDark: '#6e4229',
  clay: '#c9583c', clayDark: '#93392c', teal: '#1f7f80', tealLight: '#37a69c', tealDark: '#145258',
  leaf: '#4f9f55', leafLight: '#86c65f', leafDark: '#2c6b48',
  rubber: '#26213a', glass: '#7fb4c9', glassDark: '#2b3f5c',
  // Light: lamps and rooms are warm, technology is neon.
  bulb: '#ffd08a', room: '#ff9f45',
  magenta: NEON.magenta, cyan: NEON.cyan, amber: NEON.amber, mint: NEON.mint, danger: NEON.danger,
  // Ground.
  asphalt: '#37344a', asphaltDark: '#322f43', paver: '#a497a9', paverWarm: '#c4ab9e', joint: '#7f7388', kerb: '#c6bac6', paint: '#e9dfe0',
} as const;
